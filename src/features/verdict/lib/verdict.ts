/**
 * Veredicto del EUR/USD a partir de las noticias clasificadas.
 *
 * - Solo cuentan las noticias de las últimas 24 h con región EE.UU. o eurozona.
 * - Peso de cada noticia = antigüedad × importancia × sorpresa:
 *     · antigüedad: vida media de 6 h (una noticia de hace 6 h pesa la mitad).
 *     · importancia: ALTO 3, MEDIO 2, BAJO 1 (ver features/news/lib/impact.ts).
 *     · sorpresa: ×1 si el dato coincide con lo esperado, hasta ×2 si sorprende mucho.
 * - Promedio ponderado > 0.2 → ALCISTA | < -0.2 → BAJISTA | entre ambos → RANGO.
 * - Menos de 3 noticias relevantes → SIN_DATOS.
 * - La confianza combina la fuerza del promedio con el consenso entre noticias
 *   (baja si están divididas) y se reduce cuando hay pocas noticias.
 */
import type { ClassifiedNews, ImpactLevel, VerdictResult } from '@/shared/types'
import { contentWeight } from '@/features/news/lib/impact'

/** Ventana de análisis: últimas 24 horas. */
export const WINDOW_HOURS = 24
/** Vida media del peso de cada noticia, en horas. */
export const HALF_LIFE_HOURS = 6
/** Umbral del promedio para declarar tendencia. */
export const THRESHOLD = 0.2
/** Mínimo de noticias relevantes para dar un veredicto. */
export const MIN_NEWS = 3
/** Con este número de noticias el tamaño de la muestra ya no limita la confianza. */
const FULL_SAMPLE = 10

const HOUR_MS = 60 * 60 * 1000

const IMPACT_LABEL: Record<ImpactLevel, string> = { ALTO: 'alto', MEDIO: 'medio', BAJO: 'bajo' }

interface WeightedNews {
  news: ClassifiedNews
  ageHours: number
  weight: number
}

/** Selecciona las noticias relevantes de la ventana y les asigna su peso. */
function weightRecentNews(news: readonly ClassifiedNews[], now: Date): WeightedNews[] {
  const result: WeightedNews[] = []
  for (const item of news) {
    if (item.region === 'OTRA') continue
    const published = Date.parse(item.publishedAt)
    if (Number.isNaN(published)) continue
    // Toleramos pequeñas diferencias de reloj (fechas hasta 5 min en el futuro).
    const ageHours = Math.max(0, (now.getTime() - published) / HOUR_MS)
    if (published - now.getTime() > 5 * 60 * 1000 || ageHours > WINDOW_HOURS) continue

    const recency = Math.pow(0.5, ageHours / HALF_LIFE_HOURS)
    result.push({ news: item, ageHours, weight: recency * contentWeight(item.impact, item.surprise) })
  }
  return result
}

