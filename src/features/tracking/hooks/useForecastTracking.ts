import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { HourlyBar, VerdictResult } from '@/shared/types'
import type { ForecastResult } from '@/features/forecast/lib/forecast'
import { computeStats, createPrediction, updateRecords, type Prediction, type TrackingStats } from '@/features/tracking/lib/tracking'
import { trackingStore } from '@/features/tracking/lib/trackingStore'

export interface ForecastTracking {
  records: readonly Prediction[]
  stats: TrackingStats
  /** Última predicción guardada que aún espera evaluación. */
  latestPending: Prediction | null
  clear: () => void
}

const EMPTY: readonly HourlyBar[] = []

/**
 * Guarda una predicción por sesión y evalúa las pendientes cuando llegan los precios.
 * Solo guarda cuando ya hay veredicto por noticias y pronóstico, para que la foto sea completa.
 */
export function useForecastTracking(
  forecast: ForecastResult | null,
  verdict: VerdictResult | null,
  hourly: readonly HourlyBar[] | undefined,
): ForecastTracking {
  const records = useSyncExternalStore(trackingStore.subscribe, trackingStore.getSnapshot, trackingStore.getSnapshot)
  const bars = hourly ?? EMPTY

  // Sincroniza con el almacenamiento (sistema externo): añade la foto de hoy y evalúa pendientes.
  useEffect(() => {
    if (!forecast) return
    const now = new Date()
    const current = verdict ? createPrediction(forecast, verdict, now) : null
    trackingStore.set(updateRecords(trackingStore.getSnapshot(), current, bars, now))
  }, [forecast, verdict, bars])

  const stats = useMemo(() => computeStats(records), [records])
  const latestPending = useMemo(() => records.findLast((r) => !r.outcome && !r.expired) ?? null, [records])

  return { records, stats, latestPending, clear: trackingStore.clear }
}
