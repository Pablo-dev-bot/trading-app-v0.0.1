import { useEffect } from 'react'
import { RiArrowLeftLine } from '@remixicon/react'
import { Link, useLocation } from 'react-router'
import { VerdictTag } from '@/features/verdict/components/VerdictTag'
import { ATR_PERIOD, VOL_WINDOW } from '@/features/forecast/lib/forecast'
import { IMPACT_WEIGHT } from '@/features/news/lib/impact'
import { HALF_LIFE_HOURS, MIN_NEWS, THRESHOLD, WINDOW_HOURS } from '@/features/verdict/lib/verdict'

/** Fórmulas de las zonas probables (ver features/forecast/lib/forecast.ts). */
const FORMULAS = [
  {
    name: 'Volatilidad diaria (σ)',
    formula: `rᵢ = ln(Cᵢ / Cᵢ₋₁)   ·   σ = desviación estándar muestral de los últimos ${String(VOL_WINDOW)} rᵢ`,
    meaning: 'Cuánto se mueve el precio un día normal. Se usan rendimientos logarítmicos porque se suman en el tiempo.',
  },
  {
    name: 'Rango esperado a t días',
    formula: 'P · e^(−z·σ·√t)  …  P · e^(+z·σ·√t)      z = 1 → 68,27 %   ·   z = 2 → 95,45 %',
    meaning: 'La incertidumbre crece con la raíz del tiempo: en 4 días el rango es el doble que en 1 día, no el cuádruple.',
  },
  {
    name: 'Probabilidad de tocar un nivel',
    formula: 'P(tocar L) = 2 · (1 − Φ( |ln(L/P)| / (σ·√t) ))',
    meaning:
      'Principio de reflexión: la probabilidad de tocar un nivel en algún momento es el doble de la de cerrar más allá de él. Φ es la distribución normal acumulada.',
  },
  {
    name: 'Objetivo antes que invalidación',
    formula: 'P(objetivo primero) = ln(P / invalidación) / ln(objetivo / invalidación)',
    meaning: 'Problema de la ruina del jugador: sin tendencia, gana el nivel más cercano en proporción a la distancia.',
  },
  {
    name: 'Pivotes clásicos (día anterior: H, L, C)',
    formula: 'P = (H+L+C)/3 · R1 = 2P−L · S1 = 2P−H · R2 = P+(H−L) · S2 = P−(H−L)',
    meaning: 'Niveles de referencia que vigilan muchos operadores; por eso el precio suele reaccionar cerca de ellos.',
  },
  {
    name: `ATR de Wilder (${String(ATR_PERIOD)})`,
    formula: `TR = máx(H−L, |H−C₋₁|, |L−C₋₁|)   ·   ATRₜ = (ATRₜ₋₁·${String(ATR_PERIOD - 1)} + TRₜ) / ${String(ATR_PERIOD)}`,
    meaning: 'Rango medio diario. Si hoy el precio ya recorrió más que su ATR, el movimiento del día puede estar agotado.',
  },
  {
    name: 'EMA 20 / EMA 50 y RSI (14)',
    formula: 'EMAₜ = α·xₜ + (1−α)·EMAₜ₋₁, α = 2/(n+1)   ·   RSI = 100 − 100 / (1 + ganancia media / pérdida media)',
    meaning:
      'Técnica calculada por la app: tendencia alcista si EMA 20 > EMA 50 y el precio está sobre la EMA 20 (bajista al revés). RSI > 70 sobrecompra, < 30 sobreventa.',
  },
] as const

