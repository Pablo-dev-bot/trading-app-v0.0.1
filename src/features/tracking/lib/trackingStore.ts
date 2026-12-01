/**
 * Almacén de las predicciones guardadas en el navegador (localStorage).
 *
 * Es un "store" externo mínimo para usar con useSyncExternalStore. Si el navegador bloquea
 * el almacenamiento (modo privado, datos de sitio bloqueados…), funciona solo en memoria.
 */
import { isPrediction, type Prediction } from './tracking'

const STORAGE_KEY = 'fxpulse.tracking.v1'

function load(): readonly Prediction[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isPrediction) : []
  } catch {
    return []
  }
}

function save(value: readonly Prediction[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Sin almacenamiento disponible: el historial dura solo esta sesión.
  }
}

let records: readonly Prediction[] = typeof window === 'undefined' ? [] : load()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export const trackingStore = {
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener)
    // Sincroniza si el historial cambia en otra pestaña.
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        records = load()
        listener()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  },

  getSnapshot: (): readonly Prediction[] => records,

  /** Reemplaza el historial (no hace nada si es la misma referencia). */
  set: (next: readonly Prediction[]): void => {
    if (next === records) return
    records = next
    save(next)
    emit()
  },

  clear: (): void => {
    records = []
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignorado
    }
    emit()
  },
}
