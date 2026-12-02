import {
  RiCheckLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiFocus3Line,
  RiForbid2Line,
  RiHourglassLine,
  type RemixiconComponentType,
} from '@remixicon/react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Card } from '@/shared/ui/Card'
import { VerdictTag } from '@/features/verdict/components/VerdictTag'
import { useMarketData } from '@/features/market-data/hooks/useMarketData'
import {
  EXPECTED_RANGE68,
  EXPECTED_RANGE95,
  MIN_RELIABLE_SAMPLE,
  type Prediction,
  type RaceResult,
  type Ratio,
  type TrackingStats,
} from '@/features/tracking/lib/tracking'
import { useTimeZone } from '@/shared/hooks/useTimeZone'
import { dateTimeFormat } from '@/shared/lib/timeZone'

const pct = (x: number) => `${Math.round(x * 100)} %`
const rate = (r: Ratio) => (r.total ? pct(r.hits / r.total) : '—')
const fmt = (p: number) => p.toFixed(4)

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
})

const RACE_LABEL: Record<RaceResult, { label: string; Icon?: RemixiconComponentType; className: string }> = {
  OBJETIVO: { label: 'Objetivo primero', Icon: RiFocus3Line, className: 'text-emerald-300' },
  INVALIDACION: { label: 'Invalidación primero', Icon: RiForbid2Line, className: 'text-orange-300' },
  NINGUNO: { label: 'Ninguno tocado', className: 'text-slate-400' },
  AMBOS: { label: 'Ambos en la misma hora', className: 'text-slate-400' },
}

/** Resultado de la carrera objetivo vs. invalidación, con icono. */
function RaceCell({ race }: { race: RaceResult }) {
  const { label, Icon, className } = RACE_LABEL[race]
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
      {label}
    </span>
  )
}

/** Ruta "/aciertos": historial de predicciones guardadas y su evaluación. */
export function TrackRecordPage() {
  const { tracking } = useMarketData()
  const { stats, records, latestPending } = tracking
  const { timeZone, city } = useTimeZone()
  // Las sesiones se evalúan a las 00:00 UTC: esa hora en la zona del usuario.
  const utcMidnight = new Date(Date.UTC(2000, 0, 1))
  const evaluationTime = dateTimeFormat(timeZone, { hour: '2-digit', minute: '2-digit', hour12: false }).format(utcMidnight)

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Medición de aciertos</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Cada sesión se guarda en este navegador una foto de la predicción (veredicto, rangos, niveles y
          probabilidades). Al cerrar la sesión se compara con lo que hizo el precio usando velas de 1 hora{' '}
          <strong>posteriores</strong> a la foto.
        </p>
      </header>

      {latestPending && (
        <p className="flex gap-2 rounded-lg border border-sky-900/60 bg-sky-950/30 px-3 py-2 text-sm text-sky-200">
          <RiHourglassLine size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
          <span>
            Predicción del {dateFormatter.format(new Date(latestPending.windowStart))} guardada (
            <VerdictTag verdict={latestPending.verdict} size={14} className="align-middle" /> desde{' '}
            {fmt(latestPending.price)}). Se evaluará cuando termine la sesión (00:00 UTC).
          </span>
        </p>
      )}

      {stats.evaluated === 0 ? (
        <Card title="Aún no hay predicciones evaluadas">
          <p className="text-sm text-slate-400">
            La primera evaluación aparecerá cuando termine la sesión de la primera predicción guardada. Vuelve a
            abrir FX Pulse después de las 00:00 UTC ({evaluationTime} en {city}). Cuantos más días se acumulen, más fiables
            serán los porcentajes.
          </p>
        </Card>
      ) : (
        <>
          {stats.evaluated < MIN_RELIABLE_SAMPLE && (
            <p className="flex gap-2 rounded-lg border border-amber-900/60 bg-amber-950/20 px-3 py-2 text-sm text-amber-200">
              <RiErrorWarningLine size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
              Solo {stats.evaluated} {stats.evaluated === 1 ? 'sesión evaluada' : 'sesiones evaluadas'}: con menos de{' '}
              {MIN_RELIABLE_SAMPLE} los porcentajes cambian mucho con cada día y son poco fiables.
            </p>
          )}
          <KpiTiles stats={stats} />
          <div className="grid gap-4 lg:grid-cols-2">
            <BreakdownCard stats={stats} />
            <CalibrationCard stats={stats} />
          </div>
        </>
      )}

      <HistoryCard records={records} onClear={tracking.clear} />

      <p className="text-xs text-slate-500">
        El historial se guarda solo en este navegador (no se envía a ningún servidor). Las velas de 1 hora cubren
        el último mes: una predicción que no se evalúe en ese plazo se marca como caducada.{' '}
        <Link to="/metodologia#zonas" className="text-sky-400 hover:underline">
          Cómo se calculan las probabilidades
        </Link>
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Tile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-100">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  )
}

