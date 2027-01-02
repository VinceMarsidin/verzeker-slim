import { z } from 'zod'

export const MODERATIE_STATUSSEN = [
  'niet_gecontroleerd',
  'in_orde',
  'gemarkeerd',
  'goedgekeurd',
  'afgewezen',
] as const

export type ModeratieStatus = (typeof MODERATIE_STATUSSEN)[number]

export const STATUS_LABEL: Record<ModeratieStatus, string> = {
  niet_gecontroleerd: 'Niet gecontroleerd',
  in_orde: 'In orde',
  gemarkeerd: 'Gemarkeerd',
  goedgekeurd: 'Goedgekeurd',
  afgewezen: 'Afgewezen',
}

/** Vanaf deze score markeert de analyse een review voor de beheerder. */
export const MARKERING_DREMPEL = 50

export type Risico = 'laag' | 'midden' | 'hoog'

export function risicoVanScore(score: number | null): Risico | null {
  if (score === null) return null
  if (score >= 70) return 'hoog'
  if (score >= MARKERING_DREMPEL) return 'midden'
  return 'laag'
}

/** Besluiten die een beheerder kan nemen. 'gemarkeerd' = terugzetten ter controle. */
export const modereerInvoerSchema = z.object({
  id: z.number().int().positive(),
  besluit: z.enum(['goedgekeurd', 'afgewezen', 'gemarkeerd']),
  opmerking: z.string().trim().max(500).optional(),
})
export type ModereerInvoer = z.infer<typeof modereerInvoerSchema>

export const reviewIdSchema = z.object({ id: z.number().int().positive() })

export interface ModeratieLogItem {
  id: number
  actie: string
  vorigeStatus: string
  nieuweStatus: string
  opmerking: string | null
  adminNaam: string | null
  createdAt: Date | null
}
