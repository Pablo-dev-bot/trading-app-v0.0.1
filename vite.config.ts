import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Forma mínima de un módulo de api/ que usamos desde el servidor de desarrollo. */
interface ApiModule {
  GET: () => Promise<Response>
}

/** Funciones serverless que se sirven en desarrollo (ruta → archivo). */
const DEV_API_ROUTES = {
  '/api/news': '/api/news.ts',
  '/api/prices': '/api/prices.ts',
} as const

/**
 * Plugin solo para desarrollo: sirve /api/* desde Vite ejecutando las mismas
 * funciones serverless de api/. Así `npm run dev` funciona sin la CLI de
 * Vercel. Con `vercel dev`, Vercel atiende /api antes de llegar a Vite.
 */
function devApi(): Plugin {
  return {
    name: 'fx-pulse-dev-api',
    apply: 'serve',
    configureServer(server) {
      for (const [route, file] of Object.entries(DEV_API_ROUTES)) {
        server.middlewares.use(route, (_req, res) => {
          void (async () => {
            try {
              const mod = (await server.ssrLoadModule(file)) as ApiModule
              const response = await mod.GET()
              res.statusCode = response.status
              response.headers.forEach((value, key) => res.setHeader(key, value))
              res.end(await response.text())
            } catch (error) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
            }
          })()
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // React Compiler (memoización automática de componentes).
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    devApi(),
  ],
  resolve: {
    // Alias de rutas: import { Card } from '@/shared/ui/Card' (también en tsconfig.app.json).
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
})
