import { createBrowserRouter } from 'react-router'
import { Layout } from '@/app/layout/Layout'
import { ErrorPage } from '@/pages/ErrorPage'
import { MethodologyPage } from '@/pages/MethodologyPage'
import { NewsPage } from '@/pages/NewsPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { TrackRecordPage } from '@/pages/TrackRecordPage'

/**
 * Rutas de la app. Todas comparten el Layout (cabecera, navegación y pie fijo),
 * que además carga las noticias una sola vez para todas las páginas.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      // El Panel lo renderiza el Layout y lo mantiene montado (no se recarga al volver):
      // la ruta existe para que "/" no caiga en la página 404.
      { index: true, element: null },
      { path: 'noticias', element: <NewsPage /> },
      { path: 'aciertos', element: <TrackRecordPage /> },
      { path: 'metodologia', element: <MethodologyPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
