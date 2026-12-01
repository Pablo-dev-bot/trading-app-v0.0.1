/**
 * Zonas probables del EUR/USD: matemáticas del pronóstico.
 *
 * Todas las funciones son puras. Ninguna predice un precio exacto: calculan RANGOS y
 * PROBABILIDADES bajo un modelo explícito, el movimiento browniano geométrico sin tendencia
 * (el logaritmo del precio se mueve como un paseo aleatorio con volatilidad σ). Es el
 * modelo estándar de opciones (Black-Scholes) y una referencia honesta: la dirección la
 * aporta la lectura de noticias; la distancia, la volatilidad.
 *
 * Fórmulas
 *   Rendimiento logarítmico     r_i = ln(C_i / C_{i-1})
 *   Volatilidad diaria          σ = desviación estándar muestral de los r_i (últimos 20 días)
 *   Rango a t días (z desv.)    [P·e^(−z·σ·√t), P·e^(+z·σ·√t)]   z=1 → 68,27 %, z=2 → 95,45 %
 *   P(tocar un nivel L)         2·(1 − Φ(|ln(L/P)| / (σ·√t)))    (principio de reflexión)
 *   P(A antes que B)            ln(P/B) / ln(A/B)                (ruina del jugador, sin tendencia)
 *   Pivotes clásicos            P=(H+L+C)/3 · R1=2P−L · S1=2P−H · R2=P+(H−L) · S2=P−(H−L)
 *   ATR de Wilder (14)          TR = máx(H−L, |H−C₋₁|, |L−C₋₁|); ATR_t = (ATR_{t−1}·13 + TR_t)/14
 *   EMA (n)                     EMA_t = α·x_t + (1−α)·EMA_{t−1}, α = 2/(n+1), semilla = media simple
 *   RSI de Wilder (14)          RSI = 100 − 100/(1 + media_ganancias/media_pérdidas)
 */
import type { Candle, PriceApiResponse, Verdict } from '@/shared/types'

/* ------------------------------------------------------------------ */
/* Constantes                                                           */
/* ------------------------------------------------------------------ */

/** Un pip del EUR/USD. */
export const PIP = 0.0001
/** Días para estimar la volatilidad. */
export const VOL_WINDOW = 20
export const ATR_PERIOD = 14
export const RSI_PERIOD = 14
/** Sesiones de una semana de forex. */
export const WEEK_DAYS = 5
/** Probabilidad exacta dentro de ±1σ y ±2σ en una normal. */
export const PROB_1_SIGMA = 0.6827
export const PROB_2_SIGMA = 0.9545

/* ------------------------------------------------------------------ */
/* Estadística básica                                                   */
/* ------------------------------------------------------------------ */

/** Rendimientos logarítmicos ln(C_i / C_{i-1}). */
export function logReturns(closes: readonly number[]): number[] {
  const out: number[] = []
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1]
    const curr = closes[i]
    if (prev !== undefined && curr !== undefined && prev > 0 && curr > 0) out.push(Math.log(curr / prev))
  }
  return out
}

/** Desviación estándar muestral (divide entre n − 1). */
export function sampleStdDev(values: readonly number[]): number {
  const n = values.length
  if (n < 2) return 0
  const mean = values.reduce((a, b) => a + b, 0) / n
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1)
  return Math.sqrt(variance)
}

/** Volatilidad diaria σ con los últimos `window` rendimientos (null si no hay datos suficientes). */
export function dailyVolatility(closes: readonly number[], window = VOL_WINDOW): number | null {
  const returns = logReturns(closes)
  if (returns.length < window) return null
  return sampleStdDev(returns.slice(-window))
}

/**
 * Función de distribución acumulada de la normal estándar Φ(x).
 * Usa erf con la aproximación 7.1.26 de Abramowitz y Stegun (error absoluto < 1,5·10⁻⁷).
 */
export function normalCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * z)
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  const erf = 1 - poly * Math.exp(-z * z)
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf)
}

/* ------------------------------------------------------------------ */
/* Modelo de precio                                                     */
/* ------------------------------------------------------------------ */

export interface PriceRange {
  low: number
  high: number
}

