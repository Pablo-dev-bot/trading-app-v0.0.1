/**
 * Preparación de datos para el "Gráfico con zonas" (funciones puras).
 * Convierte las velas de /api/prices y el pronóstico en lo que dibuja Lightweight Charts.
 */
import type { PriceApiResponse } from '@/shared/types'
import { emaSeries, type ForecastResult, type LevelRole } from '@/features/forecast/lib/forecast'
import { londonNewYorkOverlaps } from '@/features/sessions/lib/sessions'

export type Timeframe = '1H' | '1D'

/** Vela con tiempo en segundos UNIX (UTC), el formato de Lightweight Charts. */
export interface ChartCandle {
  time: number
  open: number
  high: number
  low: number
  close: number
}

export interface ChartPoint {
  time: number
  value: number
}

/** Velas a mostrar por temporalidad (para que el gráfico no quede saturado). */
export const VISIBLE_BARS: Record<Timeframe, number> = { '1H': 240, '1D': 180 }

const HOUR_S = 3600

/**
 * Velas de 1 hora listas para dibujar. Yahoo añade al final un "tick" en vivo que no empieza
 * en hora exacta: se fusiona con la vela de su hora para no dibujar una vela suelta.
 */
export function hourlyCandles(prices: PriceApiResponse): ChartCandle[] {
  const byHour = new Map<number, ChartCandle>()
  for (const bar of prices.hourly) {
    const seconds = Math.floor(Date.parse(bar.time) / 1000)
    const hour = seconds - (seconds % HOUR_S)
    const existing = byHour.get(hour)
    if (existing) {
      existing.high = Math.max(existing.high, bar.high)
      existing.low = Math.min(existing.low, bar.low)
      existing.close = bar.close
    } else {
      byHour.set(hour, { time: hour, open: bar.open, high: bar.high, low: bar.low, close: bar.close })
    }
  }
  return [...byHour.values()].sort((a, b) => a.time - b.time)
}

/** Velas diarias (cerradas + la del día en curso). */
export function dailyCandles(prices: PriceApiResponse): ChartCandle[] {
  const all = prices.current ? [...prices.candles, prices.current] : prices.candles
  return all.map((c) => ({
    time: Date.parse(`${c.date}T00:00:00Z`) / 1000,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }))
}

/** Velas de la temporalidad elegida (todas, para calcular bien las EMA). */
export function candlesFor(prices: PriceApiResponse, timeframe: Timeframe): ChartCandle[] {
  return timeframe === '1H' ? hourlyCandles(prices) : dailyCandles(prices)
}

/** Serie EMA alineada con las velas (omite los puntos sin datos suficientes). */
export function emaPoints(candles: readonly ChartCandle[], period: number): ChartPoint[] {
  const values = emaSeries(
    candles.map((c) => c.close),
    period,
  )
  const points: ChartPoint[] = []
  candles.forEach((c, i) => {
    const v = values[i]
    if (v !== null && v !== undefined) points.push({ time: c.time, value: v })
  })
  return points
}

/**
 * Horas (velas de 1 h) que caen dentro del solapamiento Londres–Nueva York, para sombrearlas.
 * Devuelve una barra de valor 1 por cada hora de solapamiento.
 */
export function overlapBars(candles: readonly ChartCandle[]): ChartPoint[] {
  const first = candles[0]
  const last = candles.at(-1)
  if (!first || !last) return []
  const overlaps = londonNewYorkOverlaps(new Date(first.time * 1000), new Date((last.time + HOUR_S) * 1000))
  return candles
    .filter((c) => {
      const t = c.time * 1000
      return overlaps.some((o) => t >= o.start.getTime() && t < o.end.getTime())
    })
    .map((c) => ({ time: c.time, value: 1 }))
}

/* ------------------------------------------------------------------ */
/* Líneas de precio                                                     */
/* ------------------------------------------------------------------ */

export type ZoneLineKind = 'target' | 'invalidation' | 'level' | 'range'

export interface ZoneLine {
  /** Identificador estable (para saber si una línea cambió). */
  id: string
  price: number
  /** Texto en el eje de precios. */
  title: string
  kind: ZoneLineKind
}

const ROLE_TITLE: Record<LevelRole, string> = {
  OBJETIVO_1: 'Objetivo 1',
  OBJETIVO_2: 'Objetivo 2',
  INVALIDACION: 'Invalidación',
  TECHO: 'Techo',
  PISO: 'Piso',
}

function kindFor(role: LevelRole | null): ZoneLineKind {
  if (role === 'INVALIDACION') return 'invalidation'
  if (role === null) return 'level'
  return 'target' // objetivos, techo y piso
}

/**
 * Líneas a dibujar a partir del pronóstico: cada nivel (con su rol si lo tiene)
 * y los límites del rango del 68 % para el resto del día.
 */
export function zoneLines(forecast: ForecastResult): ZoneLine[] {
  const lines: ZoneLine[] = forecast.levels.map((level) => ({
    id: `level-${level.name}`,
    price: level.price,
    title: level.role ? `${ROLE_TITLE[level.role]} · ${level.name}` : level.name,
    kind: kindFor(level.role),
  }))
  const { range68 } = forecast.today
  lines.push(
    { id: 'range-high', price: range68.high, title: '68 % ↑', kind: 'range' },
    { id: 'range-low', price: range68.low, title: '68 % ↓', kind: 'range' },
  )
  return lines
}