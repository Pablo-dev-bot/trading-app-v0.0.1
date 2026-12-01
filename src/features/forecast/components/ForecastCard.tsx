import {
  RiArrowRightLine,
  RiBarChartBoxLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
} from '@remixicon/react'
import { Link } from 'react-router'
import type { PriceApiResponse } from '@/shared/types'
import {
  PROB_1_SIGMA,
  PROB_2_SIGMA,
  roleLabel,
  type ForecastLevel,
  type ForecastResult,
  type HorizonRanges,
  type LevelRole,
} from '@/features/forecast/lib/forecast'
import type { TrackingStats } from '@/features/tracking/lib/tracking'
import { Card, Skeleton } from '@/shared/ui/Card'

interface ForecastCardProps {
  forecast: ForecastResult | null
  prices: PriceApiResponse | null
  loading: boolean
  error: string | null
  onRetry: () => void
  /** Resumen del historial de aciertos. */
  stats?: TrackingStats
}

const fmt = (p: number) => p.toFixed(4)
const pct = (p: number) => `${Math.round(p * 100)} %`
const signedPips = (n: number) => `${n > 0 ? '+' : ''}${String(n)}`

const ROLE_STYLE: Record<LevelRole, string> = {
  OBJETIVO_1: 'bg-sky-500/15 text-sky-300 ring-sky-500/40',
  OBJETIVO_2: 'bg-sky-500/10 text-sky-300/80 ring-sky-500/25',
  INVALIDACION: 'bg-orange-500/15 text-orange-300 ring-orange-500/40',
  TECHO: 'bg-amber-500/15 text-amber-300 ring-amber-500/40',
  PISO: 'bg-amber-500/15 text-amber-300 ring-amber-500/40',
}

const TREND_STYLE = {
  ALCISTA: 'text-emerald-400',
  BAJISTA: 'text-rose-400',
  NEUTRAL: 'text-amber-300',
} as const

/** Tarjeta "Zonas probables": rangos por volatilidad, niveles, objetivos y técnica propia. */
export function ForecastCard({ forecast, prices, loading, error, onRetry, stats }: ForecastCardProps) {
  const source = prices ? (
    <span className="text-xs text-slate-500">
      Fuente: {prices.source}
      {prices.failedSources.length > 0 && ` (falló ${prices.failedSources.join(', ')})`}
    </span>
  ) : null

  return (
    <Card title="Zonas probables (EUR/USD)" action={source}>
      {loading && !forecast ? (
        <ForecastSkeleton />
      ) : error && !forecast ? (
        <div role="alert" className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-300">
          <p>No se pudieron cargar los precios: {error}</p>
          <button type="button" onClick={onRetry} className="mt-2 text-xs font-semibold underline">
            Reintentar
          </button>
        </div>
      ) : forecast ? (
        <>
          <ForecastBody forecast={forecast} />
          {stats && <TrackRecordSummary stats={stats} />}
        </>
      ) : (
        <p className="text-sm text-slate-400">No hay historial de precios suficiente para calcular las zonas.</p>
      )}
    </Card>
  )
}