/** Rango [P·e^(−zσ√t), P·e^(+zσ√t)]: el precio termina ahí con la probabilidad de ±z desviaciones. */
export function priceRange(price: number, sigma: number, days: number, z: number): PriceRange {
  const move = z * sigma * Math.sqrt(Math.max(0, days))
  return { low: price * Math.exp(-move), high: price * Math.exp(move) }
}

/**
 * Probabilidad de que el precio TOQUE `level` en algún momento de los próximos `days` días
 * (no solo al cierre). Principio de reflexión del movimiento browniano sin tendencia:
 * P = 2·(1 − Φ(d / (σ√t))), con d = |ln(level/price)|.
 */
export function touchProbability(price: number, level: number, sigma: number, days: number): number {
  const distance = Math.abs(Math.log(level / price))
  if (distance === 0) return 1
  if (sigma <= 0 || days <= 0) return 0
  return Math.min(1, 2 * (1 - normalCdf(distance / (sigma * Math.sqrt(days)))))
}

/**
 * Probabilidad de tocar `target` ANTES que `stop` (problema de la ruina del jugador para un
 * paseo aleatorio sin tendencia en escala logarítmica): ln(P/stop) / ln(target/stop).
 * Requiere que el precio esté entre ambos niveles.
 */
export function probabilityTargetFirst(price: number, target: number, stop: number): number | null {
  const between = (price - target) * (price - stop) < 0
  if (!between) return null
  return Math.log(price / stop) / Math.log(target / stop)
}

/** Distancia en pips (positiva si el nivel está por encima del precio). */
export function pips(from: number, to: number): number {
  return Math.round((to - from) / PIP)
}

/* ------------------------------------------------------------------ */
/* Indicadores técnicos                                                 */
/* ------------------------------------------------------------------ */

/**
 * Serie completa de la media móvil exponencial (semilla: media simple de los primeros
 * `period` valores). Devuelve null en las posiciones sin datos suficientes.
 */
export function emaSeries(values: readonly number[], period: number): (number | null)[] {
  const out: (number | null)[] = values.map(() => null)
  if (values.length < period || period < 1) return out
  const alpha = 2 / (period + 1)
  let value = values.slice(0, period).reduce((a, b) => a + b, 0) / period
  out[period - 1] = value
  for (let i = period; i < values.length; i++) {
    value = alpha * (values[i] ?? value) + (1 - alpha) * value
    out[i] = value
  }
  return out
}

/** Último valor de la media móvil exponencial de `period` periodos (semilla: media simple). */
export function ema(values: readonly number[], period: number): number | null {
  return emaSeries(values, period).at(-1) ?? null
}

