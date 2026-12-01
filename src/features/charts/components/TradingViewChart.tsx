import { useTradingViewWidget } from '@/features/charts/hooks/useTradingViewWidget'

export interface TradingViewChartProps {
  /** Símbolo de TradingView, por defecto el EUR/USD de FX. */
  symbol?: string
  /** Temporalidad inicial en formato TradingView ("60" = 1 hora, "D" = diario...). */
  interval?: string
  theme?: 'dark' | 'light'
}

const SCRIPT_SRC =
  'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'

/**
 * Gráfico "Advanced Real-Time Chart" de TradingView (gratis y sin API key).
 * Incluye EMA 20 y EMA 50 y permite cambiar la temporalidad desde el propio widget.
 */
export function TradingViewChart({
  symbol = 'FX:EURUSD',
  interval = '60',
  theme = 'dark',
}: TradingViewChartProps) {
  const containerRef = useTradingViewWidget(SCRIPT_SRC, {
    autosize: true,
    symbol,
    interval,
    timezone: 'America/Bogota',
    theme,
    style: '1', // velas
    locale: 'es',
    allow_symbol_change: false,
    hide_side_toolbar: false,
    withdateranges: true, // barra inferior para cambiar rango / temporalidad
    calendar: false,
    backgroundColor: theme === 'dark' ? 'rgba(2, 6, 23, 1)' : 'rgba(255, 255, 255, 1)',
    // Medias móviles exponenciales de 20 y 50 periodos.
    studies: [
      { id: 'MAExp@tv-basicstudies', inputs: { length: 20 } },
      { id: 'MAExp@tv-basicstudies', inputs: { length: 50 } },
    ],
    support_host: 'https://www.tradingview.com',
  })

  // El script de TradingView fuerza height:100% en su contenedor, por eso la
  // altura real se define en un div exterior.
  return (
    <div className="h-[460px] w-full sm:h-[560px] lg:h-[640px]">
      <div ref={containerRef} className="tradingview-widget-container h-full w-full" />
    </div>
  )
}
