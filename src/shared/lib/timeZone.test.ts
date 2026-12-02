import { describe, expect, it } from 'vitest'
import {
  filterTimeZoneGroups,
  formatUtcOffset,
  isValidTimeZone,
  timeZoneCity,
  timeZoneGroups,
  tradingViewTimeZone,
  utcOffsetMinutes,
} from './timeZone'

const WINTER = new Date('2026-01-15T12:00:00Z')
const SUMMER = new Date('2026-07-15T12:00:00Z')

describe('utcOffsetMinutes', () => {
  it('calcula el desfase con y sin horario de verano', () => {
    expect(utcOffsetMinutes('America/Bogota', WINTER)).toBe(-300)
    expect(utcOffsetMinutes('America/Bogota', SUMMER)).toBe(-300)
    expect(utcOffsetMinutes('Europe/Madrid', WINTER)).toBe(60)
    expect(utcOffsetMinutes('Europe/Madrid', SUMMER)).toBe(120)
    expect(utcOffsetMinutes('Asia/Kolkata', WINTER)).toBe(330)
    expect(utcOffsetMinutes('UTC', WINTER)).toBe(0)
  })
})

describe('formatUtcOffset', () => {
  it('usa el signo menos tipográfico y minutos solo si hacen falta', () => {
    expect(formatUtcOffset(-300)).toBe('UTC−5')
    expect(formatUtcOffset(60)).toBe('UTC+1')
    expect(formatUtcOffset(330)).toBe('UTC+5:30')
    expect(formatUtcOffset(0)).toBe('UTC')
  })
})

describe('timeZoneCity', () => {
  it('traduce las ciudades conocidas y limpia el resto', () => {
    expect(timeZoneCity('America/Bogota')).toBe('Bogotá')
    expect(timeZoneCity('America/Mexico_City')).toBe('Ciudad de México')
    expect(timeZoneCity('Europe/Madrid')).toBe('Madrid')
    expect(timeZoneCity('America/Argentina/Cordoba')).toBe('Cordoba')
    expect(timeZoneCity('America/Port_of_Spain')).toBe('Port of Spain')
  })
})

describe('isValidTimeZone', () => {
  it('reconoce zonas IANA y rechaza texto arbitrario', () => {
    expect(isValidTimeZone('Europe/Madrid')).toBe(true)
    expect(isValidTimeZone('Marte/Olympus')).toBe(false)
  })
})

describe('tradingViewTimeZone', () => {
  it('deja igual las zonas que TradingView admite', () => {
    expect(tradingViewTimeZone('Europe/Madrid', WINTER)).toBe('Europe/Madrid')
    expect(tradingViewTimeZone('UTC', WINTER)).toBe('Etc/UTC')
  })

  it('busca una equivalente con el mismo desfase y el mismo horario de verano', () => {
    // Guayaquil (UTC−5 todo el año) → Bogotá, no Nueva York (que cambia en verano).
    expect(tradingViewTimeZone('America/Guayaquil', WINTER)).toBe('America/Bogota')
    // Montevideo (UTC−3 sin horario de verano) → Buenos Aires o São Paulo, ambas UTC−3 fijas.
    expect(['America/Argentina/Buenos_Aires', 'America/Sao_Paulo']).toContain(
      tradingViewTimeZone('America/Montevideo', WINTER),
    )
    // Ceuta (horario europeo central con verano) → una zona europea central.
    expect(utcOffsetMinutes(tradingViewTimeZone('Africa/Ceuta', WINTER), SUMMER)).toBe(120)
  })
})

describe('filterTimeZoneGroups', () => {
  const groups = timeZoneGroups([], WINTER)
  const ids = (query: string) => filterTimeZoneGroups(groups, query).flatMap((g) => g.options.map((o) => o.id))

  it('busca por ciudad sin tildes ni mayúsculas', () => {
    expect(ids('bogota')).toContain('America/Bogota')
    expect(ids('CIUDAD DE MEXICO')).toContain('America/Mexico_City')
  })

  it('busca por país', () => {
    expect(ids('colombia')).toEqual(['America/Bogota'])
    expect(ids('España')).toContain('Europe/Madrid')
  })

  it('busca por desfase en varios formatos', () => {
    expect(ids('utc-5')).toContain('America/Bogota')
    expect(ids('-05:00')).toContain('America/Bogota')
    expect(ids('gmt+1')).toContain('Europe/Madrid')
  })

  it('combina palabras en cualquier orden y quita grupos vacíos', () => {
    expect(ids('europa madrid')).toEqual(['Europe/Madrid'])
    expect(filterTimeZoneGroups(groups, 'zzzz')).toEqual([])
  })

  it('sin búsqueda devuelve todo', () => {
    expect(filterTimeZoneGroups(groups, '  ')).toHaveLength(groups.length)
  })
})

describe('timeZoneGroups', () => {
  it('agrupa por región en español e incluye la zona extra', () => {
    const groups = timeZoneGroups(['America/Bogota'], WINTER)
    const america = groups.find((g) => g.region === 'América')
    expect(america?.options.find((o) => o.id === 'America/Bogota')?.label).toBe('Bogotá (UTC−5)')
    expect(groups.some((g) => g.region === 'Europa')).toBe(true)
  })
})
