import { useSearchParams } from 'react-router'
import { NewsList } from '@/features/news/components/NewsList'
import { VerdictCard } from '@/features/verdict/components/VerdictCard'
import { useMarketData } from '@/features/market-data/hooks/useMarketData'
import type { ClassifiedNews, Region, Sentiment } from '@/shared/types'

/** Filtros de sentimiento disponibles (se guardan en la URL: ?sentimiento=euro). */
const SENTIMENT_FILTERS = [
  { value: 'todas', label: 'Todas' },
  { value: 'euro', label: 'Pro euro' },
  { value: 'dolar', label: 'Pro dólar' },
  { value: 'neutral', label: 'Neutrales' },
] as const

const REGION_FILTERS = [
  { value: 'todas', label: 'Todas las regiones' },
  { value: 'US', label: 'EE.UU.' },
  { value: 'EU', label: 'Eurozona' },
  { value: 'OTRA', label: 'Otra' },
] as const

type SentimentFilter = (typeof SENTIMENT_FILTERS)[number]['value']
type RegionFilter = (typeof REGION_FILTERS)[number]['value']

const SENTIMENT_VALUE: Record<Exclude<SentimentFilter, 'todas'>, Sentiment> = {
  euro: 1,
  dolar: -1,
  neutral: 0,
}

function parseSentiment(raw: string | null): SentimentFilter {
  return SENTIMENT_FILTERS.find((f) => f.value === raw)?.value ?? 'todas'
}

function parseRegion(raw: string | null): RegionFilter {
  return REGION_FILTERS.find((f) => f.value === raw)?.value ?? 'todas'
}

function applyFilters(news: ClassifiedNews[], sentiment: SentimentFilter, region: RegionFilter) {
  return news.filter(
    (item) =>
      (sentiment === 'todas' || item.sentiment === SENTIMENT_VALUE[sentiment]) &&
      (region === 'todas' || item.region === (region satisfies Region)),
  )
}

/** Ruta "/noticias": todas las noticias con filtros por sentimiento y región. */
export function NewsPage() {
  const { data, loading, error, refetch, classified, verdict } = useMarketData()
  const [searchParams, setSearchParams] = useSearchParams()

  const sentiment = parseSentiment(searchParams.get('sentimiento'))
  const region = parseRegion(searchParams.get('region'))
  const filtered = applyFilters(classified, sentiment, region)

  /** Actualiza un parámetro de la URL ("todas" lo elimina). */
  function setFilter(key: 'sentimiento' | 'region', value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === 'todas') next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        <div>
          <h1 className="text-2xl font-bold">Noticias EUR/USD</h1>
          <p className="mt-1 text-sm text-slate-400">
            Titulares de feeds RSS públicos clasificados según su efecto esperado sobre el par.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por sentimiento">
          {SENTIMENT_FILTERS.map((f) => (
            <FilterChip
              key={f.value}
              label={f.label}
              active={sentiment === f.value}
              count={applyFilters(classified, f.value, region).length}
              onClick={() => {
                setFilter('sentimiento', f.value)
              }}
            />
          ))}
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-400">
            <span className="sr-only">Región</span>
            <select
              value={region}
              onChange={(e) => {
                setFilter('region', e.target.value)
              }}
              className="glass-inset rounded-lg px-2 py-1.5 text-sm text-slate-200 [&>option]:bg-slate-900"
            >
              {REGION_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <NewsList
          news={filtered}
          loading={loading}
          error={error}
          failedSources={data?.failedSources ?? []}
          fetchedAt={data?.fetchedAt ?? null}
          onRefresh={refetch}
          emptyMessage="Ninguna noticia coincide con los filtros."
        />
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <VerdictCard result={verdict} loading={loading} error={error} />
      </aside>
    </div>
  )
}

interface FilterChipProps {
  label: string
  active: boolean
  count: number
  onClick: () => void
}

function FilterChip({ label, active, count, onClick }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition ${
        active
          ? 'bg-sky-600 text-white ring-sky-500'
          : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10'
      }`}
    >
      {label} <span className={active ? 'text-sky-100' : 'text-slate-500'}>{count}</span>
    </button>
  )
}
