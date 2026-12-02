import { RiArrowDownSLine, RiCheckLine, RiGlobalLine, RiSearchLine } from '@remixicon/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { setTimeZone, useTimeZone } from '@/shared/hooks/useTimeZone'
import {
  filterTimeZoneGroups,
  formatUtcOffset,
  normalizeSearch,
  timeZoneCity,
  timeZoneGroups,
  utcOffsetMinutes,
  type TimeZoneGroup,
} from '@/shared/lib/timeZone'

/** Lista de zonas (cientos): se calcula una sola vez por zona detectada. */
let cached: { key: string; groups: TimeZoneGroup[] } | null = null
function groupsFor(detected: string): TimeZoneGroup[] {
  if (cached?.key !== detected) cached = { key: detected, groups: timeZoneGroups([detected]) }
  return cached.groups
}

/** Elemento navegable de la lista: "Auto" (id vacío) o una zona. */
interface Item {
  id: string
  label: string
  country?: string
  region?: string
}

const PANEL_WIDTH = 320
const MARGIN = 8

/**
 * Selector de zona horaria con buscador (patrón "combobox" dentro de un popover).
 *
 * - El panel usa la API Popover del navegador: se dibuja en la capa superior (no lo recorta la
 *   tarjeta), se cierra al hacer clic fuera o con Escape, y su posición se calcula desde el botón.
 * - Búsqueda por ciudad, país, región o desfase ("bogota", "españa", "utc-5"), sin tildes.
 * - Teclado: ↑/↓ para moverse, Enter para elegir, Escape para cerrar.
 */
