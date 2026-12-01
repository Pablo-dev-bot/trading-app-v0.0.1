import { useTradingViewWidget } from '@/features/charts/hooks/useTradingViewWidget'

export interface TradingViewTechnicalProps {
  symbol?: string
  /** Temporalidad inicial del medidor ("1h", "4h", "1D"...). */
  interval?: string
}

const SCRIPT_SRC =
  'https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js'

/** Medidor "Technical Analysis" de TradingView (osciladores + medias móviles). */
export function TradingViewTechnical({
  symbol = 'FX:EURUSD',
  interval = '1h',
}: TradingViewTechnicalProps) {
  const containerRef = useTradingViewWidget(SCRIPT_SRC, {
    interval,
    width: '100%',
    height: '100%',
    isTransparent: true,
    symbol,
    showIntervalTabs: true,
    displayMode: 'single',
    locale: 'es',
    colorTheme: 'dark',
  })

  // Altura fija en el div exterior (TradingView fuerza height:100% en su contenedor).
  // color-scheme "normal": si el iframe hereda "dark" de la página y su documento
  // es "light", el navegador le pinta un fondo blanco opaco y se pierde la transparencia.
  return (
    <div className="h-[420px] w-full [color-scheme:normal]">
      <div ref={containerRef} className="tradingview-widget-container h-full w-full" />
    </div>
  )
}
