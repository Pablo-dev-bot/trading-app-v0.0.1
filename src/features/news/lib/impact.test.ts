import { describe, expect, it } from 'vitest'
import { assessImpact, contentWeight, extractSurprise } from './impact'

describe('assessImpact', () => {
  it.each([
    'Fed raises interest rates by 25 basis points',
    'Powell says the Fed is in no hurry',
    'US nonfarm payrolls 250K vs 180K expected',
    'Eurozone November preliminary CPI +3.7% vs +3.9% y/y expected',
    'La Fed sube las tasas de interés',
    'Lagarde: el BCE vigila la inflación',
  ])('ALTO: %s', (title) => {
    expect(assessImpact(title).impact).toBe('ALTO')
  })

  it.each([
    'Dallas Fed November manufacturing index 6.8 vs 13.4 prior',
    'investingLive European news wrap: RBA Bullock expects economic slowdown; Eurozone CPI eases',
    'US Dollar Price Forecast: DXY Holds 104.09 Near 20-Month High',
    'What are the main events for today?',
  ])('BAJO: %s', (title) => {
    expect(assessImpact(title).impact).toBe('BAJO')
  })

  it.each(['US ISM manufacturing PMI beats expectations', 'Dollar eases from 20-month peak'])(
    'MEDIO por defecto: %s',
    (title) => {
      expect(assessImpact(title).impact).toBe('MEDIO')
    },
  )
})

describe('extractSurprise', () => {
  it('sin dato numérico devuelve null', () => {
    expect(extractSurprise('Fed raises interest rates')).toBeNull()
  })

  it('comparar con el dato anterior ("prior") no es sorpresa', () => {
    expect(extractSurprise('Dallas Fed index 6.8 vs 13.4 prior')).toBeNull()
  })

  it('datos en %: se mide en puntos porcentuales', () => {
    // 0.2 pp de 0.3 pp máximos ≈ 0.67
    expect(extractSurprise('Eurozone CPI +3.7% vs +3.9% y/y expected')).toBeCloseTo(0.667, 2)
    // 0.1 pp ≈ 0.33
    expect(extractSurprise('Germany CPI +2.6% vs +2.7% y/y expected')).toBeCloseTo(0.333, 2)
  })

  it('datos absolutos: se mide en diferencia relativa y se limita a 1', () => {
    // (250 - 180) / 180 = 0.39 → por encima del 25 % → 1
    expect(extractSurprise('US nonfarm payrolls 250K vs 180K expected')).toBe(1)
    // (190 - 180) / 180 = 0.056 → 0.22
    expect(extractSurprise('US nonfarm payrolls 190K vs 180K expected')).toBeCloseTo(0.222, 2)
  })

  it('dato igual a lo esperado = sorpresa 0', () => {
    expect(extractSurprise('US CPI 3.0% vs 3.0% expected')).toBe(0)
  })
})

describe('contentWeight', () => {
  it('combina importancia y sorpresa', () => {
    expect(contentWeight('BAJO', null)).toBe(1)
    expect(contentWeight('MEDIO')).toBe(2)
    expect(contentWeight('ALTO', 0)).toBe(3)
    expect(contentWeight('ALTO', 1)).toBe(6)
  })

  it('una sorpresa grande pesa más que una pequeña', () => {
    const big = contentWeight('ALTO', extractSurprise('US nonfarm payrolls 250K vs 180K expected'))
    const small = contentWeight('ALTO', extractSurprise('US nonfarm payrolls 190K vs 180K expected'))
    expect(big).toBeGreaterThan(small)
  })
})
