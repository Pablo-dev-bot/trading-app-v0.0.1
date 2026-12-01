import { describe, expect, it } from 'vitest'
import type { Candle, PriceApiResponse } from '@/shared/types'
import {
  atr,
  buildForecast,
  classicPivots,
  dailyVolatility,
  ema,
  logReturns,
  normalCdf,
  pips,
  priceRange,
  probabilityTargetFirst,
  rsi,
  sampleStdDev,
  sessionHorizon,
  technicalSignal,
  touchProbability,
} from './forecast'

describe('estadística básica', () => {
  it('logReturns: ln(C_i / C_{i-1})', () => {
    expect(logReturns([100, 110, 99])).toEqual([Math.log(1.1), Math.log(0.9)])
  })

  it('sampleStdDev divide entre n − 1', () => {
    // Desviación poblacional 2; muestral √(32/7) = 2,13809
    expect(sampleStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(Math.sqrt(32 / 7), 10)
    expect(sampleStdDev([5])).toBe(0)
  })

  it('dailyVolatility usa los últimos 20 rendimientos', () => {
    const closes = Array.from({ length: 30 }, (_, i) => 1 + (i % 2) * 0.01)
    const expected = sampleStdDev(logReturns(closes).slice(-20))
    expect(dailyVolatility(closes)).toBeCloseTo(expected, 12)
    expect(dailyVolatility(closes.slice(0, 10))).toBeNull()
  })

  it.each([
    [0, 0.5],
    [1, 0.8413447],
    [-1, 0.1586553],
    [1.96, 0.9750021],
    [2, 0.9772499],
    [-3, 0.0013499],
  ])('normalCdf(%f) ≈ %f', (x, expected) => {
    expect(normalCdf(x)).toBeCloseTo(expected, 6)
  })
})

describe('modelo de precio', () => {
  it('priceRange es simétrico en escala logarítmica: P·e^(±zσ√t)', () => {
    const r = priceRange(1, 0.01, 4, 1) // zσ√t = 0.02
    expect(r.low).toBeCloseTo(Math.exp(-0.02), 12)
    expect(r.high).toBeCloseTo(Math.exp(0.02), 12)
  })

  it('touchProbability a una desviación (σ√t) = 2·(1 − Φ(1)) = 31,73 %', () => {
    expect(touchProbability(1, Math.exp(0.01), 0.01, 1)).toBeCloseTo(0.3173105, 5)
    expect(touchProbability(1, Math.exp(-0.01), 0.01, 1)).toBeCloseTo(0.3173105, 5)
  })

  it('touchProbability: el nivel actual se toca seguro; más tiempo = más probabilidad', () => {
    expect(touchProbability(1.08, 1.08, 0.005, 1)).toBe(1)
    const oneDay = touchProbability(1.08, 1.09, 0.005, 1)
    const fiveDays = touchProbability(1.08, 1.09, 0.005, 5)
    expect(fiveDays).toBeGreaterThan(oneDay)
    expect(touchProbability(1.08, 1.2, 0.005, 1)).toBeLessThan(1e-6)
  })

  it('probabilityTargetFirst: ln(P/stop) / ln(target/stop)', () => {
    // Objetivo a 1 unidad log por encima, stop a 3 por debajo → 3/4 = 75 %
    expect(probabilityTargetFirst(1, Math.exp(0.01), Math.exp(-0.03))).toBeCloseTo(0.75, 10)
    // Simétrico: a la misma distancia → 50 %
    expect(probabilityTargetFirst(1, Math.exp(-0.02), Math.exp(0.02))).toBeCloseTo(0.5, 10)
    // Precio fuera del intervalo → no aplica
    expect(probabilityTargetFirst(1, 1.1, 1.05)).toBeNull()
  })

  it('pips', () => {
    expect(pips(1.0864, 1.0838)).toBe(-26)
    expect(pips(1.0864, 1.0905)).toBe(41)
  })
})

describe('indicadores técnicos', () => {
  it('ema: semilla con media simple y α = 2/(n+1)', () => {
    // semilla media(1,2,3) = 2; α = 0,5 → 0,5·4 + 0,5·2 = 3 → 0,5·5 + 0,5·3 = 4
    expect(ema([1, 2, 3, 4, 5], 3)).toBe(4)
    expect(ema([1, 2], 3)).toBeNull()
  })

  it('rsi: 100 solo subidas, 0 solo bajadas, 50 sin cambios', () => {
    const up = Array.from({ length: 20 }, (_, i) => 1 + i * 0.001)
    expect(rsi(up)).toBe(100)
    expect(rsi([...up].reverse())).toBe(0)
    expect(rsi(Array.from({ length: 20 }, () => 1.1))).toBe(50)
    expect(rsi(up.slice(0, 10))).toBeNull()
  })

  it('rsi en zigzag simétrico queda cerca de 50 y el último movimiento lo inclina', () => {
    // El suavizado de Wilder da más peso a lo último: si la serie termina bajando, RSI < 50.
    const endsDown = Array.from({ length: 31 }, (_, i) => (i % 2 === 0 ? 1 : 1.01))
    const endsUp = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 1 : 1.01))
    const down = rsi(endsDown) ?? NaN
    const up = rsi(endsUp) ?? NaN
    expect(down).toBeGreaterThan(45)
    expect(down).toBeLessThan(50)
    expect(up).toBeGreaterThan(50)
    expect(up).toBeLessThan(55)
  })

  it('atr: rango verdadero medio de Wilder', () => {
    const candles: Candle[] = Array.from({ length: 20 }, (_, i) => ({
      date: `d${String(i)}`,
      open: 1.1,
      high: 1.105,
      low: 1.095,
      close: 1.1,
    }))
    expect(atr(candles)).toBeCloseTo(0.01, 12)
    expect(atr(candles.slice(0, 10))).toBeNull()
  })

  it('classicPivots con la vela real del 30/11/2026', () => {
    const pv = classicPivots({ high: 1.0933, low: 1.0866, close: 1.0933 })
    const p = (1.0933 + 1.0866 + 1.0933) / 3
    expect(pv.P).toBeCloseTo(p, 12)
    expect(pv.R1).toBeCloseTo(2 * p - 1.0866, 12)
    expect(pv.S1).toBeCloseTo(2 * p - 1.0933, 12)
    expect(pv.R2).toBeCloseTo(p + 0.0067, 12)
    expect(pv.S2).toBeCloseTo(p - 0.0067, 12)
    expect(pv.R2).toBeGreaterThan(pv.R1)
    expect(pv.S1).toBeGreaterThan(pv.S2)
  })
})

