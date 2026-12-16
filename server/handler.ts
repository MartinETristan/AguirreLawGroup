/**
 * Intake del formulario de contacto → Clio Grow (Lead Inbox API).
 * https://docs.developers.clio.com/guides/clio-grow/lead-inbox-api/
 *
 * Solo usa APIs web estándar (`Request` → `Response`, `fetch`), así que corre igual en Bun (`intake.ts`,
 * Hostinger), Cloudflare Workers o Vercel. Existe para que el token de Clio no llegue al navegador.
 *
 *   POST /intake  { firstName, lastName, phone, email?, area, message?, lang, page, website? }
 *   GET  /health
 */
import en from '../src/i18n/locales/en.ts'
import { practiceAreas } from '../src/content/practice-areas.ts'
import { site } from '../src/content/site.ts'
import {
  contactFields,
  validateContactField,
} from '../src/lib/contact-validation.ts'
import type { PracticeArea } from '../src/content/practice-areas.ts'

export type IntakeConfig = {
  /** Token de la bandeja de leads de Clio Grow. */
  token: string
  /** Por defecto la región de EE. UU. */
  clioUrl?: string
  /** No envía nada a Clio: imprime el lead y responde como si se hubiera creado. */
  dryRun?: boolean
  /** Orígenes que pueden llamar al intake (CORS). Sin él, solo el dominio de `site.url` y su `www`. */
  allowedOrigins?: Array<string>
}

const SOURCE = `${site.name} website`
const DEFAULT_ORIGINS = [site.url, site.url.replace('://', '://www.')]

// Límite por IP: 5 envíos cada 10 minutos. En memoria: vale por proceso (o por instancia en serverless).
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, Array<number>>()

function rateLimited(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 10_000) hits.clear()
  return recent.length > MAX_PER_WINDOW
}

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/** Atiende una solicitud. `ip` la da el entorno (detrás de un proxy, de `X-Forwarded-For`). */
export async function handleRequest(
  request: Request,
  config: IntakeConfig,
  ip = 'unknown',
): Promise<Response> {
  const origin = request.headers.get('origin')
  const allowed = config.allowedOrigins ?? DEFAULT_ORIGINS
  const cors: Record<string, string> =
    origin && allowed.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        }
      : { Vary: 'Origin' }
  const json = (status: number, body: object) =>
    Response.json(body, { status, headers: cors })

  const { pathname } = new URL(request.url)
  if (pathname === '/health') return json(200, { ok: true })
  if (pathname !== '/intake') return json(404, { error: 'not_found' })
  // Un origen ajeno no recibe cabeceras CORS: su navegador bloquea la respuesta. Además se rechaza aquí.
  if (origin && !allowed.includes(origin)) return json(403, { error: 'origin' })
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return json(405, { error: 'method' })

  if (Number(request.headers.get('content-length') ?? 0) > 20_000)
    return json(413, { error: 'too_large' })

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
    if (typeof body !== 'object' || !body) throw new Error()
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  // Honeypot: un bot llena el campo oculto. Se responde como éxito para no darle pistas.
  if (text(body.website, 200)) return json(201, { ok: true })
  if (rateLimited(ip)) return json(429, { error: 'rate_limited' })

  const lead = {
    firstName: text(body.firstName, 80),
    middleName: text(body.middleName, 80),
    lastName: text(body.lastName, 80),
    phone: text(body.phone, 30),
    email: text(body.email, 120),
    area: text(body.area, 40),
  }
  const invalid = contactFields.filter((field) =>
    validateContactField(field, lead[field]),
  )
  if (invalid.length) return json(422, { error: 'invalid', fields: invalid })

  const areaLabel = practiceAreas.includes(lead.area as PracticeArea)
    ? en.areas.items[lead.area as PracticeArea].title
    : 'Other'
  const lang = body.lang === 'es' ? 'Spanish' : 'English'
  const message = text(body.message, 5000)
  const page = text(body.page, 300)

  // Clio guarda nombre, teléfono y correo en sus campos, pero solo tiene un campo libre: ahí van primero los
  // detalles del caso y, tras una línea en blanco, el mensaje del cliente con su propio título.
  const firstName = [lead.firstName, lead.middleName].filter(Boolean).join(' ')
  const submitted = new Date().toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const details = [
    'CASE DETAILS',
    `Case type: ${areaLabel}`,
    `Preferred language: ${lang}`,
    `Full name: ${firstName} ${lead.lastName}`,
    `Phone: ${lead.phone}`,
    `Email: ${lead.email || '(not provided)'}`,
    `Submitted: ${submitted} (Central Time)`,
  ]
  const payload = {
    inbox_lead_token: config.token,
    inbox_lead: {
      from_first: firstName,
      from_last: lead.lastName,
      from_phone: lead.phone,
      from_email: lead.email || undefined,
      from_message: [...details, '', 'MESSAGE', message || '(No message)'].join(
        '\n',
      ),
      referring_url: page.startsWith(site.url)
        ? page
        : `${site.url}/contact-us`,
      from_source: SOURCE,
    },
  }

  if (config.dryRun) {
    const { from_message, ...fields } = payload.inbox_lead
    console.info('[dry-run] lead:', fields)
    console.info(`[dry-run] from_message:\n${from_message}`)
    return json(201, { ok: true })
  }

  try {
    const response = await fetch(
      config.clioUrl ?? 'https://grow.clio.com/inbox_leads',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      },
    )
    if (response.status === 201) return json(201, { ok: true })
    // 401 = token inválido; 422 = falta un campo requerido. No se reenvía el detalle al navegador.
    console.error(`Clio respondió ${response.status}:`, await response.text())
  } catch (error) {
    console.error('No se pudo contactar a Clio:', error)
  }
  return json(502, { error: 'upstream' })
}
