/**
 * Parsers de las fuentes de precios (funciones puras, probadas en parsers.test.ts).
 * Las respuestas externas llegan como `unknown` y se validan campo a campo.
 */
import type { Candle, HourlyBar, PriceApiResponse } from '../../src/shared/types/index.js'

/** Velas diarias ya interpretadas (sin metadatos de la fuente). */
export type ParsedPrices = Pick<PriceApiResponse, 'candles' | 'current' | 'lastPrice' | 'lastPriceAt'>

/* ------------------------------------------------------------------ */
/* Utilidades de validación (la respuesta externa es `unknown`)        */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Primer elemento de un array desconocido, si es un objeto. */
function firstRecord(value: unknown): Record<string, unknown> | null {
  return Array.isArray(value) && isRecord(value[0]) ? value[0] : null
}

function numberArray(value: unknown): (number | null)[] {
  return Array.isArray(value)
    ? value.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))
    : []
}

/** Fecha UTC YYYY-MM-DD. */
export function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Separa la vela del día en curso (si su fecha es la de hoy) de las velas ya cerradas. */
function splitCurrent(candles: Candle[], now: Date): { candles: Candle[]; current: Candle | null } {
  const last = candles.at(-1)
  if (last && last.date === utcDate(now)) {
    return { candles: candles.slice(0, -1), current: last }
  }
  return { candles, current: null }
}

/* ------------------------------------------------------------------ */
/* Parsers (puros y exportados para las pruebas)                       */
/* ------------------------------------------------------------------ */

/** Convierte la respuesta JSON de Yahoo en velas diarias. */
export function parseYahooChart(json: unknown, now: Date = new Date()): ParsedPrices {
  const chart = isRecord(json) ? json.chart : null
  const result = isRecord(chart) ? firstRecord(chart.result) : null
  if (!result) throw new Error('Yahoo: respuesta sin datos')

  const timestamps = numberArray(result.timestamp)
  const indicators = isRecord(result.indicators) ? result.indicators : null
  const quote = indicators ? firstRecord(indicators.quote) : null
  if (!quote) throw new Error('Yahoo: respuesta sin cotizaciones')

  const open = numberArray(quote.open)
  const high = numberArray(quote.high)
  const low = numberArray(quote.low)
  const close = numberArray(quote.close)

  // Las velas se indexan por fecha; si Yahoo repite una fecha, gana la última.
  const byDate = new Map<string, Candle>()
  timestamps.forEach((ts, i) => {
    const o = open[i]
    const h = high[i]
    const l = low[i]
    const c = close[i]
    if (ts == null || o == null || h == null || l == null || c == null) return
    const date = utcDate(new Date(ts * 1000))
    // Corrige velas incoherentes (máximo menor que apertura/cierre, etc.).
    byDate.set(date, { date, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c })
  })
  const all = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  if (all.length === 0) throw new Error('Yahoo: sin velas válidas')

  const meta = isRecord(result.meta) ? result.meta : {}
  const lastCandle = all.at(-1)
  const lastPrice =
    typeof meta.regularMarketPrice === 'number' ? meta.regularMarketPrice : (lastCandle?.close ?? NaN)
  const lastPriceAt =
    typeof meta.regularMarketTime === 'number'
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : now.toISOString()

  return { ...splitCurrent(all, now), lastPrice, lastPriceAt }
}

/**
 * Convierte la respuesta JSON de Yahoo (interval=1h) en velas de 1 hora.
 * Descarta las que traen valores nulos. Yahoo añade al final un "tick" en vivo que no empieza
 * en hora exacta: se conserva, porque refleja el último precio de la vela en curso.
 */
export function parseYahooHourly(json: unknown): HourlyBar[] {
  const chart = isRecord(json) ? json.chart : null
  const result = isRecord(chart) ? firstRecord(chart.result) : null
  const indicators = result && isRecord(result.indicators) ? result.indicators : null
  const quote = indicators ? firstRecord(indicators.quote) : null
  if (!result || !quote) throw new Error('Yahoo (1 h): respuesta sin datos')

  const timestamps = numberArray(result.timestamp)
  const open = numberArray(quote.open)
  const high = numberArray(quote.high)
  const low = numberArray(quote.low)
  const close = numberArray(quote.close)

  const bars: HourlyBar[] = []
  timestamps.forEach((ts, i) => {
    const h = high[i]
    const l = low[i]
    const c = close[i]
    if (ts == null || h == null || l == null || c == null) return
    const o = open[i] ?? c
    bars.push({
      time: new Date(ts * 1000).toISOString(),
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
    })
  })
  return bars.sort((a, b) => a.time.localeCompare(b.time))
}

/** Convierte el CSV del BCE (TIME_PERIOD, OBS_VALUE) en velas de un solo precio. */
export function parseEcbCsv(csv: string): ParsedPrices {
  const lines = csv.trim().split(/\r?\n/)
  const header = (lines[0] ?? '').split(',')
  const dateIdx = header.indexOf('TIME_PERIOD')
  const valueIdx = header.indexOf('OBS_VALUE')
  if (dateIdx < 0 || valueIdx < 0) throw new Error('BCE: formato CSV inesperado')

  const candles: Candle[] = []
  for (const line of lines.slice(1)) {
    const cols = line.split(',')
    const date = cols[dateIdx]
    const value = Number(cols[valueIdx])
    if (!date || !Number.isFinite(value) || value <= 0) continue
    candles.push({ date, open: value, high: value, low: value, close: value })
  }
  candles.sort((a, b) => a.date.localeCompare(b.date))
  const last = candles.at(-1)
  if (!last) throw new Error('BCE: sin datos')

  return {
    candles,
    current: null, // El BCE publica un único precio al día: no hay vela "en curso".
    lastPrice: last.close,
    // El tipo de referencia se publica hacia las 16:00 hora de Fráncfort.
    lastPriceAt: `${last.date}T15:00:00.000Z`,
  }
}