describe('sessionHorizon', () => {
  it('martes a las 12:00 UTC queda medio día', () => {
    expect(sessionHorizon(new Date('2026-12-01T12:00:00Z'))).toEqual({ days: 0.5, label: 'Resto del día' })
  })

  it('en fin de semana usa la próxima sesión completa', () => {
    expect(sessionHorizon(new Date('2026-12-05T12:00:00Z'))).toEqual({ days: 1, label: 'Próxima sesión' })
  })
})

/* ------------------------------------------------------------------ */
/* buildForecast con datos sintéticos                                  */
/* ------------------------------------------------------------------ */

const NOW = new Date('2026-12-01T12:00:00Z')

/** Serie de 80 velas: tendencia `slope` por día + oscilación para tener volatilidad. */
function makePrices(slope: number, hasRange = true): PriceApiResponse {
  const candles: Candle[] = []
  let prev = 1.08
  for (let i = 0; i < 80; i++) {
    const close = 1.08 + slope * i + (i % 2 === 0 ? 0.0015 : -0.0015)
    candles.push({
      date: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
      open: prev,
      high: hasRange ? Math.max(prev, close) + 0.002 : close,
      low: hasRange ? Math.min(prev, close) - 0.002 : close,
      close,
    })
    prev = close
  }
  const lastPrice = prev + slope
  return {
    source: hasRange ? 'Yahoo Finance' : 'BCE',
    hasRange,
    candles,
    current: hasRange ? { date: '2026-12-01', open: prev, high: prev + 0.003, low: prev - 0.003, close: lastPrice } : null,
    hourly: [],
    lastPrice,
    lastPriceAt: NOW.toISOString(),
    fetchedAt: NOW.toISOString(),
    failedSources: hasRange ? [] : ['Yahoo Finance'],
  }
}