/** "1 noticia" / "3 noticias". */
function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`
}

/**
 * Consenso entre las noticias con dirección (0 = divididas a partes iguales, 1 = todas
 * apuntan al mismo lado). Las neutrales no cuentan aquí.
 */
function agreement(recent: readonly WeightedNews[]): number {
  let net = 0
  let total = 0
  for (const r of recent) {
    net += r.weight * r.news.sentiment
    total += r.weight * Math.abs(r.news.sentiment)
  }
  return total === 0 ? 0 : Math.abs(net) / total
}

/** Calcula el veredicto. `now` es inyectable para que las pruebas sean deterministas. */
export function computeVerdict(
  news: readonly ClassifiedNews[],
  now: Date = new Date(),
): VerdictResult {
  const recent = weightRecentNews(news, now)
  const n = recent.length

  if (n < MIN_NEWS) {
    return {
      verdict: 'SIN_DATOS',
      confidence: 0,
      newsCount: n,
      reasons: [
        `Solo ${plural(n, 'noticia relevante', 'noticias relevantes')} sobre EE.UU. o la eurozona en las últimas 24 h (mínimo ${MIN_NEWS}).`,
        'Sin datos suficientes para una lectura por noticias.',
        'Prueba a actualizar las noticias más tarde.',
      ],
    }
  }

  // Promedio ponderado: las noticias recientes, importantes y sorprendentes pesan más.
  const totalWeight = recent.reduce((acc, r) => acc + r.weight, 0)
  const average = recent.reduce((acc, r) => acc + r.weight * r.news.sentiment, 0) / totalWeight

  const verdict = average > THRESHOLD ? 'ALCISTA' : average < -THRESHOLD ? 'BAJISTA' : 'RANGO'

  // Confianza:
  //  - tendencia: mitad fuerza del promedio (qué tan lejos del umbral) y mitad consenso.
  //  - rango: qué tan cerca de 0 está el promedio.
  //  - en ambos casos se reduce si hay pocas noticias.
  const consensus = agreement(recent)
  const base =
    verdict === 'RANGO'
      ? 1 - Math.abs(average) / THRESHOLD
      : 0.5 * ((Math.abs(average) - THRESHOLD) / (1 - THRESHOLD)) + 0.5 * consensus
  const sampleFactor = 0.5 + 0.5 * Math.min(1, n / FULL_SAMPLE)
  const confidence = Math.round(Math.min(1, Math.max(0, base)) * sampleFactor * 100)

  return { verdict, confidence, newsCount: n, reasons: buildReasons(recent, consensus) }
}

/** Tres razones en lenguaje sencillo. */
function buildReasons(recent: readonly WeightedNews[], consensus: number): string[] {
  const n = recent.length
  const proUsd = recent.filter((r) => r.news.sentiment === -1).length
  const proEur = recent.filter((r) => r.news.sentiment === 1).length
  const neutral = n - proUsd - proEur

  // 1. Balance de noticias (y si están de acuerdo o divididas).
  const split = proUsd > 0 && proEur > 0 && consensus < 0.5 ? ' Las noticias están divididas.' : ''
  let balance: string
  if (proUsd > proEur) {
    balance = `${proUsd} de ${n} noticias favorecen al dólar (${proEur} al euro, ${neutral} neutrales).${split}`
  } else if (proEur > proUsd) {
    balance = `${proEur} de ${n} noticias favorecen al euro (${proUsd} al dólar, ${neutral} neutrales).${split}`
  } else {
    balance = `Empate: ${proEur} noticias favorecen al euro y ${proUsd} al dólar (${neutral} neutrales).`
  }

  // 2. La noticia con dirección que más pesa en el resultado.
  const directional = recent.filter((r) => r.news.sentiment !== 0)
  const top = directional.reduce<WeightedNews | null>(
    (best, r) => (best === null || r.weight > best.weight ? r : best),
    null,
  )
  let topReason: string
  if (top) {
    const side = top.news.sentiment === 1 ? 'al euro' : 'al dólar'
    const impact = IMPACT_LABEL[top.news.impact ?? 'MEDIO']
    const surprise = (top.news.surprise ?? 0) >= 0.5 ? ', con sorpresa grande frente a lo esperado' : ''
    topReason = `La noticia que más pesa favorece ${side} (impacto ${impact}${surprise}): «${top.news.title}».`
  } else {
    topReason = 'Ninguna noticia tiene una dirección clara: todas son neutrales.'
  }

  // 3. Qué dicen las noticias más recientes (últimas 6 h).
  const latest = recent.filter((r) => r.ageHours <= HALF_LIFE_HOURS)
  const latestSum = latest.reduce((acc, r) => acc + r.news.sentiment, 0)
  let recency: string
  if (latest.length === 0) {
    recency = 'No hay noticias relevantes en las últimas 6 h; pesan más las de horas anteriores.'
  } else if (latestSum > 0) {
    recency = `Las noticias de las últimas 6 h (${latest.length}) se inclinan hacia el euro.`
  } else if (latestSum < 0) {
    recency = `Las noticias de las últimas 6 h (${latest.length}) se inclinan hacia el dólar.`
  } else {
    recency = `Las noticias de las últimas 6 h (${latest.length}) están equilibradas.`
  }

  return [balance, topReason, recency]
}
