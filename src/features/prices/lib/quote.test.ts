import { describe, expect, it } from 'vitest'
import type { PriceApiResponse } from '@/shared/types'
import { dailyQuote } from './quote'

const base: PriceApiResponse = {
  source: 'Yahoo Finance',
  hasRange: true,
  candles: [
    { date: '2026-11-27', open: 1.097, high: 1.0987, low: 1.0935, close: 1.0972 },
    { date: '2026-11-30', open: 1.0932, high: 1.0933, low: 1.0866, close: 1.0933 },
  ],
  current: { date: '2026-12-01', open: 1.0886, high: 1.0928, low: 1.0855, close: 1.0864 },
  hourly: [],
  lastPrice: 1.0866,
  lastPriceAt: '2026-12-01T16:00:00.000Z',
  fetchedAt: '2026-12-01T16:00:00.000Z',
  failedSources: [],
}

describe('dailyQuote', () => {
  it('sesión en curso: variación del último precio frente al cierre anterior (bajista)', () => {
    const q = dailyQuote(base)
    expect(q).toMatchObject({
      price: 1.0866,
      previousClose: 1.0933,
      changePips: -67,
      direction: 'down',
      open: 1.0886,
      high: 1.0928,
      low: 1.0855,
      sessionDate: '2026-12-01',
      live: true,
    })
    expect(q?.change).toBeCloseTo(-0.0067, 10)
    expect(q?.changePercent).toBeCloseTo((-0.0067 / 1.0933) * 100, 10)
  })

  it('alcista cuando el precio supera el cierre anterior', () => {
    expect(dailyQuote({ ...base, lastPrice: 1.095 })).toMatchObject({ changePips: 17, direction: 'up' })
  })

  it('sin cambio (menos de medio pip) es plano', () => {
    expect(dailyQuote({ ...base, lastPrice: 1.09332 })?.direction).toBe('flat')
  })

  it('el máximo y el mínimo incluyen el último precio', () => {
    expect(dailyQuote({ ...base, lastPrice: 1.0999 })?.high).toBe(1.0999)
  })

  it('fin de semana (sin vela en curso): la última sesión cerrada frente a la anterior', () => {
    const q = dailyQuote({ ...base, current: null, lastPrice: 1.0933 })
    expect(q).toMatchObject({ price: 1.0933, previousClose: 1.0972, changePips: -39, sessionDate: '2026-11-30', live: false })
  })

  it('respaldo del BCE (solo cierre): sin apertura, máximo ni mínimo', () => {
    const q = dailyQuote({ ...base, source: 'BCE', hasRange: false, current: null })
    expect(q).toMatchObject({ open: null, high: null, low: null })
  })

  it('sin historial suficiente devuelve null', () => {
    expect(dailyQuote({ ...base, candles: [], current: null })).toBeNull()
  })
})
