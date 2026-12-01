/**
 * Descarga de velas diarias del EUR/USD sin API key:
 *   1. Yahoo Finance (endpoint de gráficos, no oficial): velas completas con máximo y mínimo.
 *   2. Respaldo: BCE Data Portal (oficial): un precio de referencia diario (sin máximo/mínimo).
 * Si Yahoo falla se usa el BCE y se informa en failedSources.
 */
import type { HourlyBar, PriceApiResponse } from '../../src/shared/types/index.js'
import { parseEcbCsv, parseYahooChart, parseYahooHourly, type ParsedPrices } from './parsers.js'

const YAHOO_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?range=1y&interval=1d'
/** Velas de 1 hora del último mes: sirven para evaluar las predicciones guardadas. */
const YAHOO_HOURLY_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?range=1mo&interval=1h'
const ECB_URL =
  'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=260&format=csvdata'

const REQUEST_TIMEOUT_MS = 10_000
/** Mínimo de velas para que los cálculos (EMA 50, volatilidad de 20 días…) tengan sentido. */
export const MIN_CANDLES = 60

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
}

async function fetchYahoo(): Promise<ParsedPrices> {
  const res = await fetch(YAHOO_URL, { headers: HEADERS, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Yahoo respondió ${res.status}`)
  const parsed = parseYahooChart(await res.json())
  if (parsed.candles.length < MIN_CANDLES) throw new Error('Yahoo: historial insuficiente')
  return parsed
}

async function fetchYahooHourly(): Promise<HourlyBar[]> {
  const res = await fetch(YAHOO_HOURLY_URL, { headers: HEADERS, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Yahoo (1 h) respondió ${res.status}`)
  return parseYahooHourly(await res.json())
}

async function fetchEcb(): Promise<ParsedPrices> {
  const res = await fetch(ECB_URL, { headers: HEADERS, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`BCE respondió ${res.status}`)
  const parsed = parseEcbCsv(await res.text())
  if (parsed.candles.length < MIN_CANDLES) throw new Error('BCE: historial insuficiente')
  return parsed
}

/** Intenta Yahoo y, si falla, el BCE. */
export async function fetchPrices(): Promise<PriceApiResponse> {
  const failedSources: string[] = []
  const fetchedAt = new Date().toISOString()

  // Las velas diarias y las de 1 hora se piden en paralelo. Si fallan solo las de 1 hora,
  // la app sigue funcionando: solo se retrasa la evaluación de las predicciones guardadas.
  const [daily, hourly] = await Promise.allSettled([fetchYahoo(), fetchYahooHourly()])
  let hourlyBars: HourlyBar[] = []
  if (hourly.status === 'fulfilled') {
    hourlyBars = hourly.value
  } else {
    failedSources.push('Yahoo Finance (1 h)')
    console.warn('[api/prices] Fallaron las velas de 1 h:', hourly.reason)
  }

  if (daily.status === 'fulfilled') {
    return {
      source: 'Yahoo Finance',
      hasRange: true,
      ...daily.value,
      hourly: hourlyBars,
      fetchedAt,
      failedSources,
    }
  }
  failedSources.push('Yahoo Finance')
  console.warn('[api/prices] Falló Yahoo Finance:', daily.reason)

  // Si el BCE también falla, el error sube al handler.
  return { source: 'BCE', hasRange: false, ...(await fetchEcb()), hourly: hourlyBars, fetchedAt, failedSources }
}

