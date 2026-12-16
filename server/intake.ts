/**
 * Servidor Bun del intake (la lógica está en `handler.ts`). Es el archivo de entrada de la Web App
 * `api.thelawgun.com` en Hostinger (runtime Bun) y el de `pnpm intake` en local.
 *
 * Variables de entorno (Bun lee `.env` de la raíz en local; en Hostinger van en «Environment variables»):
 *   CLIO_INBOX_TOKEN  token de la bandeja de leads de Clio Grow (obligatorio salvo con CLIO_DRY_RUN=1)
 *   CLIO_INBOX_URL    por defecto la región de EE. UU.
 *   CLIO_DRY_RUN=1    no envía nada a Clio: imprime el lead
 *   ALLOWED_ORIGINS   orígenes separados por coma; por defecto thelawgun.com y www.thelawgun.com
 *   PORT              lo asigna el host; 3001 en local
 */
import { handleRequest } from './handler.ts'

const token = process.env.CLIO_INBOX_TOKEN ?? ''
const dryRun = process.env.CLIO_DRY_RUN === '1'

if (!token && !dryRun) {
  console.error('Falta CLIO_INBOX_TOKEN (o CLIO_DRY_RUN=1 para probar).')
  process.exit(1)
}

const config = {
  token,
  dryRun,
  clioUrl: process.env.CLIO_INBOX_URL,
  allowedOrigins: process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()),
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3001),
  hostname: process.env.HOST,
  fetch(request, srv) {
    // Detrás del proxy del host, la IP real llega en X-Forwarded-For.
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      srv.requestIP(request)?.address
    return handleRequest(request, config, ip)
  },
})

console.info(`Intake escuchando en ${server.url}${dryRun ? ' (dry-run)' : ''}`)
