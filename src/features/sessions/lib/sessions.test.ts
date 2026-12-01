import { describe, expect, it } from 'vitest'
import {
  formatCountdown,
  isForexOpen,
  londonNewYorkOverlaps,
  marketPhase,
  sessionIntervals,
  sessionStatuses,
  SESSIONS,
  timeZoneOffset,
  upcomingKeyTimes,
  zonedParts,
  zonedTimeToUtc,
} from './sessions'

const iso = (d: Date) => d.toISOString()
const session = (id: string) => {
  const s = SESSIONS.find((x) => x.id === id)
  if (!s) throw new Error(id)
  return s
}

describe('zonas horarias y horario de verano', () => {
  it('Bogotá es UTC−5 todo el año', () => {
    expect(timeZoneOffset(new Date('2026-01-15T12:00:00Z'), 'America/Bogota')).toBe(-5 * 3_600_000)
    expect(timeZoneOffset(new Date('2026-07-15T12:00:00Z'), 'America/Bogota')).toBe(-5 * 3_600_000)
  })

  it('Londres 08:00 = 08:00 UTC en invierno y 07:00 UTC en verano', () => {
    expect(iso(zonedTimeToUtc(2026, 12, 1, 8, 0, 'Europe/London'))).toBe('2026-12-01T08:00:00.000Z')
    expect(iso(zonedTimeToUtc(2026, 7, 15, 8, 0, 'Europe/London'))).toBe('2026-07-15T07:00:00.000Z')
  })

  it('Nueva York 08:00 = 13:00 UTC en invierno y 12:00 UTC en verano', () => {
    expect(iso(zonedTimeToUtc(2026, 12, 1, 8, 0, 'America/New_York'))).toBe('2026-12-01T13:00:00.000Z')
    expect(iso(zonedTimeToUtc(2026, 7, 15, 8, 0, 'America/New_York'))).toBe('2026-07-15T12:00:00.000Z')
  })

  it('Sídney 07:00 en diciembre (horario de verano austral, UTC+11) = 20:00 UTC del día anterior', () => {
    expect(iso(zonedTimeToUtc(2026, 12, 1, 7, 0, 'Australia/Sydney'))).toBe('2026-11-30T20:00:00.000Z')
  })

  it('día de cambio de horario en EE.UU. (8 mar 2026): 08:00 ya es horario de verano', () => {
    expect(iso(zonedTimeToUtc(2026, 3, 9, 8, 0, 'America/New_York'))).toBe('2026-03-09T12:00:00.000Z')
    expect(iso(zonedTimeToUtc(2026, 3, 6, 8, 0, 'America/New_York'))).toBe('2026-03-06T13:00:00.000Z')
  })

  it('zonedParts devuelve el día de la semana local', () => {
    // Lunes 30/11 a las 23:00 UTC ya es martes en Tokio.
    const p = zonedParts(new Date('2026-11-30T23:00:00Z'), 'Asia/Tokyo')
    expect(p).toMatchObject({ day: 1, hour: 8, weekday: 2 })
  })
})