function KpiTiles({ stats }: { stats: TrackingStats }) {
  const raceTotal = stats.race.target + stats.race.invalidation + stats.race.none + stats.race.both
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        label="Acierto de dirección"
        value={rate(stats.direction)}
        detail={`${String(stats.direction.hits)} de ${String(stats.direction.total)} sesiones con veredicto · azar ≈ 50 %`}
      />
      <Tile
        label="Cuando noticias y técnica coinciden"
        value={rate(stats.byAgreement.COINCIDEN)}
        detail={`${String(stats.byAgreement.COINCIDEN.total)} sesiones · cuando difieren: ${rate(stats.byAgreement.DIFIEREN)}`}
      />
      <Tile
        label="Cierres dentro del rango 68 %"
        value={rate(stats.range68)}
        detail={`Esperado ${pct(EXPECTED_RANGE68)} · rango 95 %: ${rate(stats.range95)} (esperado ${pct(EXPECTED_RANGE95)})`}
      />
      <Tile
        label="Objetivo antes que invalidación"
        value={raceTotal ? pct(stats.race.target / raceTotal) : '—'}
        detail={
          stats.race.avgPredicted === null
            ? 'Sin sesiones con objetivo e invalidación'
            : `Predicho en promedio: ${pct(stats.race.avgPredicted)} · ${String(raceTotal)} sesiones`
        }
      />
    </div>
  )
}

