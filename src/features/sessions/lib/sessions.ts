/**
 * Sesiones del mercado forex y horas clave (funciones puras).
 *
 * Cada sesión se define en la HORA LOCAL de su centro financiero y se convierte con la zona
 * horaria IANA correspondiente, así que los cambios de horario de verano (Londres, Nueva York,
 * Sídney) se aplican solos. Para mostrarlas se convierten a la zona horaria del usuario
 * (ver shared/hooks/useTimeZone).
 *
 * El mercado forex abre el domingo a las 17:00 de Nueva York y cierra el viernes a las 17:00
 * de Nueva York.
 */

export type SessionId = 'SYDNEY' | 'TOKYO' | 'LONDON' | 'NEW_YORK'

export interface SessionDef {
  id: SessionId
  name: string
  timeZone: string
  /** Hora local de apertura y cierre (HH, MM). */
  open: [number, number]
  close: [number, number]
}

/** Horarios habituales de las cuatro grandes sesiones (hora local de cada centro). */
export const SESSIONS: readonly SessionDef[] = [
  { id: 'SYDNEY', name: 'Sídney', timeZone: 'Australia/Sydney', open: [7, 0], close: [16, 0] },
  { id: 'TOKYO', name: 'Tokio', timeZone: 'Asia/Tokyo', open: [9, 0], close: [18, 0] },
  { id: 'LONDON', name: 'Londres', timeZone: 'Europe/London', open: [8, 0], close: [17, 0] },
  { id: 'NEW_YORK', name: 'Nueva York', timeZone: 'America/New_York', open: [8, 0], close: [17, 0] },
]

export interface KeyTimeDef {
  id: string
  name: string
  detail: string
  timeZone: string
  time: [number, number]
  /** Ciudad de referencia para mostrar la hora local. */
  city: string
}

/** Horas clave para el EUR/USD (en hora local de su centro; se muestran en la zona del usuario). */
export const KEY_TIMES: readonly KeyTimeDef[] = [
  {
    id: 'london-open',
    name: 'Apertura de Londres',
    detail: 'Empieza la sesión europea: sube la liquidez del EUR/USD.',
    timeZone: 'Europe/London',
    time: [8, 0],
    city: 'Londres',
  },
  {
    id: 'eu-data',
    name: 'Datos de la eurozona',
    detail: 'IPC preliminar, PMI, Ifo, ZEW… suelen publicarse entre las 10:00 y las 11:00 de Fráncfort.',
    timeZone: 'Europe/Berlin',
    time: [10, 0],
    city: 'Fráncfort',
  },
  {
    id: 'us-data',
    name: 'Datos de EE.UU.',
    detail: 'Empleo (NFP), IPC, ventas minoristas, PIB: casi siempre a las 8:30 de Nueva York.',
    timeZone: 'America/New_York',
    time: [8, 30],
    city: 'Nueva York',
  },
  {
    id: 'ecb-decision',
    name: 'Decisión del BCE',
    detail: 'Solo en días de reunión (cada ~6 semanas). Rueda de prensa de Lagarde a las 14:45.',
    timeZone: 'Europe/Berlin',
    time: [14, 15],
    city: 'Fráncfort',
  },
  {
    id: 'london-fix',
    name: 'Fixing de Londres (WM/R)',
    detail: 'Precio de referencia oficial: movimientos bruscos por órdenes de fondos alrededor de esta hora.',
    timeZone: 'Europe/London',
    time: [16, 0],
    city: 'Londres',
  },
  {
    id: 'fed-decision',
    name: 'Decisión de la Fed (FOMC)',
    detail: 'Solo en días de reunión (8 al año). Rueda de prensa de Powell a las 14:30.',
    timeZone: 'America/New_York',
    time: [14, 0],
    city: 'Nueva York',
  },
  {
    id: 'ny-close',
    name: 'Cierre diario del forex',
    detail: 'Cierre de la vela diaria y "rollover" (cobro/pago de swaps). Baja la liquidez.',
    timeZone: 'America/New_York',
    time: [17, 0],
    city: 'Nueva York',
  },
]

const MINUTE = 60_000
const DAY = 86_400_000

/* ------------------------------------------------------------------ */
/* Conversión de zonas horarias                                         */
/* ------------------------------------------------------------------ */

export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  /** 0 = domingo … 6 = sábado. */
  weekday: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
    })
    formatters.set(timeZone, f)
  }
  return f
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Fecha y hora "de reloj" de un instante en una zona horaria. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = formatterFor(timeZone).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: WEEKDAYS.indexOf(get('weekday')),
  }
}

/** Desfase (ms) de una zona respecto a UTC en un instante dado (p. ej. America/Bogota = −5 h). */
export function timeZoneOffset(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  const truncated = Math.floor(date.getTime() / MINUTE) * MINUTE
  return asUtc - truncated
}

/**
 * Instante UTC que corresponde a una hora de reloj local (año, mes, día, HH:MM) en una zona.
 * Se recalcula el desfase en el resultado para acertar en los días de cambio de horario.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  let result = guess - timeZoneOffset(new Date(guess), timeZone)
  result = guess - timeZoneOffset(new Date(result), timeZone)
  return new Date(result)
}

/* ------------------------------------------------------------------ */
/* Mercado abierto / cerrado                                            */
/* ------------------------------------------------------------------ */

/** ¿Está abierto el mercado forex? (cerrado del viernes 17:00 al domingo 17:00 de Nueva York). */
export function isForexOpen(now: Date): boolean {
  const ny = zonedParts(now, 'America/New_York')
  const minutes = ny.hour * 60 + ny.minute
  if (ny.weekday === 6) return false // sábado
  if (ny.weekday === 5 && minutes >= 17 * 60) return false // viernes desde las 17:00
  if (ny.weekday === 0 && minutes < 17 * 60) return false // domingo antes de las 17:00
  return true
}

