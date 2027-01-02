import { z } from 'zod'

export const AANVRAAG_STATUSSEN = ['ingediend', 'in_behandeling', 'afgerond', 'geannuleerd'] as const
export type AanvraagStatus = (typeof AANVRAAG_STATUSSEN)[number]

export const AANVRAAG_STATUS_LABEL: Record<AanvraagStatus, string> = {
  ingediend: 'Ingediend',
  in_behandeling: 'In behandeling',
  afgerond: 'Afgerond',
  geannuleerd: 'Geannuleerd',
}

/** Wat de browser mag sturen. Prijs en maatschappij komen altijd uit de database. */
export const aanvraagInvoerSchema = z.object({
  premiumId: z.number({ error: 'Kies een pakket' }).int().positive(),
  gekozenDekking: z
    .array(z.string().trim().min(1).max(100))
    .min(1, 'Kies minstens een dekking')
    .max(30),
  telefoon: z
    .string()
    .trim()
    .max(30, 'Telefoonnummer is te lang')
    .regex(/^[+\d][\d\s\-()]{5,}$/, 'Ongeldig telefoonnummer')
    .optional()
    .or(z.literal('')),
  opmerking: z.string().trim().max(1000, 'Maximaal 1000 tekens').optional().or(z.literal('')),
  akkoord: z.literal(true, { error: 'Je moet akkoord gaan om de aanvraag te versturen' }),
})
export type AanvraagInvoer = z.infer<typeof aanvraagInvoerSchema>

export const aanvraagIdSchema = z.object({ id: z.number().int().positive() })

export const aanvraagStatusSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(AANVRAAG_STATUSSEN),
})

export interface AanvraagResultaat {
  success: true
  referentie: string
}

export interface AanvraagItem {
  id: number
  referentie: string
  companyNaam: string
  insuranceType: string
  maandPremie: number
  valuta: string
  eigenRisico: number
  gekozenDekking: string[]
  naam: string
  email: string
  telefoon: string | null
  opmerking: string | null
  status: string
  createdAt: Date
}

/** Alle gekozen dekkingen moeten bij het pakket horen (geen verzonnen opties). */
export function dekkingGeldig(pakketDekking: string[], gekozen: string[]): boolean {
  const toegestaan = new Set(pakketDekking)
  return gekozen.length > 0 && gekozen.every((d) => toegestaan.has(d))
}

const TEKENS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // zonder 0/O/1/I
export function maakReferentie(jaar = new Date().getFullYear()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5))
  const code = Array.from(bytes, (b) => TEKENS[b % TEKENS.length]).join('')
  return `VS-${jaar}-${code}`
}
