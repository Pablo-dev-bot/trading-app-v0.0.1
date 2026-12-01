import { useEffect } from 'react'

/** Intervalo de actualización automática: igual a la caché de /api (5 minutos). */
export const AUTO_REFRESH_MS = 5 * 60 * 1000

/**
 * Llama a `refresh` cada `intervalMs` mientras la pestaña está visible. Si la pestaña estuvo
 * oculta más tiempo que el intervalo, actualiza en cuanto vuelve a verse.
 * `refresh` debe ser estable (useCallback) para no reiniciar el temporizador.
 */
export function useAutoRefresh(refresh: () => void, intervalMs: number = AUTO_REFRESH_MS): void {
  useEffect(() => {
    let last = Date.now()

    const run = () => {
      last = Date.now()
      refresh()
    }
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') run()
    }, intervalMs)
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - last >= intervalMs) run()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh, intervalMs])
}
