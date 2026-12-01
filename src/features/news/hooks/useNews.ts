import type { NewsApiResponse } from '@/shared/types'
import { useJsonResource, type ResourceResult } from '@/shared/hooks/useJsonResource'

export type UseNewsResult = ResourceResult<NewsApiResponse>

/** Comprueba en tiempo de ejecución que la respuesta tiene la forma esperada. */
function isNewsApiResponse(value: unknown): value is NewsApiResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return Array.isArray(v.items) && typeof v.fetchedAt === 'string' && Array.isArray(v.failedSources)
}

/** Obtiene las noticias de forex desde la función serverless /api/news. */
export function useNews(endpoint = '/api/news'): UseNewsResult {
  return useJsonResource(endpoint, isNewsApiResponse)
}
