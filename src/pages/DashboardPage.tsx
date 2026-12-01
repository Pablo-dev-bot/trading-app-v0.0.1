import { RiArrowRightLine, RiLightbulbFlashLine } from '@remixicon/react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { Card, Skeleton } from '@/shared/ui/Card'
import { ForecastCard } from '@/features/forecast/components/ForecastCard'
import { MarketSessions } from '@/features/sessions/components/MarketSessions'
import { MarketTicker } from '@/features/prices/components/MarketTicker'
import { NewsList } from '@/features/news/components/NewsList'
import { TradingViewChart } from '@/features/charts/components/TradingViewChart'
import { TradingViewTechnical } from '@/features/charts/components/TradingViewTechnical'
import { VerdictCard } from '@/features/verdict/components/VerdictCard'
import { useMarketData } from '@/features/market-data/hooks/useMarketData'

// Lightweight Charts se descarga solo cuando se muestra el gráfico con zonas (bundle más ligero).
const ZonesChart = lazy(() =>
  import('@/features/charts/components/ZonesChart').then((m) => ({ default: m.ZonesChart })),
)

type ChartView = 'zonas' | 'tradingview'

const CHART_VIEW_KEY = 'fxpulse.chartView'

/** Vista del gráfico recordada en este navegador (preferencia de comodidad; si falla, "zonas"). */
function readChartView(): ChartView {
  try {
    return window.localStorage.getItem(CHART_VIEW_KEY) === 'tradingview' ? 'tradingview' : 'zonas'
  } catch {
    return 'zonas'
  }
}

function saveChartView(view: ChartView): void {
  try {
    window.localStorage.setItem(CHART_VIEW_KEY, view)
  } catch {
    // Sin almacenamiento: la preferencia no se recuerda.
  }
}

/** Ruta "/": las dos lecturas, las zonas probables, el gráfico y las últimas noticias. */
export function DashboardPage() {
  const { data, loading, error, refetch, classified, verdict, prices, forecast, tracking } = useMarketData()
  const [chartView, setChartView] = useState<ChartView>(readChartView)

  const selectView = (view: ChartView) => {
    setChartView(view)
    saveChartView(view)
  }

  const viewTabs = (
    <div className="glass-inset flex gap-1 rounded-lg p-0.5" role="tablist" aria-label="Tipo de gráfico">
      {(
        [
          ['zonas', 'Con zonas (FX Pulse)'],
          ['tradingview', 'TradingView en vivo'],
        ] as const
      ).map(([view, label]) => (
        <button
          key={view}
          type="button"
          role="tab"
          aria-selected={chartView === view}
          onClick={() => {
            selectView(view)
          }}
          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
            chartView === view ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Al principio: EUR/USD con precio y variación del día (verde si sube, rojo si baja) */}
      <MarketTicker prices={prices.data} loading={prices.loading} error={prices.error} />

      {/* Arriba: las dos lecturas para comparar */}
      <section aria-label="Lecturas del mercado" className="space-y-2">
        <div className="grid gap-4 md:grid-cols-2">
          <VerdictCard result={verdict} loading={loading} error={error} />
          <Card title="Lectura técnica (TradingView)" className="h-full">
            <TradingViewTechnical />
          </Card>
        </div>
        <p className="flex items-start justify-center gap-2 rounded-lg border border-sky-900/60 bg-sky-950/30 px-3 py-2 text-center text-sm text-sky-200">
          <RiLightbulbFlashLine size={16} aria-hidden="true" className="shrink-0 mt-0.5 text-sky-300" />
          <span>
            Si ambas lecturas coinciden, la señal es más consistente.
            <span className="text-sky-300/70"> (La comparación la haces tú: la app no puede leer los datos del widget).</span>
          </span>
        </p>
      </section>

      {/* Zonas probables: rangos, niveles y objetivos calculados con los precios */}
      <ForecastCard
        forecast={forecast}
        prices={prices.data}
        loading={prices.loading}
        error={prices.error}
        onRetry={prices.refetch}
        stats={tracking.stats}
      />

      {/* Sesiones del mercado y horas clave (hora de Bogotá) */}
      <MarketSessions />

      {/* Centro: gráfico grande · Lateral (abajo en móvil): noticias */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Card title="Gráfico EUR/USD · EMA 20 / EMA 50" action={viewTabs}>
          {chartView === 'zonas' ? (
            <Suspense fallback={<Skeleton className="h-[460px] w-full sm:h-[560px] lg:h-[640px]" />}>
              <ZonesChart prices={prices.data} forecast={forecast} loading={prices.loading} error={prices.error} />
            </Suspense>
          ) : (
            <TradingViewChart symbol="FX:EURUSD" interval="60" theme="dark" />
          )}
        </Card>
        <div className="lg:max-h-[780px] lg:overflow-y-auto lg:rounded-2xl">
          <NewsList
            news={classified}
            loading={loading}
            error={error}
            failedSources={data?.failedSources ?? []}
            fetchedAt={data?.fetchedAt ?? null}
            onRefresh={refetch}
            limit={10}
            footer={
              <Link
                to="/noticias"
                className="inline-flex items-center gap-1 text-sm font-semibold text-sky-400 hover:text-sky-300 hover:underline"
              >
                Ver todas las noticias y filtrarlas <RiArrowRightLine size={16} aria-hidden="true" className="shrink-0" />
              </Link>
            }
          />
        </div>
      </div>
    </div>
  )
}
