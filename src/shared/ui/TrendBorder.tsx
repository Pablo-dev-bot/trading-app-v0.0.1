/**
 * Borde neón giratorio (ver styles/trend-border.css). Se coloca como último hijo de una tarjeta
 * con position: relative; toma su radio de borde (border-radius: inherit) y su color de
 * data-price-direction / data-trend de los antepasados.
 *
 * Son dos elementos para poder animar solo `transform` (lo hace la GPU sin repintar):
 *   - el anillo: recorta con una máscara el borde de 2 px y aplica el resplandor (estático);
 *   - el giro: un cuadrado con el degradado cónico ya pintado que rota dentro del anillo.
 */
export function TrendBorder() {
  return (
    <span aria-hidden="true" className="trend-border">
      <span className="trend-border-spin" />
    </span>
  )
}
