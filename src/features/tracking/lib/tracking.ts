/**
 * Medición de aciertos de FX Pulse (funciones puras).
 *
 * 1. createPrediction: guarda una "foto" de la predicción (una por sesión).
 * 2. evaluatePrediction: cuando termina la sesión, la compara con las velas de 1 hora
 *    POSTERIORES a la foto (la vela en la que se hizo la foto se descarta para no contar
 *    movimientos anteriores a la predicción).
 * 3. computeStats: aciertos de dirección, cobertura de los rangos y calibración de las
 *    probabilidades (lo que se predijo con un 30 % debería ocurrir ~30 % de las veces).
 */
import type { HourlyBar, Verdict, VerdictResult } from '@/shared/types'
import {
  PROB_1_SIGMA,
  PROB_2_SIGMA,
  sessionWindow,
  type ForecastResult,
  type PriceRange,
  type TechnicalTrend,
} from '@/features/forecast/lib/forecast'

/** Versión del formato guardado (si cambia, se ignoran los registros antiguos). */
export const TRACKING_VERSION = 1
/** Máximo de predicciones guardadas. */
export const MAX_RECORDS = 180
/** Las velas de 1 hora cubren ~1 mes: pasado ese plazo, una predicción ya no se puede evaluar. */
export const EVALUATION_LIMIT_DAYS = 28
/** Por debajo de este número de evaluaciones los porcentajes son poco fiables. */
export const MIN_RELIABLE_SAMPLE = 20

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export interface TrackedLevel {
  name: string
  price: number
  /** Probabilidad predicha de tocarlo en la ventana. */
  probability: number
}

export type RaceResult = 'OBJETIVO' | 'INVALIDACION' | 'NINGUNO' | 'AMBOS'

export interface PredictionOutcome {
  evaluatedAt: string
  /** Cierre al final de la ventana. */
  close: number
  high: number
  low: number
  /** null si no había veredicto (SIN_DATOS). */
  directionHit: boolean | null
  inRange68: boolean
  inRange95: boolean
  /** Nivel → si se tocó. */
  touched: Record<string, boolean>
  /** Qué se tocó primero, el objetivo 1 o la invalidación (null si no había ambos). */
  race: RaceResult | null
}

export interface Prediction {
  version: typeof TRACKING_VERSION
  /** Fecha UTC de la sesión evaluada (YYYY-MM-DD). Una predicción por sesión. */
  id: string
  createdAt: string
  windowStart: string
  windowEnd: string
  price: number
  verdict: Verdict
  confidence: number
  technicalTrend: TechnicalTrend | null
  agreement: ForecastResult['agreement']
  range68: PriceRange
  range95: PriceRange
  levels: TrackedLevel[]
  target: TrackedLevel | null
  invalidation: TrackedLevel | null
  targetFirstProbability: number | null
  /** Resultado (null mientras está pendiente). */
  outcome: PredictionOutcome | null
  /** true si ya no se puede evaluar (faltan datos de esa fecha). */
  expired: boolean
}

/* ------------------------------------------------------------------ */
/* 1. Foto de la predicción                                             */
/* ------------------------------------------------------------------ */

/** Identificador de la sesión a la que se refiere una predicción hecha en `now`. */
export function sessionId(now: Date): string {
  return sessionWindow(now).start.toISOString().slice(0, 10)
}

export function createPrediction(forecast: ForecastResult, verdict: VerdictResult, now: Date): Prediction {
  const { start, end } = sessionWindow(now)
  const toTracked = (l: { name: string; price: number; touchProbability: number }): TrackedLevel => ({
    name: l.name,
    price: l.price,
    probability: l.touchProbability,
  })
  const target = forecast.plan.targets[0]

  return {
    version: TRACKING_VERSION,
    id: sessionId(now),
    createdAt: now.toISOString(),
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
    price: forecast.price,
    verdict: verdict.verdict,
    confidence: verdict.confidence,
    technicalTrend: forecast.technical?.trend ?? null,
    agreement: forecast.agreement,
    range68: forecast.today.range68,
    range95: forecast.today.range95,
    levels: forecast.levels.map(toTracked),
    // En una lectura de RANGO, "targets" son techo y piso: no hay carrera objetivo/invalidación.
    target: forecast.plan.invalidation && target ? toTracked(target) : null,
    invalidation: forecast.plan.invalidation ? toTracked(forecast.plan.invalidation) : null,
    targetFirstProbability: forecast.plan.targetFirstProbability,
    outcome: null,
    expired: false,
  }
}

/* ------------------------------------------------------------------ */
/* 2. Evaluación                                                        */
/* ------------------------------------------------------------------ */

