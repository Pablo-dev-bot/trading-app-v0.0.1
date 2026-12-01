/**
 * Cotización resumida del EUR/USD para el encabezado: precio, variación del día y rango.
 * Función pura a partir de la respuesta de /api/prices.
 */
import type { PriceApiResponse } from '@/shared/types'
import { PIP } from '@/features/forecast/lib/forecast'

export type QuoteDirection = 'up' | 'down' | 'flat'

export interface DailyQuote {
  price: number
  /** Cierre de la sesión anterior (referencia de la variación). */
  previousClose: number
  change: number
  changePercent: number
  changePips: number
  direction: QuoteDirection
  /** Apertura, máximo y mínimo de la sesión (null si la fuente no los da). */
  open: number | null
  high: number | null
  low: number | null
  /** Fecha UTC (YYYY-MM-DD) de la sesión que se muestra. */
  sessionDate: string
  /** true si hay una sesión en curso (entre semana con Yahoo). */
  live: boolean
}

/**
 * - Con vela del día en curso (Yahoo, entre semana): variación respecto al último cierre.
 * - Sin ella (fin de semana, o respaldo del BCE): la última sesión cerrada frente a la anterior.
 */
export function dailyQuote(prices: PriceApiResponse): DailyQuote | null {
  const { candles, current, lastPrice, hasRange } = prices
  const session = current ?? candles.at(-1)
  const previous = current ? candles.at(-1) : candles.at(-2)
  if (!session || !previous || !Number.isFinite(lastPrice)) return null

  const price = current ? lastPrice : session.close
  const change = price - previous.close
  const changePips = Math.round(change / PIP)

  return {
    price,
    previousClose: previous.close,
    change,
    changePercent: (change / previous.close) * 100,
    changePips,
    direction: changePips > 0 ? 'up' : changePips < 0 ? 'down' : 'flat',
    open: hasRange ? session.open : null,
    high: hasRange ? Math.max(session.high, price) : null,
    low: hasRange ? Math.min(session.low, price) : null,
    sessionDate: session.date,
    live: current !== null,
  }
}