/** RSI de Wilder. 100 si solo hubo subidas, 0 si solo bajadas, 50 si no hubo cambios. */
export function rsi(closes: readonly number[], period = RSI_PERIOD): number | null {
  if (closes.length < period + 1) return null
  const changes = closes.slice(1).map((c, i) => c - (closes[i] ?? c))

  let avgGain = 0
  let avgLoss = 0
  for (const ch of changes.slice(0, period)) {
    if (ch > 0) avgGain += ch
    else avgLoss -= ch
  }
  avgGain /= period
  avgLoss /= period

  for (const ch of changes.slice(period)) {
    avgGain = (avgGain * (period - 1) + Math.max(ch, 0)) / period
    avgLoss = (avgLoss * (period - 1) + Math.max(-ch, 0)) / period
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100
  return 100 - 100 / (1 + avgGain / avgLoss)
}

/** Rango verdadero de una vela respecto al cierre anterior. */
export function trueRange(candle: Candle, prevClose: number): number {
  return Math.max(
    candle.high - candle.low,
    Math.abs(candle.high - prevClose),
    Math.abs(candle.low - prevClose),
  )
}

/** ATR de Wilder (null si no hay velas suficientes). */
export function atr(candles: readonly Candle[], period = ATR_PERIOD): number | null {
  if (candles.length < period + 1) return null
  const ranges: number[] = []
  for (let i = 1; i < candles.length; i++) {
    const candle = candles[i]
    const prev = candles[i - 1]
    if (candle && prev) ranges.push(trueRange(candle, prev.close))
  }
  let value = ranges.slice(0, period).reduce((a, b) => a + b, 0) / period
  for (const tr of ranges.slice(period)) value = (value * (period - 1) + tr) / period
  return value
}

export type PivotName = 'R2' | 'R1' | 'P' | 'S1' | 'S2'

/** Pivotes clásicos (floor pivots) a partir de la vela del día anterior. */
export function classicPivots(prev: Pick<Candle, 'high' | 'low' | 'close'>): Record<PivotName, number> {
  const p = (prev.high + prev.low + prev.close) / 3
  const range = prev.high - prev.low
  return { R2: p + range, R1: 2 * p - prev.low, P: p, S1: 2 * p - prev.high, S2: p - range }
}

/* ------------------------------------------------------------------ */
/* Horizonte temporal                                                   */
/* ------------------------------------------------------------------ */

export interface Horizon {
  /** Fracción de sesión (en días de trading) hasta el final del día. */
  days: number
  label: string
}

/**
 * Tiempo que queda de la sesión de hoy, en días. Las velas diarias de la fuente cierran a las
 * 00:00 UTC. Sábado y domingo el mercado está cerrado: se usa la próxima sesión completa.
 */
export function sessionHorizon(now: Date): Horizon {
  const weekday = now.getUTCDay()
  if (weekday === 6 || weekday === 0) return { days: 1, label: 'Próxima sesión' }
  const msIntoDay = now.getTime() - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  // Mínimo 15 minutos para que el cálculo no se anule justo antes del cierre.
  const days = Math.max(1 / 96, 1 - msIntoDay / 86_400_000)
  return { days, label: 'Resto del día' }
}

/**
 * Intervalo de tiempo al que se refiere el horizonte de `sessionHorizon`:
 * entre semana, desde ahora hasta las 00:00 UTC; en fin de semana, el lunes completo.
 */
export function sessionWindow(now: Date): { start: Date; end: Date } {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const day = 86_400_000
  const weekday = now.getUTCDay()
  if (weekday === 6 || weekday === 0) {
    const monday = midnight + (weekday === 6 ? 2 : 1) * day
    return { start: new Date(monday), end: new Date(monday + day) }
  }
  return { start: now, end: new Date(midnight + day) }
}

/* ------------------------------------------------------------------ */
/* Señal técnica propia                                                 */
/* ------------------------------------------------------------------ */

export type TechnicalTrend = 'ALCISTA' | 'BAJISTA' | 'NEUTRAL'

export interface TechnicalSignal {
  ema20: number
  ema50: number
  rsi: number
  trend: TechnicalTrend
  reasons: string[]
}

/** Tendencia por EMA 20/50 y precio, con el RSI como aviso de sobrecompra/sobreventa. */
export function technicalSignal(closes: readonly number[], price: number): TechnicalSignal | null {
  const series = [...closes, price]
  const e20 = ema(series, 20)
  const e50 = ema(series, 50)
  const r = rsi(series)
  if (e20 === null || e50 === null || r === null) return null

  let trend: TechnicalTrend = 'NEUTRAL'
  if (e20 > e50 && price > e20) trend = 'ALCISTA'
  else if (e20 < e50 && price < e20) trend = 'BAJISTA'

  const reasons = [
    e20 > e50 ? 'La EMA 20 está por encima de la EMA 50 (tendencia de fondo alcista).' : 'La EMA 20 está por debajo de la EMA 50 (tendencia de fondo bajista).',
    price > e20 ? 'El precio está por encima de la EMA 20.' : 'El precio está por debajo de la EMA 20.',
    r >= 70
      ? `RSI ${r.toFixed(0)}: sobrecompra, posible pausa o corrección.`
      : r <= 30
        ? `RSI ${r.toFixed(0)}: sobreventa, posible rebote.`
        : `RSI ${r.toFixed(0)}: sin extremos.`,
  ]
  return { ema20: e20, ema50: e50, rsi: r, trend, reasons }
}

/* ------------------------------------------------------------------ */
/* Pronóstico completo                                                  */
/* ------------------------------------------------------------------ */

export type LevelRole = 'OBJETIVO_1' | 'OBJETIVO_2' | 'INVALIDACION' | 'TECHO' | 'PISO'

export interface ForecastLevel {
  name: string
  price: number
  /** Distancia en pips desde el precio actual. */
  distancePips: number
  /** Probabilidad de tocarlo en el horizonte de hoy. */
  touchProbability: number
  role: LevelRole | null
}

export interface HorizonRanges {
  horizon: Horizon
  range68: PriceRange
  range95: PriceRange
}

export interface ForecastPlan {
  verdict: Verdict
  targets: ForecastLevel[]
  invalidation: ForecastLevel | null
  /** Probabilidad de tocar el primer objetivo antes que la invalidación. */
  targetFirstProbability: number | null
  summary: string
}

export interface ForecastResult {
  price: number
  /** Volatilidad diaria (fracción, p. ej. 0.0042 = 0,42 %). */
  sigma: number
  /** Volatilidad diaria expresada en pips al precio actual. */
  sigmaPips: number
  /** Volatilidad anualizada (σ·√252). */
  annualVolatility: number
  today: HorizonRanges
  week: HorizonRanges
  atrPips: number | null
  /** Recorrido de hoy (máximo − mínimo) en pips. */
  todayRangePips: number | null
  /** Fracción del ATR que ya recorrió el precio hoy. */
  atrUsed: number | null
  /** Niveles ordenados de mayor a menor precio. */
  levels: ForecastLevel[]
  /** "pivotes" con velas completas; "sigma" (±1σ, ±2σ) si solo hay un precio diario. */
  levelKind: 'pivotes' | 'sigma'
  plan: ForecastPlan
  technical: TechnicalSignal | null
  /** ¿Coinciden la lectura de noticias y la técnica propia? */
  agreement: 'COINCIDEN' | 'DIFIEREN' | 'SIN_SEÑAL'
  warnings: string[]
}

const ROLE_LABEL: Record<LevelRole, string> = {
  OBJETIVO_1: 'objetivo 1',
  OBJETIVO_2: 'objetivo 2',
  INVALIDACION: 'invalidación',
  TECHO: 'techo',
  PISO: 'piso',
}

function formatPrice(p: number): string {
  return p.toFixed(4)
}

function percent(p: number): string {
  return `${Math.round(p * 100)} %`
}

/** Asigna objetivos e invalidación según el veredicto de noticias. */
function buildPlan(levels: ForecastLevel[], price: number, verdict: Verdict): ForecastPlan {
  const above = levels.filter((l) => l.price > price).sort((a, b) => a.price - b.price)
  const below = levels.filter((l) => l.price < price).sort((a, b) => b.price - a.price)

  const mark = (level: ForecastLevel | undefined, role: LevelRole) => {
    if (level) level.role = role
    return level ?? null
  }

  let targets: ForecastLevel[] = []
  let invalidation: ForecastLevel | null = null
  let summary: string

  if (verdict === 'ALCISTA' || verdict === 'BAJISTA') {
    const [ahead, behind] = verdict === 'ALCISTA' ? [above, below] : [below, above]
    targets = [mark(ahead[0], 'OBJETIVO_1'), mark(ahead[1], 'OBJETIVO_2')].filter(
      (l): l is ForecastLevel => l !== null,
    )
    invalidation = mark(behind[0], 'INVALIDACION')
    const first = targets[0]
    summary = first
      ? `Lectura ${verdict.toLowerCase()}: primer objetivo ${first.name} en ${formatPrice(first.price)} (${first.distancePips > 0 ? '+' : ''}${first.distancePips} pips, ${percent(first.touchProbability)} de tocarlo hoy).` +
        (invalidation ? ` La lectura se invalida si el precio llega a ${invalidation.name} (${formatPrice(invalidation.price)}).` : '')
      : `Lectura ${verdict.toLowerCase()}, pero no hay niveles calculados en esa dirección.`
  } else if (verdict === 'RANGO') {
    const floor = mark(below[0], 'PISO')
    const ceiling = mark(above[0], 'TECHO')
    targets = [ceiling, floor].filter((l): l is ForecastLevel => l !== null)
    summary =
      floor && ceiling
        ? `Lectura de rango: el precio tiende a moverse entre ${floor.name} (${formatPrice(floor.price)}) y ${ceiling.name} (${formatPrice(ceiling.price)}).`
        : 'Lectura de rango.'
  } else {
    summary = 'Sin lectura por noticias: solo se muestran los rangos por volatilidad.'
  }

  const first = targets[0]
  const targetFirstProbability =
    first && invalidation ? probabilityTargetFirst(price, first.price, invalidation.price) : null

  return { verdict, targets, invalidation, targetFirstProbability, summary }
}

export interface ForecastInput {
  prices: PriceApiResponse
  verdict: Verdict
  now?: Date
}

/** Calcula rangos, niveles, objetivos y técnica propia. Devuelve null si faltan datos. */
export function buildForecast({ prices, verdict, now = new Date() }: ForecastInput): ForecastResult | null {
  const price = prices.lastPrice
  const closes = prices.candles.map((c) => c.close)
  const sigma = dailyVolatility(closes)
  if (sigma === null || !Number.isFinite(price) || price <= 0) return null

  const warnings: string[] = []
  const horizon = sessionHorizon(now)
  const week: Horizon = { days: WEEK_DAYS, label: 'Próximas 5 sesiones' }

  const ranges = (h: Horizon): HorizonRanges => ({
    horizon: h,
    range68: priceRange(price, sigma, h.days, 1),
    range95: priceRange(price, sigma, h.days, 2),
  })

  const makeLevel = (name: string, levelPrice: number): ForecastLevel => ({
    name,
    price: levelPrice,
    distancePips: pips(price, levelPrice),
    touchProbability: touchProbability(price, levelPrice, sigma, horizon.days),
    role: null,
  })

  // Niveles: pivotes si hay máximo/mínimo reales; si no, bandas de ±1σ y ±2σ.
  const lastClosed = prices.candles.at(-1)
  let levels: ForecastLevel[]
  let levelKind: ForecastResult['levelKind']
  if (prices.hasRange && lastClosed) {
    const pv = classicPivots(lastClosed)
    levels = (Object.keys(pv) as PivotName[]).map((name) => makeLevel(name, pv[name]))
    levelKind = 'pivotes'
  } else {
    const r1 = priceRange(price, sigma, horizon.days, 1)
    const r2 = priceRange(price, sigma, horizon.days, 2)
    levels = [
      makeLevel('+2σ', r2.high),
      makeLevel('+1σ', r1.high),
      makeLevel('−1σ', r1.low),
      makeLevel('−2σ', r2.low),
    ]
    levelKind = 'sigma'
    warnings.push('La fuente actual (BCE) solo da un precio diario: no hay pivotes ni ATR, se usan bandas de volatilidad.')
  }
  levels.sort((a, b) => b.price - a.price)

  // ATR y recorrido de hoy (solo con velas completas).
  const atrValue = prices.hasRange ? atr(prices.candles) : null
  const atrPips = atrValue === null ? null : Math.round(atrValue / PIP)
  const todayRangePips =
    prices.hasRange && prices.current ? Math.round((prices.current.high - prices.current.low) / PIP) : null
  const atrUsed = atrPips && todayRangePips !== null ? todayRangePips / atrPips : null
  if (atrUsed !== null && atrUsed >= 1) {
    warnings.push(
      `Hoy el precio ya recorrió ${todayRangePips ?? 0} pips, más que su ATR (${atrPips ?? 0}): el movimiento del día puede estar agotado.`,
    )
  }

  const plan = buildPlan(levels, price, verdict)
  const today = ranges(horizon)
  const farTarget = plan.targets.find((t) => t.price > today.range95.high || t.price < today.range95.low)
  if (farTarget) {
    warnings.push(`${farTarget.name} está fuera del rango del 95 % para hoy: es poco probable alcanzarlo en esta sesión.`)
  }

  const technical = technicalSignal(closes, price)
  let agreement: ForecastResult['agreement'] = 'SIN_SEÑAL'
  if (technical && technical.trend !== 'NEUTRAL' && (verdict === 'ALCISTA' || verdict === 'BAJISTA')) {
    agreement = technical.trend === verdict ? 'COINCIDEN' : 'DIFIEREN'
  }

  return {
    price,
    sigma,
    sigmaPips: Math.round((price * sigma) / PIP),
    annualVolatility: sigma * Math.sqrt(252),
    today,
    week: ranges(week),
    atrPips,
    todayRangePips,
    atrUsed,
    levels,
    levelKind,
    plan,
    technical,
    agreement,
    warnings,
  }
}

/** Etiqueta en español de un rol de nivel. */
export function roleLabel(role: LevelRole): string {
  return ROLE_LABEL[role]
}
