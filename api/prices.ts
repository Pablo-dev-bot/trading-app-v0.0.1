/**
 * Función serverless de Vercel: GET /api/prices
 *
 * Devuelve velas diarias y de 1 hora del EUR/USD (Yahoo Finance con respaldo del BCE; lógica en
 * server/prices).
 */
import type { PriceApiResponse } from '../src/shared/types/index.js'
import { CACHE_TTL_MS, createMemoryCache, JSON_CACHE_HEADERS, NO_STORE_HEADERS } from '../server/http/cache.js'
import { fetchPrices } from '../server/prices/fetchPrices.js'

const cache = createMemoryCache<PriceApiResponse>(CACHE_TTL_MS)

/** Handler HTTP (API Web estándar soportada por las funciones Node.js de Vercel). */
export async function GET(): Promise<Response> {
  try {
    let data = cache.get()
    if (!data) {
      data = await fetchPrices()
      cache.set(data)
    }
    return Response.json(data, { status: 200, headers: JSON_CACHE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido'
    return Response.json(
      { error: `No se pudo leer ninguna fuente de precios (${message}).` },
      { status: 502, headers: NO_STORE_HEADERS },
    )
  }
}
