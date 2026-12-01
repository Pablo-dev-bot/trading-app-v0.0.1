import { useEffect, useState } from 'react'
import { TradingViewLogo } from '@/shared/ui/TradingViewLogo'

interface SplashScreenProps {
  /** true cuando ya llegaron (o fallaron) las noticias y los precios. */
  ready: boolean
}

/** Tiempo mínimo visible (para que no parpadee) y máximo (para no bloquear si algo tarda). */
const MIN_MS = 1200
const MAX_MS = 3500
const FADE_MS = 500

/**
 * Pantalla de bienvenida al abrir la app: marca FX Pulse y atribución a TradingView.
 * Se cierra sola cuando los datos están listos (mínimo 1,2 s, máximo 3,5 s) con un fundido.
 */
export function SplashScreen({ ready }: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false)
  const [maxElapsed, setMaxElapsed] = useState(false)
  const [removed, setRemoved] = useState(false)
  const closing = (ready && minElapsed) || maxElapsed

  useEffect(() => {
    const minTimer = window.setTimeout(() => {
      setMinElapsed(true)
    }, MIN_MS)
    const maxTimer = window.setTimeout(() => {
      setMaxElapsed(true)
    }, MAX_MS)
    return () => {
      window.clearTimeout(minTimer)
      window.clearTimeout(maxTimer)
    }
  }, [])

  // Tras el fundido se quita del DOM.
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => {
      setRemoved(true)
    }, FADE_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [closing])

  if (removed) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando FX Pulse"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-2xl transition-opacity duration-500 motion-reduce:transition-none ${
        closing ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="glass flex w-[min(22rem,calc(100vw-2rem))] flex-col items-center gap-5 rounded-3xl px-8 py-10 text-center">
        <img src="/favicon.svg" alt="" className="size-16 motion-safe:animate-pulse" />
        <div>
          <p className="font-display text-3xl font-bold tracking-tight">FX Pulse</p>
          <p className="mt-1 text-sm text-slate-400">EUR/USD · noticias, zonas y análisis técnico</p>
        </div>

        {/* Barra de carga indeterminada */}
        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="h-full w-1/3 rounded-full bg-sky-400 motion-safe:animate-[splash-load_1.1s_ease-in-out_infinite]" />
        </div>

        <div className="flex flex-col items-center gap-2 border-t border-white/10 pt-5">
          <p className="text-xs uppercase tracking-widest text-slate-500">Gráficos y análisis técnico de</p>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-slate-100 hover:text-white"
          >
            <TradingViewLogo height={22} />
            <span className="font-display text-lg font-semibold">TradingView</span>
          </a>
        </div>
      </div>
    </div>
  )
}
