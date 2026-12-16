import { ClockIcon, MailIcon, MapPinIcon, PhoneIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChangeEvent, FocusEvent, FormEvent, ReactNode } from 'react'

import { Reveal, Stagger, StaggerItem } from '@/components/motion/reveal'
import { CallButton } from '@/components/shared/call-button'
import {
  FormField,
  fieldClass,
  fieldErrorId,
} from '@/components/shared/form-field'
import { Section } from '@/components/shared/section'
import { SectionHeading } from '@/components/shared/section-heading'
import { SubmitResultDialog } from '@/components/shared/submit-result-dialog'
import type { SubmitResult } from '@/components/shared/submit-result-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { areaGroups } from '@/content/practice-areas'
import { site } from '@/content/site'
import { useHideCallBar } from '@/lib/call-bar'
import { contactFields, validateContactField } from '@/lib/contact-validation'
import type { PracticeArea } from '@/content/practice-areas'
import type { ContactError, ContactField } from '@/lib/contact-validation'

const intakeUrl = import.meta.env.DEV ? '/api/intake' : site.intakeUrl

type ContactSectionProps = {
  defaultArea?: PracticeArea
  headingAs?: 'h1' | 'h2'
  /** Versión del landing: el teléfono pasa a botón y se quita el texto de introducción. */
  condensed?: boolean
}

