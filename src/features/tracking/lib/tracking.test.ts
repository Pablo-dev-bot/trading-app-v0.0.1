import { describe, expect, it } from 'vitest'
import type { HourlyBar } from '@/shared/types'
import { sessionWindow } from '@/features/forecast/lib/forecast'
import {
  computeStats,
  evaluatePrediction,
  isPrediction,
  sessionId,
  updateRecords,
  type Prediction,
} from './tracking'

/** Predicción bajista hecha el martes 01/12/2026 a las 10:20 UTC con precio 1.0900. */
function makePrediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    version: 1,
    id: '2026-12-01',
    createdAt: '2026-12-01T10:20:00.000Z',
    windowStart: '2026-12-01T10:20:00.000Z',
    windowEnd: '2026-12-02T00:00:00.000Z',
    price: 1.09,
    verdict: 'BAJISTA',
    confidence: 70,
    technicalTrend: 'BAJISTA',
    agreement: 'COINCIDEN',
    range68: { low: 1.086, high: 1.094 },
    range95: { low: 1.082, high: 1.098 },
    levels: [
      { name: 'R1', price: 1.095, probability: 0.2 },
      { name: 'S1', price: 1.087, probability: 0.45 },
      { name: 'S2', price: 1.083, probability: 0.1 },
    ],
    target: { name: 'S1', price: 1.087, probability: 0.45 },
    invalidation: { name: 'R1', price: 1.095, probability: 0.2 },
    targetFirstProbability: 0.6,
    outcome: null,
    expired: false,
    ...overrides,
  }
}

/** Velas de 1 hora a partir de `startIso`, con [high, low, close] por hora. */
function bars(startIso: string, values: [number, number, number][]): HourlyBar[] {
  const t0 = Date.parse(startIso)
  return values.map(([high, low, close], i) => ({
    time: new Date(t0 + i * 3_600_000).toISOString(),
    open: close,
    high,
    low,
    close,
  }))
}

const AFTER = new Date('2026-12-02T03:00:00Z')

describe('sessionWindow / sessionId', () => {
  it('entre semana: desde ahora hasta las 00:00 UTC', () => {
    const w = sessionWindow(new Date('2026-12-01T10:20:00Z'))
    expect(w.start.toISOString()).toBe('2026-12-01T10:20:00.000Z')
    expect(w.end.toISOString()).toBe('2026-12-02T00:00:00.000Z')
  })

  it('sábado y domingo: el lunes completo', () => {
    const sat = sessionWindow(new Date('2026-12-05T12:00:00Z'))
    const sun = sessionWindow(new Date('2026-12-06T12:00:00Z'))
    expect(sat.start.toISOString()).toBe('2026-12-07T00:00:00.000Z')
    expect(sun.end.toISOString()).toBe('2026-12-08T00:00:00.000Z')
    expect(sessionId(new Date('2026-12-05T12:00:00Z'))).toBe('2026-12-07')
  })
})

describe('evaluatePrediction', () => {
  it('sigue pendiente mientras la sesión no termina', () => {
    const p = makePrediction()
    expect(evaluatePrediction(p, [], new Date('2026-12-01T20:00:00Z'))).toBe(p)
  })

  it('descarta la vela en la que se hizo la predicción (10:00) y evalúa las posteriores', () => {
    const data = [
      // La vela de las 10:00 toca R1, pero empezó antes de la predicción: no cuenta.
      ...bars('2026-12-01T10:00:00Z', [[1.096, 1.0895, 1.09]]),
      ...bars('2026-12-01T11:00:00Z', [
        [1.0905, 1.0885, 1.089],
        [1.0892, 1.0868, 1.087], // toca S1 (objetivo)
        [1.088, 1.0865, 1.0875],
      ]),
      ...bars('2026-12-02T00:00:00Z', [[1.088, 1.087, 1.0875]]), // datos posteriores a la ventana
    ]
    const result = evaluatePrediction(makePrediction(), data, AFTER)
    expect(result.outcome).not.toBeNull()
    const o = result.outcome
    if (!o) return
    expect(o.touched).toEqual({ R1: false, S1: true, S2: false })
    expect(o.race).toBe('OBJETIVO')
    expect(o.close).toBe(1.0875)
    expect(o.directionHit).toBe(true) // bajista y cerró por debajo de 1.0900
    expect(o.inRange68).toBe(true)
  })

  it('invalidación antes que objetivo', () => {
    const data = [
      ...bars('2026-12-01T11:00:00Z', [
        [1.0955, 1.0895, 1.095], // toca R1
        [1.095, 1.0865, 1.0866], // luego S1
      ]),
      ...bars('2026-12-02T00:00:00Z', [[1.087, 1.086, 1.0866]]),
    ]
    const o = evaluatePrediction(makePrediction(), data, AFTER).outcome
    expect(o?.race).toBe('INVALIDACION')
    expect(o?.touched.S1).toBe(true)
  })

  it('ambos niveles en la misma hora: AMBOS', () => {
    const data = [
      ...bars('2026-12-01T11:00:00Z', [[1.096, 1.086, 1.09]]),
      ...bars('2026-12-02T00:00:00Z', [[1.09, 1.089, 1.09]]),
    ]
    expect(evaluatePrediction(makePrediction(), data, AFTER).outcome?.race).toBe('AMBOS')
  })

  it('espera a tener datos posteriores a la ventana', () => {
    const data = bars('2026-12-01T11:00:00Z', [[1.0905, 1.0885, 1.089]])
    const p = makePrediction()
    expect(evaluatePrediction(p, data, AFTER)).toBe(p)
    // Pero si pasaron más de 3 días (p. ej. fin de semana sin velas), evalúa con lo que hay.
    expect(evaluatePrediction(p, data, new Date('2026-12-06T00:00:00Z')).outcome).not.toBeNull()
  })

  it('caduca si los datos ya no cubren la fecha', () => {
    const data = bars('2026-12-20T00:00:00Z', [[1.09, 1.08, 1.085]])
    expect(evaluatePrediction(makePrediction(), data, new Date('2026-12-21T00:00:00Z')).expired).toBe(true)
  })

  it('RANGO acierta si cierra dentro del rango del 68 %', () => {
    const data = [
      ...bars('2026-12-01T11:00:00Z', [[1.091, 1.089, 1.0905]]),
      ...bars('2026-12-02T00:00:00Z', [[1.091, 1.09, 1.0905]]),
    ]
    const p = makePrediction({ verdict: 'RANGO', target: null, invalidation: null })
    const o = evaluatePrediction(p, data, AFTER).outcome
    expect(o?.directionHit).toBe(true)
    expect(o?.race).toBeNull()
  })
})

