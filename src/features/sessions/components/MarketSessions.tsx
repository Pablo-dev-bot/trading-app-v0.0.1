import { RiPauseCircleLine, RiPulseLine } from '@remixicon/react'
import { useNow } from '@/shared/hooks/useNow'
import { useTimeZone } from '@/shared/hooks/useTimeZone'
import { dateTimeFormat } from '@/shared/lib/timeZone'
import { TimeZoneSelect } from '@/shared/ui/TimeZoneSelect'
import {
  formatCountdown,
  isForexOpen,
  londonNewYorkOverlaps,
  marketPhase,
  sessionIntervals,
  sessionStatuses,
  upcomingKeyTimes,
  zonedParts,
  zonedTimeToUtc,
  type Interval,
} from '@/features/sessions/lib/sessions'
import { Card } from '@/shared/ui/Card'
import { InfoNote } from '@/shared/ui/InfoNote'
import { RollingDigits } from '@/shared/ui/RollingDigits'

const DAY_MS = 86_400_000

const clockFormat = (timeZone: string) =>
  dateTimeFormat(timeZone, { hour: '2-digit', minute: '2-digit', hour12: false })

/** "Hoy", "Mañana" o el día de la semana (en la zona horaria del usuario). */
function dayLabel(date: Date, now: Date, timeZone: string): string {
  const a = zonedParts(date, timeZone)
  const b = zonedParts(now, timeZone)
  const diff = Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / DAY_MS)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  return dateTimeFormat(timeZone, { weekday: 'short' }).format(date)
}

/** Segmentos de un intervalo dentro del día [dayStart, dayStart + 24 h), en % del ancho. */
function segments(intervals: readonly Interval[], dayStart: number): { left: number; width: number }[] {
  const dayEnd = dayStart + DAY_MS
  return intervals
    .map((i) => {
      const start = Math.max(i.start.getTime(), dayStart)
      const end = Math.min(i.end.getTime(), dayEnd)
      return end > start ? { left: ((start - dayStart) / DAY_MS) * 100, width: ((end - start) / DAY_MS) * 100 } : null
    })
    .filter((s): s is { left: number; width: number } => s !== null)
}

const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24]

