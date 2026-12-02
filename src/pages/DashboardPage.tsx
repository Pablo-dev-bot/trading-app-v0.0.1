import { RiArrowLeftRightLine, RiArrowRightLine, RiLightbulbFlashLine } from '@remixicon/react'
import { lazy, Suspense, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'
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

/** Tecla para alternar entre los dos gráficos (G de "gráfico"). */
const CHART_TOGGLE_KEY = 'g'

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
  // Gráficos ya montados. Cada uno se monta la primera vez que se pide (o al pasar el cursor /
  // tocar su pestaña, para que vaya cargando antes del clic) y después solo se oculta: cambiar
  // de pestaña es instantáneo y TradingView no se vuelve a descargar.
  const [mountedViews, setMountedViews] = useState<ReadonlySet<ChartView>>(() => new Set([chartView]))

  const warmView = (view: ChartView) => {
    setMountedViews((prev) => (prev.has(view) ? prev : new Set(prev).add(view)))
  }

  const selectView = (view: ChartView) => {
    warmView(view)
    setChartView(view)
    saveChartView(view)
  }

  // Atajo de teclado: G alterna entre los dos gráficos. Solo mientras se ve el Panel (sigue
  // montado, oculto, en las demás páginas). Si el gráfico no está a la vista, se desplaza hasta él.
  const chartRef = useRef<HTMLDivElement>(null)
  const isDashboardVisible = useLocation().pathname === '/'
  useKeyboardShortcut(
    CHART_TOGGLE_KEY,
    () => {
      selectView(chartView === 'zonas' ? 'tradingview' : 'zonas')
      const card = chartRef.current
      if (!card) return
      const rect = card.getBoundingClientRect()
      if (rect.bottom < 80 || rect.top > window.innerHeight - 80) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
      }
    },
    isDashboardVisible,
  )

  const viewTabs = (
    <div className="flex items-center gap-2">
      <div
        className="glass-inset flex gap-1 rounded-lg p-0.5"
        role="tablist"
        aria-label="Tipo de gráfico"
        aria-keyshortcuts="G"
        title="Atajo: tecla G para cambiar de gráfico"
      >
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
            // Precarga: el ratón llega a la pestaña (o el dedo la toca) un instante antes del clic.
            onPointerEnter={() => {
              warmView(view)
            }}
            onPointerDown={() => {
              warmView(view)
            }}
            onFocus={() => {
              warmView(view)
            }}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              chartView === view ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Pista del atajo: solo con ratón/trackpad (en pantallas táctiles no hay teclado físico) */}
      <kbd
        aria-hidden="true"
        title="Pulsa G para cambiar de gráfico"
        className="hidden rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400 pointer-fine:inline-block"
      >
        G
      </kbd>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Al principio: EUR/USD con precio y variación del día (verde si sube, rojo si baja) */}
      <MarketTicker prices={prices.data} loading={prices.loading} error={prices.error} />

      {/* Arriba: las dos lecturas para comparar */}
      {/*
        Bento: las dos lecturas y la pista forman un solo bloque. Separación fina (gap-1.5),
        esquinas exteriores redondeadas y las interiores casi rectas, para que se lea como una pieza.
        Móvil: apiladas; desde md: dos columnas arriba y la pista a todo el ancho abajo.
      */}
      <section aria-label="Lecturas del mercado" className="grid gap-1.5">
        <div className="relative grid gap-1.5 md:grid-cols-2">
          <VerdictCard
            result={verdict}
            loading={loading}
            error={error}
            className="rounded-b-md md:rounded-r-md md:rounded-bl-md"
          />
          <Card title="Lectura técnica (TradingView)" className="h-full rounded-md md:rounded-tr-2xl">
            <TradingViewTechnical />
          </Card>
          {/* Unión entre las dos lecturas (decorativa) */}
          <span
            aria-hidden="true"
            className="glass-float absolute left-1/2 top-1/2 z-10 hidden size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 text-slate-300 shadow-lg shadow-black/40 md:flex"
          >
            <RiArrowLeftRightLine size={16} />
          </span>
        </div>
        <p className="glass flex items-center justify-center gap-2 rounded-md rounded-b-2xl px-4 py-2.5 text-center text-sm text-slate-300">
          <RiLightbulbFlashLine size={16} aria-hidden="true" className="shrink-0 text-amber-300" />
          <span>Si ambas lecturas coinciden, la señal es más consistente.</span>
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

      {/* Sesiones del mercado y horas clave (en la zona horaria del usuario) */}
      <MarketSessions />

      {/* Centro: gráfico grande · Lateral (abajo en móvil): noticias */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div ref={chartRef} className="min-w-0 scroll-mt-24">
          <Card title="Gráfico EUR/USD · EMA 20 / EMA 50" action={viewTabs}>
            {/* hidden = display:none: el gráfico oculto no se pinta, pero conserva su estado */}
            {mountedViews.has('zonas') && (
              <div role="tabpanel" aria-label="Con zonas (FX Pulse)" hidden={chartView !== 'zonas'}>
                <Suspense fallback={<Skeleton className="h-[460px] w-full sm:h-[560px] lg:h-[640px]" />}>
                  <ZonesChart prices={prices.data} forecast={forecast} loading={prices.loading} error={prices.error} />
                </Suspense>
              </div>
            )}
            {mountedViews.has('tradingview') && (
              <div role="tabpanel" aria-label="TradingView en vivo" hidden={chartView !== 'tradingview'}>
                <TradingViewChart symbol="FX:EURUSD" interval="60" theme="dark" />
              </div>
            )}
          </Card>
        </div>
        <div className="lg:max-h-[780px] lg:overflow-y-auto lg:rounded-2xl">
          <NewsList
            news={classified}
            loading={loading}
            error={error}
            fetchedAt={data?.fetchedAt ?? null}
            onRefresh={refetch}
            limit={10}
            footer={
              <Link
                to="/noticias"
                className="inline-flex items-center gap-1 text-sm font-semibold text-sky-400 hover:text-sky-300 hover:underline"
              >
                Ver todas las noticias y filtrarlas{' '}
                <RiArrowRightLine size={16} aria-hidden="true" className="shrink-0" />
              </Link>
            }
          />
        </div>
      </div>
    </div>
  )
}
