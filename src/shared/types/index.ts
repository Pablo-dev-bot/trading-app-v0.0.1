// Tipos compartidos entre el frontend (src/) y las funciones serverless (api/).

/** Efecto de una noticia sobre el EUR/USD: 1 = alcista, 0 = neutral, -1 = bajista. */
export type Sentiment = 1 | 0 | -1

/** Lectura agregada del mercado según las noticias. */
export type Verdict = 'ALCISTA' | 'BAJISTA' | 'RANGO' | 'SIN_DATOS'

/** Región económica a la que se refiere una noticia. */
export type Region = 'US' | 'EU' | 'OTRA'

/** Noticia tal como la devuelve /api/news. */
export interface NewsItem {
  id: string
  title: string
  source: string
  /** Fecha ISO 8601 (UTC). */
  publishedAt: string
  link: string
}

/** Importancia esperada de una noticia para el par. */
export type ImpactLevel = 'ALTO' | 'MEDIO' | 'BAJO'

/** Noticia con su clasificación de sentimiento. */
export interface ClassifiedNews extends NewsItem {
  sentiment: Sentiment
  region: Region
  /** Importancia de la noticia (si falta, cuenta como MEDIO). */
  impact?: ImpactLevel
  /** Tamaño de la sorpresa frente a lo esperado, de 0 a 1 (null si no hay dato numérico). */
  surprise?: number | null
}

/** Resultado del veredicto por noticias. */
export interface VerdictResult {
  verdict: Verdict
  /** Confianza de 0 a 100. */
  confidence: number
  reasons: string[]
  newsCount: number
}

/** Vela diaria del EUR/USD. */
export interface Candle {
  /** Fecha UTC (YYYY-MM-DD). */
  date: string
  open: number
  high: number
  low: number
  close: number
}

/** Vela de 1 hora (para evaluar las predicciones guardadas). */
export interface HourlyBar {
  /** Inicio de la vela (ISO, UTC). */
  time: string
  open: number
  high: number
  low: number
  close: number
}

/** Fuente de los precios. */
export type PriceSource = 'Yahoo Finance' | 'BCE'

/** Respuesta de la función serverless /api/prices. */
export interface PriceApiResponse {
  source: PriceSource
  /** true si las velas traen máximo y mínimo reales (Yahoo); false con el BCE (solo un precio diario). */
  hasRange: boolean
  /** Velas diarias ya cerradas, de la más antigua a la más reciente. */
  candles: Candle[]
  /** Vela del día en curso (null si la fuente no la ofrece o el mercado está cerrado). */
  current: Candle | null
  /** Velas de 1 hora del último mes (vacío si la fuente no las ofrece). */
  hourly: HourlyBar[]
  lastPrice: number
  /** Fecha ISO del último precio. */
  lastPriceAt: string
  fetchedAt: string
  /** Fuentes que fallaron en esta lectura. */
  failedSources: string[]
}

/** Respuesta de la función serverless /api/news. */
export interface NewsApiResponse {
  items: NewsItem[]
  fetchedAt: string
  /** Nombres de los feeds que fallaron en esta lectura. */
  failedSources: string[]
}
