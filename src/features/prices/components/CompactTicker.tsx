import { useId, useRef, useState, type FocusEvent, type PointerEvent } from 'react'
import type { PriceApiResponse } from '@/shared/types'
import { dailyQuote } from '@/features/prices/lib/quote'
import { changeText, DIRECTION_ICON, DIRECTION_STYLE, fmtPrice, quoteStatusText } from './quoteStyle'
import { TrendBorder } from '@/shared/ui/TrendBorder'
import { useTimeZone } from '@/shared/hooks/useTimeZone'

interface CompactTickerProps {
  prices: PriceApiResponse | null
}

/**
 * Píldora compacta del EUR/USD en la barra superior: par, icono de la dirección del precio y
 * precio actual, con el borde neón giratorio. Al pasar el cursor (o con un toque en móvil, o
 * Enter/Espacio con teclado) se despliega un poco con la información del día.
 *
 * Se ve cuando la tarjeta grande del panel no está en pantalla (ver TICKER_IN_VIEW_ATTR en
 * MarketTicker y la clase .compact-ticker en styles/ticker.css); en las demás páginas se ve siempre.
 */
export function CompactTicker({ prices }: CompactTickerProps) {
  const [open, setOpen] = useState(false)
  const { timeZone } = useTimeZone()
  const lastPointer = useRef<string>('mouse')
  const detailsId = useId()
  const quote = prices ? dailyQuote(prices) : null

  if (!quote || !prices) return null

  const style = DIRECTION_STYLE[quote.direction]
  const Icon = DIRECTION_ICON[quote.direction]

  // Ratón: se abre al entrar y se cierra al salir. Táctil y teclado: se abre/cierra al pulsar.
  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setOpen(true)
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setOpen(false)
  }
  const onClick = () => {
    if (lastPointer.current !== 'mouse') setOpen((v) => !v)
    lastPointer.current = 'keyboard' // un clic sin puntero previo (Enter/Espacio) también alterna
  }
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }

  return (
    // Hueco de tamaño fijo en la barra: lo desplegado se superpone al contenido sin mover nada.
    <div
      className="compact-ticker relative h-10 w-[13.5rem] shrink-0"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onBlur={onBlur}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <div
        // En móvil se ancla a la derecha (centrado se saldría de la pantalla al desplegarse);
        // desde sm se despliega centrado sobre la píldora.
        className={`absolute right-0 top-0 z-30 transition-[width] duration-300 ease-out sm:right-auto sm:left-1/2 sm:-translate-x-1/2 ${
          open ? 'w-[18rem]' : 'w-full'
        }`}
      >
        <div
          className={`glass glass-float transition-[border-radius] duration-300 ${open ? 'rounded-2xl' : 'rounded-[1.25rem]'}`}
          data-price-direction={quote.direction}
        >
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={`EUR/USD ${fmtPrice(quote.price)}, ${style.label.toLowerCase()}. Ver detalle del precio`}
            onPointerDown={(e) => {
              lastPointer.current = e.pointerType
            }}
            onClick={onClick}
            className="flex h-10 w-full items-center justify-center gap-2 px-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sky-400"
          >
            <span className="font-display font-semibold text-slate-100">EUR/USD</span>
            <Icon size={18} aria-hidden="true" className={`shrink-0 ${style.text}`} />
            <span className={`font-semibold tabular-nums ${style.text}`}>{fmtPrice(quote.price)}</span>
          </button>

          {/* Detalle desplegable (grid-rows 0fr → 1fr para animar la altura) */}
          <div
            id={detailsId}
            className={`grid transition-[grid-template-rows] duration-300 ease-out ${
              open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            }`}
          >
            <div className="overflow-hidden">
              <div className="space-y-2.5 border-t border-white/10 px-4 pb-3.5 pt-3 text-xs">
                <p
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold tabular-nums ring-1 ring-inset ${style.chip} ${style.text}`}
                >
                  <Icon size={14} aria-hidden="true" className="shrink-0" />
                  {changeText(quote)}
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <Stat label="Apertura" value={quote.open === null ? '—' : fmtPrice(quote.open)} />
                  <Stat label="Cierre ant." value={fmtPrice(quote.previousClose)} />
                  <Stat label="Máximo" value={quote.high === null ? '—' : fmtPrice(quote.high)} />
                  <Stat label="Mínimo" value={quote.low === null ? '—' : fmtPrice(quote.low)} />
                </dl>
                <p className="text-slate-500">{quoteStatusText(quote, prices, timeZone)}</p>
              </div>
            </div>
          </div>
          <TrendBorder />
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="tabular-nums text-slate-200">{value}</dd>
    </div>
  )
}
