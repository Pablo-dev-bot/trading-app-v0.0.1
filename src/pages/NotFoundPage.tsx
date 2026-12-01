import { Link } from 'react-router'

/** Ruta "*": página no encontrada (dentro del Layout). */
export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="font-display text-5xl font-bold text-slate-600">404</p>
      <h1 className="mt-3 text-xl font-semibold">Página no encontrada</h1>
      <p className="mt-2 text-sm text-slate-400">La dirección que buscas no existe en FX Pulse.</p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
      >
        Ir al panel
      </Link>
    </div>
  )
}
