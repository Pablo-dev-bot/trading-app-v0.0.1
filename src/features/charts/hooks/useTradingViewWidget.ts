import { useEffect, useRef } from 'react'

/**
 * Inserta un widget embebible de TradingView dentro de un contenedor.
 *
 * TradingView distribuye sus widgets como un <script> cuyo contenido (innerHTML)
 * es la configuración en JSON. El script lee esa configuración y crea un iframe
 * en el contenedor padre.
 *
 * En la limpieza vaciamos el contenedor: en React StrictMode el efecto se monta,
 * se desmonta y se vuelve a montar, y sin esa limpieza aparecerían dos widgets.
 */
export function useTradingViewWidget(
  scriptSrc: string,
  config: Record<string, unknown>,
) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Serializamos la configuración para que el efecto solo se repita si cambia su contenido.
  const configJson = JSON.stringify(config)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Estructura que espera TradingView: un div "__widget" + el script.
    const widget = document.createElement('div')
    widget.className = 'tradingview-widget-container__widget'
    widget.style.height = '100%'
    widget.style.width = '100%'

    const script = document.createElement('script')
    script.src = scriptSrc
    script.type = 'text/javascript'
    script.async = true
    script.innerHTML = configJson

    // Insertamos el script en la siguiente vuelta del event loop. En StrictMode el
    // montaje → desmontaje → montaje es síncrono, así que el primer timeout se cancela
    // antes de ejecutarse. Si insertáramos el script directamente, el navegador lo
    // ejecutaría aunque ya lo hubiéramos quitado y TradingView fallaría sin contenedor.
    const timer = window.setTimeout(() => {
      container.appendChild(widget)
      container.appendChild(script)
    }, 0)

    return () => {
      window.clearTimeout(timer)
      // Elimina el iframe y el script para no duplicar el widget.
      container.replaceChildren()
    }
  }, [scriptSrc, configJson])

  return containerRef
}