describe('computeStats', () => {
  const evaluated = (
    id: string,
    directionHit: boolean,
    agreement: Prediction['agreement'],
    touched: Record<string, boolean>,
  ): Prediction =>
    makePrediction({
      id,
      agreement,
      outcome: {
        evaluatedAt: AFTER.toISOString(),
        close: 1.088,
        high: 1.09,
        low: 1.086,
        directionHit,
        inRange68: true,
        inRange95: true,
        touched,
        race: directionHit ? 'OBJETIVO' : 'INVALIDACION',
      },
    })

  it('cuenta aciertos, pendientes y caducadas', () => {
    const stats = computeStats([
      evaluated('a', true, 'COINCIDEN', { R1: false, S1: true, S2: false }),
      evaluated('b', true, 'COINCIDEN', { R1: false, S1: true, S2: false }),
      evaluated('c', false, 'DIFIEREN', { R1: true, S1: false, S2: false }),
      makePrediction({ id: 'd' }),
      makePrediction({ id: 'e', expired: true }),
    ])
    expect(stats).toMatchObject({ total: 5, evaluated: 3, pending: 1, expired: 1 })
    expect(stats.direction).toEqual({ hits: 2, total: 3 })
    expect(stats.byVerdict.BAJISTA).toEqual({ hits: 2, total: 3 })
    expect(stats.byAgreement.COINCIDEN).toEqual({ hits: 2, total: 2 })
    expect(stats.byAgreement.DIFIEREN).toEqual({ hits: 0, total: 1 })
    expect(stats.race).toMatchObject({ target: 2, invalidation: 1 })
    expect(stats.race.avgPredicted).toBeCloseTo(0.6, 10)
  })

  it('calibración y Brier', () => {
    const stats = computeStats([evaluated('a', true, 'COINCIDEN', { R1: false, S1: true, S2: false })])
    // Brier = ((0.2−0)² + (0.45−1)² + (0.1−0)²) / 3
    expect(stats.brier).toBeCloseTo((0.04 + 0.3025 + 0.01) / 3, 10)
    const b40 = stats.calibration.find((b) => b.label === '40–60 %')
    expect(b40).toEqual({ label: '40–60 %', predicted: 0.45, observed: 1, count: 1 })
  })

  it('sin evaluaciones no hay Brier', () => {
    expect(computeStats([makePrediction()]).brier).toBeNull()
  })
})

describe('updateRecords', () => {
  it('añade la predicción de la sesión una sola vez', () => {
    const p = makePrediction()
    const now = new Date('2026-12-01T12:00:00Z')
    const once = updateRecords([], p, [], now)
    expect(once).toHaveLength(1)
    const twice = updateRecords(once, { ...p, price: 1.2 }, [], now)
    expect(twice).toBe(once) // misma referencia: nada cambió
    expect(twice[0]?.price).toBe(1.09)
  })

  it('isPrediction valida registros leídos del almacenamiento', () => {
    expect(isPrediction(makePrediction())).toBe(true)
    expect(isPrediction({ id: 'x' })).toBe(false)
    expect(isPrediction(null)).toBe(false)
  })
})