/** ¿La vela alcanza el nivel? (por arriba si el nivel está sobre el precio de partida). */
function barTouches(bar: HourlyBar, level: number, from: number): boolean {
  return level >= from ? bar.high >= level : bar.low <= level
}

/**
 * Evalúa una predicción con velas de 1 hora.
 * Devuelve la predicción actualizada (con outcome o expired) o la misma si aún está pendiente.
 */
export function evaluatePrediction(pred: Prediction, bars: readonly HourlyBar[], now: Date): Prediction {
  if (pred.outcome || pred.expired) return pred

  const start = Date.parse(pred.windowStart)
  const end = Date.parse(pred.windowEnd)
  if (now.getTime() < end) return pred // la sesión no ha terminado

  // Solo velas que empiezan después de la foto (se descarta la vela en curso al hacerla).
  const windowBars = bars.filter((b) => {
    const t = Date.parse(b.time)
    return t >= start && t < end
  })
  const dataAfterWindow = bars.some((b) => Date.parse(b.time) >= end)
  const tooOld = now.getTime() - end > EVALUATION_LIMIT_DAYS * DAY_MS

  if (windowBars.length === 0) {
    // Sin velas en la ventana: o los datos aún no llegan, o ya no están disponibles.
    const firstBar = bars[0]
    const dataStartsAfter = firstBar !== undefined && Date.parse(firstBar.time) > start + HOUR_MS
    return tooOld || (dataStartsAfter && dataAfterWindow) ? { ...pred, expired: true } : pred
  }
  // Esperamos a tener datos posteriores a la ventana (la sesión ya cerró del todo),
  // salvo que haya pasado mucho tiempo (p. ej. viernes → fin de semana sin velas).
  if (!dataAfterWindow && now.getTime() - end < 3 * DAY_MS) return pred

  const high = Math.max(...windowBars.map((b) => b.high))
  const low = Math.min(...windowBars.map((b) => b.low))
  const close = windowBars.at(-1)?.close ?? pred.price

  const touched: Record<string, boolean> = {}
  for (const level of pred.levels) {
    touched[level.name] = level.price >= pred.price ? high >= level.price : low <= level.price
  }

  let directionHit: boolean | null = null
  if (pred.verdict === 'ALCISTA') directionHit = close > pred.price
  else if (pred.verdict === 'BAJISTA') directionHit = close < pred.price
  else if (pred.verdict === 'RANGO') directionHit = close >= pred.range68.low && close <= pred.range68.high

  let race: RaceResult | null = null
  if (pred.target && pred.invalidation) {
    race = 'NINGUNO'
    for (const bar of windowBars) {
      const hitTarget = barTouches(bar, pred.target.price, pred.price)
      const hitStop = barTouches(bar, pred.invalidation.price, pred.price)
      if (hitTarget && hitStop) {
        race = 'AMBOS' // los dos en la misma hora: no se sabe cuál fue primero
        break
      }
      if (hitTarget) {
        race = 'OBJETIVO'
        break
      }
      if (hitStop) {
        race = 'INVALIDACION'
        break
      }
    }
  }

  return {
    ...pred,
    outcome: {
      evaluatedAt: now.toISOString(),
      close,
      high,
      low,
      directionHit,
      inRange68: close >= pred.range68.low && close <= pred.range68.high,
      inRange95: close >= pred.range95.low && close <= pred.range95.high,
      touched,
      race,
    },
  }
}

/* ------------------------------------------------------------------ */
/* 3. Estadísticas                                                      */
/* ------------------------------------------------------------------ */

export interface Ratio {
  hits: number
  total: number
}

export interface CalibrationBucket {
  label: string
  /** Probabilidad media predicha en el grupo. */
  predicted: number
  /** Frecuencia observada. */
  observed: number
  count: number
}

export interface TrackingStats {
  total: number
  evaluated: number
  pending: number
  expired: number
  /** Acierto de dirección (ALCISTA/BAJISTA: cierre a favor; RANGO: cierre dentro del rango 68 %). */
  direction: Ratio
  byVerdict: Record<'ALCISTA' | 'BAJISTA' | 'RANGO', Ratio>
  byAgreement: Record<ForecastResult['agreement'], Ratio>
  range68: Ratio
  range95: Ratio
  race: { target: number; invalidation: number; none: number; both: number; avgPredicted: number | null }
  calibration: CalibrationBucket[]
  /** Error cuadrático medio de las probabilidades de tocar (0 = perfecto, 0,25 = moneda al aire). */
  brier: number | null
}

const ratio = (): Ratio => ({ hits: 0, total: 0 })
const add = (r: Ratio, hit: boolean) => {
  r.total += 1
  if (hit) r.hits += 1
}

