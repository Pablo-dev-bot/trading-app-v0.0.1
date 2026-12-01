import type { Verdict } from '@/shared/types'
import { VERDICT_META } from './verdictMeta'

interface VerdictTagProps {
  verdict: Verdict
  /** Texto alternativo (por defecto, el nombre del veredicto). */
  label?: string
  /** Tamaño del icono en px. */
  size?: number
  className?: string
}

/** Icono (Remix Icon) + nombre del veredicto con su color. */
export function VerdictTag({ verdict, label, size = 16, className = '' }: VerdictTagProps) {
  const { Icon, text, label: defaultLabel } = VERDICT_META[verdict]
  return (
    <span className={`inline-flex items-center gap-1 ${text} ${className}`}>
      <Icon size={size} aria-hidden="true" className="shrink-0" />
      {label ?? defaultLabel}
    </span>
  )
}
