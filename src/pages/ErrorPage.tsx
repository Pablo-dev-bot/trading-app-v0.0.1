import { isRouteErrorResponse, useRouteError } from 'react-router'

/** Se muestra si una ruta lanza un error inesperado al renderizar. */
export function ErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Error desconocido'

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold text-rose-300">Algo salió mal</h1>
      <p className="mt-2 text-sm text-slate-400">{message}</p>
      <a
        href="/"
        className="mt-6 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
      >
        Recargar el panel
      </a>
    </div>
  )
}
