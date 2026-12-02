# FX Pulse

App web que muestra el gráfico del **EUR/USD**, reúne noticias de forex desde feeds RSS públicos y da
una **lectura especulativa** del mercado según esas noticias: 🟢 ALCISTA, 🔴 BAJISTA o 🟡 RANGO.

> Lectura especulativa con fines educativos. No es asesoría financiera.

**No usa ninguna API key ni variables de entorno.**

## Stack

- React 19 (con React Compiler) + TypeScript (modo estricto) + Vite + Tailwind CSS v4
- React Router para la navegación entre páginas
- [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (TradingView, Apache 2.0) para el gráfico con zonas
- Widgets gratuitos de TradingView (gráfico avanzado y medidor técnico)
- Una función serverless de Vercel (`api/news.ts`, lógica en `server/news/`) que solo lee feeds RSS (para evitar CORS)
- Vitest para pruebas, ESLint con `typescript-eslint` (reglas con información de tipos)

## Rutas (React Router)

| Ruta           | Página                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| `/`            | Panel: las dos lecturas, zonas probables, gráfico y últimas noticias    |
| `/noticias`    | Todas las noticias con filtros (`?sentimiento=euro\|dolar\|neutral`, `?region=US\|EU\|OTRA`) |
| `/aciertos`    | Medición de aciertos: historial de predicciones y calibración           |
| `/metodologia` | Cómo se calcula la lectura                                              |
| `*`            | Página 404                                                              |

Las noticias se cargan una vez en `Layout` y se comparten con las páginas mediante un contexto de React
(`MarketDataContext`, leído con `useMarketData`). El Panel se monta una vez y se mantiene oculto al
ir a otras páginas, así los widgets de TradingView no se recargan. En Vercel, `vercel.json` redirige toda ruta que no sea `/api/*` a
`index.html` para que funcione recargar cualquier página.

## Estructura

Arquitectura **por funcionalidades** (*feature-based*): cada carpeta de `features/` agrupa todo lo de un
tema (componentes, hooks y lógica pura con sus pruebas al lado). Las dependencias van en un solo
sentido: `app → pages → features → shared`. Los imports usan el alias `@/` (= `src/`); dentro de una
misma carpeta, rutas relativas (`./`).

```
api/                          # Funciones serverless de Vercel (solo handlers HTTP delgados)
  news.ts                     #   GET /api/news
  prices.ts                   #   GET /api/prices
server/                       # Lógica del backend (no se publica como endpoint)
  http/cache.ts               #   caché en memoria + cabeceras de caché del CDN
  news/
    feeds.ts                  #   FEEDS: lista de feeds RSS
    relevance.ts              #   isRelevant(): filtro de titulares sobre EUR/USD
    fetchNews.ts              #   descarga, deduplica y ordena las noticias
  prices/
    parsers.ts (+ .test.ts)   #   Yahoo (diario y 1 h) y CSV del BCE → velas
    fetchPrices.ts            #   Yahoo con respaldo del BCE
src/
  main.tsx                    # punto de entrada (fuentes, estilos y router)
  app/                        # Armado de la aplicación
    router.tsx                #   definición de rutas
    layout/                   #   Layout (Panel siempre montado), MainNav, SplashScreen
  pages/                      # Una página por ruta: Dashboard, News, TrackRecord, Methodology, 404, Error
  features/
    market-data/hooks/        # useMarketData: junta noticias + precios → veredicto, pronóstico y aciertos
    news/                     # useNews, NewsList; lib: sentiment.ts (classifyHeadline), impact.ts (assessImpact)
    verdict/                  # VerdictCard, VerdictTag; lib: verdict.ts (computeVerdict)
    prices/                   # usePrices, MarketTicker, CompactTicker; lib: quote.ts (cambio del día)
    forecast/                 # ForecastCard; lib: forecast.ts (rangos, probabilidades, pivotes, ATR, EMA, RSI)
    tracking/                 # useForecastTracking; lib: tracking.ts (aciertos), trackingStore.ts (localStorage)
    charts/                   # TradingViewChart/Technical, ZonesChart; lib: chartData.ts
    sessions/                 # MarketSessions; lib: sessions.ts (sesiones y zonas horarias con DST)
  shared/                     # Reutilizable y sin lógica de negocio
    ui/                       #   Card/Skeleton, InfoNote, TrendBorder, TimeZoneSelect, TradingViewLogo
    hooks/                    #   useJsonResource, useAutoRefresh, useNow, useGlassOrbFollow, useTimeZone
    lib/timeZone.ts           #   zonas horarias: detección, nombres, desfase UTC, equivalencia TradingView
    types/index.ts            #   tipos compartidos por frontend y backend
  styles/                     # index.css (entrada) + base, glass, trend-border, navigation, ticker, splash
vercel.json                   # rewrites de la SPA
```

Cada feature sigue el mismo esquema: `components/` (React), `hooks/` (estado y datos) y `lib/`
(funciones puras, fáciles de probar: `*.test.ts` junto al archivo).

## Correr en local

Requisitos: Node.js 20 o superior.

```bash
npm install
```

**Opción A – con la CLI de Vercel (igual que en producción):**

```bash
npm i -g vercel
vercel dev
```

`vercel dev` ejecuta Vite para el frontend y la función `api/news.ts` como en Vercel. La primera vez te
pedirá vincular el proyecto a tu cuenta.

**Opción B – solo Vite (sin cuenta de Vercel):**

```bash
npm run dev
```

`vite.config.ts` incluye un pequeño plugin de desarrollo que sirve `/api/news` ejecutando la misma
función de `api/news.ts`, así que la app funciona completa sin la CLI de Vercel.

### Scripts

| Comando             | Qué hace                                                    |
| ------------------- | ----------------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo (Vite + `/api/news`)                 |
| `npm run build`     | Compila TypeScript (`tsc -b`) y genera `dist/`              |
| `npm run typecheck` | `tsc --noEmit` sobre la app, la configuración y `api/` + `server/`      |
| `npm run lint`      | ESLint                                                      |
| `npm test`          | Pruebas con Vitest (`classifyHeadline` y `computeVerdict`)  |

## Desplegar en Vercel

1. Sube el proyecto a un repositorio de GitHub, GitLab o Bitbucket.
2. En [vercel.com/new](https://vercel.com/new) importa el repositorio. Vercel detecta Vite
   automáticamente (build `npm run build`, salida `dist`).
3. No hace falta configurar variables de entorno. Pulsa **Deploy**.

O desde la terminal: `vercel` (preview) y `vercel --prod` (producción).

Todo archivo `.ts` dentro de `api/` se convierte en una función serverless; `api/news.ts` responde en
`/api/news`. Por eso `api/` solo tiene los handlers y la lógica vive en `server/`. La respuesta se cachea 5 minutos en el CDN de Vercel (`s-maxage=300`) y en memoria.

## Fuente de precios

`api/prices.ts` (lógica en `server/prices/`) lee velas diarias del EUR/USD sin API key:

1. **Yahoo Finance** (endpoint de gráficos, no oficial): 1 año de velas con apertura, máximo, mínimo y cierre.
2. **BCE Data Portal** (oficial) como respaldo si Yahoo falla: un precio de referencia diario. Sin
   máximo/mínimo no hay pivotes ni ATR, así que la tarjeta usa bandas de ±1σ y ±2σ y lo avisa.

La respuesta se cachea 5 minutos, igual que las noticias.

## Cambiar los feeds RSS

Edita la constante `FEEDS` en [`server/news/feeds.ts`](server/news/feeds.ts):

```ts
export const FEEDS: readonly FeedConfig[] = [
  { name: 'investingLive', url: 'https://investinglive.com/feed/news' },
  { name: 'Investing.com', url: 'https://www.investing.com/rss/news_1.rss' },
  { name: 'Yahoo Finance', url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=EURUSD=X&region=US&lang=en-US' },
]
```

- `name` es el texto que aparece como fuente en la interfaz.
- Si un feed falla, los demás siguen funcionando y su nombre aparece en `failedSources`
  (la interfaz muestra un aviso).
- Para comprobar un feed antes de añadirlo: `curl -I <url>` debe responder `200` con un
  `content-type` XML/RSS.
- Las palabras clave que deciden si una noticia es relevante están en `RELEVANCE_PATTERN`
  (mismo archivo).

## Cómo se calcula la lectura

**1. Sentimiento por titular** (`src/features/news/lib/sentiment.ts`) — diccionario de palabras clave en inglés y
español:

1. Si el titular describe un movimiento directo de la divisa ("dollar eases", "el euro sube"), se usa ese.
2. Si no, se detecta la región (EE.UU. o eurozona) y si el dato o discurso es fuerte o débil
   (incluye datos tipo `+3.7% vs +3.9% expected`).
3. **Regla clave:** lo que fortalece al dólar es negativo para el EUR/USD (Fed agresiva, buen empleo o
   inflación alta en EE.UU.); lo que fortalece al euro es positivo (BCE agresivo, buenos datos de la
   eurozona). Y lo contrario en cada caso.

`classifyHeadline` es una función pura: puede sustituirse por un modelo de lenguaje sin tocar el resto.

**2. Peso de cada noticia** (`src/features/news/lib/impact.ts`) — `assessImpact(title)` devuelve la importancia y la
sorpresa del titular:

- Importancia: ALTO ×3 (Fed, BCE, Powell, Lagarde, tasas, NFP, CPI/PCE, PIB), MEDIO ×2 (resto),
  BAJO ×1 (índices regionales de la Fed, resúmenes de sesión, previas y pronósticos).
- Sorpresa: con "dato vs esperado", de ×1 (igual) a ×2 (0.3 pp en datos en %, o 25 % de diferencia).
- Antigüedad: vida media de 6 h.

**3. Veredicto** (`src/features/verdict/lib/verdict.ts`) — promedio ponderado del sentimiento de las noticias de
EE.UU./eurozona de las últimas 24 h. La confianza combina la fuerza del promedio con el consenso entre
noticias (baja si están divididas):

- promedio > 0.2 → ALCISTA · < -0.2 → BAJISTA · en medio → RANGO
- menos de 3 noticias relevantes → SIN_DATOS ("Sin datos suficientes")

La tarjeta "Lectura técnica (TradingView)" es un widget externo: la app no puede leer sus datos, así que
la comparación entre ambas lecturas la hace el usuario.

**4. Zonas probables** (`src/features/forecast/lib/forecast.ts`) — no predice un precio exacto: calcula rangos y
probabilidades suponiendo un paseo aleatorio sin tendencia (movimiento browniano geométrico):

| Cálculo | Fórmula |
| --- | --- |
| Volatilidad diaria | σ = desviación estándar muestral de ln(Cᵢ/Cᵢ₋₁), últimos 20 días |
| Rango a t días | P·e^(±z·σ·√t); z=1 → 68,27 %, z=2 → 95,45 % |
| P(tocar un nivel L) | 2·(1 − Φ(|ln(L/P)| / (σ·√t))) — principio de reflexión |
| P(objetivo antes que invalidación) | ln(P/stop) / ln(objetivo/stop) — ruina del jugador |
| Pivotes clásicos | P=(H+L+C)/3, R1=2P−L, S1=2P−H, R2=P+(H−L), S2=P−(H−L) |
| ATR (Wilder, 14) | TR = máx(H−L, |H−C₋₁|, |L−C₋₁|); ATRₜ = (ATRₜ₋₁·13 + TRₜ)/14 |
| EMA 20/50, RSI 14 | α = 2/(n+1); RSI = 100 − 100/(1 + ganancia media/pérdida media) |

Con lectura bajista, los objetivos son los niveles siguientes por debajo del precio y la invalidación el
primero por encima (al revés si es alcista). La app compara además la lectura de noticias con la técnica
calculada (EMA 20/50) y dice si coinciden.

**5. Medición de aciertos** (`src/features/tracking/lib/tracking.ts`, página `/aciertos`):

- La primera vez que se abre la app en cada sesión se guarda en el navegador (localStorage) una foto de
  la predicción: precio, veredicto, rangos, niveles con su probabilidad de tocarse, objetivo e invalidación.
- Al terminar la sesión (00:00 UTC; en fin de semana se evalúa el lunes completo) se compara con las
  **velas de 1 hora posteriores a la foto** (`/api/prices` incluye un mes de velas horarias). La vela en
  curso al hacer la foto se descarta para no contar movimientos anteriores a la predicción.
- Se mide: acierto de dirección (alcista/bajista: cierre a favor; rango: cierre dentro del 68 %), si
  cerró dentro de los rangos del 68 % y 95 %, qué se tocó primero (objetivo o invalidación) y la
  **calibración** de las probabilidades (frecuencia real por grupo de probabilidad predicha y puntuación
  de Brier).
- Pasado un mes sin evaluar, una predicción caduca (ya no hay velas horarias de esa fecha). Con menos
  de 20 sesiones evaluadas la página avisa de que los porcentajes son poco fiables.

**6. Gráfico con zonas** (`src/features/charts/components/ZonesChart.tsx`) — el widget de TradingView es un iframe
cerrado: no permite dibujar líneas desde la app. Por eso el panel tiene un selector:

- **Con zonas (FX Pulse)**: velas de 1 hora o diarias de `/api/prices` dibujadas con Lightweight Charts,
  con EMA 20/50 calculadas por la app y líneas horizontales automáticas (objetivos, invalidación,
  pivotes y rango del 68 % de hoy), cada una con su etiqueta en el eje.
- **TradingView en vivo**: el widget original, con precio en tiempo real y todas sus herramientas.

Para cambiar entre los dos, pulsa la tecla **G** (o las pestañas). Cada gráfico se carga la primera vez que se
muestra (o al pasar el cursor por su pestaña) y luego se conserva oculto, así el cambio es instantáneo. El
atajo no actúa mientras escribes en un campo ni si el foco está dentro del gráfico de TradingView (el
iframe se queda con las teclas): haz clic fuera de él primero.

La app vuelve a pedir noticias y precios **cada 5 minutos** (`useAutoRefresh`, en pausa con la pestaña
oculta): el veredicto, las zonas y las líneas del gráfico se recalculan solos. Las líneas son solo una
referencia visual: la app no ejecuta órdenes. Lightweight Charts se carga bajo demanda (`React.lazy`).

**7. Sesiones del mercado** (`src/features/sessions/lib/sessions.ts`, tarjeta en el panel) — reloj en tu zona horaria,
estado de las sesiones de Sídney, Tokio, Londres y Nueva York (abierta/cerrada con cuenta regresiva),
una línea de 24 h con la hora actual y el **solapamiento Londres–Nueva York** (la franja de más liquidez
del EUR/USD), y las horas clave: apertura de Londres, datos de la eurozona, datos de EE.UU., decisión
del BCE, fixing de Londres, decisión de la Fed y cierre diario del forex.

Cada horario se define en la hora local de su centro y se convierte con su zona horaria IANA, así que
los cambios de horario de verano se aplican solos (en diciembre el solapamiento es 08:00–12:00 en
Bogotá y 14:00–18:00 en Madrid). El forex abre el domingo a las 17:00 y cierra el
viernes a las 17:00 de Nueva York. En el gráfico con zonas (vista de 1 hora) el solapamiento aparece
sombreado.

**8. Zona horaria del usuario** (`src/shared/lib/timeZone.ts`, `src/shared/hooks/useTimeZone.ts`) — todas
las horas (reloj, horas clave, precio en vivo, noticias, gráfico con zonas y gráfico de TradingView) se
muestran en la zona horaria del dispositivo, detectada con `Intl` (sin APIs ni permisos). El selector con buscador de la
tarjeta de sesiones (busca por ciudad, país o desfase: «bogota», «españa», «utc-5») permite elegir otra; la elección se guarda en el navegador (`localStorage`) y
«Auto» vuelve a la del dispositivo. TradingView solo admite una lista cerrada de zonas: si la tuya no está,
se usa una equivalente con el mismo desfase y el mismo horario de verano. Solo cambia cómo se muestran
las horas: sesiones, velas diarias (00:00 UTC) y aciertos se calculan con las horas reales de cada mercado.
