/** Filtro de relevancia: decide si un titular tiene que ver con el EUR/USD. */

/**
 * Palabras clave que hacen relevante una noticia para el par EUR/USD
 * (se comparan sin tildes y en minúsculas).
 */
const RELEVANCE_PATTERN = new RegExp(
  '\\b(' +
    [
      'eur',
      'usd',
      'eur/usd',
      'eurusd',
      'euros?',
      'eurozone',
      'euro area',
      'eurozona',
      'zona del euro',
      'dollar',
      'dolar',
      'greenback',
      'dxy',
      'ecb',
      'bce',
      'fed',
      'fomc',
      'federal reserve',
      'reserva federal',
      'lagarde',
      'powell',
      'inflation',
      'inflacion',
      'cpi',
      'ipc',
      'pce',
      'interest rates?',
      'rate (?:cut|hike)s?',
      'tasas? de interes',
      'tipos de interes',
      'employment',
      'unemployment',
      'empleo',
      'desempleo',
      'nfp',
      'non-?farm',
      'payrolls',
      'jobs report',
      'gdp',
      'pib',
    ].join('|') +
    ')\\b',
)

/** Quita tildes y pasa a minúsculas para comparar palabras clave. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** true si el titular menciona algo relevante para el EUR/USD. */
export function isRelevant(title: string): boolean {
  return RELEVANCE_PATTERN.test(normalize(title))
}