function ForecastBody({ forecast: f }: { forecast: ForecastResult }) {
  return (
    <div className="space-y-5">
      {/* Cifras clave */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Precio" value={fmt(f.price)} />
        <Stat
          label="Volatilidad diaria (σ)"
          value={`${(f.sigma * 100).toFixed(2)} %`}
          hint={`≈ ${String(f.sigmaPips)} pips · ${(f.annualVolatility * 100).toFixed(1)} % anual`}
        />
        <Stat label="ATR (14)" value={f.atrPips === null ? '—' : `${String(f.atrPips)} pips`} hint="Rango medio diario" />
        <Stat
          label="Recorrido de hoy"
          value={f.todayRangePips === null ? '—' : `${String(f.todayRangePips)} pips`}
          hint={f.atrUsed === null ? undefined : `${pct(f.atrUsed)} del ATR`}
          warn={f.atrUsed !== null && f.atrUsed >= 1}
        />
      </dl>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* 1. Rangos */}
        <section aria-labelledby="fc-ranges" className="space-y-3">
          <h3 id="fc-ranges" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Rango esperado
          </h3>
          <RangeBlock ranges={f.today} price={f.price} />
          <RangeBlock ranges={f.week} price={f.price} />
        </section>

        {/* 2. Niveles */}
        <section aria-labelledby="fc-levels" className="space-y-3">
          <h3 id="fc-levels" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {f.levelKind === 'pivotes' ? 'Pivotes clásicos' : 'Bandas de volatilidad'} · P(tocar) {f.today.horizon.label.toLowerCase()}
          </h3>
          <LevelLadder levels={f.levels} price={f.price} />
        </section>

        {/* 3. Plan + técnica */}
        <section aria-labelledby="fc-plan" className="space-y-3">
          <h3 id="fc-plan" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Según la lectura por noticias
          </h3>
          <p className="text-sm text-slate-200">{f.plan.summary}</p>
          {f.plan.targetFirstProbability !== null && (
            <p className="glass-inset rounded-lg px-3 py-2 text-sm">
              Probabilidad de tocar el objetivo 1 <strong>antes</strong> que la invalidación:{' '}
              <strong className="text-sky-300">{pct(f.plan.targetFirstProbability)}</strong>
            </p>
          )}

          <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Técnica calculada</h3>
          {f.technical ? (
            <div className="space-y-2 text-sm">
              <p>
                Tendencia:{' '}
                <strong className={TREND_STYLE[f.technical.trend]}>{f.technical.trend.toLowerCase()}</strong>
                <span className="text-slate-500">
                  {' '}
                  · EMA 20 {fmt(f.technical.ema20)} · EMA 50 {fmt(f.technical.ema50)} · RSI {f.technical.rsi.toFixed(0)}
                </span>
              </p>
              <ul className="list-disc space-y-1 pl-5 text-slate-400">
                {f.technical.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <AgreementBadge agreement={f.agreement} />
            </div>
          ) : (
            <p className="text-sm text-slate-400">Historial insuficiente para las EMA.</p>
          )}
        </section>
      </div>

      {f.warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-xs text-amber-200">
          {f.warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <RiErrorWarningLine size={16} aria-hidden="true" className="shrink-0 mt-px" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-slate-500">
        Probabilidades calculadas con un modelo de paseo aleatorio sin tendencia y la volatilidad de los últimos
        20 días: no incluyen el sesgo de las noticias ni eventos inesperados.{' '}
        <Link to="/metodologia#zonas" className="text-sky-400 hover:underline">
          Ver fórmulas
        </Link>
      </p>
    </div>
  )
}

function Stat({ label, value, hint, warn = false }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <div className="glass-inset rounded-xl px-3 py-2">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${warn ? 'text-amber-300' : 'text-slate-100'}`}>{value}</dd>
      {hint && <dd className="text-xs text-slate-500">{hint}</dd>}
    </div>
  )
}

function RangeBlock({ ranges, price }: { ranges: HorizonRanges; price: number }) {
  const { horizon, range68, range95 } = ranges
  // Barra visual: el rango del 95 % ocupa todo el ancho.
  const span = range95.high - range95.low
  const pos = (p: number) => `${String(((p - range95.low) / span) * 100)}%`

  return (
    <div className="glass-inset rounded-xl p-3">
      <p className="text-sm font-medium text-slate-200">
        {horizon.label}{' '}
        <span className="text-xs font-normal text-slate-500">(t = {horizon.days.toFixed(2)} días)</span>
      </p>
      <div className="relative mt-3 h-3 rounded-full bg-white/10" aria-hidden="true">
        <div
          className="absolute inset-y-0 rounded-full bg-sky-500/40"
          style={{ left: pos(range68.low), width: `${String(((range68.high - range68.low) / span) * 100)}%` }}
        />
        <div className="absolute inset-y-[-3px] w-0.5 bg-white" style={{ left: pos(price) }} />
      </div>
      <dl className="mt-2 space-y-1 text-xs tabular-nums">
        <div className="flex justify-between">
          <dt className="text-sky-300">{pct(PROB_1_SIGMA)} (±1σ)</dt>
          <dd className="text-slate-200">
            {fmt(range68.low)} – {fmt(range68.high)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-400">{pct(PROB_2_SIGMA)} (±2σ)</dt>
          <dd className="text-slate-300">
            {fmt(range95.low)} – {fmt(range95.high)}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function LevelLadder({ levels, price }: { levels: ForecastLevel[]; price: number }) {
  // Insertamos el precio actual en su posición dentro de la escalera.
  const rows: (ForecastLevel | 'PRICE')[] = []
  let inserted = false
  for (const level of levels) {
    if (!inserted && level.price < price) {
      rows.push('PRICE')
      inserted = true
    }
    rows.push(level)
  }
  if (!inserted) rows.push('PRICE')

  return (
    <ol className="space-y-1.5">
      {rows.map((row) =>
        row === 'PRICE' ? (
          <li
            key="price"
            className="flex items-center justify-between rounded-lg border border-dashed border-slate-500 px-3 py-1.5 text-sm"
          >
            <span className="font-semibold text-white">Precio actual</span>
            <span className="font-semibold tabular-nums text-white">{fmt(price)}</span>
          </li>
        ) : (
          <li key={row.name} className="glass-inset rounded-lg px-3 py-1.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="w-8 font-semibold text-slate-200">{row.name}</span>
                {row.role && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset ${ROLE_STYLE[row.role]}`}>
                    {roleLabel(row.role)}
                  </span>
                )}
              </span>
              <span className="tabular-nums text-slate-200">{fmt(row.price)}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
              <span className="w-16 tabular-nums">{signedPips(row.distancePips)} pips</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full rounded-full bg-sky-400" style={{ width: pct(row.touchProbability).replace(' ', '') }} />
              </div>
              <span className="w-10 text-right tabular-nums text-slate-300">{pct(row.touchProbability)}</span>
            </div>
          </li>
        ),
      )}
    </ol>
  )
}