/* ------------------------------------------------------------------ */
/* Intervalos de sesión                                                 */
/* ------------------------------------------------------------------ */

export interface Interval {
  start: Date
  end: Date
}

/** Sesión de un día concreto (fecha local de su centro). Las sesiones solo existen de lunes a viernes. */
function sessionOnLocalDay(session: SessionDef, year: number, month: number, day: number): Interval | null {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  if (weekday === 0 || weekday === 6) return null
  return {
    start: zonedTimeToUtc(year, month, day, session.open[0], session.open[1], session.timeZone),
    end: zonedTimeToUtc(year, month, day, session.close[0], session.close[1], session.timeZone),
  }
}

/** Todas las apariciones de una sesión que se cruzan con [from, to). */
export function sessionIntervals(session: SessionDef, from: Date, to: Date): Interval[] {
  const out: Interval[] = []
  // Recorremos los días locales del centro con un margen de un día por cada lado.
  for (let t = from.getTime() - DAY; t <= to.getTime() + DAY; t += DAY) {
    const p = zonedParts(new Date(t), session.timeZone)
    const interval = sessionOnLocalDay(session, p.year, p.month, p.day)
    if (interval && interval.end > from && interval.start < to) {
      if (!out.some((i) => i.start.getTime() === interval.start.getTime())) out.push(interval)
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** Solapamiento Londres–Nueva York (la franja de más liquidez del EUR/USD) en [from, to). */
export function londonNewYorkOverlaps(from: Date, to: Date): Interval[] {
  const london = SESSIONS.find((s) => s.id === 'LONDON')
  const newYork = SESSIONS.find((s) => s.id === 'NEW_YORK')
  if (!london || !newYork) return []
  const out: Interval[] = []
  for (const l of sessionIntervals(london, from, to)) {
    for (const n of sessionIntervals(newYork, from, to)) {
      const start = Math.max(l.start.getTime(), n.start.getTime())
      const end = Math.min(l.end.getTime(), n.end.getTime())
      if (start < end) out.push({ start: new Date(start), end: new Date(end) })
    }
  }
  return out
}

export interface SessionStatus {
  session: SessionDef
  open: boolean
  /** Si está abierta: cuándo cierra. Si está cerrada: cuándo abre la próxima vez. */
  next: Date
  /** Hora local actual en el centro financiero (HH:MM). */
  localTime: string
  /** Intervalo de hoy (o el próximo) para dibujarlo. */
  current: Interval
}

function hhmm(parts: { hour: number; minute: number }): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`
}

/** Estado de cada sesión en el instante `now`. */
export function sessionStatuses(now: Date): SessionStatus[] {
  const horizon = new Date(now.getTime() + 4 * DAY) // cubre fines de semana largos
  return SESSIONS.map((session) => {
    const intervals = sessionIntervals(session, new Date(now.getTime() - DAY), horizon)
    const active = intervals.find((i) => i.start <= now && now < i.end)
    const upcoming = intervals.find((i) => i.start > now)
    const current = active ?? upcoming ?? { start: now, end: now }
    return {
      session,
      open: active !== undefined,
      next: active ? active.end : (upcoming?.start ?? now),
      localTime: hhmm(zonedParts(now, session.timeZone)),
      current,
    }
  })
}

/** Nombre de la fase del día según las sesiones abiertas. */
export function marketPhase(statuses: readonly SessionStatus[], forexOpen: boolean): string {
  if (!forexOpen) return 'Mercado cerrado (fin de semana)'
  const open = new Set(statuses.filter((s) => s.open).map((s) => s.session.id))
  if (open.has('LONDON') && open.has('NEW_YORK')) return 'Solapamiento Londres–Nueva York: máxima liquidez para el EUR/USD'
  if (open.has('LONDON')) return 'Sesión europea: buena liquidez para el EUR/USD'
  if (open.has('NEW_YORK')) return 'Sesión americana (Londres ya cerró): la liquidez va bajando'
  if (open.has('TOKYO') || open.has('SYDNEY')) return 'Sesión asiática: el EUR/USD suele moverse poco'
  return 'Entre sesiones: liquidez baja'
}

/* ------------------------------------------------------------------ */
/* Horas clave                                                          */
/* ------------------------------------------------------------------ */

export interface KeyTimeOccurrence {
  def: KeyTimeDef
  /** Próxima vez (en día hábil) a partir de `now`. */
  at: Date
}

/** Próxima ocurrencia (lunes a viernes, hora local del centro) de cada hora clave, ordenadas. */
export function upcomingKeyTimes(now: Date): KeyTimeOccurrence[] {
  return KEY_TIMES.map((def) => {
    for (let i = 0; i < 8; i++) {
      const p = zonedParts(new Date(now.getTime() + i * DAY), def.timeZone)
      const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
      if (weekday === 0 || weekday === 6) continue
      const at = zonedTimeToUtc(p.year, p.month, p.day, def.time[0], def.time[1], def.timeZone)
      if (at > now) return { def, at }
    }
    return { def, at: now }
  }).sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** "en 2 h 15 min" / "en 40 min". */
export function formatCountdown(ms: number): string {
  // Redondeo hacia arriba: si faltan 30 s, se muestra "en 1 min" (no "en 0 min").
  const totalMin = Math.max(0, Math.ceil(ms / MINUTE))
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const minutes = totalMin % 60
  if (days > 0) return `en ${String(days)} d ${String(hours)} h`
  if (hours > 0) return `en ${String(hours)} h ${String(minutes).padStart(2, '0')} min`
  return `en ${String(minutes)} min`
}
