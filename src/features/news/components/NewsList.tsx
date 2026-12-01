import { RiRefreshLine } from '@remixicon/react'
import type { ReactNode } from 'react'
import type { ClassifiedNews, ImpactLevel, Region, Sentiment } from '@/shared/types'
import { Card, Skeleton } from '@/shared/ui/Card'

interface NewsListProps {
  news: ClassifiedNews[]
  loading: boolean
  error: string | null
  failedSources: string[]
  fetchedAt: string | null
  onRefresh: () => void
  /** Número máximo de noticias a mostrar (por defecto, todas). */
  limit?: number
  /** Contenido al final de la lista (p. ej. un enlace a la página de noticias). */
  footer?: ReactNode
  /** Mensaje cuando no hay noticias que mostrar. */
  emptyMessage?: string
}

/** Formato de hora en la zona horaria de Bogotá. */
const timeFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso))
}

/** Etiqueta de color según el efecto sobre el EUR/USD. */
const SENTIMENT_BADGE: Record<`${Sentiment}`, { label: string; className: string }> = {
  '1': { label: 'Pro euro', className: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  '-1': { label: 'Pro dólar', className: 'bg-rose-500/15 text-rose-300 ring-rose-500/30' },
  '0': { label: 'Neutral', className: 'bg-slate-500/15 text-slate-300 ring-slate-500/30' },
}

const REGION_LABEL: Record<Region, string> = { US: 'EE.UU.', EU: 'Eurozona', OTRA: 'Otra' }

/** Indicador de importancia: barras rellenas según el nivel (pesa más en el veredicto). */
const IMPACT_BARS: Record<ImpactLevel, number> = { ALTO: 3, MEDIO: 2, BAJO: 1 }

function ImpactIndicator({ impact, surprise }: { impact: ImpactLevel; surprise: number | null }) {
  const filled = IMPACT_BARS[impact]
  const bigSurprise = (surprise ?? 0) >= 0.5
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`Impacto ${impact.toLowerCase()}${bigSurprise ? ' · sorpresa grande frente a lo esperado' : ''}`}
    >
      <span className="inline-flex items-end gap-px" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={`w-1 rounded-sm ${bar <= filled ? 'bg-slate-300' : 'bg-slate-700'}`}
            style={{ height: `${String(4 + bar * 3)}px` }}
          />
        ))}
      </span>
      <span>Impacto {impact.toLowerCase()}</span>
      {bigSurprise && <span className="font-semibold text-amber-300">· Sorpresa</span>}
    </span>
  )
}

/** Lista lateral de noticias con su clasificación. */
export function NewsList({
  news,
  loading,
  error,
  failedSources,
  fetchedAt,
  onRefresh,
  limit,
  footer,
  emptyMessage = 'No hay noticias relevantes en este momento.',
}: NewsListProps) {
  const visible = limit === undefined ? news : news.slice(0, limit)

  const refreshButton = (
    <button
      type="button"
      onClick={onRefresh}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-wait disabled:opacity-60"
    >
      <RiRefreshLine size={14} aria-hidden="true" className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Actualizando…' : 'Actualizar noticias'}
    </button>
  )

  return (
    <Card title="Noticias EUR/USD" action={refreshButton} className="h-full">
      {fetchedAt && (
        <p className="mb-3 text-xs text-slate-500">Actualizado: {formatTime(fetchedAt)} (hora Bogotá)</p>
      )}

      {failedSources.length > 0 && (
        <p className="mb-3 rounded-lg border border-amber-900 bg-amber-950/40 p-2 text-xs text-amber-300">
          No se pudieron leer: {failedSources.join(', ')}.
        </p>
      )}

      {error && (
        <div role="alert" className="mb-3 rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-300">
          <p>Error al cargar las noticias: {error}</p>
          <button type="button" onClick={onRefresh} className="mt-2 text-xs font-semibold underline">
            Reintentar
          </button>
        </div>
      )}

      {loading && news.length === 0 ? (
        <NewsSkeleton />
      ) : news.length === 0 && !error ? (
        <p className="text-sm text-slate-400">{emptyMessage}</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {visible.map((item) => {
            const badge = SENTIMENT_BADGE[`${item.sentiment}`]
            return (
              <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium leading-snug text-slate-100 hover:text-sky-300 hover:underline"
                >
                  {item.title}
                </a>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                  <span>{REGION_LABEL[item.region]}</span>
                  {item.impact && item.region !== 'OTRA' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <ImpactIndicator impact={item.impact} surprise={item.surprise ?? null} />
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{item.source}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={item.publishedAt}>{formatTime(item.publishedAt)}</time>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {footer && news.length > 0 && <div className="mt-4 border-t border-white/10 pt-3">{footer}</div>}
    </Card>
  )
}

function NewsSkeleton() {
  return (
    <ul className="space-y-4" aria-label="Cargando noticias">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </li>
      ))}
    </ul>
  )
}