describe('buildForecast', () => {
  it('BAJISTA: objetivos por debajo del precio e invalidación por encima', () => {
    const f = buildForecast({ prices: makePrices(0), verdict: 'BAJISTA', now: NOW })
    expect(f).not.toBeNull()
    if (!f) return
    expect(f.levelKind).toBe('pivotes')
    expect(f.levels.map((l) => l.name)).toHaveLength(5)
    expect(f.plan.targets.length).toBeGreaterThan(0)
    for (const t of f.plan.targets) expect(t.price).toBeLessThan(f.price)
    expect(f.plan.invalidation?.price).toBeGreaterThan(f.price)
    expect(f.plan.targets[0]?.role).toBe('OBJETIVO_1')
    expect(f.plan.invalidation?.role).toBe('INVALIDACION')
    expect(f.plan.targetFirstProbability).toBeGreaterThan(0)
    expect(f.plan.targetFirstProbability).toBeLessThan(1)
  })

  it('ALCISTA: objetivos por encima e invalidación por debajo', () => {
    const f = buildForecast({ prices: makePrices(0), verdict: 'ALCISTA', now: NOW })
    if (!f) throw new Error('sin pronóstico')
    for (const t of f.plan.targets) expect(t.price).toBeGreaterThan(f.price)
    expect(f.plan.invalidation?.price).toBeLessThan(f.price)
  })

  it('RANGO: techo por encima y piso por debajo', () => {
    const f = buildForecast({ prices: makePrices(0), verdict: 'RANGO', now: NOW })
    if (!f) throw new Error('sin pronóstico')
    expect(f.levels.find((l) => l.role === 'TECHO')?.price).toBeGreaterThan(f.price)
    expect(f.levels.find((l) => l.role === 'PISO')?.price).toBeLessThan(f.price)
    expect(f.plan.invalidation).toBeNull()
  })

  it('los rangos de la semana son más amplios que los de hoy, y el de 95 % más que el de 68 %', () => {
    const f = buildForecast({ prices: makePrices(0), verdict: 'SIN_DATOS', now: NOW })
    if (!f) throw new Error('sin pronóstico')
    expect(f.today.range95.high).toBeGreaterThan(f.today.range68.high)
    expect(f.week.range68.high).toBeGreaterThan(f.today.range68.high)
    expect(f.plan.targets).toHaveLength(0)
  })

  it('con el BCE (sin máximos/mínimos) usa bandas de σ y avisa', () => {
    const f = buildForecast({ prices: makePrices(0, false), verdict: 'BAJISTA', now: NOW })
    if (!f) throw new Error('sin pronóstico')
    expect(f.levelKind).toBe('sigma')
    expect(f.atrPips).toBeNull()
    expect(f.levels.map((l) => l.name)).toEqual(['+2σ', '+1σ', '−1σ', '−2σ'])
    expect(f.warnings.some((w) => w.includes('BCE'))).toBe(true)
    expect(f.plan.targets[0]?.name).toBe('−1σ')
  })

  it('compara la lectura de noticias con la técnica propia', () => {
    const rising = makePrices(0.0008)
    expect(technicalSignal(rising.candles.map((c) => c.close), rising.lastPrice)?.trend).toBe('ALCISTA')
    expect(buildForecast({ prices: rising, verdict: 'ALCISTA', now: NOW })?.agreement).toBe('COINCIDEN')
    expect(buildForecast({ prices: rising, verdict: 'BAJISTA', now: NOW })?.agreement).toBe('DIFIEREN')
    expect(buildForecast({ prices: rising, verdict: 'RANGO', now: NOW })?.agreement).toBe('SIN_SEÑAL')
  })

  it('devuelve null sin historial suficiente', () => {
    const prices = makePrices(0)
    expect(buildForecast({ prices: { ...prices, candles: prices.candles.slice(0, 10) }, verdict: 'ALCISTA' })).toBeNull()
  })
})