export function TimeZoneSelect({ className = '' }: { className?: string }) {
  const { timeZone, detected, isAuto, city, offsetLabel } = useTimeZone()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const baseId = useId()
  const panelId = `${baseId}-panel`
  const listId = `${baseId}-list`
  const optionId = (index: number) => `${baseId}-opt-${String(index)}`

  // --- Elementos visibles según la búsqueda -------------------------------------------------
  const detectedLabel = `${timeZoneCity(detected)} (${formatUtcOffset(utcOffsetMinutes(detected))})`
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
  const autoText = normalizeSearch(`auto automatica dispositivo ${detectedLabel}`)
  const showAuto = words.every((w) => autoText.includes(w))
  const groups = filterTimeZoneGroups(groupsFor(detected), query)

  const items: Item[] = []
  if (showAuto) items.push({ id: '', label: `Auto · ${detectedLabel}` })
  for (const group of groups) {
    for (const option of group.options) {
      items.push({
        id: option.id,
        label: option.label,
        region: group.region,
        ...(option.country ? { country: option.country } : {}),
      })
    }
  }
  const selectedId = isAuto ? '' : timeZone
  const activeIndex = Math.min(active, Math.max(items.length - 1, 0))

  // --- Posición del panel (fijo en pantalla, junto al botón) ---------------------------------
  const placePanel = () => {
    const trigger = triggerRef.current
    const panel = panelRef.current
    if (!trigger || !panel) return
    const rect = trigger.getBoundingClientRect()
    const width = Math.min(PANEL_WIDTH, window.innerWidth - MARGIN * 2)
    const left = Math.min(Math.max(rect.right - width, MARGIN), window.innerWidth - width - MARGIN)
    const below = window.innerHeight - rect.bottom - MARGIN
    const above = rect.top - MARGIN
    const openBelow = below >= 260 || below >= above
    panel.style.width = `${String(width)}px`
    panel.style.left = `${String(left)}px`
    panel.style.maxHeight = `${String(Math.min(400, (openBelow ? below : above) - 6))}px`
    panel.style.top = openBelow ? `${String(rect.bottom + 6)}px` : 'auto'
    panel.style.bottom = openBelow ? 'auto' : `${String(window.innerHeight - rect.top + 6)}px`
  }

  // Sincroniza el estado con el popover (lo abren/cierran el botón, Escape o un clic fuera).
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const onToggle = (e: Event) => {
      const isOpen = (e as ToggleEvent).newState === 'open'
      setOpen(isOpen)
      if (isOpen) {
        placePanel()
        setQuery('')
        // Empieza marcada la zona elegida (con la búsqueda vacía, su índice en la lista completa).
        const all: string[] = ['', ...groupsFor(detected).flatMap((g) => g.options.map((o) => o.id))]
        setActive(Math.max(all.indexOf(selectedId), 0))
        inputRef.current?.focus()
      }
    }
    panel.addEventListener('toggle', onToggle)
    return () => {
      panel.removeEventListener('toggle', onToggle)
    }
  })

  // Mientras está abierto, el panel sigue al botón (scroll de la página, cambio de tamaño).
  useEffect(() => {
    if (!open) return
    let frame = 0
    const onMove = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(placePanel)
    }
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, { capture: true, passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, { capture: true })
    }
  }, [open])

  // La opción activa siempre a la vista.
  useEffect(() => {
    // Se desplaza el <li> completo: así también se ve el encabezado de región de la primera opción.
    if (open) document.getElementById(optionId(activeIndex))?.parentElement?.scrollIntoView({ block: 'nearest' })
  })

  const choose = (id: string) => {
    setTimeZone(id || null)
    panelRef.current?.hidePopover()
    triggerRef.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (items.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((activeIndex + step + items.length) % items.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = items[activeIndex]
      if (item) choose(item.id)
    }
  }

  // Encabezado de región antes de la primera opción de cada grupo.
  let lastRegion: string | undefined

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        popoverTarget={panelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Zona horaria: ${city} (${offsetLabel})`}
        className={`glass-inset flex max-w-[15rem] items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-200 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 ${className}`}
      >
        <RiGlobalLine size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
        <span className="sr-only">Zona horaria: </span>
        <span className="truncate">{isAuto ? `Auto · ${city} (${offsetLabel})` : `${city} (${offsetLabel})`}</span>
        <RiArrowDownSLine
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Panel en la capa superior del navegador (popover): position fixed, colocado por placePanel */}
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        style={{ position: 'fixed', inset: 'auto', margin: 0 }}
        className="glass-float flex-col overflow-hidden rounded-xl border border-white/10 p-0 text-slate-100 shadow-2xl shadow-black/50 [&:popover-open]:flex"
      >
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
          <RiSearchLine size={16} aria-hidden="true" className="shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Buscar zona horaria"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={items.length > 0 ? optionId(activeIndex) : undefined}
            placeholder="Ciudad, país o UTC−5…"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <ul
          id={listId}
          role="listbox"
          aria-label="Zonas horarias"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
          // Que el clic en la lista no quite el foco del buscador.
          onMouseDown={(e) => {
            e.preventDefault()
          }}
        >
          {items.map((item, index) => {
            const header = item.region !== lastRegion ? item.region : undefined
            lastRegion = item.region
            const selected = item.id === selectedId
            return (
              <li key={item.id || 'auto'} role="presentation">
                {header && (
                  <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {header}
                  </p>
                )}
                <div
                  id={optionId(index)}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => {
                    if (index !== activeIndex) setActive(index)
                  }}
                  onClick={() => {
                    choose(item.id)
                  }}
                  className={`mx-1 flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                    index === activeIndex ? 'bg-white/10 text-white' : 'text-slate-300'
                  } ${item.id === '' ? 'font-medium' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.country && <span className="shrink-0 text-xs text-slate-500">{item.country}</span>}
                  <RiCheckLine
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 text-sky-400 ${selected ? '' : 'invisible'}`}
                  />
                </div>
              </li>
            )
          })}
        </ul>

        {items.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-slate-400">Sin resultados para «{query}»</p>
        )}
        {/* Número de resultados para lectores de pantalla */}
        <p className="sr-only" aria-live="polite">
          {open ? `${String(items.length)} resultados` : ''}
        </p>
      </div>
    </>
  )
}
