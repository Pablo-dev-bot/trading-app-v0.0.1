import { describe, expect, it } from 'vitest'
import type { PriceApiResponse } from '@/shared/types'
import { candlesFor, emaPoints, hourlyCandles, overlapBars, zoneLines } from './chartData'
import { ema, emaSeries, type ForecastResult } from '@/features/forecast/lib/forecast'

const base: PriceApiResponse = {
  source: 'Yahoo Finance',
  hasRange: true,
  candles: [
    { date: '2026-11-27', open: 1.097, high: 1.0987, low: 1.0935, close: 1.0972 },
    { date: '2026-11-30', open: 1.0932, high: 1.0933, low: 1.0866, close: 1.0933 },
  ],
  current: { date: '2026-12-01', open: 1.0886, high: 1.0928, low: 1.0855, close: 1.0864 },
  hourly: [
    { time: '2026-12-01T14:00:00.000Z', open: 1.0899, high: 1.09, low: 1.0887, close: 1.0888 },
    { time: '2026-12-01T15:00:00.000Z', open: 1.0887, high: 1.0887, low: 1.0855, close: 1.0872 },
    // Tick en vivo dentro de la vela de las 15:00
    { time: '2026-12-01T15:34:01.000Z', open: 1.0874, high: 1.0891, low: 1.0874, close: 1.0874 },
  ],
  lastPrice: 1.0874,
  lastPriceAt: '2026-12-01T15:34:01.000Z',
  fetchedAt: '2026-12-01T15:35:00.000Z',
  failedSources: [],
}

describe('emaSeries', () => {
  it('coincide con ema() en el último valor y deja null al principio', () => {
    const values = [1, 2, 3, 4, 5]
    expect(emaSeries(values, 3)).toEqual([null, null, 2, 3, 4])
    expect(ema(values, 3)).toBe(4)
    expect(emaSeries([1, 2], 3)).toEqual([null, null])
  })
})

describe('velas para el gráfico', () => {
  it('fusiona el tick en vivo con su vela horaria', () => {
    const candles = hourlyCandles(base)
    expect(candles).toHaveLength(2)
    expect(candles[1]).toEqual({
      time: Date.parse('2026-12-01T15:00:00Z') / 1000,
      open: 1.0887,
      high: 1.0891,
      low: 1.0855,
      close: 1.0874,
    })
  })

  it('las velas diarias incluyen la del día en curso', () => {
    const candles = candlesFor(base, '1D')
    expect(candles.map((c) => c.close)).toEqual([1.0972, 1.0933, 1.0864])
    expect(candles[0]?.time).toBe(Date.parse('2026-11-27T00:00:00Z') / 1000)
  })

  it('emaPoints omite los puntos sin datos suficientes', () => {
    const candles = candlesFor(base, '1D')
    const points = emaPoints(candles, 2)
    expect(points).toHaveLength(2)
    expect(points[0]?.time).toBe(candles[1]?.time)
  })
})

describe('overlapBars', () => {
  it('marca solo las horas del solapamiento Londres–NY (13:00–17:00 UTC en diciembre)', () => {
    const hours = Array.from({ length: 24 }, (_, h) => ({
      time: Date.parse('2026-12-01T00:00:00Z') / 1000 + h * 3600,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
    }))
    const bars = overlapBars(hours)
    expect(bars.map((b) => new Date(b.time * 1000).getUTCHours())).toEqual([13, 14, 15, 16])
    expect(overlapBars([])).toEqual([])
  })
})

describe('zoneLines', () => {
  it('marca objetivo e invalidación y añade el rango del 68 %', () => {
    const forecast = {
      levels: [
        { name: 'S1', price: 1.0888, distancePips: 14, touchProbability: 0.5, role: 'INVALIDACION' },
        { name: 'P', price: 1.0911, distancePips: 37, touchProbability: 0.1, role: null },
        { name: 'S2', price: 1.0844, distancePips: -30, touchProbability: 0.2, role: 'OBJETIVO_1' },
      ],
      today: { range68: { low: 1.084, high: 1.089 } },
    } as unknown as ForecastResult
    const lines = zoneLines(forecast)
    expect(lines.map((l) => [l.title, l.kind])).toEqual([
      ['Invalidación · S1', 'invalidation'],
      ['P', 'level'],
      ['Objetivo 1 · S2', 'target'],
      ['68 % ↑', 'range'],
      ['68 % ↓', 'range'],
    ])
  })
})
