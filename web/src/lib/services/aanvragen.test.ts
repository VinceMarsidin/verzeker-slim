import { describe, expect, it } from 'vitest'
import {
  AANVRAAG_STATUSSEN,
  aanvraagInvoerSchema,
  aanvraagStatusSchema,
  dekkingGeldig,
  maakReferentie,
} from '@/lib/validators/aanvraag.schema'

const geldig = { premiumId: 3, gekozenDekking: ['WA', 'Diefstal'], akkoord: true as const }

describe('aanvraagInvoerSchema', () => {
  it('accepteert een geldige aanvraag zonder telefoon en opmerking', () => {
    expect(aanvraagInvoerSchema.safeParse(geldig).success).toBe(true)
  })
  it('accepteert een telefoonnummer in gangbare notatie', () => {
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, telefoon: '+597 812-3456' }).success).toBe(true)
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, telefoon: '' }).success).toBe(true)
  })
  it('weigert zonder akkoord, zonder dekking en met ongeldige waarden', () => {
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, akkoord: false }).success).toBe(false)
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, gekozenDekking: [] }).success).toBe(false)
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, premiumId: -1 }).success).toBe(false)
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, telefoon: 'abc' }).success).toBe(false)
    expect(aanvraagInvoerSchema.safeParse({ ...geldig, opmerking: 'x'.repeat(1001) }).success).toBe(false)
  })
  it('laat geen prijs of maatschappij van de browser toe (extra velden worden genegeerd)', () => {
    const r = aanvraagInvoerSchema.safeParse({ ...geldig, maandPremie: 1, companyNaam: 'Nep' })
    expect(r.success).toBe(true)
    if (r.success) expect('maandPremie' in r.data).toBe(false)
  })
})

describe('dekkingGeldig', () => {
  it('accepteert alleen opties uit het pakket', () => {
    expect(dekkingGeldig(['WA', 'Casco', 'Diefstal'], ['WA', 'Diefstal'])).toBe(true)
    expect(dekkingGeldig(['WA'], ['WA', 'Casco'])).toBe(false)
    expect(dekkingGeldig(['WA'], [])).toBe(false)
  })
})

describe('maakReferentie', () => {
  it('heeft het juiste formaat en is niet steeds hetzelfde', () => {
    const a = maakReferentie(2026)
    expect(a).toMatch(/^VS-2026-[A-Z2-9]{5}$/)
    expect(new Set(Array.from({ length: 20 }, () => maakReferentie())).size).toBeGreaterThan(15)
  })
})

describe('aanvraagStatusSchema', () => {
  it('accepteert alleen bekende statussen', () => {
    for (const status of AANVRAAG_STATUSSEN) {
      expect(aanvraagStatusSchema.safeParse({ id: 1, status }).success).toBe(true)
    }
    expect(aanvraagStatusSchema.safeParse({ id: 1, status: 'verwijderd' }).success).toBe(false)
  })
})
