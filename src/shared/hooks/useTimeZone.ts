import { useSyncExternalStore } from 'react'
import { detectTimeZone, formatUtcOffset, isValidTimeZone, timeZoneCity, utcOffsetMinutes } from '@/shared/lib/timeZone'

/**
 * Zona horaria con la que se muestran las horas en toda la app.
 *
 * Por defecto, la del dispositivo. Si el usuario elige otra en el selector, se guarda en este
 * navegador (localStorage) y se sincroniza entre pestañas. Si el almacenamiento está bloqueado,
 * la elección dura solo mientras la página está abierta.
 */

const STORAGE_KEY = 'fxpulse.timezone.v1'

/** Zona del dispositivo (se detecta una vez al cargar). */
const DETECTED = typeof window === 'undefined' ? 'UTC' : detectTimeZone()

function load(): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw && isValidTimeZone(raw) ? raw : null
  } catch {
    return null
  }
}

let chosen: string | null = typeof window === 'undefined' ? null : load()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      chosen = load()
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

const getSnapshot = (): string | null => chosen

/** Elige una zona (null = volver a la del dispositivo). */
export function setTimeZone(timeZone: string | null): void {
  const next = timeZone && timeZone !== DETECTED && isValidTimeZone(timeZone) ? timeZone : null
  if (next === chosen) return
  chosen = next
  try {
    if (next) window.localStorage.setItem(STORAGE_KEY, next)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Sin almacenamiento: la elección dura solo esta sesión.
  }
  for (const listener of listeners) listener()
}

export interface TimeZoneInfo {
  /** Zona IANA en uso, p. ej. "Europe/Madrid". */
  timeZone: string
  /** Zona del dispositivo. */
  detected: string
  /** true si se usa la del dispositivo (el usuario no eligió otra). */
  isAuto: boolean
  /** "Madrid" */
  city: string
  /** "UTC+1" (desfase actual, con horario de verano). */
  offsetLabel: string
}

/** Zona horaria en uso y datos para mostrarla. */
export function useTimeZone(): TimeZoneInfo {
  const stored = useSyncExternalStore(subscribe, getSnapshot, () => null)
  const timeZone = stored ?? DETECTED
  return {
    timeZone,
    detected: DETECTED,
    isAuto: stored === null,
    city: timeZoneCity(timeZone),
    offsetLabel: formatUtcOffset(utcOffsetMinutes(timeZone)),
  }
}
