import {
  CandlestickSeries,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  TickMarkType,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useEffect, useRef, useState } from 'react'
import type { PriceApiResponse } from '@/shared/types'
import {
  candlesFor,
  emaPoints,
  overlapBars,
  VISIBLE_BARS,
  zoneLines,
  type Timeframe,
  type ZoneLineKind,
} from '@/features/charts/lib/chartData'
import type { ForecastResult } from '@/features/forecast/lib/forecast'
import { Skeleton } from '@/shared/ui/Card'
import { InfoNote } from '@/shared/ui/InfoNote'
import { useTimeZone } from '@/shared/hooks/useTimeZone'

interface ZonesChartProps {
  prices: PriceApiResponse | null
  forecast: ForecastResult | null
  loading: boolean
  error: string | null
}

/**
 * Colores validados con el validador de paletas (modo oscuro, fondo #0b1222, todos los pares):
 * azul / naranja / aqua pasan CVD y visión normal. La EMA 50 usa un gris neutro de contexto
 * y los pivotes/rango van en gris punteado; todas las líneas horizontales llevan etiqueta
 * en el eje, así que su identidad nunca depende solo del color.
 */
const COLORS = {
  ema20: '#3987e5',
  ema50: '#94a3b8',
  target: '#199e70',
  invalidation: '#d95926',
  level: '#64748b',
  range: '#94a3b8',
  overlap: 'rgba(203, 213, 225, 0.07)',
  up: '#10b981',
  down: '#f43f5e',
  text: '#cbd5e1',
  grid: 'rgba(148, 163, 184, 0.08)',
  border: 'rgba(148, 163, 184, 0.2)',
} as const

/** Fuente de los ejes del gráfico: monoespaciada, como el resto de cifras de la app. */
const CHART_FONT = "'JetBrains Mono Variable', ui-monospace, Consolas, monospace"

const LINE_STYLE: Record<ZoneLineKind, { color: string; lineWidth: 1 | 2; lineStyle: LineStyle }> = {
  target: { color: COLORS.target, lineWidth: 2, lineStyle: LineStyle.Dashed },
  invalidation: { color: COLORS.invalidation, lineWidth: 2, lineStyle: LineStyle.Dashed },
  level: { color: COLORS.level, lineWidth: 1, lineStyle: LineStyle.Dotted },
  range: { color: COLORS.range, lineWidth: 1, lineStyle: LineStyle.LargeDashed },
}

/*
 * --- Fechas ---
 * El gráfico trabaja en UTC. En la vista de 1 hora mostramos la hora en la zona del usuario; en
 * la diaria mostramos la fecha UTC de la vela (una vela diaria empieza a las 00:00 UTC, que en
 * América sería el día anterior por la tarde y confundiría).
 */
interface Formatters {
  tick: Intl.DateTimeFormat
  time: Intl.DateTimeFormat
  year: Intl.DateTimeFormat
  full: Intl.DateTimeFormat
}

function makeFormatters(timeframe: Timeframe, userTimeZone: string): Formatters {
  const timeZone = timeframe === '1H' ? userTimeZone : 'UTC'
  return {
    tick: new Intl.DateTimeFormat('es-CO', { timeZone, day: 'numeric', month: 'short' }),
    time: new Intl.DateTimeFormat('es-CO', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }),
    year: new Intl.DateTimeFormat('es-CO', { timeZone, year: 'numeric' }),
    full: new Intl.DateTimeFormat(
      'es-CO',
      timeframe === '1H'
        ? { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }
        : { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
    ),
  }
}

/** Opciones de formato del eje de tiempo para la temporalidad elegida. */
function timeAxisOptions(timeframe: Timeframe, timeZone: string) {
  const f = makeFormatters(timeframe, timeZone)
  return {
    timeScale: {
      timeVisible: timeframe === '1H',
      tickMarkFormatter: (time: Time, type: TickMarkType) => {
        const d = toDate(time)
        if (type === TickMarkType.Year) return f.year.format(d)
        if (type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds) return f.time.format(d)
        return f.tick.format(d) // inicio de mes o de día: "1 dic"
      },
    },
    localization: { timeFormatter: (time: Time) => f.full.format(toDate(time)) },
  }
}