describe('mercado y sesiones', () => {
  it('forex cerrado del viernes 17:00 al domingo 17:00 de Nueva York', () => {
    expect(isForexOpen(new Date('2026-12-04T21:59:00Z'))).toBe(true) // viernes 16:59 NY
    expect(isForexOpen(new Date('2026-12-04T22:00:00Z'))).toBe(false) // viernes 17:00 NY
    expect(isForexOpen(new Date('2026-12-05T15:00:00Z'))).toBe(false) // sábado
    expect(isForexOpen(new Date('2026-12-06T21:59:00Z'))).toBe(false) // domingo 16:59 NY
    expect(isForexOpen(new Date('2026-12-06T22:00:00Z'))).toBe(true) // domingo 17:00 NY
  })

  it('las sesiones no existen en fin de semana local', () => {
    const london = session('LONDON')
    const weekend = sessionIntervals(london, new Date('2026-12-05T00:00:00Z'), new Date('2026-12-07T00:00:00Z'))
    expect(weekend).toEqual([])
  })

  it('solapamiento Londres–Nueva York en diciembre: 13:00–17:00 UTC (08:00–12:00 Bogotá)', () => {
    const overlaps = londonNewYorkOverlaps(new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z'))
    expect(overlaps.map((o) => [iso(o.start), iso(o.end)])).toEqual([
      ['2026-12-01T13:00:00.000Z', '2026-12-01T17:00:00.000Z'],
    ])
  })

  it('a finales de marzo, con EE.UU. ya en verano y Londres aún no, el solapamiento dura 5 h', () => {
    // 20/03/2026: Nueva York UTC−4, Londres UTC+0 → NY 12:00–21:00, Londres 08:00–17:00 UTC.
    const [o] = londonNewYorkOverlaps(new Date('2026-03-20T00:00:00Z'), new Date('2026-03-21T00:00:00Z'))
    expect(o && [iso(o.start), iso(o.end)]).toEqual(['2026-03-20T12:00:00.000Z', '2026-03-20T17:00:00.000Z'])
  })

  it('estado de las sesiones el martes 01/12 a las 14:00 UTC', () => {
    const now = new Date('2026-12-01T14:00:00Z')
    const byId = Object.fromEntries(sessionStatuses(now).map((s) => [s.session.id, s]))
    expect(byId.LONDON?.open).toBe(true)
    expect(byId.NEW_YORK?.open).toBe(true)
    expect(byId.TOKYO?.open).toBe(false)
    expect(iso(byId.LONDON?.next ?? now)).toBe('2026-12-01T17:00:00.000Z') // cierra
    expect(iso(byId.TOKYO?.next ?? now)).toBe('2026-12-02T00:00:00.000Z') // abre (09:00 Tokio)
    expect(byId.LONDON?.localTime).toBe('14:00')
    expect(marketPhase(sessionStatuses(now), true)).toContain('Solapamiento')
  })

  it('el viernes por la noche la próxima apertura es la del lunes', () => {
    const now = new Date('2026-12-04T23:00:00Z')
    const london = sessionStatuses(now).find((s) => s.session.id === 'LONDON')
    expect(london?.open).toBe(false)
    expect(iso(london?.next ?? now)).toBe('2026-12-07T08:00:00.000Z')
    expect(marketPhase(sessionStatuses(now), isForexOpen(now))).toContain('cerrado')
  })
})

describe('horas clave', () => {
  it('se ordenan por la próxima ocurrencia y saltan el fin de semana', () => {
    const now = new Date('2026-12-01T14:00:00Z') // martes 09:00 Bogotá
    const list = upcomingKeyTimes(now)
    // La decisión del BCE (14:15 Fráncfort = 13:15 UTC) ya pasó hoy: pasa a mañana, justo antes
    // de los datos de EE.UU. (8:30 Nueva York = 13:30 UTC).
    expect(list.map((k) => k.def.id)).toEqual([
      'london-fix',
      'fed-decision',
      'ny-close',
      'london-open',
      'eu-data',
      'ecb-decision',
      'us-data',
    ])
    expect(iso(list.find((k) => k.def.id === 'us-data')?.at ?? now)).toBe('2026-12-02T13:30:00.000Z')

    const saturday = upcomingKeyTimes(new Date('2026-12-05T12:00:00Z'))
    expect(iso(saturday.find((k) => k.def.id === 'london-open')?.at ?? now)).toBe('2026-12-07T08:00:00.000Z')
  })

  it('formatCountdown', () => {
    expect(formatCountdown(40 * 60_000)).toBe('en 40 min')
    expect(formatCountdown(135 * 60_000)).toBe('en 2 h 15 min')
    expect(formatCountdown(26 * 3_600_000)).toBe('en 1 d 2 h')
  })
})
