export const contactFields = [
  'firstName',
  'middleName',
  'lastName',
  'phone',
  'email',
  'area',
] as const
export type ContactField = (typeof contactFields)[number]

export type ContactError =
  | 'firstNameRequired'
  | 'lastNameRequired'
  | 'nameInvalid'
  | 'phoneRequired'
  | 'phoneInvalid'
  | 'emailInvalid'
  | 'areaRequired'

// Lo usa también el servidor de intake (`server/intake.ts`): sin dependencias del navegador.
const NAME = /^\p{L}[\p{L}\p{M} .'’-]*\p{L}\.?$/u
const PHONE_CHARS = /^\+?[\d\s().-]+$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Con `+` admite cualquier país (E.164), porque Brownsville es frontera; sin él, formato de EE. UU.
function isPhone(value: string) {
  if (!PHONE_CHARS.test(value)) return false
  const digits = value.replace(/\D/g, '')
  if (value.startsWith('+')) return digits.length >= 8 && digits.length <= 15
  return (
    digits.length === 10 || (digits.length === 11 && digits.startsWith('1'))
  )
}

export function validateEmail(rawValue: string) {
  const value = rawValue.trim()
  if (!value) return 'emailRequired'
  return EMAIL.test(value) ? undefined : 'emailInvalid'
}

export function validateContactField(
  field: ContactField,
  rawValue: string,
): ContactError | undefined {
  const value = rawValue.trim()

  switch (field) {
    case 'middleName':
      // Opcional: solo se valida si se escribió algo.
      return !value || NAME.test(value) ? undefined : 'nameInvalid'
    case 'firstName':
    case 'lastName':
      if (!value) return `${field}Required`
      return NAME.test(value) ? undefined : 'nameInvalid'
    case 'phone':
      if (!value) return 'phoneRequired'
      return isPhone(value) ? undefined : 'phoneInvalid'
    case 'email':
      // Opcional: solo se valida si se escribió algo.
      return !value || EMAIL.test(value) ? undefined : 'emailInvalid'
    case 'area':
      return value ? undefined : 'areaRequired'
  }
}
