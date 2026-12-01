/** Configuración de los feeds RSS de noticias (para cambiarlos, edita FEEDS; ver README). */

export interface FeedConfig {
  /** Nombre que se muestra como fuente en la interfaz. */
  name: string
  url: string
}

/** Feeds RSS públicos (verificados como activos). */
export const FEEDS: readonly FeedConfig[] = [
  { name: 'investingLive', url: 'https://investinglive.com/feed/news' },
  { name: 'Investing.com', url: 'https://www.investing.com/rss/news_1.rss' },
  {
    name: 'Yahoo Finance',
    url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=EURUSD=X&region=US&lang=en-US',
  },
]