/** Ruta "/metodologia": cómo se calcula la lectura por noticias. */
export function MethodologyPage() {
  const { hash } = useLocation()

  // React Router no desplaza a los anclajes (#zonas) al navegar: lo hacemos aquí.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  return (
    <article className="mx-auto max-w-3xl space-y-8 py-2 leading-relaxed text-slate-300">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">Cómo funciona FX Pulse</h1>
        <p className="mt-2 text-slate-400">
          Una lectura especulativa del EUR/USD a partir de titulares de noticias. Es una herramienta
          educativa, no una señal de trading.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">1. La regla clave</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-rose-900/60 bg-rose-950/20 p-4">
            <VerdictTag verdict="BAJISTA" label="Negativo para EUR/USD" className="font-semibold" />
            <p className="mt-1 text-sm">
              Todo lo que fortalece al <strong>dólar</strong>: Fed agresiva o subida de tasas en EE.UU.,
              buen dato de empleo, inflación alta en EE.UU. También datos débiles en la eurozona o un
              BCE que recorta.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-4">
            <VerdictTag verdict="ALCISTA" label="Positivo para EUR/USD" className="font-semibold" />
            <p className="mt-1 text-sm">
              Todo lo que fortalece al <strong>euro</strong>: BCE agresivo, buenos datos de la eurozona.
              También una Fed que recorta tasas o datos débiles en EE.UU.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">2. Sentimiento de cada titular</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>
            Si el titular describe un movimiento directo de la divisa (<em>“dollar eases”</em>,{' '}
            <em>“el euro sube”</em>), se usa ese movimiento.
          </li>
          <li>
            Si no, se detecta la región (EE.UU. o eurozona) con un diccionario de palabras clave en
            inglés y español.
          </li>
          <li>
            Luego se decide si el dato o el discurso es fuerte o débil. Los datos con formato{' '}
            <code className="rounded bg-slate-800 px-1">+3.7% vs +3.9% expected</code> se comparan
            numéricamente.
          </li>
          <li>Las noticias de otras regiones (Japón, Canadá, Reino Unido…) se marcan como neutrales.</li>
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">3. Peso de cada noticia</h2>
        <p className="text-sm">No todas las noticias mueven el mercado igual. Cada una pesa:</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Factor</th>
                <th className="py-2 font-medium">Cómo se calcula</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              <tr>
                <td className="py-2 pr-4 align-top font-semibold text-slate-200">Importancia</td>
                <td className="py-2">
                  <strong>Alto ×{IMPACT_WEIGHT.ALTO}</strong>: Fed, BCE, Powell, Lagarde, decisiones de
                  tasas, empleo (NFP), inflación (CPI/PCE), PIB. <strong>Medio ×{IMPACT_WEIGHT.MEDIO}</strong>:
                  el resto (PMI, ventas, desempleo…). <strong>Bajo ×{IMPACT_WEIGHT.BAJO}</strong>: índices
                  regionales de la Fed, resúmenes de sesión (suelen repetir noticias ya contadas),
                  previas y pronósticos.
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-4 align-top font-semibold text-slate-200">Sorpresa</td>
                <td className="py-2">
                  Si el titular trae “dato vs esperado”, pesa de ×1 (igual a lo esperado) a ×2 (sorpresa
                  máxima: 0.3 puntos en datos en %, o un 25 % de diferencia en el resto).
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-4 align-top font-semibold text-slate-200">Antigüedad</td>
                <td className="py-2">
                  Una noticia de hace {HALF_LIFE_HOURS} h vale la mitad que una nueva; una de hace{' '}
                  {HALF_LIFE_HOURS * 2} h, la cuarta parte.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">4. Veredicto</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>
            Se calcula el promedio ponderado de las noticias de EE.UU. y la eurozona de las últimas{' '}
            {WINDOW_HOURS} h.
          </li>
          <li>
            Promedio mayor que +{THRESHOLD}: <VerdictTag verdict="ALCISTA" size={14} className="align-middle font-semibold" />;
            menor que -{THRESHOLD}: <VerdictTag verdict="BAJISTA" size={14} className="align-middle font-semibold" />; en
            medio: <VerdictTag verdict="RANGO" size={14} className="align-middle font-semibold" />.
          </li>
          <li>Con menos de {MIN_NEWS} noticias relevantes no se da veredicto (“Sin datos suficientes”).</li>
          <li>
            La confianza combina dos cosas: qué tan lejos está el promedio del umbral y el{' '}
            <strong>consenso</strong> entre noticias (baja si unas favorecen al euro y otras al dólar).
            También se reduce cuando hay pocas noticias.
          </li>
        </ul>
      </section>

      <section id="zonas" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">5. Zonas probables: las fórmulas</h2>
        <p className="text-sm">
          Ninguna fórmula predice el precio exacto. Estas calculan <strong>rangos y probabilidades</strong>{' '}
          suponiendo que el precio se mueve como un paseo aleatorio sin tendencia (movimiento browniano
          geométrico, el modelo estándar de opciones). La dirección la aporta la lectura por noticias; la
          distancia, la volatilidad. Precios: velas diarias de Yahoo Finance (respaldo: tipo de referencia del BCE).
        </p>
        <dl className="space-y-3 text-sm">
          {FORMULAS.map((f) => (
            <div key={f.name} className="glass rounded-xl p-3">
              <dt className="font-semibold text-slate-100">{f.name}</dt>
              <dd className="mt-1">
                <code className="block overflow-x-auto rounded bg-slate-800 px-2 py-1 text-sky-200">{f.formula}</code>
                <p className="mt-1.5 text-slate-400">{f.meaning}</p>
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          <strong>Objetivos:</strong> con lectura bajista, los objetivos son los siguientes niveles por debajo del
          precio y la invalidación el primer nivel por encima (al revés si es alcista). Con lectura de rango se
          marcan el piso y el techo más cercanos.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">6. Medición de aciertos</h2>
        <p className="text-sm">
          Cada sesión se guarda en tu navegador una foto de la predicción. Al cerrar la sesión se compara con las
          velas de 1 hora <strong>posteriores</strong> a la foto: si la dirección acertó, si el cierre quedó
          dentro de los rangos del 68 % y 95 %, qué se tocó primero (objetivo o invalidación) y si las
          probabilidades están calibradas (lo predicho al 30 % debería ocurrir ~30 % de las veces).{' '}
          <Link to="/aciertos" className="text-sky-400 hover:underline">
            Ver aciertos
          </Link>
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">7. Límites</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>Solo se leen los titulares; el diccionario puede equivocarse con ironías o titulares ambiguos.</li>
          <li>
            La lectura técnica es un widget de TradingView: la app no puede leer sus datos, así que la
            comparación entre ambas lecturas la haces tú.
          </li>
          <li>Las noticias y los precios se actualizan como máximo cada 5 minutos.</li>
          <li>
            Los mercados reales tienen colas más gruesas que la normal: los movimientos extremos ocurren más a
            menudo de lo que dicen las probabilidades, sobre todo en días de noticias importantes.
          </li>
        </ul>
      </section>

      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm font-semibold text-sky-400 hover:text-sky-300 hover:underline"
      >
        <RiArrowLeftLine size={16} aria-hidden="true" className="shrink-0" /> Volver al panel
      </Link>
    </article>
  )
}
