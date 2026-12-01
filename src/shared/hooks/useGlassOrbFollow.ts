import { useEffect } from 'react'

/**
 * Círculo difuminado de las tarjetas de vidrio (.glass::before): solo aparece al pasar el cursor.
 *
 * Un único listener en el documento (delegación):
 *  - Al entrar en una tarjeta: coloca el círculo en el cursor (--orb-x / --orb-y) SIN animación y
 *    después activa data-orb="on", que lo funde a la vista. Así aparece donde está el cursor en
 *    lugar de "viajar" desde otro punto.
 *  - Al moverse dentro: actualiza --orb-x / --orb-y; la transición CSS de left/top da el leve
 *    retraso con el que lo sigue.
 *  - Al salir: quita data-orb y el círculo se desvanece en el sitio.
 *
 * Solo con ratón (en pantallas táctiles no aparece). Las actualizaciones se agrupan con
 * requestAnimationFrame. Con "reducir movimiento", el CSS quita el desplazamiento animado.
 */
export function useGlassOrbFollow(): void {
  useEffect(() => {
    let active: HTMLElement | null = null
    let pending: PointerEvent | null = null
    let frame = 0

    const place = (el: HTMLElement, event: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      el.style.setProperty('--orb-x', `${String(Math.round(event.clientX - rect.left))}px`)
      el.style.setProperty('--orb-y', `${String(Math.round(event.clientY - rect.top))}px`)
    }

    const hide = (el: HTMLElement) => {
      delete el.dataset.orb
    }

    const update = () => {
      frame = 0
      const event = pending
      pending = null
      if (!event) return

      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('.glass') : null

      if (target !== active) {
        if (active) hide(active)
        active = target
        if (target) {
          // Primero se coloca (oculto, sin transición de posición) y en el siguiente fotograma se
          // muestra: así aparece directamente en el cursor.
          place(target, event)
          window.requestAnimationFrame(() => {
            if (active === target) target.dataset.orb = 'on'
          })
        }
        return
      }
      if (target) place(target, event)
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pending = event
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    // El cursor salió de la ventana: el círculo se desvanece.
    const onLeaveWindow = () => {
      if (active) hide(active)
      active = null
    }

    document.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeaveWindow)
    return () => {
      document.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeaveWindow)
      if (frame) window.cancelAnimationFrame(frame)
      if (active) hide(active)
    }
  }, [])
}
