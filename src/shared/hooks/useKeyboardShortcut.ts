import { useEffect, useRef } from 'react'

/** true si el foco está en un campo donde el usuario escribe (no hay que robarle la tecla). */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Atajo de una sola tecla (sin Ctrl/Alt/Meta), p. ej. "g". Se ignora mientras se escribe en un
 * campo, al mantener la tecla pulsada (repetición) y cuando `enabled` es false.
 *
 * Nota: si el foco está dentro de un iframe (p. ej. el gráfico de TradingView), el navegador
 * envía las teclas al iframe y la página no las recibe.
 */
export function useKeyboardShortcut(key: string, handler: () => void, enabled = true): void {
  // El manejador más reciente, sin volver a registrar el listener en cada render.
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler
  })

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return
      if (e.key.toLowerCase() !== key.toLowerCase() || isTypingTarget(e.target)) return
      e.preventDefault()
      handlerRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [key, enabled])
}
