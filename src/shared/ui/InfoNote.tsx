import { RiArrowDownSLine, RiInformationLine } from '@remixicon/react'
import type { ReactNode } from 'react'

interface InfoNoteProps {
  children: ReactNode
  /** Texto del botón que despliega la nota. */
  label?: string
  className?: string
}

/**
 * Nota técnica plegada: detalles de cálculo o de las fuentes que no hace falta ver siempre.
 * Usa <details> nativo (accesible con teclado y lector de pantalla, sin estado de React).
 */
export function InfoNote({ children, label = 'Cómo se calcula', className = '' }: InfoNoteProps) {
  return (
    <details className={`group text-xs text-slate-500 ${className}`}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-slate-400 transition-colors hover:text-slate-200 [&::-webkit-details-marker]:hidden">
        <RiInformationLine size={14} aria-hidden="true" />
        {label}
        <RiArrowDownSLine size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-1.5">{children}</div>
    </details>
  )
}
