/**
 * Estilos y formatos compartidos de la cotización EUR/USD
 * (tarjeta grande del panel y píldora compacta de la barra superior).
 */
import { RiArrowDownSFill, RiArrowUpSFill, RiSubtractLine } from '@remixicon/react'
import { dateTimeFormat, timeZoneCity } from '@/shared/lib/timeZone'
import type { PriceApiResponse } from '@/shared/types'
import type { DailyQuote, QuoteDirection } from '@/features/prices/lib/quote'

/** Verde si sube, rojo si baja, gris si no cambia. */
export const DIRECTION_STYLE: Record<QuoteDirection, { text: string; chip: string; label: string }> = {
  up: { text: 'text-emerald-400', chip: 'bg-emerald-500/15 ring-emerald-500/30', label: 'Sube' },
  down: { text: 'text-rose-400', chip: 'bg-rose-500/15 ring-rose-500/30', label: 'Baja' },
  flat: { text: 'text-slate-300', chip: 'bg-slate-500/15 ring-slate-500/30', label: 'Sin cambios' },
}

/** Icono (Remix Icon) de la dirección del precio. */
export const DIRECTION_ICON = { up: RiArrowUpSFill, down: RiArrowDownSFill, flat: RiSubtractLine } as const

export const fmtPrice = (p: number) => p.toFixed(4)

/** Número con signo (usa el signo menos tipográfico). */
export const signed = (n: number, digits: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`

/** "−0.0067 (−0.62 %) · −67 pips" */
export function changeText(quote: DailyQuote): string {
  return `${signed(quote.change, 4)} (${signed(quote.changePercent, 2)} %) · ${signed(quote.changePips, 0)} pips`
}

const dayFormatter = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' })

/** "En vivo · 11:40 (Bogotá) · Yahoo Finance" o "Sesión del viernes… · mercado cerrado". */
export function quoteStatusText(quote: DailyQuote, prices: PriceApiResponse, timeZone: string): string {
  if (quote.live) {
    const time = dateTimeFormat(timeZone, { hour: '2-digit', minute: '2-digit', hour12: false })
    return `En vivo · ${time.format(new Date(prices.lastPriceAt))} (${timeZoneCity(timeZone)}) · ${prices.source}`
  }
  const day = dayFormatter.format(new Date(`${quote.sessionDate}T00:00:00Z`))
  return `Sesión del ${day} · mercado cerrado · ${prices.source}`
}
