import { createContext, useCallback, useContext, useMemo } from 'react'
import type { ClassifiedNews, VerdictResult } from '@/shared/types'
import { buildForecast, type ForecastResult } from '@/features/forecast/lib/forecast'
import { assessImpact } from '@/features/news/lib/impact'
import { classifyHeadline } from '@/features/news/lib/sentiment'
import { computeVerdict } from '@/features/verdict/lib/verdict'
import { useAutoRefresh } from '@/shared/hooks/useAutoRefresh'
import { useForecastTracking, type ForecastTracking } from '@/features/tracking/hooks/useForecastTracking'
import { useNews, type UseNewsResult } from '@/features/news/hooks/useNews'
import { usePrices, type UsePricesResult } from '@/features/prices/hooks/usePrices'

/** Datos de mercado compartidos por todas las páginas (MarketDataContext, provisto por el Layout). */
export interface MarketData extends UseNewsResult {
  /** Noticias con su sentimiento, región, importancia y sorpresa. */
  classified: ClassifiedNews[]
  /** Veredicto por noticias (null mientras no hay datos). */
  verdict: VerdictResult | null
  /** Velas diarias del EUR/USD. */
  prices: UsePricesResult
  /** Zonas probables (null mientras faltan precios). */
  forecast: ForecastResult | null
  /** Historial de predicciones y sus aciertos. */
  tracking: ForecastTracking
}

/** Carga noticias y precios y calcula veredicto y pronóstico. Se usa una sola vez, en el Layout. */
export function useMarketDataSource(): MarketData {
  const news = useNews()
  const prices = usePrices()
  const { data } = news

  // Actualización automática cada 5 minutos (noticias y precios): el veredicto, las zonas y
  // las líneas del gráfico se recalculan solos.
  const { refetch: refetchNews } = news
  const { refetch: refetchPrices } = prices
  const refreshAll = useCallback(() => {
    refetchNews()
    refetchPrices()
  }, [refetchNews, refetchPrices])
  useAutoRefresh(refreshAll)

  // Clasificamos cada titular: sentimiento + región, e importancia + sorpresa
  // (funciones puras, fáciles de cambiar por un modelo de lenguaje).
  const classified = useMemo<ClassifiedNews[]>(
    () =>
      (data?.items ?? []).map((item) => ({
        ...item,
        ...classifyHeadline(item.title),
        ...assessImpact(item.title),
      })),
    [data],
  )

  const verdict = useMemo<VerdictResult | null>(
    () => (data ? computeVerdict(classified) : null),
    [data, classified],
  )

  // Si las noticias aún no llegaron, el pronóstico se calcula sin dirección (solo rangos).
  const forecast = useMemo<ForecastResult | null>(
    () =>
      prices.data ? buildForecast({ prices: prices.data, verdict: verdict?.verdict ?? 'SIN_DATOS' }) : null,
    [prices.data, verdict],
  )

  // Guarda una predicción por sesión y evalúa las anteriores con las velas de 1 hora.
  const tracking = useForecastTracking(forecast, verdict, prices.data?.hourly)

  // Objeto estable: las páginas solo se vuelven a renderizar si algún dato cambió.
  const { loading, error, refetch } = news
  return useMemo(
    () => ({ data, loading, error, refetch, classified, verdict, prices, forecast, tracking }),
    [data, loading, error, refetch, classified, verdict, prices, forecast, tracking],
  )
}

/**
 * Contexto con los datos de mercado. Lo provee el Layout; se usa un contexto de React (y no el
 * del Outlet) para que el Panel, que se mantiene montado fuera del Outlet, también lo reciba.
 */
export const MarketDataContext = createContext<MarketData | null>(null)

/** Lee los datos de mercado desde cualquier página. */
export function useMarketData(): MarketData {
  const value = useContext(MarketDataContext)
  if (!value) throw new Error('useMarketData debe usarse dentro de MarketDataContext')
  return value
}
