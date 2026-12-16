# Intake → Clio Grow

El formulario de contacto envía `POST https://api.thelawgun.com/intake`. Este servicio valida la solicitud y la
crea como lead en la bandeja de Clio Grow ([Lead Inbox API](https://docs.developers.clio.com/guides/clio-grow/lead-inbox-api/)).
Existe para que el token no llegue al navegador.

- `handler.ts`: toda la lógica, con APIs web estándar (`Request` → `Response`). Reutiliza la validación de
  `src/lib/contact-validation.ts` y los títulos de las áreas de `src/i18n/locales/en.ts`.
- `intake.ts`: el servidor Bun que lo expone. Es el archivo de entrada en Hostinger.

Protecciones: CORS limitado a `thelawgun.com` y `www.thelawgun.com`, un honeypot (campo `website`), 5 envíos
cada 10 min por IP y un tope de 20 KB por solicitud.

## Token de Clio

Clio Grow → menú de usuario (arriba a la derecha) → **Grow settings** → **Integrations** → **Lead capture** →
**Lead capture token** → **Copy**. Hace falta un usuario con acceso a la configuración de Grow.

Clio no tiene sandbox. Para probar sin enviar nada, usa `pnpm intake:dry`. Para probar de verdad, usa el token
real y manda leads marcados «PRUEBA»; luego quítalos en Grow → Leads → Remove → Ignore, o como spam.

## Desarrollo

```sh
pnpm intake:dry   # imprime el lead en consola, no lo manda a Clio
pnpm intake       # real: CLIO_INBOX_TOKEN en .env (raíz del repo, ignorado por git)
pnpm dev          # Vite reenvía /api/* → 127.0.0.1:3001/* (en desarrollo el formulario usa /api/intake)
```

## Producción: Web App en Hostinger (sin costo extra)

Hostinger no cobra aparte por una segunda Web App en el mismo plan. Solo cuenta contra el límite de sitios
y comparte el límite de procesos del plan (120 en Business/Unlimited); un proceso Bun en reposo usa muy poco.

1. **Websites → Add website → Web App**, con el dominio `api.thelawgun.com`. Si pide crear el subdominio,
   aceptar; el DNS ya está en Hostinger.
2. **Import your Git repository**: el mismo repo y la rama `master`.
3. **Build and output settings**:
   - Framework preset: **Other**
   - Runtime: **Bun**; Node version: 22.x (solo para instalar dependencias)
   - Root directory: `./`
   - Package manager: pnpm
   - Build command: ninguno
   - Output directory: vacío
   - Entry file: `server/intake.ts`
4. **Environment variables**: `CLIO_INBOX_TOKEN` = el token de Clio.
5. Deploy. Luego verificar:
   - `curl https://api.thelawgun.com/health` debe responder `{"ok":true}`.
   - Mandar un lead de prueba desde `https://thelawgun.com/contact-us` y quitarlo en Grow.
6. Desplegar también el sitio, para que el formulario apunte a `site.intakeUrl`.

Los errores de Clio quedan en **Runtime logs** de esa Web App: `401` = token inválido; `422` = falta un campo.

## Alternativa: Cloudflare Workers (gratis)

Si Hostinger diera problemas, `handler.ts` corre igual en un Worker:

```ts
export default {
  fetch: (req: Request, env: { CLIO_INBOX_TOKEN: string }) =>
    handleRequest(
      req,
      { token: env.CLIO_INBOX_TOKEN },
      req.headers.get('cf-connecting-ip') ?? undefined,
    ),
}
```

No uso Vercel: su plan gratuito (Hobby) no permite uso comercial, así que el sitio de la firma requeriría Pro ($20/mes).
