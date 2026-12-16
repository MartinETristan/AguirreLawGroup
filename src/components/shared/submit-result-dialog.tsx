import { useLenis } from 'lenis/react'
import { MailIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { Dialog } from 'radix-ui'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { CallButton } from '@/components/shared/call-button'
import { Button } from '@/components/ui/button'
import { site } from '@/content/site'
import { cn } from '@/lib/utils'

export type SubmitResult = 'sent' | 'error'

type SubmitResultDialogProps = {
  open: boolean
  /** Se conserva al cerrar, para que el contenido no cambie durante la animación de salida. */
  result: SubmitResult
  onClose: () => void
}

/** Ícono que se dibuja al abrir: palomita para el envío correcto, equis para el error. */
function ResultIcon({ result }: { result: SubmitResult }) {
  const sent = result === 'sent'
  const draw = {
    initial: { pathLength: 0 },
    animate: { pathLength: 1 },
  }
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className={cn(
        'mx-auto grid size-16 place-items-center rounded-full border-2',
        sent
          ? 'border-gold-400 text-gold-400'
          : 'border-destructive text-destructive',
      )}
      aria-hidden
    >
      <svg
        viewBox="0 0 24 24"
        className="size-8"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {sent ? (
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            {...draw}
            transition={{ delay: 0.15, duration: 0.45, ease: 'easeOut' }}
          />
        ) : (
          <>
            <motion.path
              d="M7 7l10 10"
              {...draw}
              transition={{ delay: 0.15, duration: 0.25, ease: 'easeOut' }}
            />
            <motion.path
              d="M17 7L7 17"
              {...draw}
              transition={{ delay: 0.35, duration: 0.25, ease: 'easeOut' }}
            />
          </>
        )}
      </svg>
    </motion.div>
  )
}

/** Modal con el resultado del formulario de contacto. */
export function SubmitResultDialog({
  open,
  result,
  onClose,
}: SubmitResultDialogProps) {
  const { t } = useTranslation()
  const lenis = useLenis()

  // Mientras el modal está abierto, la página no se desplaza por debajo.
  useEffect(() => {
    if (!open) return
    lenis?.stop()
    return () => lenis?.start()
  }, [open, lenis])

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 duration-200 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-5 rounded-lg border border-border bg-card p-6 text-center shadow-xl duration-200 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 sm:p-8"
          data-lenis-prevent
        >
          <ResultIcon key={result} result={result} />
          <div className="flex flex-col gap-2">
            <Dialog.Title className="font-heading text-[26px] leading-tight text-satin">
              {t(
                result === 'sent'
                  ? 'contact.result.sentTitle'
                  : 'contact.result.errorTitle',
              )}
            </Dialog.Title>
            <Dialog.Description className="leading-relaxed text-muted-foreground">
              {t(
                result === 'sent'
                  ? 'contact.result.sentText'
                  : 'contact.result.errorText',
              )}
            </Dialog.Description>
          </div>
          {result === 'error' && (
            <div className="flex flex-col items-center gap-3">
              <CallButton className="h-11 px-5 text-[15px]">
                {t('common.call', { phone: site.phone.display })}
              </CallButton>
              <a
                href={`mailto:${site.email}`}
                className="inline-flex items-center gap-2 text-sm text-link hover:underline"
              >
                <MailIcon className="size-4" />
                {site.email}
              </a>
            </div>
          )}
          <Dialog.Close asChild>
            <Button
              size="lg"
              variant={result === 'sent' ? 'default' : 'outline'}
              className="h-11 self-center px-6 text-[15px]"
            >
              {t(
                result === 'sent'
                  ? 'contact.result.close'
                  : 'contact.result.retry',
              )}
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
