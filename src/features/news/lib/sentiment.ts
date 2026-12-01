/**
 * Clasificador de sentimiento de titulares para el EUR/USD (versión 1: diccionario).
 *
 * Es una función pura y aislada: recibe un titular y devuelve { sentiment, region }.
 * Para cambiarla por un modelo de lenguaje basta con reemplazar classifyHeadline
 * manteniendo la misma firma.
 *
 * REGLA CLAVE
 *   - Lo que fortalece al DÓLAR es NEGATIVO para el EUR/USD
 *     (Fed agresiva / subida de tasas en EE.UU., buen empleo, inflación alta en EE.UU.).
 *   - Lo que fortalece al EURO es POSITIVO para el EUR/USD
 *     (BCE agresivo, buenos datos de la eurozona).
 *   - Lo contrario en cada caso (Fed recortando = positivo; datos débiles en Europa = negativo).
 *
 * Algoritmo
 *   1. Movimiento directo de la divisa ("dollar falls", "el euro sube"): manda sobre lo demás.
 *   2. Si no hay movimiento directo: se detecta la región (EE.UU. o eurozona) y luego
 *      si el dato/discurso es FUERTE (+1) o DÉBIL (-1).
 *   3. EE.UU. fuerte → -1, EE.UU. débil → +1, eurozona fuerte → +1, eurozona débil → -1.
 */
import type { Region, Sentiment } from '@/shared/types'

