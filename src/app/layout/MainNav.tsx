import { useEffect, useLayoutEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'

const NAV_ITEMS = [
  { to: '/', label: 'Panel', end: true },
  { to: '/noticias', label: 'Noticias', end: false },
  { to: '/aciertos', label: 'Aciertos', end: false },
  { to: '/metodologia', label: 'Metodología', end: false },
] as const

/** Coloca el indicador sobre el enlace activo (aria-current="page"); lo oculta si no hay ninguno. */
function placeIndicator(nav: HTMLElement, indicator: HTMLElement): void {
  const active = nav.querySelector<HTMLElement>('[aria-current="page"]')
  if (!active) {
    indicator.style.opacity = '0' // p. ej. página 404: ningún enlace activo
    return
  }
  indicator.style.opacity = '1'
  indicator.style.width = `${String(active.offsetWidth)}px`
  indicator.style.height = `${String(active.offsetHeight)}px`
  indicator.style.transform = `translate(${String(active.offsetLeft)}px, ${String(active.offsetTop)}px)`
}

/** Coloca el indicador sin animación (primera vez y cambios de medidas). */
function placeInstantly(nav: HTMLElement, indicator: HTMLElement): void {
  indicator.dataset.instant = ''
  placeIndicator(nav, indicator)
  void indicator.getBoundingClientRect() // fuerza a aplicar la posición antes de reactivar la transición
  delete indicator.dataset.instant
}

/**
 * Navegación principal con indicador deslizante: una sola "pastilla" de fondo detrás de los
 * enlaces que, al cambiar de página, se desliza desde el enlace anterior hasta el activo
 * (posición y ancho animados por CSS, ver .nav-indicator en styles/navigation.css).
 *
 * La posición se escribe directamente en el DOM del indicador (sin estado de React).
 */
export function MainNav() {
  const { pathname } = useLocation()
  const navRef = useRef<HTMLElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const placedOnce = useRef(false)

  // Cambio de ruta: se desliza hasta el nuevo enlace (la primera vez, sin animación).
  useLayoutEffect(() => {
    const nav = navRef.current
    const indicator = indicatorRef.current
    if (!nav || !indicator) return
    if (placedOnce.current) {
      placeIndicator(nav, indicator)
    } else {
      placeInstantly(nav, indicator)
      placedOnce.current = true
    }
  }, [pathname])

  // Cambios de medidas (ventana, fuentes que terminan de cargar y ensanchan los enlaces…):
  // se recoloca sin animación. El observador se crea una sola vez e ignora su aviso inicial
  // (que llega siempre al empezar a observar y anularía el deslizamiento).
  useEffect(() => {
    const nav = navRef.current
    const indicator = indicatorRef.current
    if (!nav || !indicator) return
    let alive = true
    let initial = true
    const resizeObserver = new ResizeObserver(() => {
      if (initial) {
        initial = false
        return
      }
      placeInstantly(nav, indicator)
    })
    resizeObserver.observe(nav)
    nav.querySelectorAll('a').forEach((link) => {
      resizeObserver.observe(link)
    })
    void document.fonts.ready.then(() => {
      if (alive) placeInstantly(nav, indicator)
    })
    return () => {
      alive = false
      resizeObserver.disconnect()
    }
  }, [])

  return (
    <nav ref={navRef} aria-label="Principal" className="glass-inset relative flex gap-1 rounded-xl p-1">
      {/* Pastilla del enlace activo (se desliza entre enlaces) */}
      <span ref={indicatorRef} aria-hidden="true" className="nav-indicator" />

      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          // nav-link: subrayado animado al pasar el cursor, con el color del precio (styles/navigation.css).
          className={({ isActive }) =>
            `nav-link relative z-10 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-300 ${
              isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