function AgreementBadge({ agreement }: { agreement: ForecastResult['agreement'] }) {
  if (agreement === 'COINCIDEN') {
    return (
      <p className="flex gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-emerald-300">
        <RiCheckboxCircleLine size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
        Noticias y técnica coinciden: la señal es más consistente.
      </p>
    )
  }
  if (agreement === 'DIFIEREN') {
    return (
      <p className="flex gap-2 rounded-lg bg-orange-500/10 px-3 py-2 text-orange-300">
        <RiErrorWarningLine size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
        Noticias y técnica apuntan en direcciones distintas: señal poco consistente.
      </p>
    )
  }
  return <p className="text-slate-500">Sin señal clara en alguna de las dos lecturas para compararlas.</p>
}

/** Una línea con el historial de aciertos y enlace a /aciertos. */
function TrackRecordSummary({ stats }: { stats: TrackingStats }) {
  const { direction, evaluated, pending } = stats
  const text =
    evaluated === 0
      ? `Predicción de hoy guardada para medir aciertos${pending > 1 ? ` (${String(pending)} pendientes)` : ''}: se evaluará al cerrar la sesión.`
      : `Historial: dirección acertada en ${String(direction.hits)} de ${String(direction.total)} sesiones` +
        (direction.total ? ` (${pct(direction.hits / direction.total)})` : '') +
        (pending ? ` · ${String(pending)} pendiente${pending === 1 ? '' : 's'}` : '') +
        '.'
  return (
    <p className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-sm text-slate-300">
      <span className="flex items-center gap-2">
        <RiBarChartBoxLine size={16} aria-hidden="true" className="shrink-0 text-sky-400" />
        {text}
      </span>
      <Link
        to="/aciertos"
        className="inline-flex items-center gap-1 font-semibold text-sky-400 hover:text-sky-300 hover:underline"
      >
        Ver aciertos <RiArrowRightLine size={16} aria-hidden="true" className="shrink-0" />
      </Link>
    </p>
  )
}

function ForecastSkeleton() {
  return (
    <div className="space-y-4" aria-label="Cargando zonas probables">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    </div>
  )
}