export function ContactSection({
  defaultArea,
  headingAs = 'h2',
  condensed = false,
}: ContactSectionProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [area, setArea] = useState<string>(defaultArea ?? '')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<SubmitResult>('sent')
  const [resultOpen, setResultOpen] = useState(false)
  const [errors, setErrors] = useState<
    Partial<Record<ContactField, ContactError>>
  >({})
  const sectionRef = useRef<HTMLElement>(null)
  useHideCallBar(sectionRef)

  const details: Array<{ icon: ReactNode; content: ReactNode }> = [
    ...(condensed
      ? []
      : [
          {
            icon: <PhoneIcon />,
            content: <a href={site.phone.href}>{site.phone.display}</a>,
          },
        ]),
    {
      icon: <MailIcon />,
      content: (
        <a href={`mailto:${site.email}`} className="break-all">
          {site.email}
        </a>
      ),
    },
    ...site.offices.map((office) => {
      const address = `${office.street}, ${office.region}`
      const label = `${office.city} · ${t(
        office.kind === 'main'
          ? 'common.officeMain'
          : 'common.officeAppointment',
      )}`
      return {
        icon: <MapPinIcon />,
        content: (
          <span className="flex flex-col">
            <span className="font-semibold">{label}</span>
            {office.kind === 'main' ? (
              <a href={site.address.mapsUrl} target="_blank" rel="noreferrer">
                {address}
              </a>
            ) : (
              <span>{address}</span>
            )}
          </span>
        ),
      }
    }),
    { icon: <ClockIcon />, content: t('common.hours', site.hours) },
  ]

  const fieldId = (field: ContactField) => `${id}-${field}`
  const errorId = (field: ContactField) => fieldErrorId(fieldId(field))

  function setFieldError(field: ContactField, value: string) {
    setErrors((current) => ({
      ...current,
      [field]: validateContactField(field, value),
    }))
  }

  // Un campo vacío no se marca al salir de él, solo al enviar; uno ya marcado se corrige al escribir.
  const textFieldProps = (field: ContactField, required = true) => ({
    id: fieldId(field),
    name: field,
    required,
    'aria-invalid': Boolean(errors[field]) || undefined,
    'aria-describedby': errors[field] ? errorId(field) : undefined,
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      if (event.target.value.trim()) setFieldError(field, event.target.value)
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      if (errors[field]) setFieldError(field, event.target.value)
    },
    className: fieldClass,
  })

  // Etiqueta y mensaje de error de cada campo validado
  const fieldProps = (field: ContactField, label: string) => {
    const error = errors[field]
    return {
      id: fieldId(field),
      label,
      error: error && t(`contact.form.errors.${error}`),
    }
  }

  // Envía la solicitud al intake (`server/intake.ts`), que la deja en la bandeja de leads de Clio Grow.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const value = (field: string) => String(data.get(field) ?? '').trim()

    const nextErrors: typeof errors = {}
    for (const field of contactFields) {
      nextErrors[field] = validateContactField(
        field,
        field === 'area' ? area : value(field),
      )
    }
    const firstInvalid = contactFields.find((field) => nextErrors[field])
    setErrors(nextErrors)
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid))?.focus()
      return
    }

    setSending(true)
    try {
      const response = await fetch(intakeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: value('firstName'),
          middleName: value('middleName'),
          lastName: value('lastName'),
          phone: value('phone'),
          email: value('email'),
          area,
          message: value('message'),
          website: value('website'),
          lang: i18n.language,
          page: window.location.href,
        }),
      })
      if (!response.ok) throw new Error(String(response.status))
      // Solo tras un envío correcto se limpia el formulario, sin marcar los campos vacíos como errores.
      form.reset()
      setArea(defaultArea ?? '')
      setErrors({})
      setResult('sent')
    } catch {
      // En un error se conservan los datos para reintentar.
      setResult('error')
    } finally {
      setSending(false)
      setResultOpen(true)
    }
  }

  return (
    <Section
      ref={sectionRef}
      className="grid items-start gap-8 lg:grid-cols-[2fr_3fr] lg:gap-14"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <SectionHeading as={headingAs} title={t('contact.title')} />
        {condensed ? (
          <>
            <p className="leading-relaxed text-muted-foreground">
              {t('landing.contact.lead')}
            </p>
            <CallButton className="h-12 w-fit px-6 text-[15px]">
              {t('common.call', { phone: site.phone.display })}
            </CallButton>
          </>
        ) : (
          <Reveal delay={0.2}>
            <p className="leading-relaxed text-muted-foreground">
              {t('contact.lead')}
            </p>
          </Reveal>
        )}
        <Reveal delay={condensed ? 0 : 0.3}>
          <ul className="flex flex-col gap-3 pt-1 text-[15px] font-medium text-foreground">
            {details.map((item, i) => (
              <li
                key={i}
                className="flex items-center gap-3 [&_a]:transition-colors [&_a:hover]:text-link [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:stroke-[1.6] [&_svg]:text-muted-foreground"
              >
                {item.icon}
                {item.content}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <Reveal className="min-w-0" delay={0.15}>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-lg border border-border bg-card p-5 sm:p-6"
        >
          <Stagger className="grid items-start gap-4 sm:grid-cols-2">
            <StaggerItem>
              <FormField
                {...fieldProps('firstName', t('contact.form.firstName'))}
              >
                <Input
                  autoComplete="given-name"
                  {...textFieldProps('firstName')}
                />
              </FormField>
            </StaggerItem>
            <StaggerItem>
              <FormField
                {...fieldProps('middleName', t('contact.form.middleName'))}
              >
                <Input
                  autoComplete="additional-name"
                  {...textFieldProps('middleName', false)}
                />
              </FormField>
            </StaggerItem>
            <StaggerItem>
              <FormField
                {...fieldProps('lastName', t('contact.form.lastName'))}
              >
                <Input
                  autoComplete="family-name"
                  {...textFieldProps('lastName')}
                />
              </FormField>
            </StaggerItem>
            <StaggerItem>
              <FormField {...fieldProps('phone', t('contact.form.phone'))}>
                <Input
                  type="tel"
                  autoComplete="tel"
                  {...textFieldProps('phone')}
                />
              </FormField>
            </StaggerItem>
            <StaggerItem>
              <FormField {...fieldProps('email', t('contact.form.email'))}>
                <Input
                  type="email"
                  autoComplete="email"
                  {...textFieldProps('email', false)}
                />
              </FormField>
            </StaggerItem>
            <StaggerItem>
              <FormField {...fieldProps('area', t('contact.form.caseType'))}>
                <Select
                  value={area}
                  onValueChange={(value) => {
                    setArea(value)
                    setFieldError('area', value)
                  }}
                >
                  <SelectTrigger
                    id={fieldId('area')}
                    aria-required
                    aria-invalid={Boolean(errors.area) || undefined}
                    aria-describedby={errors.area ? errorId('area') : undefined}
                    className={`${fieldClass} w-full data-[size=default]:h-11 [&>svg]:transition-transform [&>svg]:duration-300 data-[state=open]:[&>svg]:rotate-180`}
                  >
                    <SelectValue
                      placeholder={t('contact.form.caseTypePlaceholder')}
                    />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    data-lenis-prevent
                    className="duration-200"
                  >
                    {areaGroups.map((group) => (
                      <SelectGroup key={group.key}>
                        <SelectLabel>
                          {t(`areas.groups.${group.key}`)}
                        </SelectLabel>
                        {group.areas.map((slug) => (
                          <SelectItem key={slug} value={slug}>
                            {t(`areas.items.${slug}.title`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                    <SelectItem value="other">
                      {t('contact.form.other')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </StaggerItem>
            <StaggerItem className="col-span-full">
              <FormField id={`${id}-message`} label={t('contact.form.message')}>
                <Textarea
                  id={`${id}-message`}
                  name="message"
                  rows={3}
                  className="min-h-24 rounded-sm px-3 py-2.5 text-[15px] md:text-[15px]"
                />
              </FormField>
            </StaggerItem>
            <StaggerItem className="col-span-full flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-xs text-[13px] leading-snug text-muted-foreground">
                {t('contact.form.disclaimer')}
              </p>
              {/* Honeypot: invisible para personas; si llega lleno, el servidor lo descarta. */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden
                className="sr-only"
              />
              <Button
                type="submit"
                size="lg"
                disabled={sending}
                className="h-11 px-6 text-[15px]"
              >
                {sending && <Spinner aria-hidden />}
                {t(sending ? 'contact.form.sending' : 'contact.form.submit')}
              </Button>
            </StaggerItem>
          </Stagger>
        </form>
        <SubmitResultDialog
          open={resultOpen}
          result={result}
          onClose={() => setResultOpen(false)}
        />
      </Reveal>
    </Section>
  )
}
