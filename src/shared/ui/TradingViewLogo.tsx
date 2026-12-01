interface TradingViewLogoProps {
  /** Alto en px (el ancho se calcula con la proporción del logo, 35 × 19). */
  height?: number
  className?: string
}

/**
 * Logo "TV" de TradingView, el mismo que Lightweight Charts muestra como atribución obligatoria.
 * Se usa solo para atribuir los gráficos y el análisis técnico a TradingView.
 * El relleno usa el color del texto (currentColor).
 */
export function TradingViewLogo({ height = 19, className = '' }: TradingViewLogoProps) {
  const width = (height * 35) / 19
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 35 19"
      width={width}
      height={height}
      fill="none"
      role="img"
      aria-label="TradingView"
      className={className}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M14 2H2v6h6v9h6V2Zm12 15h-7l6-15h7l-6 15Zm-7-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
      />
    </svg>
  )
}
