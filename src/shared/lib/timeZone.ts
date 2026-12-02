/**
 * Zonas horarias (IANA, p. ej. "America/Bogota") para mostrar las horas al usuario.
 *
 * La zona se detecta del dispositivo con Intl (sin APIs ni permisos) y se puede cambiar a mano.
 * Solo afecta a cómo se MUESTRAN las horas: los cálculos (sesiones, velas, aciertos) usan
 * las horas reales de cada mercado y no dependen de ella.
 */

/** Zona por defecto si el navegador no informa la suya (la de la versión original de la app). */
export const FALLBACK_TIME_ZONE = 'America/Bogota'

/** true si el navegador reconoce la zona. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/** Zona horaria del dispositivo (o la de reserva si no se puede detectar). */
export function detectTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    // Algunos navegadores devuelven el alias "Etc/Unknown" o nada.
    return tz && tz !== 'Etc/Unknown' && isValidTimeZone(tz) ? tz : FALLBACK_TIME_ZONE
  } catch {
    return FALLBACK_TIME_ZONE
  }
}

/* ------------------------------------------------------------------ */
/* Formateadores (Intl es caro de crear: se reutilizan)                 */
/* ------------------------------------------------------------------ */

const formatterCache = new Map<string, Intl.DateTimeFormat>()