const BUCKETS = [
  { label: '0–20 %', min: 0, max: 0.2 },
  { label: '20–40 %', min: 0.2, max: 0.4 },
  { label: '40–60 %', min: 0.4, max: 0.6 },
  { label: '60–80 %', min: 0.6, max: 0.8 },
  { label: '80–100 %', min: 0.8, max: 1.0001 },
] as const

export function computeStats(predictions: readonly Prediction[]): TrackingStats {
  const stats: TrackingStats = {
    total: predictions.length,
    evaluated: 0,
    pending: 0,
    expired: 0,
    direction: ratio(),
    byVerdict: { ALCISTA: ratio(), BAJISTA: ratio(), RANGO: ratio() },
    byAgreement: { COINCIDEN: ratio(), DIFIEREN: ratio(), SIN_SEÑAL: ratio() },
    range68: ratio(),
    range95: ratio(),
    race: { target: 0, invalidation: 0, none: 0, both: 0, avgPredicted: null },
    calibration: [],
    brier: null,
  }

  const bucketData = BUCKETS.map(() => ({ sumP: 0, hits: 0, count: 0 }))
  let brierSum = 0
  let brierCount = 0
  let racePredSum = 0
  let racePredCount = 0

  for (const p of predictions) {
    if (p.expired) {
      stats.expired += 1
      continue
    }
    const o = p.outcome
    if (!o) {
      stats.pending += 1
      continue
    }
    stats.evaluated += 1

    if (o.directionHit !== null && p.verdict !== 'SIN_DATOS') {
      add(stats.direction, o.directionHit)
      add(stats.byVerdict[p.verdict], o.directionHit)
      add(stats.byAgreement[p.agreement], o.directionHit)
    }
    add(stats.range68, o.inRange68)
    add(stats.range95, o.inRange95)

    if (o.race) {
      if (o.race === 'OBJETIVO') stats.race.target += 1
      else if (o.race === 'INVALIDACION') stats.race.invalidation += 1
      else if (o.race === 'AMBOS') stats.race.both += 1
      else stats.race.none += 1
      if (p.targetFirstProbability !== null) {
        racePredSum += p.targetFirstProbability
        racePredCount += 1
      }
    }

    for (const level of p.levels) {
      const hit = o.touched[level.name]
      if (hit === undefined) continue
      const outcome = hit ? 1 : 0
      brierSum += (level.probability - outcome) ** 2
      brierCount += 1
      const idx = BUCKETS.findIndex((b) => level.probability >= b.min && level.probability < b.max)
      const bucket = bucketData[idx]
      if (bucket) {
        bucket.sumP += level.probability
        bucket.hits += outcome
        bucket.count += 1
      }
    }
  }

  stats.calibration = BUCKETS.map((b, i) => {
    const d = bucketData[i] ?? { sumP: 0, hits: 0, count: 0 }
    return {
      label: b.label,
      predicted: d.count ? d.sumP / d.count : 0,
      observed: d.count ? d.hits / d.count : 0,
      count: d.count,
    }
  }).filter((b) => b.count > 0)
  stats.brier = brierCount ? brierSum / brierCount : null
  stats.race.avgPredicted = racePredCount ? racePredSum / racePredCount : null

  return stats
}

/** Cobertura esperada de los rangos, para comparar con la observada. */
export const EXPECTED_RANGE68 = PROB_1_SIGMA
export const EXPECTED_RANGE95 = PROB_2_SIGMA

/* ------------------------------------------------------------------ */
/* Mantenimiento de la lista                                            */
/* ------------------------------------------------------------------ */

/**
 * Añade la predicción de la sesión actual si aún no existe y evalúa las pendientes.
 * Devuelve la misma referencia si nada cambió (para no escribir ni re-renderizar en vano).
 */
export function updateRecords(
  records: readonly Prediction[],
  current: Prediction | null,
  bars: readonly HourlyBar[],
  now: Date,
): readonly Prediction[] {
  let changed = false
  let next = records.map((r) => {
    const evaluated = evaluatePrediction(r, bars, now)
    if (evaluated !== r) changed = true
    return evaluated
  })

  if (current && !next.some((r) => r.id === current.id)) {
    next = [...next, current]
    changed = true
  }
  if (next.length > MAX_RECORDS) {
    next = next.slice(-MAX_RECORDS)
    changed = true
  }
  return changed ? next.sort((a, b) => a.id.localeCompare(b.id)) : records
}

/** Valida (de forma básica) un registro leído del almacenamiento. */
export function isPrediction(value: unknown): value is Prediction {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    v.version === TRACKING_VERSION &&
    typeof v.id === 'string' &&
    typeof v.price === 'number' &&
    typeof v.windowStart === 'string' &&
    typeof v.windowEnd === 'string' &&
    Array.isArray(v.levels)
  )
}
