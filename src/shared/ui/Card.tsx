import type { ReactNode } from 'react'

interface CardProps {
  title: string
  /** Contenido opcional a la derecha del título (botones, etiquetas...). */
  action?: ReactNode
  children: ReactNode
  className?: string
}

/** Tarjeta base con el estilo común de la app. */
export function Card({ title, action, children, className = '' }: CardProps) {
  return (
    <section
      className={`flex min-w-0 flex-col glass rounded-2xl ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 px-4 py-3">
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">{title}</h2>
        {action}
      </header>
      <div className="min-w-0 flex-1 p-4">{children}</div>
    </section>
  )
}

/** Bloque gris animado para los estados de carga. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-white/10 ${className}`} aria-hidden="true" />
}
