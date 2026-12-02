import type { VerdictResult } from '@/shared/types'
import { Card, Skeleton } from '@/shared/ui/Card'
import { VERDICT_META } from './verdictMeta'
import { InfoNote } from '@/shared/ui/InfoNote'

interface VerdictCardProps {
  result: VerdictResult | null
  loading: boolean
  error: string | null
  /** Clases extra para la tarjeta (p. ej. esquinas dentro de un bento). */
  className?: string
}

/** Tarjeta "Lectura por noticias (FX Pulse)". */
export function VerdictCard({ result, loading, error, className = '' }: VerdictCardProps) {
  return (
    <Card title="Lectura por noticias (FX Pulse)" className={`h-full ${className}`}>
      {loading && !result ? (
        <VerdictSkeleton />
      ) : error && !result ? (
        <p role="alert" className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-300">
          No se pudo calcular la lectura: {error}
        </p>
      ) : result ? (
        <VerdictBody result={result} />
      ) : null}
    </Card>
  )
}

function VerdictBody({ result }: { result: VerdictResult }) {
  const style = VERDICT_META[result.verdict]
  const hasData = result.verdict !== 'SIN_DATOS'

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">EUR/USD · últimas 24 h</p>
          <p className={`mt-1 flex items-center gap-2 font-display text-4xl font-bold tracking-tight ${style.text}`}>
            <style.Icon size={40} aria-hidden="true" className="shrink-0" />
            {style.label}
          </p>
        </div>
        <p className="text-sm text-slate-400">
          {result.newsCount} {result.newsCount === 1 ? 'noticia analizada' : 'noticias analizadas'}
        </p>
      </div>

      {hasData && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-400">
            <span>Confianza</span>
            <span className="font-semibold text-slate-200">{result.confidence}%</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-valuenow={result.confidence}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Confianza del veredicto"
          >
            <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${result.confidence}%` }} />
          </div>
        </div>
      )}

      <ul className="space-y-2 text-sm text-slate-300">
        {result.reasons.map((reason) => (
          <li key={reason} className="flex gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-slate-500" aria-hidden="true" />
            <span>{reason}</span>
          </li>
        ))}
      </ul>

      <InfoNote className="mt-auto">
        Positivo para el EUR/USD = favorece al euro; negativo = favorece al dólar. Clasificación por
        palabras clave en los titulares.
      </InfoNote>
    </div>
  )
}

function VerdictSkeleton() {
  return (
    <div className="space-y-5" aria-label="Cargando lectura">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-2 w-full" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
      </div>
    </div>
  )
}
