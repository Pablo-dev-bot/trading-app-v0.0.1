import { RiErrorWarningLine } from '@remixicon/react'
import { useState } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useGlassOrbFollow } from '@/shared/hooks/useGlassOrbFollow'
import { MarketDataContext, useMarketDataSource } from '@/features/market-data/hooks/useMarketData'
import { DashboardPage } from '@/pages/DashboardPage'
import { dailyQuote } from '@/features/prices/lib/quote'
import { CompactTicker } from '@/features/prices/components/CompactTicker'
import { MainNav } from './MainNav'
import { SplashScreen } from './SplashScreen'

/** Estructura común: cabecera con navegación, contenido de la ruta y pie fijo. */
export function Layout() {
  // Las noticias se cargan aquí para que no se vuelvan a pedir al cambiar de página.
  const marketData = useMarketDataSource()
  // El círculo difuminado de las tarjetas de vidrio sigue al cursor.
  useGlassOrbFollow()
  // Dirección del precio del día (verde sube, rojo baja, naranja sin cambios) para toda la app.
  const priceDirection = marketData.prices.data ? dailyQuote(marketData.prices.data)?.direction : undefined

  // Panel "vivo": se monta la primera vez que se visita y después solo se oculta al ir a otras
  // páginas (en vez de desmontarse). Así los widgets de TradingView y el gráfico no se recargan
  // al volver. Las demás páginas, ligeras, se montan y desmontan con el Outlet como siempre.
  const { pathname } = useLocation()
  const isDashboard = pathname === '/'
  const [dashboardMounted, setDashboardMounted] = useState(isDashboard)
  // Ajuste de estado durante el render (patrón recomendado por React para derivar estado).
  if (isDashboard && !dashboardMounted) setDashboardMounted(true)

  return (
    <MarketDataContext value={marketData}>
      {/* data-trend colorea el círculo de las tarjetas (lectura por noticias).
          data-price-direction colorea el borde neón y el subrayado de la navegación (precio del día). */}
      <div
        className="min-h-screen pb-16"
        data-trend={marketData.verdict?.verdict ?? 'SIN_DATOS'}
        data-price-direction={priceDirection}
      >
        <header className="glass-bar sticky top-0 z-20 border-b border-white/10">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
            <NavLink to="/" className="flex items-center gap-3">
              <img src="/favicon.svg" alt="" className="size-8" />
              <div>
                <p className="font-display text-lg font-bold leading-tight tracking-tight">FX Pulse</p>
                <p className="hidden text-xs text-slate-400 lg:block">
                  EUR/USD · gráfico, noticias y lectura especulativa
                </p>
              </div>
            </NavLink>

            {/* EUR/USD compacto: aparece al bajar (o en otras páginas) y se despliega al pasar el cursor */}
            <CompactTicker prices={marketData.prices.data} />

            {/* Navegación con indicador deslizante entre enlaces */}
            <MainNav />
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] px-4 py-4">
          {/* hidden = display:none: el Panel oculto no se pinta ni recibe foco, pero sus iframes siguen cargados */}
          {dashboardMounted && (
            <div hidden={!isDashboard}>
              <DashboardPage />
            </div>
          )}
          <Outlet />
        </main>

        <footer className="glass-bar fixed inset-x-0 bottom-0 z-10 border-t border-white/10 px-4 py-2.5 text-center text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <RiErrorWarningLine size={14} aria-hidden="true" className="shrink-0 text-amber-300" />
            Lectura especulativa con fines educativos. No es asesoría financiera.
          </span>
        </footer>

        <ScrollRestoration />

        {/* Pantalla de bienvenida: se cierra sola cuando llegan noticias y precios */}
        <SplashScreen ready={!marketData.loading && !marketData.prices.loading} />
      </div>
    </MarketDataContext>
  )
}
