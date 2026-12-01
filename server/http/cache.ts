/**
 * Caché en memoria de la instancia serverless (complementa la caché del CDN de Vercel).
 * Guarda el último valor durante `ttlMs`; mientras no caduca se devuelve sin volver a descargar.
 */
export interface MemoryCache<T> {
  /** Valor guardado si aún es válido; null si no hay o caducó. */
  get(now?: number): T | null
  /** Guarda un valor nuevo durante ttlMs. */
  set(data: T, now?: number): void
}

export function createMemoryCache<T>(ttlMs: number): MemoryCache<T> {
  let entry: { data: T; expiresAt: number } | null = null
  return {
    get: (now = Date.now()) => (entry && entry.expiresAt > now ? entry.data : null),
    set: (data, now = Date.now()) => {
      entry = { data, expiresAt: now + ttlMs }
    },
  }
}

/** Duración de la caché de los endpoints (5 minutos). */
export const CACHE_TTL_MS = 5 * 60 * 1000

/** Cabeceras de respuesta JSON con caché en el CDN de Vercel: 5 min + 1 min sirviendo la anterior. */
export const JSON_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
} as const

/** Cabeceras para errores: no se guardan en caché, así se reintenta pronto. */
export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const
