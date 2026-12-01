import type { PriceApiResponse } from '@/shared/types'
import { useJsonResource, type ResourceResult } from '@/shared/hooks/useJsonResource'

export type UsePricesResult = ResourceResult<PriceApiResponse>

/** Comprueba en tiempo de ejecución que la respuesta tiene la forma esperada. */
function isPriceApiResponse(value: unknown): value is PriceApiResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    Array.isArray(v.candles) &&
    Array.isArray(v.hourly) &&
    typeof v.lastPrice === 'number' &&
    typeof v.hasRange === 'boolean' &&
    typeof v.source === 'string' &&
    Array.isArray(v.failedSources)
  )
}

/** Obtiene las velas diarias del EUR/USD desde la función serverless /api/prices. */
export function usePrices(endpoint = '/api/prices'): UsePricesResult {
  return useJsonResource(endpoint, isPriceApiResponse)
}