function BreakdownCard({ stats }: { stats: TrackingStats }) {
  const rows: [string, ReactNode, Ratio][] = [
    ['alcista', <VerdictTag verdict="ALCISTA" label="Alcista (cierra por encima)" />, stats.byVerdict.ALCISTA],
    ['bajista', <VerdictTag verdict="BAJISTA" label="Bajista (cierra por debajo)" />, stats.byVerdict.BAJISTA],
    ['rango', <VerdictTag verdict="RANGO" label="Rango (cierra dentro del 68 %)" />, stats.byVerdict.RANGO],
    ['coinciden', 'Noticias y técnica coinciden', stats.byAgreement.COINCIDEN],
    ['difieren', 'Noticias y técnica difieren', stats.byAgreement.DIFIEREN],
    ['sin-senal', 'Sin señal técnica para comparar', stats.byAgreement.SIN_SEÑAL],
  ]
  const race = stats.race
  return (
    <Card title="Aciertos por tipo de lectura">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="pb-2 font-medium">Lectura</th>
            <th className="pb-2 text-right font-medium">Aciertos</th>
            <th className="pb-2 text-right font-medium">%</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {rows.map(([key, label, r]) => (
            <tr key={key}>
              <td className="py-2 text-slate-300">{label}</td>
              <td className="py-2 text-right tabular-nums text-slate-400">
                {r.hits} / {r.total}
              </td>
              <td className="py-2 text-right font-semibold tabular-nums text-slate-100">{rate(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-slate-500">
        Carrera objetivo vs. invalidación: {race.target} objetivo primero · {race.invalidation} invalidación primero
        · {race.none} ninguno · {race.both} en la misma hora (no se sabe el orden).
      </p>
    </Card>
  )
}

function CalibrationCard({ stats }: { stats: TrackingStats }) {
  return (
    <Card title="Calibración de las probabilidades">
      <p className="mb-3 text-xs text-slate-400">
        Si las probabilidades de “tocar un nivel” están bien calibradas, lo que se predijo con un 30 % debería
        ocurrir cerca del 30 % de las veces.
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="pb-2 font-medium">Predicho</th>
            <th className="pb-2 text-right font-medium">Media predicha</th>
            <th className="pb-2 text-right font-medium">Ocurrió</th>
            <th className="pb-2 text-right font-medium">Niveles</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {stats.calibration.map((b) => {
            const diff = b.observed - b.predicted
            return (
              <tr key={b.label}>
                <td className="py-2 text-slate-300">{b.label}</td>
                <td className="py-2 text-right tabular-nums text-slate-400">{pct(b.predicted)}</td>
                <td className="py-2 text-right font-semibold tabular-nums text-slate-100">
                  {pct(b.observed)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({diff >= 0 ? '+' : ''}
                    {Math.round(diff * 100)})
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums text-slate-400">{b.count}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {stats.brier !== null && (
        <p className="mt-4 text-xs text-slate-400">
          Puntuación de Brier: <strong className="text-slate-100">{stats.brier.toFixed(3)}</strong> (0 = perfecto;
          decir siempre “50 %” daría 0,250). Más bajo es mejor.
        </p>
      )}
    </Card>
  )
}

function StatusCell({ record }: { record: Prediction }) {
  if (record.expired) return <span className="text-slate-500">Caducada</span>
  if (!record.outcome)
    return (
      <span className="inline-flex items-center gap-1 text-slate-400">
        <RiHourglassLine size={16} aria-hidden="true" className="shrink-0" /> Pendiente
      </span>
    )
  const hit = record.outcome.directionHit
  if (hit === null) return <span className="text-slate-400">Evaluada</span>
  return hit ? (
    <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
      <RiCheckLine size={16} aria-hidden="true" className="shrink-0" /> Acierto
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
      <RiCloseLine size={16} aria-hidden="true" className="shrink-0" /> Fallo
    </span>
  )
}

function HistoryCard({ records, onClear }: { records: readonly Prediction[]; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const rows = [...records].reverse()

  const clearButton =
    records.length === 0 ? null : confirming ? (
      <span className="flex items-center gap-2 text-xs">
        <span className="text-slate-400">¿Borrar todo el historial?</span>
        <button
          type="button"
          onClick={() => {
            onClear()
            setConfirming(false)
          }}
          className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500"
        >
          Sí, borrar
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false)
          }}
          className="rounded-md px-2 py-1 text-slate-300 hover:bg-slate-800"
        >
          Cancelar
        </button>
      </span>
    ) : (
      <button
        type="button"
        onClick={() => {
          setConfirming(true)
        }}
        className="rounded-md px-2 py-1 text-xs text-slate-400 ring-1 ring-slate-700 hover:bg-slate-800"
      >
        Borrar historial
      </button>
    )

  return (
    <Card title={`Historial (${String(records.length)})`} action={clearButton}>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">Todavía no hay predicciones guardadas.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Sesión</th>
                <th className="pb-2 font-medium">Lectura</th>
                <th className="pb-2 text-right font-medium">Precio</th>
                <th className="pb-2 text-right font-medium">Cierre</th>
                <th className="pb-2 pl-4 font-medium">Objetivo vs. invalidación</th>
                <th className="pb-2 font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 text-slate-300">{dateFormatter.format(new Date(r.windowStart))}</td>
                  <td className="py-2 text-slate-300">
                    <VerdictTag verdict={r.verdict} size={14} label={r.verdict === 'SIN_DATOS' ? 'Sin datos' : undefined} />{' '}
                    {r.verdict !== 'SIN_DATOS' && <span className="text-xs text-slate-500">{r.confidence} %</span>}
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-300">{fmt(r.price)}</td>
                  <td className="py-2 text-right tabular-nums text-slate-300">
                    {r.outcome ? fmt(r.outcome.close) : '—'}
                  </td>
                  <td className="py-2 pl-4 text-slate-400">
                    {r.outcome?.race ? <RaceCell race={r.outcome.race} /> : r.target ? '—' : 'Sin objetivo'}
                  </td>
                  <td className="py-2">
                    <StatusCell record={r} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
