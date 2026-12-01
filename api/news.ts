/**
 * Función serverless de Vercel: GET /api/news
 *
 * Devuelve las noticias recientes relevantes para el EUR/USD (lógica en server/news). Existe solo
 * para evitar los problemas de CORS que tendría el navegador al leer los feeds RSS directamente.
 */
import type { NewsApiResponse } from '../src/shared/types/index.js'
import { CACHE_TTL_MS, createMemoryCache, JSON_CACHE_HEADERS, NO_STORE_HEADERS } from '../server/http/cache.js'
import { FEEDS } from '../server/news/feeds.js'
import { fetchNews } from '../server/news/fetchNews.js'

const cache = createMemoryCache<NewsApiResponse>(CACHE_TTL_MS)

/** Handler HTTP (API Web estándar soportada por las funciones Node.js de Vercel). */
export async function GET(): Promise<Response> {
  try {
    const cached = cache.get()
    if (cached) return Response.json(cached, { status: 200, headers: JSON_CACHE_HEADERS })

    const data = await fetchNews()
    // No guardamos en caché si fallaron todas las fuentes, para reintentar pronto.
    if (data.failedSources.length >= FEEDS.length) {
      return Response.json(data, { status: 502, headers: { ...JSON_CACHE_HEADERS, ...NO_STORE_HEADERS } })
    }
    cache.set(data)
    return Response.json(data, { status: 200, headers: JSON_CACHE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido'
    return Response.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
