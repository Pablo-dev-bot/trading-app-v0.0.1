import { describe, expect, it } from 'vitest'
import type { ClassifiedNews, Region, Sentiment } from '@/shared/types'
import { classifyHeadline } from '@/features/news/lib/sentiment'
import { computeVerdict } from './verdict'

const NOW = new Date('2026-12-01T12:00:00Z')

/** Crea una noticia clasificada publicada hace `hoursAgo` horas. */
function makeNews(sentiment: Sentiment, hoursAgo: number, region: Region = 'US', i = 0): ClassifiedNews {
  return {
    id: `n-${i}-${hoursAgo}-${sentiment}`,
    title: `Noticia ${i}`,
    source: 'test',
    publishedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
    link: 'https://example.com',
    sentiment,
    region,
  }
}

/** Clasifica titulares reales con classifyHeadline, como hace la app. */
function fromHeadlines(titles: string[], hoursAgo = 1): ClassifiedNews[] {
  return titles.map((title, i) => ({
    id: String(i),
    title,
    source: 'test',
    link: 'https://example.com',
    publishedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
    ...classifyHeadline(title),
  }))
}

describe('computeVerdict', () => {
  it('SIN_DATOS con menos de 3 noticias relevantes', () => {
    const result = computeVerdict([makeNews(1, 1), makeNews(1, 2)], NOW)
    expect(result.verdict).toBe('SIN_DATOS')
    expect(result.newsCount).toBe(2)
    expect(result.confidence).toBe(0)
  })

  it('ignora noticias de más de 24 h y de región OTRA', () => {
    const news = [makeNews(1, 1), makeNews(1, 2), makeNews(1, 30), makeNews(1, 1, 'OTRA')]
    const result = computeVerdict(news, NOW)
    expect(result.verdict).toBe('SIN_DATOS')
    expect(result.newsCount).toBe(2)
  })

  it('ALCISTA cuando dominan las noticias a favor del euro', () => {
    const news = [makeNews(1, 1, 'EU', 1), makeNews(1, 2, 'US', 2), makeNews(1, 3, 'EU', 3), makeNews(0, 4)]
    const result = computeVerdict(news, NOW)
    expect(result.verdict).toBe('ALCISTA')
    expect(result.confidence).toBeGreaterThan(0)
    expect(result.reasons).toHaveLength(3)
    expect(result.reasons[0]).toContain('3 de 4 noticias favorecen al euro')
  })

  it('BAJISTA cuando dominan las noticias a favor del dólar', () => {
    const news = [
      makeNews(-1, 1, 'US', 1),
      makeNews(-1, 2, 'US', 2),
      makeNews(-1, 3, 'US', 3),
      makeNews(-1, 4, 'EU', 4),
      makeNews(1, 5, 'EU', 5),
      makeNews(0, 6, 'US', 6),
    ]
    const result = computeVerdict(news, NOW)
    expect(result.verdict).toBe('BAJISTA')
    expect(result.reasons[0]).toBe('4 de 6 noticias favorecen al dólar (1 al euro, 1 neutrales).')
  })

  it('RANGO cuando las noticias se compensan', () => {
    const news = [makeNews(1, 1, 'EU', 1), makeNews(-1, 1, 'US', 2), makeNews(0, 2, 'US', 3)]
    const result = computeVerdict(news, NOW)
    expect(result.verdict).toBe('RANGO')
    expect(result.confidence).toBeGreaterThan(0)
  })

  it('las noticias recientes pesan más que las antiguas', () => {
    // 2 noticias antiguas a favor del euro vs 2 recientes a favor del dólar.
    const news = [
      makeNews(1, 20, 'EU', 1),
      makeNews(1, 22, 'EU', 2),
      makeNews(-1, 0.5, 'US', 3),
      makeNews(-1, 1, 'US', 4),
    ]
    expect(computeVerdict(news, NOW).verdict).toBe('BAJISTA')
  })

  it('la confianza está entre 0 y 100', () => {
    const news = Array.from({ length: 12 }, (_, i) => makeNews(1, i, 'EU', i))
    const { confidence } = computeVerdict(news, NOW)
    expect(confidence).toBeGreaterThanOrEqual(0)
    expect(confidence).toBeLessThanOrEqual(100)
    expect(confidence).toBe(100)
  })

  describe('pesos por importancia y sorpresa', () => {
    it('una noticia de impacto ALTO pesa más que varias de impacto BAJO', () => {
      const news: ClassifiedNews[] = [
        { ...makeNews(-1, 1, 'US', 1), impact: 'ALTO', surprise: 1 }, // peso 6
        { ...makeNews(1, 1, 'EU', 2), impact: 'BAJO' }, // peso 1
        { ...makeNews(1, 1, 'EU', 3), impact: 'BAJO' },
        { ...makeNews(1, 1, 'EU', 4), impact: 'BAJO' },
      ]
      const result = computeVerdict(news, NOW)
      // Por conteo ganaría el euro (3 a 1), pero por peso gana el dólar.
      expect(result.verdict).toBe('BAJISTA')
      expect(result.reasons[1]).toContain('favorece al dólar (impacto alto, con sorpresa grande')
    })

    it('sin impacto definido, todas pesan igual (MEDIO)', () => {
      // Mismo peso para las tres: promedio (−1 + 1 + 1) / 3 = 0.33 > 0.2.
      const news = [makeNews(-1, 1, 'US', 1), makeNews(1, 1, 'EU', 2), makeNews(1, 1, 'EU', 3)]
      expect(computeVerdict(news, NOW).verdict).toBe('ALCISTA')
    })

    it('si la misma mezcla trae la noticia pro dólar con impacto ALTO, queda en RANGO', () => {
      // Pesos: dólar 3, euro 2 + 2 → promedio (−3 + 4) / 7 = 0.14.
      const news: ClassifiedNews[] = [
        { ...makeNews(-1, 1, 'US', 1), impact: 'ALTO' },
        makeNews(1, 1, 'EU', 2),
        makeNews(1, 1, 'EU', 3),
      ]
      expect(computeVerdict(news, NOW).verdict).toBe('RANGO')
    })
  })

  describe('confianza por consenso', () => {
    it('noticias unánimes dan más confianza que noticias divididas', () => {
      const unanimous = Array.from({ length: 6 }, (_, i) => makeNews(1, 1, 'EU', i))
      const divided = [
        ...Array.from({ length: 4 }, (_, i) => ({ ...makeNews(1, 1, 'EU', i), impact: 'ALTO' as const })),
        ...Array.from({ length: 2 }, (_, i) => makeNews(-1, 1, 'US', 10 + i)),
      ]
      const a = computeVerdict(unanimous, NOW)
      const b = computeVerdict(divided, NOW)
      expect(a.verdict).toBe('ALCISTA')
      expect(b.verdict).toBe('ALCISTA')
      expect(a.confidence).toBeGreaterThan(b.confidence)
    })

    it('avisa cuando las noticias están divididas', () => {
      const news = [
        makeNews(1, 1, 'EU', 1),
        makeNews(1, 1, 'EU', 2),
        makeNews(1, 1, 'EU', 3),
        makeNews(-1, 1, 'US', 4),
        makeNews(-1, 1, 'US', 5),
      ]
      expect(computeVerdict(news, NOW).reasons[0]).toContain('Las noticias están divididas')
    })
  })

  describe('integración con classifyHeadline', () => {
    it('buenas noticias para EE.UU. producen un veredicto BAJISTA para EUR/USD', () => {
      const news = fromHeadlines([
        'US nonfarm payrolls 250K vs 180K expected',
        'Fed raises interest rates by 25 basis points',
        'US CPI comes in hotter than expected',
        'U.S. GDP beats expectations in third quarter',
      ])
      const result = computeVerdict(news, NOW)
      expect(result.verdict).toBe('BAJISTA')
      expect(result.reasons[0]).toContain('4 de 4 noticias favorecen al dólar')
    })

    it('Fed laxa y BCE agresivo producen un veredicto ALCISTA', () => {
      const news = fromHeadlines([
        'Fed cuts rates as economy cools',
        'ECB signals hawkish stance as Lagarde warns on inflation',
        'Eurozone GDP beats expectations',
      ])
      expect(computeVerdict(news, NOW).verdict).toBe('ALCISTA')
    })
  })
})
