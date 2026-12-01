/**
 * Importancia y sorpresa de un titular (función pura, independiente del sentimiento).
 *
 * - Importancia: una decisión de la Fed o un dato de inflación mueven el EUR/USD mucho
 *   más que un índice regional o un resumen de sesión.
 * - Sorpresa: "250K vs 180K expected" es una sorpresa grande; "+3.7% vs +3.8% expected",
 *   pequeña. Cuanto mayor la sorpresa, más pesa la noticia.
 */
import type { ImpactLevel } from '@/shared/types'
import { normalize } from './sentiment'

export interface HeadlineImpact {
  impact: ImpactLevel
  /** De 0 (sin sorpresa) a 1 (sorpresa máxima). null si el titular no trae "dato vs esperado". */
  surprise: number | null
}

/** Peso de cada nivel de importancia en el veredicto. */
export const IMPACT_WEIGHT: Record<ImpactLevel, number> = { ALTO: 3, MEDIO: 2, BAJO: 1 }

/**
 * Impacto BAJO: índices regionales de la Fed, resúmenes de sesión (repiten noticias ya
 * contadas), previas y pronósticos de analistas. Se revisa antes que ALTO porque
 * "Dallas Fed index" contiene "fed".
 */
const LOW_IMPACT = new RegExp(
  '\\b(?:' +
    [
      '(?:dallas|philadelphia|philly|richmond|kansas city|new york|chicago) fed',
      'empire state',
      'chicago pmi',
      'news wrap',
      'session wrap',
      'wrap',
      'recap',
      'resumen',
      'preview',
      'week ahead',
      'weekly forecast',
      'price forecast',
      'pronostico',
      'main events',
      'technical analysis',
      'analisis tecnico',
    ].join('|') +
    ')\\b',
)

/** Impacto ALTO: bancos centrales y datos macro principales. */
const HIGH_IMPACT = new RegExp(
  '\\b(?:' +
    [
      'rate decision',
      'interest rate decision',
      'decision de (?:tasas|tipos)',
      'fomc',
      '(?:fed|ecb|federal reserve) (?:raises|hikes|cuts|holds|keeps|leaves)',
      '(?:bce|fed|reserva federal) (?:sube|baja|recorta|mantiene)',
      'powell',
      'lagarde',
      'rate (?:hike|cut)s?',
      '(?:hikes?|cuts?|raises?) (?:interest )?rates',
      '(?:subida|alza|recorte|bajada) de (?:las )?(?:tasas|tipos)',
      'non-?farm',
      'nfp',
      'payrolls',
      'nominas',
      'cpi',
      'ipc',
      'inflation',
      'inflacion',
      'pce',
      'gdp',
      'pib',
    ].join('|') +
    ')\\b',
)

/**
 * Dato real vs esperado. Grupos: 1 = real, 2 = unidad real, 3 = esperado, 4 = unidad esperada.
 * Solo cuenta "expected/consensus/forecast" (no "prior": comparar con el dato anterior no es sorpresa).
 */
const ACTUAL_VS_EXPECTED =
  /([+-]?\d+(?:\.\d+)?)\s*(%|k|m|b|bn)?\s*(?:y\/y|m\/m|q\/q|yoy|mom)?\s+vs\.?\s+([+-]?\d+(?:\.\d+)?)\s*(%|k|m|b|bn)?\s*(?:y\/y|m\/m|q\/q|yoy|mom)?\s*(?:expected|exp|estimates?|est|consensus|forecast)\b/

/** Diferencia en puntos porcentuales que se considera sorpresa máxima (datos en %). */
const MAX_SURPRISE_PP = 0.3
/** Diferencia relativa que se considera sorpresa máxima (datos que no son %, p. ej. 250K vs 180K). */
const MAX_SURPRISE_RELATIVE = 0.25

/** Calcula la sorpresa normalizada (0 a 1) de un titular, o null si no trae dato vs esperado. */
export function extractSurprise(title: string): number | null {
  const match = ACTUAL_VS_EXPECTED.exec(normalize(title))
  if (!match?.[1] || !match[3]) return null

  const actual = parseFloat(match[1])
  const expected = parseFloat(match[3])
  const isPercent = match[2] === '%' || match[4] === '%'

  const raw = isPercent
    ? Math.abs(actual - expected) / MAX_SURPRISE_PP
    : Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-9) / MAX_SURPRISE_RELATIVE

  return Math.min(1, raw)
}

/** Importancia y sorpresa de un titular. */
export function assessImpact(title: string): HeadlineImpact {
  const text = normalize(title)
  let impact: ImpactLevel = 'MEDIO'
  if (LOW_IMPACT.test(text)) impact = 'BAJO'
  else if (HIGH_IMPACT.test(text)) impact = 'ALTO'

  return { impact, surprise: extractSurprise(title) }
}

/**
 * Peso total de una noticia por su contenido: importancia × (1 + sorpresa).
 * Una noticia de impacto ALTO con sorpresa máxima pesa 6; un resumen sin dato pesa 1.
 */
export function contentWeight(impact: ImpactLevel = 'MEDIO', surprise: number | null = null): number {
  return IMPACT_WEIGHT[impact] * (1 + (surprise ?? 0))
}
