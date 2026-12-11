import { describe, expect, it } from 'vitest'
import { errorText } from '../../src/lib/cloud'

describe('komunikaty błędów logowania po polsku', () => {
  it('tłumaczy typowe odpowiedzi Supabase', () => {
    expect(errorText(new Error('Invalid login credentials'))).toBe('Zły e-mail albo hasło.')
    expect(errorText(new Error('Na tej apce jest już konto'))).toMatch(/jest już konto/)
    expect(errorText(new Error('Database error saving new user'))).toMatch(/jest już konto/)
    expect(errorText(new Error('Password should be at least 8 characters.'))).toBe('Hasło musi mieć co najmniej 8 znaków.')
    expect(errorText(new Error('Error sending confirmation email'))).toMatch(/Confirm email/)
    expect(errorText(new Error('Error sending recovery email'))).toBe('Nie udało się wysłać maila. Spróbuj za kilka minut.')
    expect(errorText(new TypeError('Load failed'))).toBe('Brak połączenia z internetem.')
  })
  it('nieznany błąd pokazuje oryginalny tekst', () => {
    expect(errorText(new Error('xyz'))).toBe('Coś poszło nie tak: xyz')
  })
})