/** Intl.DateTimeFormat en español para una zona, cacheado por zona y opciones. */
export function dateTimeFormat(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`
  let formatter = formatterCache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('es-CO', { ...options, timeZone })
    formatterCache.set(key, formatter)
  }
  return formatter
}

/* ------------------------------------------------------------------ */
/* Nombres y desfase                                                    */
/* ------------------------------------------------------------------ */

/** Nombres en español de las ciudades más habituales (el resto se toma del identificador IANA). */
const CITY_ES: Record<string, string> = {
  'America/Bogota': 'Bogotá',
  'America/Mexico_City': 'Ciudad de México',
  'America/New_York': 'Nueva York',
  'America/Los_Angeles': 'Los Ángeles',
  'America/Sao_Paulo': 'São Paulo',
  'America/Argentina/Buenos_Aires': 'Buenos Aires',
  'America/Havana': 'La Habana',
  'America/Panama': 'Panamá',
  'America/Asuncion': 'Asunción',
  'America/Puerto_Rico': 'Puerto Rico',
  'America/Santo_Domingo': 'Santo Domingo',
  'America/Costa_Rica': 'Costa Rica',
  'America/El_Salvador': 'El Salvador',
  'America/La_Paz': 'La Paz',
  'America/Bahia_Banderas': 'Bahía de Banderas',
  'America/Cancun': 'Cancún',
  'Europe/London': 'Londres',
  'Europe/Paris': 'París',
  'Europe/Berlin': 'Berlín',
  'Europe/Rome': 'Roma',
  'Europe/Lisbon': 'Lisboa',
  'Europe/Brussels': 'Bruselas',
  'Europe/Zurich': 'Zúrich',
  'Europe/Athens': 'Atenas',
  'Europe/Moscow': 'Moscú',
  'Europe/Stockholm': 'Estocolmo',
  'Europe/Warsaw': 'Varsovia',
  'Europe/Vienna': 'Viena',
  'Europe/Prague': 'Praga',
  'Europe/Amsterdam': 'Ámsterdam',
  'Europe/Copenhagen': 'Copenhague',
  'Europe/Dublin': 'Dublín',
  'Europe/Istanbul': 'Estambul',
  'Atlantic/Canary': 'Canarias',
  'Asia/Tokyo': 'Tokio',
  'Asia/Shanghai': 'Shanghái',
  'Asia/Singapore': 'Singapur',
  'Asia/Dubai': 'Dubái',
  'Asia/Seoul': 'Seúl',
  'Asia/Kolkata': 'Calcuta',
  'Asia/Jerusalem': 'Jerusalén',
  'Australia/Sydney': 'Sídney',
  'Pacific/Auckland': 'Auckland',
  UTC: 'UTC',
  'Etc/UTC': 'UTC',
}

/** Nombre corto de la zona para mostrar: "Bogotá", "Madrid", "Ciudad de México"… */
export function timeZoneCity(timeZone: string): string {
  const known = CITY_ES[timeZone]
  if (known) return known
  const last = timeZone.split('/').at(-1) ?? timeZone
  return last.replace(/_/g, ' ')
}

/** Desfase de la zona respecto a UTC en minutos en un instante (Bogotá = −300). */
export function utcOffsetMinutes(timeZone: string, date: Date = new Date()): number {
  // "GMT-05:00", "GMT+05:30" o "GMT" (UTC).
  const name =
    dateTimeFormat(timeZone, { timeZoneName: 'longOffset' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name)
  if (!match) return 0
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return match[1] === '-' ? -minutes : minutes
}

/** "UTC−5", "UTC+5:30", "UTC" (con el signo menos tipográfico). */
export function formatUtcOffset(minutes: number): string {
  if (minutes === 0) return 'UTC'
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `UTC${minutes < 0 ? '−' : '+'}${String(h)}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/* ------------------------------------------------------------------ */
/* Lista para el selector                                               */
/* ------------------------------------------------------------------ */

export interface TimeZoneOption {
  id: string
  /** "Bogotá (UTC−5)" */
  label: string
  offset: number
  /** País (si se conoce), para mostrarlo y buscar: "Colombia". */
  country?: string
  /** Texto normalizado para la búsqueda (ciudad, país, región, identificador y desfase). */
  search: string
}

export interface TimeZoneGroup {
  region: string
  options: TimeZoneOption[]
}

const REGION_ES: Record<string, string> = {
  America: 'América',
  Europe: 'Europa',
  Asia: 'Asia',
  Africa: 'África',
  Australia: 'Australia',
  Pacific: 'Pacífico',
  Atlantic: 'Atlántico',
  Indian: 'Índico',
  Antarctica: 'Antártida',
  Arctic: 'Ártico',
}

/**
 * País de las zonas más consultadas (Intl no lo ofrece). Sirve para buscar "Colombia", "España"…
 * Las zonas que no estén aquí se encuentran igual por ciudad, región o desfase.
 */
const COUNTRY_ES: Record<string, string> = {
  'America/Bogota': 'Colombia',
  'America/Mexico_City': 'México',
  'America/Cancun': 'México',
  'America/Monterrey': 'México',
  'America/Tijuana': 'México',
  'America/Lima': 'Perú',
  'America/Guayaquil': 'Ecuador',
  'America/Caracas': 'Venezuela',
  'America/Santiago': 'Chile',
  'America/Argentina/Buenos_Aires': 'Argentina',
  'America/Montevideo': 'Uruguay',
  'America/Asuncion': 'Paraguay',
  'America/La_Paz': 'Bolivia',
  'America/Sao_Paulo': 'Brasil',
  'America/Panama': 'Panamá',
  'America/Costa_Rica': 'Costa Rica',
  'America/Managua': 'Nicaragua',
  'America/Tegucigalpa': 'Honduras',
  'America/El_Salvador': 'El Salvador',
  'America/Guatemala': 'Guatemala',
  'America/Havana': 'Cuba',
  'America/Santo_Domingo': 'República Dominicana',
  'America/Puerto_Rico': 'Puerto Rico',
  'America/New_York': 'Estados Unidos',
  'America/Chicago': 'Estados Unidos',
  'America/Denver': 'Estados Unidos',
  'America/Phoenix': 'Estados Unidos',
  'America/Los_Angeles': 'Estados Unidos',
  'America/Anchorage': 'Estados Unidos',
  'Pacific/Honolulu': 'Estados Unidos',
  'America/Toronto': 'Canadá',
  'America/Vancouver': 'Canadá',
  'Europe/Madrid': 'España',
  'Atlantic/Canary': 'España',
  'Europe/Lisbon': 'Portugal',
  'Europe/London': 'Reino Unido',
  'Europe/Dublin': 'Irlanda',
  'Europe/Paris': 'Francia',
  'Europe/Berlin': 'Alemania',
  'Europe/Rome': 'Italia',
  'Europe/Amsterdam': 'Países Bajos',
  'Europe/Brussels': 'Bélgica',
  'Europe/Zurich': 'Suiza',
  'Europe/Vienna': 'Austria',
  'Europe/Stockholm': 'Suecia',
  'Europe/Oslo': 'Noruega',
  'Europe/Copenhagen': 'Dinamarca',
  'Europe/Warsaw': 'Polonia',
  'Europe/Prague': 'Chequia',
  'Europe/Athens': 'Grecia',
  'Europe/Istanbul': 'Turquía',
  'Europe/Moscow': 'Rusia',
  'Asia/Tokyo': 'Japón',
  'Asia/Shanghai': 'China',
  'Asia/Hong_Kong': 'Hong Kong',
  'Asia/Singapore': 'Singapur',
  'Asia/Seoul': 'Corea del Sur',
  'Asia/Kolkata': 'India',
  'Asia/Dubai': 'Emiratos Árabes Unidos',
  'Asia/Jerusalem': 'Israel',
  'Australia/Sydney': 'Australia',
  'Pacific/Auckland': 'Nueva Zelanda',
  'Africa/Johannesburg': 'Sudáfrica',
  'Africa/Cairo': 'Egipto',
  'Africa/Lagos': 'Nigeria',
}

/** Minúsculas y sin tildes, para comparar búsquedas ("bogota" encuentra "Bogotá"). */
export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Variantes del desfase para buscar: "utc-5 gmt-5 -5 -05:00" (con guion normal). */
function offsetSearchTerms(minutes: number): string {
  const label = formatUtcOffset(minutes).replace('−', '-') // "UTC-5", "UTC+5:30", "UTC"
  const short = label.replace('UTC', '') // "-5"
  const sign = minutes < 0 ? '-' : '+'
  const abs = Math.abs(minutes)
  const long = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
  return `${label} ${label.replace('UTC', 'GMT')} ${short} ${long}`
}

/**
 * Filtra las zonas por texto. Cada palabra de la búsqueda debe aparecer (en cualquier orden) en la
 * ciudad, el país, la región, el identificador IANA o el desfase, sin tildes ni mayúsculas.
 * Devuelve solo los grupos con resultados.
 */
export function filterTimeZoneGroups(groups: readonly TimeZoneGroup[], query: string): TimeZoneGroup[] {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...groups]
  return groups
    .map((g) => ({ ...g, options: g.options.filter((o) => words.every((w) => o.search.includes(w))) }))
    .filter((g) => g.options.length > 0)
}

