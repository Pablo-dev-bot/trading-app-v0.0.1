import { useEffect, useRef } from 'react'
import type { PriceApiResponse } from '@/shared/types'
import { dailyQuote, type DailyQuote } from '@/features/prices/lib/quote'
import { Skeleton } from '@/shared/ui/Card'
import { changeText, DIRECTION_ICON, DIRECTION_STYLE, fmtPrice, quoteStatusText } from './quoteStyle'
import { TrendBorder } from '@/shared/ui/TrendBorder'
import { useTimeZone } from '@/shared/hooks/useTimeZone'

interface MarketTickerProps {
  prices: PriceApiResponse | null
  loading: boolean
  error: string | null
}

/** Atributo en <html> mientras esta tarjeta se ve: la píldora compacta de la barra se oculta. */
export const TICKER_IN_VIEW_ATTR = 'data-ticker-in-view'

/** Encabezado del panel: EUR/USD con precio y variación del día (verde si sube, rojo si baja). */
export function MarketTicker({ prices, loading, error }: MarketTickerProps) {
  const quote = prices ? dailyQuote(prices) : null
  const sectionRef = useRef<HTMLElement>(null)

  // Avisa (con un atributo en <html>) si la tarjeta está a la vista, descontando la barra superior.
  // Cuando sale de la pantalla al bajar, aparece la versión compacta en la barra (CompactTicker).
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const root = document.documentElement
    // Estado inicial inmediato (el observador puede tardar un fotograma en dar el primer aviso,
    // y mientras tanto la píldora compacta se vería aunque esta tarjeta esté a la vista).
    const rect = el.getBoundingClientRect()
    if (rect.bottom > 80 && rect.top < window.innerHeight) root.setAttribute(TICKER_IN_VIEW_ATTR, '')

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) root.setAttribute(TICKER_IN_VIEW_ATTR, '')
        else root.removeAttribute(TICKER_IN_VIEW_ATTR)
      },
      { rootMargin: '-80px 0px 0px 0px' },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.removeAttribute(TICKER_IN_VIEW_ATTR)
    }
  }, [])

  return (
    // TrendBorder: arco de neón que gira por el borde; su color sigue la dirección del precio
    // del día (data-price-direction: verde si sube, rojo si baja, naranja sin cambios).
    <section
      ref={sectionRef}
      aria-label="Cotización EUR/USD"
      className="market-ticker glass rounded-2xl px-5 py-4"
      data-price-direction={quote?.direction}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        {/* Nombre del par */}
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="glass-inset flex size-12 items-center justify-center rounded-xl font-display text-sm font-bold text-slate-200"
          >
            €/$
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">EUR/USD</h1>
            <p className="text-xs text-slate-400">Euro / Dólar estadounidense · Forex</p>
          </div>
        </div>

        {/* Precio y variación */}
        {loading && !quote ? (
          <div className="flex flex-1 flex-wrap items-center gap-4">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-6 w-56" />
          </div>
        ) : !quote || !prices ? (
          <p className="flex-1 text-sm text-slate-400">Cotización no disponible{error ? `: ${error}` : '.'}</p>
        ) : (
          <QuoteBody quote={quote} prices={prices} />
        )}
      </div>
      <TrendBorder />
    </section>
  )
}

function QuoteBody({ quote, prices }: { quote: DailyQuote; prices: PriceApiResponse }) {
  const { timeZone } = useTimeZone()
  const style = DIRECTION_STYLE[quote.direction]
  const Icon = DIRECTION_ICON[quote.direction]

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className={`text-4xl font-semibold tabular-nums tracking-tight ${style.text}`}>{fmtPrice(quote.price)}</p>
        <p
          className={`mb-1 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-semibold tabular-nums ring-1 ring-inset ${style.chip} ${style.text}`}
        >
          <Icon size={18} aria-hidden="true" className="shrink-0" />
          <span className="sr-only">{style.label}: </span>
          {changeText(quote)}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
        <Stat label="Apertura" value={quote.open === null ? '—' : fmtPrice(quote.open)} />
        <Stat label="Máximo" value={quote.high === null ? '—' : fmtPrice(quote.high)} />
        <Stat label="Mínimo" value={quote.low === null ? '—' : fmtPrice(quote.low)} />
        <Stat label="Cierre anterior" value={fmtPrice(quote.previousClose)} />
        <p className="col-span-3 text-slate-500 sm:col-span-4">{quoteStatusText(quote, prices, timeZone)}</p>
      </dl>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="tabular-nums text-slate-200">{value}</dd>
    </div>
  )
}
