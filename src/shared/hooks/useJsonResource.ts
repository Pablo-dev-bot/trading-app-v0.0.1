import { useCallback, useEffect, useState } from 'react'

export interface ResourceResult<T> {
  data: T | null
  loading: boolean
  error: string | null
  /** Vuelve a pedir el recurso. */
  refetch: () => void
}

/**
 * Pide un JSON a un endpoint propio (/api/...) y valida su forma con `isValid`.
 * Cancela la petición al desmontar o al volver a pedir.
 */
export function useJsonResource<T>(
  endpoint: string,
  isValid: (value: unknown) => value is T,
): ResourceResult<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  // Contador que, al cambiar, dispara una nueva petición.
  const [requestId, setRequestId] = useState<number>(0)

  useEffect(() => {
    const controller = new AbortController()

    // El estado "cargando" se activa en el estado inicial y en refetch(), no aquí,
    // para no provocar renders en cascada dentro del efecto.
    fetch(endpoint, { signal: controller.signal })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null)
        if (response.ok && isValid(body)) return body
        // Si el servidor explica el error, lo mostramos.
        const message =
          typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
            ? body.error
            : `El servidor respondió ${String(response.status)}.`
        throw new Error(message)
      })
      .then((body) => {
        setData(body)
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Error al cargar los datos.')
        setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [endpoint, isValid, requestId])

  const refetch = useCallback(() => {
    setLoading(true)
    setError(null)
    setRequestId((id) => id + 1)
  }, [])

  return { data, loading, error, refetch }
}
