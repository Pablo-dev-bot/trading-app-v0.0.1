import { describe, expect, it } from 'vitest'
import { parseEcbCsv, parseYahooChart, parseYahooHourly } from './parsers.js'

/** Timestamp UNIX (segundos) de una fecha UTC a medianoche. */
const ts = (date: string) => Date.parse(`${date}T00:00:00Z`) / 1000

const yahooFixture = {
  chart: {
    result: [
      {
        meta: { regularMarketPrice: 1.0864, regularMarketTime: ts('2026-12-01') + 3600 * 14 },
        timestamp: [ts('2026-11-27'), ts('2026-11-30'), ts('2026-12-01'), ts('2026-12-01')],
        indicators: {
          quote: [
            {
              open: [1.097, 1.0932, 1.0886, 1.0886],
              high: [1.0987, 1.0932, 1.0928, 1.0928],
              low: [1.0935, 1.0866, 1.0855, 1.0855],
              close: [1.0972, 1.0933, 1.087, 1.0864],
            },
          ],
        },
      },
    ],
  },
}

describe('parseYahooChart', () => {
  it('separa la vela de hoy de las velas cerradas y quita fechas repetidas', () => {
    const parsed = parseYahooChart(yahooFixture, new Date('2026-12-01T15:00:00Z'))
    expect(parsed.candles.map((c) => c.date)).toEqual(['2026-11-27', '2026-11-30'])
    expect(parsed.current).toEqual({ date: '2026-12-01', open: 1.0886, high: 1.0928, low: 1.0855, close: 1.0864 })
    expect(parsed.lastPrice).toBe(1.0864)
  })

  it('un sábado, la vela del viernes ya está cerrada', () => {
    const parsed = parseYahooChart(yahooFixture, new Date('2026-12-05T10:00:00Z'))
    expect(parsed.current).toBeNull()
    expect(parsed.candles).toHaveLength(3)
  })

  it('ignora velas con valores nulos', () => {
    const fixture = structuredClone(yahooFixture)
    const quote = fixture.chart.result[0]?.indicators.quote[0]
    if (quote) (quote.close as (number | null)[])[0] = null
    const parsed = parseYahooChart(fixture, new Date('2026-12-01T15:00:00Z'))
    expect(parsed.candles.map((c) => c.date)).toEqual(['2026-11-30'])
  })

  it('falla con una respuesta sin datos', () => {
    expect(() => parseYahooChart({ chart: { result: null } })).toThrow()
  })
})

describe('parseEcbCsv', () => {
  it('lee las columnas por nombre y crea velas de un solo precio', () => {
    const csv = [
      'KEY,FREQ,TIME_PERIOD,OBS_VALUE,OBS_STATUS',
      'EXR.D.USD.EUR.SP00.A,D,2026-11-30,1.0894,A',
      'EXR.D.USD.EUR.SP00.A,D,2026-12-01,1.0907,A',
    ].join('\n')
    const parsed = parseEcbCsv(csv)
    expect(parsed.candles).toEqual([
      { date: '2026-11-30', open: 1.0894, high: 1.0894, low: 1.0894, close: 1.0894 },
      { date: '2026-12-01', open: 1.0907, high: 1.0907, low: 1.0907, close: 1.0907 },
    ])
    expect(parsed.current).toBeNull()
    expect(parsed.lastPrice).toBe(1.0907)
  })

  it('falla si faltan las columnas esperadas', () => {
    expect(() => parseEcbCsv('A,B\n1,2')).toThrow()
  })
})

describe('parseYahooHourly', () => {
  it('convierte las velas de 1 hora, descarta nulos y ordena por tiempo', () => {
    const t0 = Date.parse('2026-12-01T13:00:00Z') / 1000
    const bars = parseYahooHourly({
      chart: {
        result: [
          {
            timestamp: [t0 + 3600, t0, t0 + 7200],
            indicators: {
              quote: [
                {
                  open: [1.0899, 1.09, 1.081],
                  high: [1.09, 1.0912, null],
                  low: [1.0887, 1.0898, 1.08],
                  close: [1.0888, 1.0899, 1.081],
                },
              ],
            },
          },
        ],
      },
    })
    expect(bars).toEqual([
      { time: '2026-12-01T13:00:00.000Z', open: 1.09, high: 1.0912, low: 1.0898, close: 1.0899 },
      { time: '2026-12-01T14:00:00.000Z', open: 1.0899, high: 1.09, low: 1.0887, close: 1.0888 },
    ])
  })

  it('falla con una respuesta sin datos', () => {
    expect(() => parseYahooHourly({})).toThrow()
  })
})
