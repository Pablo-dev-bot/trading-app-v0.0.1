const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

interface RollingDigitsProps {
  /** Texto a mostrar, p. ej. "08:56". Los dígitos ruedan al cambiar; el resto (":") queda fijo. */
  value: string
  className?: string
}

/**
 * Número con efecto "rodillo" (cuentakilómetros): cada dígito es una columna 0–9 que se desplaza
 * verticalmente hasta el valor nuevo, recorriendo los intermedios. Solo se anima `transform`
 * (barato, lo hace la GPU). Con "reducir movimiento" el cambio es instantáneo.
 *
 * Cada posición mantiene su `key`, así React conserva el elemento y la transición CSS se aplica.
 * Para lectores de pantalla se expone el texto completo y las columnas se ocultan.
 */
export function RollingDigits({ value, className = '' }: RollingDigitsProps) {
  return (
    <span className={`inline-flex ${className}`} role="text" aria-label={value}>
      {Array.from(value).map((char, i) => {
        const digit = DIGITS.indexOf(char as (typeof DIGITS)[number])
        if (digit === -1) {
          return (
            <span key={i} aria-hidden="true">
              {char}
            </span>
          )
        }
        return (
          // Ventana de una línea de alto que deja ver un solo dígito de la columna.
          <span key={i} aria-hidden="true" className="relative inline-block h-[1lh] overflow-hidden">
            {/* Ocupa el ancho de un dígito (fuente monoespaciada) */}
            <span className="invisible">0</span>
            <span
              className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(${String(-digit * 10)}%)` }}
            >
              {DIGITS.map((d) => (
                <span key={d} className="h-[1lh]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        )
      })}
    </span>
  )
}