/** Zonas que conoce el navegador (o una lista mínima si no admite Intl.supportedValuesOf). */
function allTimeZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return [FALLBACK_TIME_ZONE, 'America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'Europe/London', 'UTC']
  }
}

/**
 * Zonas agrupadas por región y ordenadas por desfase y nombre, para un <select>.
 * Incluye siempre `extra` (p. ej. la zona detectada) aunque el navegador no la liste.
 */
export function timeZoneGroups(extra: readonly string[] = [], date: Date = new Date()): TimeZoneGroup[] {
  const ids = new Set([...allTimeZones(), ...extra.filter(isValidTimeZone)])
  const groups = new Map<string, TimeZoneOption[]>()
  for (const id of ids) {
    const prefix = id.includes('/') ? (id.split('/')[0] ?? '') : ''
    const region = REGION_ES[prefix] ?? 'Otras'
    const offset = utcOffsetMinutes(id, date)
    const country = COUNTRY_ES[id]
    const label = `${timeZoneCity(id)} (${formatUtcOffset(offset)})`
    const search = normalizeSearch(
      `${label} ${country ?? ''} ${region} ${id.replace(/_/g, ' ')} ${offsetSearchTerms(offset)}`,
    )
    const option: TimeZoneOption = { id, offset, label, search, ...(country ? { country } : {}) }
    const list = groups.get(region)
    if (list) list.push(option)
    else groups.set(region, [option])
  }
  const order = [...Object.values(REGION_ES), 'Otras']
  return [...groups.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([region, options]) => ({
      region,
      options: options.sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label, 'es')),
    }))
}