export interface HeadlineClassification {
  sentiment: Sentiment
  region: Region
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                           */
/* ------------------------------------------------------------------ */

/** Minúsculas y sin tildes, para comparar con el diccionario. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`]/g, "'")
    .toLowerCase()
}

/** Construye una expresión regular de palabras completas a partir de una lista. */
function wordsRegex(words: readonly string[]): RegExp {
  return new RegExp(`\\b(?:${words.join('|')})\\b`, 'g')
}

/** Cuenta cuántas coincidencias tiene un texto con una expresión regular global. */
function countMatches(text: string, regex: RegExp): number {
  return text.match(regex)?.length ?? 0
}

function sign(n: number): Sentiment {
  if (n > 0) return 1
  if (n < 0) return -1
  return 0
}

/* ------------------------------------------------------------------ */
/* Diccionarios                                                         */
/* ------------------------------------------------------------------ */

/** "Dólares" de otros países: no son el USD y se neutralizan antes de analizar. */
const OTHER_DOLLARS =
  /\b(?:australian|aussie|canadian|kiwi|new zealand|nz|hong kong|singapore|taiwan(?:ese)?)\s+dollars?\b/g

/** Palabras que identifican a EE.UU. (ya normalizadas). */
const US_WORDS = wordsRegex([
  'fed',
  'fomc',
  'powell',
  'federal reserve',
  'reserva federal',
  'waller',
  'bowman',
  'jefferson',
  'goolsbee',
  'logan',
  'hammack',
  'musalem',
  'kashkari',
  'bostic',
  'united states',
  'estados unidos',
  'ee\\.?\\s?uu',
  'american',
  'americano',
  'estadounidense',
  'dollar',
  'dollars',
  'dolar',
  'usd',
  'greenback',
  'dxy',
  'nfp',
  'non-?farm',
  'payrolls',
  'nominas',
  'treasury',
  'treasuries',
  'jolts',
  'ism',
  'pce',
  'wall street',
  'white house',
  'casa blanca',
])

/** "US", "U.S." o "USA" en el texto original (sensible a mayúsculas para no confundir con "us"). */
const US_ABBREVIATION = /\bU\.S\.|\bUSA?\b/g

/** Palabras que identifican a la eurozona (ya normalizadas). */
const EU_WORDS = wordsRegex([
  'ecb',
  'bce',
  'lagarde',
  'schnabel',
  'de guindos',
  'nagel',
  'villeroy',
  'banco central europeo',
  'european central bank',
  'eurozone',
  'euro area',
  'euro zone',
  'eurozona',
  'zona del euro',
  'euro',
  'euros',
  'eur',
  'germany',
  'german',
  'germany\'s',
  'alemania',
  'aleman',
  'alemana',
  'france',
  'french',
  'francia',
  'italy',
  'italian',
  'italia',
  'spain',
  'spanish',
  'espana',
  'ifo',
  'zew',
  'bunds?',
  'eu',
  'ue',
  'europe',
  'european',
  'europa',
  'europeo',
  'europea',
])

/** Sujetos para detectar movimientos directos de la divisa. */
const EUR_SUBJECTS = new Set(['euro', 'euros', 'eur', 'eur/usd', 'eurusd'])
const USD_SUBJECTS = new Set(['dollar', 'dollars', 'dolar', 'usd', 'greenback', 'dxy'])

/** Verbos/adjetivos de subida o fortaleza de una divisa. */
const UP_TOKENS = new Set([
  'rise', 'rises', 'rising', 'rose',
  'gain', 'gains', 'gained', 'gaining',
  'climb', 'climbs', 'climbed',
  'rally', 'rallies', 'rallied',
  'jump', 'jumps', 'jumped',
  'surge', 'surges', 'surged',
  'soar', 'soars', 'soared',
  'advance', 'advances', 'advanced',
  'strengthen', 'strengthens', 'strengthened', 'strength', 'stronger', 'strongest',
  'firm', 'firms', 'firmer',
  'higher', 'rebound', 'rebounds', 'recover', 'recovers', 'buoyed',
  'sube', 'suben', 'subio', 'gana', 'ganan', 'avanza', 'repunta',
  'fortalece', 'fortalecido', 'alza',
])

/** Verbos/adjetivos de caída o debilidad de una divisa. */
const DOWN_TOKENS = new Set([
  'fall', 'falls', 'falling', 'fell',
  'drop', 'drops', 'dropped',
  'slip', 'slips', 'slipped',
  'slide', 'slides', 'slid',
  'decline', 'declines', 'declined',
  'ease', 'eases', 'eased', 'easing',
  'weaken', 'weakens', 'weakened', 'weaker', 'weakness',
  'lower', 'sink', 'sinks', 'sank',
  'tumble', 'tumbles', 'tumbled',
  'plunge', 'plunges', 'plunged',
  'retreat', 'retreats', 'retreated',
  'lose', 'loses', 'lost',
  'slump', 'slumps', 'slumped', 'pressure', 'pressured',
  'cae', 'caen', 'cayo', 'baja', 'bajan', 'retrocede', 'debilita', 'pierde', 'presion',
])

/** Cuántas palabras después del sujeto se busca el verbo. */
const LOOKAHEAD = 4

/* --- Fuerza / debilidad del dato o del discurso --- */

/** Política monetaria agresiva (hawkish): pesa doble. */
const HAWKISH = wordsRegex([
  'hawkish',
  'hikes?',
  'hiked',
  'hiking',
  'raises? (?:interest )?rates',
  'raised (?:interest )?rates',
  'rate increases?',
  'tighten\\w*',
  'higher for longer',
  'agresiv[oa]s?',
  '(?:subida|alza|aumento)s? de (?:las )?(?:tasas|tipos)',
  '(?:sube|suben|subio|eleva) (?:las |los )?(?:tasas|tipos)',
  'endurec\\w*',
])

/** Política monetaria laxa (dovish): pesa doble. */
const DOVISH = wordsRegex([
  'dovish',
  'cuts?',
  'cutting',
  'slash\\w*',
  'loosen\\w*',
  'easing cycle',
  'recortes?',
  'recorta\\w*',
  'rebaja\\w*',
  '(?:baja|bajada)s? de (?:las )?(?:tasas|tipos)',
  'flexibiliz\\w*',
  'paloma\\w*',
])

/** Calidad del dato: fuerte. */
const STRONG_QUALITY = wordsRegex([
  'beats?',
  'tops? (?:expectations|forecasts?|estimates)',
  'above (?:expectations|forecasts?|estimates|consensus)',
  'better than expected',
  'better-than-expected',
  'strong',
  'stronger',
  'strongest',
  'robust',
  'hot',
  'hotter',
  'solid',
  'upbeat',
  'resilient',
  'supera\\w*',
  'mejor de lo esperado',
  'fuerte',
  'solido',
])

/** Calidad del dato: débil. */
const WEAK_QUALITY = wordsRegex([
  'miss',
  'misses',
  'missed',
  'below (?:expectations|forecasts?|estimates|consensus)',
  'worse than expected',
  'worse-than-expected',
  'weak',
  'weaker',
  'weakness',
  'soft',
  'softer',
  'slowdown',
  'contraction',
  'contracts?',
  'shrinks?',
  'recession',
  'disappoint\\w*',
  'debil\\w*',
  'peor de lo esperado',
  'desaceler\\w*',
  'contraccion',
  'recesion',
])

/** Movimiento del dato hacia arriba (se invierte en datos de desempleo). */
const MOVES_UP = wordsRegex([
  'rises?',
  'rose',
  'rising',
  'jumps?',
  'jumped',
  'surges?',
  'surged',
  'accelerates?',
  'accelerated',
  'climbs?',
  'climbed',
  'increases?',
  'increased',
  'sube',
  'suben',
  'subio',
  'repunta',
  'acelera',
  'aumenta',
])

/** Movimiento del dato hacia abajo (se invierte en datos de desempleo). */
const MOVES_DOWN = wordsRegex([
  'falls?',
  'fell',
  'falling',
  'drops?',
  'dropped',
  'declines?',
  'declined',
  'slows?',
  'slowed',
  'slowing',
  'cools?',
  'cooled',
  'cooling',
  'eases?',
  'eased',
  'easing',
  'plunges?',
  'tumbles?',
  'cae',
  'caen',
  'cayo',
  'baja',
  'bajan',
  'bajo',
  'retrocede',
  'disminuye',
])

/** Datos donde "subir" es malo (más desempleo = economía más débil). */
const INVERTED_INDICATOR = wordsRegex(['unemployment', 'jobless', 'claims', 'desempleo', 'paro'])

/**
 * Formato típico de dato económico: "+3.7% vs +3.9% y/y expected", "250K vs 180K est",
 * "6.8 vs 13.4 prior". Grupo 1 = dato real, grupo 2 = esperado/anterior.
 */
const ACTUAL_VS_EXPECTED =
  /([+-]?\d+(?:\.\d+)?)\s*(?:%|k|m|b|bn)?\s*(?:y\/y|m\/m|q\/q|yoy|mom)?\s+vs\.?\s+([+-]?\d+(?:\.\d+)?)\s*(?:%|k|m|b|bn)?\s*(?:y\/y|m\/m|q\/q|yoy|mom)?\s*(?:expected|exp|estimates?|est|consensus|forecast|prior|previous)\b/

/* ------------------------------------------------------------------ */
/* Pasos del clasificador                                               */
/* ------------------------------------------------------------------ */

interface DirectSignal {
  sentiment: Sentiment
  region: Region
}

/**
 * Paso 1: busca movimientos directos de la divisa ("dollar eases", "el euro sube").
 * Devuelve null si no encuentra ninguno o si las señales se anulan.
 */
function detectDirectMove(text: string): DirectSignal | null {
  const tokens = text.split(/[^a-z0-9/]+/).filter(Boolean)
  let total = 0
  let firstRegion: Region | null = null

  for (const [i, token] of tokens.entries()) {
    const isEur = EUR_SUBJECTS.has(token)
    const isUsd = USD_SUBJECTS.has(token)
    if (!isEur && !isUsd) continue

    // Buscamos el primer verbo de subida/bajada en las siguientes palabras.
    for (let j = i + 1; j <= i + LOOKAHEAD && j < tokens.length; j++) {
      const next = tokens[j] ?? ''
      if (EUR_SUBJECTS.has(next) || USD_SUBJECTS.has(next)) break
      const direction = UP_TOKENS.has(next) ? 1 : DOWN_TOKENS.has(next) ? -1 : 0
      if (direction === 0) continue
      // Euro sube → EUR/USD sube. Dólar sube → EUR/USD baja.
      total += isEur ? direction : -direction
      firstRegion ??= isEur ? 'EU' : 'US'
      break
    }
  }

  const sentiment = sign(total)
  if (sentiment === 0 || firstRegion === null) return null
  return { sentiment, region: firstRegion }
}

/** Paso 2a: decide si el titular habla de EE.UU., de la eurozona o de otra cosa. */
function detectRegion(original: string, text: string): Region {
  // El par EUR/USD menciona ambas regiones: no sirve para decidir.
  const withoutPair = text.replace(/\beur\/?usd\b/g, ' ')
  const us = countMatches(withoutPair, US_WORDS) + countMatches(original, US_ABBREVIATION)
  const eu = countMatches(withoutPair, EU_WORDS)
  if (us > eu) return 'US'
  if (eu > us) return 'EU'
  return 'OTRA'
}

/** Paso 2b: ¿el dato o el discurso es fuerte (+1), débil (-1) o neutro (0)? */
function detectStrength(text: string): Sentiment {
  const inverted = INVERTED_INDICATOR.test(text)
  INVERTED_INDICATOR.lastIndex = 0

  // Si hay un dato numérico "real vs esperado", es la señal más fiable.
  const numbers = ACTUAL_VS_EXPECTED.exec(text)
  if (numbers?.[1] !== undefined && numbers[2] !== undefined) {
    const diff = parseFloat(numbers[1]) - parseFloat(numbers[2])
    if (diff !== 0) return sign(inverted ? -diff : diff)
  }

  const policy = 2 * (countMatches(text, HAWKISH) - countMatches(text, DOVISH))
  const quality = countMatches(text, STRONG_QUALITY) - countMatches(text, WEAK_QUALITY)
  const moves = countMatches(text, MOVES_UP) - countMatches(text, MOVES_DOWN)

  return sign(policy + quality + (inverted ? -moves : moves))
}

/* ------------------------------------------------------------------ */
/* API pública                                                          */
/* ------------------------------------------------------------------ */

/**
 * Clasifica un titular según su efecto esperado sobre el EUR/USD.
 *
 * @example classifyHeadline('US nonfarm payrolls 250K vs 180K expected')
 *          // → { sentiment: -1, region: 'US' }  (dato fuerte en EE.UU. = dólar fuerte)
 */
export function classifyHeadline(title: string): HeadlineClassification {
  const text = normalize(title).replace(OTHER_DOLLARS, ' otra-divisa ')

  // 1. Movimiento directo de la divisa.
  const direct = detectDirectMove(text)
  if (direct) return direct

  // 2. Región + fuerza del dato.
  const region = detectRegion(title, text)
  if (region === 'OTRA') return { sentiment: 0, region }

  const strength = detectStrength(text)
  // 3. Fortaleza en EE.UU. favorece al dólar (negativo); en la eurozona, al euro (positivo).
  const sentiment = region === 'US' ? sign(-strength) : strength
  return { sentiment, region }
}
