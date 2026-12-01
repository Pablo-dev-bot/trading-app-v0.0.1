/**
 * Descarga de noticias: lee varios feeds RSS públicos de forex/economía (sin API key), filtra las
 * relevantes para el EUR/USD, quita duplicados y devuelve las más recientes.
 */
import Parser from 'rss-parser'
import type { NewsApiResponse, NewsItem } from '../../src/shared/types/index.js'
import { FEEDS, type FeedConfig } from './feeds.js'
import { isRelevant, normalize } from './relevance.js'

/** Número máximo de noticias devueltas. */
const MAX_ITEMS = 20
/** Tiempo máximo de espera por feed. */
const FEED_TIMEOUT_MS = 10_000

const parser = new Parser({
  timeout: FEED_TIMEOUT_MS,
  headers: {
    // Algunos sitios rechazan peticiones sin User-Agent de navegador.
    'User-Agent': 'Mozilla/5.0 (compatible; FXPulse/1.0; +https://vercel.com)',
    Accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8',
  },
})

/** Lee un feed y lo convierte a NewsItem[] (solo noticias relevantes y con fecha válida). */
async function readFeed(feed: FeedConfig): Promise<NewsItem[]> {
  const output = await parser.parseURL(feed.url)
  const items: NewsItem[] = []

  for (const entry of output.items) {
    const title = entry.title?.trim()
    const link = entry.link?.trim()
    const rawDate = entry.isoDate ?? entry.pubDate
    if (!title || !link || !rawDate) continue

    const date = new Date(rawDate)
    if (Number.isNaN(date.getTime()) || !isRelevant(title)) continue

    items.push({
      id: `${feed.name}:${entry.guid ?? link}`,
      title,
      source: feed.name,
      publishedAt: date.toISOString(),
      link,
    })
  }
  return items
}

/**
 * Descarga todos los feeds en paralelo. Si alguno falla se continúa con los demás
 * y se reporta en failedSources.
 */
export async function fetchNews(feeds: readonly FeedConfig[] = FEEDS): Promise<NewsApiResponse> {
  const results = await Promise.allSettled(feeds.map((feed) => readFeed(feed)))

  const failedSources: string[] = []
  const all: NewsItem[] = []
  results.forEach((result, index) => {
    const feed = feeds[index]
    if (!feed) return
    if (result.status === 'fulfilled') {
      all.push(...result.value)
    } else {
      failedSources.push(feed.name)
      console.warn(`[api/news] Falló el feed ${feed.name}:`, result.reason)
    }
  })

  // Quita duplicados (la misma noticia publicada por varios feeds) por titular normalizado.
  const seen = new Set<string>()
  const unique = all.filter((item) => {
    const key = normalize(item.title).replace(/[^a-z0-9]/g, '')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  unique.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))

  return {
    items: unique.slice(0, MAX_ITEMS),
    fetchedAt: new Date().toISOString(),
    failedSources,
  }
}