/* ------------------------------------------------------------------ */
/* TradingView                                                          */
/* ------------------------------------------------------------------ */

/** Zonas que admite el widget de TradingView (su lista es cerrada). */
const TRADINGVIEW_ZONES = [
  'Etc/UTC',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Africa/Tunis',
  'America/Anchorage',
  'America/Argentina/Buenos_Aires',
  'America/Bogota',
  'America/Caracas',
  'America/Chicago',
  'America/El_Salvador',
  'America/Juneau',
  'America/Lima',
  'America/Los_Angeles',
  'America/Mexico_City',
  'America/New_York',
  'America/Phoenix',
  'America/Santiago',
  'America/Sao_Paulo',
  'America/Toronto',
  'America/Vancouver',
  'Asia/Almaty',
  'Asia/Bahrain',
  'Asia/Bangkok',
  'Asia/Chongqing',
  'Asia/Colombo',
  'Asia/Dhaka',
  'Asia/Dubai',
  'Asia/Ho_Chi_Minh',
  'Asia/Hong_Kong',
  'Asia/Jakarta',
  'Asia/Jerusalem',
  'Asia/Karachi',
  'Asia/Kathmandu',
  'Asia/Kolkata',
  'Asia/Kuwait',
  'Asia/Manila',
  'Asia/Muscat',
  'Asia/Qatar',
  'Asia/Riyadh',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Taipei',
  'Asia/Tehran',
  'Asia/Tokyo',
  'Asia/Yangon',
  'Atlantic/Reykjavik',
  'Australia/Adelaide',
  'Australia/Brisbane',
  'Australia/Perth',
  'Australia/Sydney',
  'Europe/Amsterdam',
  'Europe/Athens',
  'Europe/Belgrade',
  'Europe/Berlin',
  'Europe/Brussels',
  'Europe/Bucharest',
  'Europe/Budapest',
  'Europe/Copenhagen',
  'Europe/Dublin',
  'Europe/Helsinki',
  'Europe/Istanbul',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Luxembourg',
  'Europe/Madrid',
  'Europe/Malta',
  'Europe/Moscow',
  'Europe/Oslo',
  'Europe/Paris',
  'Europe/Riga',
  'Europe/Rome',
  'Europe/Stockholm',
  'Europe/Tallinn',
  'Europe/Vilnius',
  'Europe/Warsaw',
  'Europe/Zurich',
  'Pacific/Auckland',
  'Pacific/Chatham',
  'Pacific/Honolulu',
  'Pacific/Norfolk',
] as const

/**
 * Zona equivalente para TradingView. Si la del usuario no está en su lista, se elige una que
 * tenga el mismo desfase hoy y dentro de medio año (mismo horario de verano); si no hay, una con
 * el mismo desfase hoy; y si tampoco, UTC.
 */
export function tradingViewTimeZone(timeZone: string, date: Date = new Date()): string {
  if (timeZone === 'UTC') return 'Etc/UTC'
  if ((TRADINGVIEW_ZONES as readonly string[]).includes(timeZone)) return timeZone
  const later = new Date(date.getTime() + 182 * 86_400_000)
  const now = utcOffsetMinutes(timeZone, date)
  const then = utcOffsetMinutes(timeZone, later)
  const sameNow = TRADINGVIEW_ZONES.filter((z) => utcOffsetMinutes(z, date) === now)
  return sameNow.find((z) => utcOffsetMinutes(z, later) === then) ?? sameNow[0] ?? 'Etc/UTC'
}
