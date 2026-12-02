import { RiGlobalLine } from '@remixicon/react'
import { useId } from 'react'
import { setTimeZone, useTimeZone } from '@/shared/hooks/useTimeZone'
import { timeZoneGroups, type TimeZoneGroup } from '@/shared/lib/timeZone'

/** Lista de zonas (cientos): se calcula una sola vez por zona detectada. */
let cached: { key: string; groups: TimeZoneGroup[] } | null = null
function groupsFor(detected: string): TimeZoneGroup[] {
  if (cached?.key !== detected) cached = { key: detected, groups: timeZoneGroups([detected]) }
  return cached.groups
}

/**
 * Selector de zona horaria. La primera opción ("Automática") usa la del dispositivo; las demás
 * se agrupan por región. Es un <select> nativo: en el celular abre el selector del sistema.
 */
export function TimeZoneSelect({ className = '' }: { className?: string }) {
  const { timeZone, detected, isAuto, city, offsetLabel } = useTimeZone()
  const id = useId()
  const groups = groupsFor(detected)

  return (
    <div className={`glass-inset flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs ${className}`}>
      <RiGlobalLine size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
      <label htmlFor={id} className="sr-only">
        Zona horaria
      </label>
      <select
        id={id}
        value={isAuto ? '' : timeZone}
        onChange={(e) => {
          setTimeZone(e.target.value || null)
        }}
        title={`Zona horaria: ${city} (${offsetLabel})`}
        className="max-w-[11rem] cursor-pointer truncate bg-transparent text-slate-200 outline-none focus-visible:ring-2 focus-visible:ring-sky-400 [&>optgroup]:bg-slate-900 [&_option]:bg-slate-900"
      >
        <option value="">Auto · {isAuto ? `${city} (${offsetLabel})` : 'mi dispositivo'}</option>
        {groups.map((group) => (
          <optgroup key={group.region} label={group.region}>
            {group.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
