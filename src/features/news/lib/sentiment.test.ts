import { describe, expect, it } from 'vitest'
import { classifyHeadline } from './sentiment'

describe('classifyHeadline', () => {
  describe('noticias buenas para EE.UU. → NEGATIVAS para EUR/USD', () => {
    it.each([
      'US nonfarm payrolls 250K vs 180K expected',
      'Fed raises interest rates by 25 basis points',
      'Powell sounds hawkish, signals more hikes ahead',
      'US CPI comes in hotter than expected',
      'U.S. GDP beats expectations in third quarter',
      'La Fed sube las tasas de interés y el mercado se sorprende',
      'Dato de empleo en EE.UU. supera las expectativas',
      'U.S. 10-year yield flirts with 5% as hawkish Fed, data deluge weigh on Treasuries',
      'US unemployment rate falls to 3.6%',
    ])('%s', (title) => {
      expect(classifyHeadline(title)).toEqual({ sentiment: -1, region: 'US' })
    })
  })

  describe('noticias malas para EE.UU. → POSITIVAS para EUR/USD', () => {
    it.each([
      'Fed cuts rates as economy cools',
      'Powell turns dovish amid weak data',
      'US jobless claims rise more than expected',
      'US unemployment rate rises to 4.5%',
      'La Reserva Federal recorta los tipos de interés',
      'Dallas Fed November manufacturing index 6.8 vs 13.4 prior',
      'US retail sales miss expectations',
    ])('%s', (title) => {
      expect(classifyHeadline(title)).toEqual({ sentiment: 1, region: 'US' })
    })
  })

  describe('noticias de la eurozona', () => {
    it.each([
      ['ECB signals hawkish stance as Lagarde warns on inflation', 1],
      ['Eurozone GDP beats expectations', 1],
      ['El BCE sube los tipos de interés', 1],
      ['German Ifo business climate stronger than expected', 1],
      ['ECB cuts rates by 25 bps', -1],
      ['Eurozone November preliminary CPI +3.7% vs +3.9% y/y expected', -1],
      ['German state inflation readings hint at a softer November CPI print', -1],
      ['La economía alemana entra en recesión', -1],
    ] as const)('%s → %i', (title, expected) => {
      expect(classifyHeadline(title)).toEqual({ sentiment: expected, region: 'EU' })
    })
  })

  describe('movimientos directos de la divisa', () => {
    it('dólar que se debilita es positivo para EUR/USD', () => {
      expect(classifyHeadline('Dollar eases from 20-month peak after blistering November')).toEqual({
        sentiment: 1,
        region: 'US',
      })
    })

    it('dólar que sube es negativo para EUR/USD', () => {
      expect(classifyHeadline('El dólar se fortalece tras el dato de inflación')).toEqual({
        sentiment: -1,
        region: 'US',
      })
    })

    it('euro bajo presión es negativo', () => {
      expect(
        classifyHeadline('ECB’s measured approach leaves euro under pressure from dollar strength'),
      ).toEqual({ sentiment: -1, region: 'EU' })
    })

    it('EUR/USD que sube es positivo', () => {
      expect(classifyHeadline('EUR/USD climbs above 1.10 after soft US data')).toEqual({
        sentiment: 1,
        region: 'EU',
      })
    })
  })

  describe('noticias sin relación clara con EE.UU. o la eurozona', () => {
    it.each([
      'Australian dollar set for worst month since 2013 on trade-weighted basis',
      'Canada Q3 annualized GDP 2.2% vs 1.5% expected',
      'Japan unemployment holds at 2.4%, giving the BOJ little reason to back down',
      'Gold prices hit fresh record high',
    ])('%s → OTRA, neutral', (title) => {
      expect(classifyHeadline(title)).toEqual({ sentiment: 0, region: 'OTRA' })
    })
  })

  it('noticia de EE.UU. sin dirección clara es neutral', () => {
    expect(classifyHeadline('Fed meeting minutes due on Wednesday')).toEqual({
      sentiment: 0,
      region: 'US',
    })
  })

  it('es una función pura (misma entrada, misma salida)', () => {
    const title = 'Fed raises interest rates by 25 basis points'
    expect(classifyHeadline(title)).toEqual(classifyHeadline(title))
  })
})