/** Convierte el tiempo del gráfico en Date (usamos segundos UTC, pero la librería admite otros formatos). */
function toDate(time: Time): Date {
  if (typeof time === 'number') return new Date(time * 1000)
  if (typeof time === 'string') return new Date(`${time}T00:00:00Z`)
  return new Date(Date.UTC(time.year, time.month - 1, time.day))
}

/* ------------------------------------------------------------------ */

/** Gráfico de velas (Lightweight Charts) con las zonas de FX Pulse dibujadas automáticamente. */
export function ZonesChart({ prices, forecast, loading, error }: ZonesChartProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('1H')
  const { timeZone, city } = useTimeZone()
  const containerRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLSpanElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const overlapRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null)
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null)
  const linesRef = useRef<IPriceLine[]>([])
  const hasData = prices !== null

  // 1. Crea el gráfico una sola vez (y lo destruye al desmontar).
  useEffect(() => {
    const container = containerRef.current
    if (!container || !hasData) return

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { color: 'transparent' },
        textColor: COLORS.text,
        fontFamily: CHART_FONT,
        fontSize: 11,
        attributionLogo: true, // atribución exigida por la licencia de Lightweight Charts
      },
      grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
      rightPriceScale: { borderColor: COLORS.border },
      timeScale: { borderColor: COLORS.border, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
      localization: { locale: 'es-CO', priceFormatter: (p: number) => p.toFixed(4) },
    })

    // El gráfico se dibuja en un canvas: si la fuente aún no había cargado, se usó la de reserva.
    // Cuando termina de cargar, volvemos a aplicarla para que se redibuje con JetBrains Mono.
    let disposed = false
    void document.fonts.load(`11px ${CHART_FONT}`).then(() => {
      if (!disposed) chart.applyOptions({ layout: { fontFamily: CHART_FONT } })
    })

    // Sombreado del solapamiento Londres–NY: barras de altura completa en una escala propia
    // e invisible. Se crea primero para que quede por detrás de las velas.
    overlapRef.current = chart.addSeries(HistogramSeries, {
      priceScaleId: 'sessions',
      color: COLORS.overlap,
      priceLineVisible: false,
      lastValueVisible: false,
    })
    chart.priceScale('sessions').applyOptions({ visible: false, scaleMargins: { top: 0, bottom: 0 } })

    candleRef.current = chart.addSeries(CandlestickSeries, {
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderVisible: false,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
      priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
    })
    ema20Ref.current = chart.addSeries(LineSeries, {
      color: COLORS.ema20,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    })
    ema50Ref.current = chart.addSeries(LineSeries, {
      color: COLORS.ema50,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    })

    // Leyenda dinámica: OHLC de la vela bajo el cursor (se escribe en el DOM sin re-renderizar).
    const onMove = (param: MouseEventParams) => {
      const legend = legendRef.current
      const series = candleRef.current
      if (!legend || !series) return
      const bar = param.seriesData.get(series)
      if (!param.time || !bar || !('open' in bar)) {
        legend.textContent = ''
        return
      }
      const timeframe = legend.dataset.timeframe === '1D' ? '1D' : '1H'
      const when = makeFormatters(timeframe, legend.dataset.timeZone ?? 'UTC').full.format(toDate(param.time))
      legend.textContent = `${when} · A ${bar.open.toFixed(4)} · Máx ${bar.high.toFixed(4)} · Mín ${bar.low.toFixed(4)} · C ${bar.close.toFixed(4)}`
    }
    chart.subscribeCrosshairMove(onMove)
    chartRef.current = chart

    return () => {
      disposed = true
      chart.unsubscribeCrosshairMove(onMove)
      chart.remove()
      chartRef.current = null
      candleRef.current = null
      overlapRef.current = null
      ema20Ref.current = null
      ema50Ref.current = null
      linesRef.current = []
    }
  }, [hasData])

  // 2. Velas y EMA: se recargan al cambiar los precios o la temporalidad.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !prices) return
    const candles = candlesFor(prices, timeframe)
    chart.applyOptions(timeAxisOptions(timeframe, timeZone))
    const asTime = <T extends { time: number }>(rows: T[]) => rows.map((r) => ({ ...r, time: r.time as UTCTimestamp }))

    candleRef.current?.setData(asTime(candles))
    overlapRef.current?.setData(timeframe === '1H' ? asTime(overlapBars(candles)) : [])
    ema20Ref.current?.setData(asTime(emaPoints(candles, 20)))
    ema50Ref.current?.setData(asTime(emaPoints(candles, 50)))

    // Muestra las últimas N velas con un pequeño margen a la derecha.
    const last = candles.length - 1
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, last - VISIBLE_BARS[timeframe]), to: last + 5 })
    if (legendRef.current) {
      legendRef.current.dataset.timeframe = timeframe
      legendRef.current.dataset.timeZone = timeZone
    }
  }, [prices, timeframe, timeZone])

  // 3. Líneas de las zonas: se reemplazan cada vez que cambia el pronóstico.
  useEffect(() => {
    const series = candleRef.current
    if (!series) return
    for (const line of linesRef.current) series.removePriceLine(line)
    linesRef.current = forecast
      ? zoneLines(forecast).map((z) =>
          series.createPriceLine({
            price: z.price,
            title: z.title,
            axisLabelVisible: true,
            ...LINE_STYLE[z.kind],
          }),
        )
      : []
  }, [forecast, prices])

  const timeframeButton = (tf: Timeframe, label: string) => (
    <button
      key={tf}
      type="button"
      aria-pressed={timeframe === tf}
      onClick={() => {
        setTimeframe(tf)
      }}
      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
        timeframe === tf ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-100'
      }`}
    >
      {label}
    </button>
  )

  if (!prices) {
    return loading ? (
      <Skeleton className="h-[460px] w-full sm:h-[560px] lg:h-[640px]" />
    ) : (
      <p role="alert" className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-300">
        No se pudieron cargar los precios{error ? `: ${error}` : '.'}
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {/* Controles + leyenda (siempre visible: identidad de cada línea sin depender solo del color) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="glass-inset flex gap-1 rounded-lg p-0.5" role="group" aria-label="Temporalidad">
          {timeframeButton('1H', '1 hora')}
          {timeframeButton('1D', 'Diario')}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300" aria-label="Leyenda">
          <LegendItem color={COLORS.ema20} label="EMA 20" />
          <LegendItem color={COLORS.ema50} label="EMA 50" />
          <LegendItem color={COLORS.target} label="Objetivo / techo / piso" dashed />
          <LegendItem color={COLORS.invalidation} label="Invalidación" dashed />
          <LegendItem color={COLORS.level} label="Pivote" dotted />
          <LegendItem color={COLORS.range} label="Rango 68 % hoy" dashed />
          {timeframe === '1H' && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block h-3 w-4 rounded-sm bg-slate-300/25" />
              Solapamiento Londres–NY
            </li>
          )}
        </ul>
      </div>
      <p className="h-4 truncate text-xs tabular-nums text-slate-400" aria-live="off">
        <span ref={legendRef} />
      </p>
      <div ref={containerRef} className="h-[420px] w-full sm:h-[520px] lg:h-[600px]" />
      <InfoNote label="Sobre este gráfico">
        Velas de {prices.source} (actualización cada 5 min; pueden ir unos minutos por detrás del gráfico en vivo).
        Las líneas se recalculan solas con cada actualización. Horas de la vista de 1 hora en tu zona horaria ({city}); la vista diaria usa la fecha UTC de cada vela.
        {!forecast && ' Sin pronóstico todavía: solo se muestran las velas.'}
      </InfoNote>
    </div>
  )
}

function LegendItem({ color, label, dashed = false, dotted = false }: { color: string; label: string; dashed?: boolean; dotted?: boolean }) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="inline-block w-4"
        style={{ borderTop: `2px ${dotted ? 'dotted' : dashed ? 'dashed' : 'solid'} ${color}` }}
      />
      {label}
    </li>
  )
}