/** Tarjeta "Sesiones del mercado": reloj, sesiones abiertas, línea de 24 h y horas clave. */
export function MarketSessions() {
  const now = useNow()
  const { timeZone, city, offsetLabel } = useTimeZone()
  const fmtClock = clockFormat(timeZone)
  const forexOpen = isForexOpen(now)
  const statuses = sessionStatuses(now)
  const phase = marketPhase(statuses, forexOpen)

  // Día actual en la zona del usuario (00:00 → 24:00).
  const today = zonedParts(now, timeZone)
  const dayStart = zonedTimeToUtc(today.year, today.month, today.day, 0, 0, timeZone).getTime()
  const dayStartDate = new Date(dayStart)
  const dayEndDate = new Date(dayStart + DAY_MS)
  const nowPct = ((now.getTime() - dayStart) / DAY_MS) * 100

  const rows = [
    ...statuses.map((s) => ({
      key: s.session.id,
      label: s.session.name,
      sub: `${s.localTime} local`,
      open: s.open,
      status: s.open ? `Cierra ${formatCountdown(s.next.getTime() - now.getTime())}` : `Abre ${formatCountdown(s.next.getTime() - now.getTime())}`,
      segs: segments(sessionIntervals(s.session, dayStartDate, dayEndDate), dayStart),
      overlap: false,
    })),
    {
      key: 'OVERLAP',
      label: 'Londres + NY',
      sub: 'solapamiento',
      open: statuses.filter((s) => s.open && (s.session.id === 'LONDON' || s.session.id === 'NEW_YORK')).length === 2,
      status: 'Máxima liquidez',
      segs: segments(londonNewYorkOverlaps(dayStartDate, dayEndDate), dayStart),
      overlap: true,
    },
  ]

  const keyTimes = upcomingKeyTimes(now)

  return (
    <Card title="Sesiones del mercado" action={<TimeZoneSelect />}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Estado + línea de 24 h */}
        <section aria-label="Sesiones de hoy" className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              {/* Reloj con dígitos que ruedan al cambiar (cada minuto o al cambiar de zona horaria) */}
              <p className="text-3xl font-semibold tabular-nums text-slate-100">
                <RollingDigits value={fmtClock.format(now)} />
              </p>
              <p className="text-xs capitalize text-slate-400">{dateTimeFormat(timeZone, { weekday: 'long', day: 'numeric', month: 'long' }).format(now)} · {city} (
                {offsetLabel})</p>
            </div>
            <p
              className={`glass-inset flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${forexOpen ? 'text-slate-200' : 'text-slate-400'}`}
            >
              {forexOpen ? (
                <RiPulseLine size={16} aria-hidden="true" className="shrink-0 text-emerald-400" />
              ) : (
                <RiPauseCircleLine size={16} aria-hidden="true" className="shrink-0 text-slate-400" />
              )}
              {phase}
            </p>
          </div>

          <div className="space-y-2">
            {rows.map((row) => (
              <div key={row.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_8.5rem]">
                <div className="leading-tight">
                  <p className={`text-sm font-medium ${row.open ? 'text-slate-100' : 'text-slate-400'}`}>
                    {row.open && <span className="sr-only">Abierta: </span>}
                    {row.label}
                  </p>
                  <p className="text-xs text-slate-500">{row.sub}</p>
                </div>
                <div className="relative h-5 rounded bg-white/5" aria-hidden="true">
                  {/* Clave estable (orden en el día): al cambiar de zona horaria la barra se desliza y
                      cambia de ancho hasta su nueva posición en vez de recrearse. Las que aparecen
                      lo hacen con un fundido (starting:). Pocas barras: animar left/width es barato. */}
                  {row.segs.map((s, index) => (
                    <div
                      key={index}
                      className={`absolute inset-y-0.5 rounded-sm transition-[left,width,opacity,background-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] starting:opacity-0 motion-reduce:transition-none ${
                        row.overlap
                          ? 'bg-slate-300/45'
                          : row.open
                            ? 'bg-sky-500/80'
                            : 'bg-slate-600/60'
                      }`}
                      style={{ left: `${String(s.left)}%`, width: `${String(s.width)}%` }}
                    />
                  ))}
                  {/* Línea "Ahora": se desliza al cambiar de zona horaria y avanza suave con el tiempo */}
                  <div
                    className="absolute -inset-y-1 w-0.5 bg-white transition-[left] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    style={{ left: `${String(nowPct)}%` }}
                  />
                </div>
                <p className={`hidden text-xs sm:block ${row.open ? 'text-slate-200' : 'text-slate-500'}`}>
                  {row.overlap ? (row.open ? 'Ahora: máxima liquidez' : 'Más liquidez del día') : row.status}
                </p>
              </div>
            ))}
            {/* Eje horario */}
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_8.5rem]">
              <span />
              <div className="relative h-4 text-[10px] tabular-nums text-slate-500">
                {HOUR_TICKS.map((h) => (
                  <span
                    key={h}
                    className="absolute -translate-x-1/2"
                    style={{ left: `${String((h / 24) * 100)}%` }}
                  >
                    {String(h).padStart(2, '0')}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400" aria-label="Leyenda">
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-4 rounded-sm bg-sky-500/80" aria-hidden="true" /> Abierta ahora
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-4 rounded-sm bg-slate-600/60" aria-hidden="true" /> Horario de hoy
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-4 rounded-sm bg-slate-300/45" aria-hidden="true" /> Solapamiento
              Londres–NY
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-0.5 bg-white" aria-hidden="true" /> Ahora
            </li>
          </ul>
        </section>

        {/* Horas clave */}
        <section aria-labelledby="key-times" className="min-w-0">
          <h3 id="key-times" className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Horas clave para el EUR/USD
          </h3>
          <ol className="divide-y divide-slate-800">
            {keyTimes.map(({ def, at }) => (
              <li key={def.id} className="py-2" title={def.detail}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium text-slate-200">{def.name}</p>
                  <p className="shrink-0 text-sm tabular-nums text-slate-100">
                    <span className="text-xs text-slate-500">{dayLabel(at, now, timeZone)} </span>
                    {fmtClock.format(at)}
                  </p>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-xs text-slate-500">
                  <p className="min-w-0">{def.detail}</p>
                  <p className="shrink-0 tabular-nums">{formatCountdown(at.getTime() - now.getTime())}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <InfoNote label="Sobre los horarios" className="mt-3">
        Horarios habituales de cada centro en su hora local, convertidos a tu zona horaria ({city}, {offsetLabel}) con
        el horario de verano de cada país. Puedes cambiarla con el selector de arriba. Las decisiones de la Fed y del BCE solo ocurren en días de reunión; consulta el calendario económico.
      </InfoNote>
    </Card>
  )
}
