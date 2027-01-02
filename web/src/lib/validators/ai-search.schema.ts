import { z } from 'zod'
import { insuranceTypeSchema, regionSchema } from '@/lib/validators/company.schema'

/** Invoer van de gebruiker (homepage zoekveld). */
export const aiSearchInputSchema = z.object({
  vraag: z
    .string()
    .trim()
    .min(3, 'Typ minimaal 3 tekens')
    .max(500, 'Maximaal 500 tekens'),
})

export type AiSearchInput = z.infer<typeof aiSearchInputSchema>

/** Wat het LLM in stap 1 uit de vraag haalt. */
export const aiExtractionSchema = z.object({
  category: insuranceTypeSchema.nullable(),
  region: regionSchema.nullable(),
  vehicle: z.string().max(100).nullable(),
  needs: z.array(z.string().max(60)).max(6),
  budgetMax: z.number().positive().nullable(),
})

export type AiExtraction = z.infer<typeof aiExtractionSchema>

export interface AiQuote {
  premiumId?: number
  companySlug: string
  insurer: string
  logoInitial: string
  monthlyPremium: number
  currency: string
  deductible: number
  rating: number
  coverage: string[]
  matchedNeeds: string[]
  missingNeeds: string[]
}

export interface AiSearchOption {
  label: string
  /** Wordt als nieuwe vraag verstuurd als de gebruiker erop klikt. */
  vraag: string
}

export type AiSearchResult =
  | {
      kind: 'resultaat'
      bericht: string
      /** true = uitleg komt van het AI-model, false = vaste tekst (AI faalde). */
      aiUitleg: boolean
      category: z.infer<typeof insuranceTypeSchema>
      region: z.infer<typeof regionSchema>
      vehicle: string | null
      quotes: AiQuote[]
      /** Opmerkingen die in code zijn bepaald (bijv. "geen filter op merk"). */
      notities: string[]
    }
  | { kind: 'vervolgvraag'; bericht: string; opties: AiSearchOption[] }
  | {
      kind: 'geen-resultaat'
      bericht: string
      opties: AiSearchOption[]
      maatschappijen: { slug: string; name: string }[]
    }
  | { kind: 'niet-beschikbaar'; bericht: string }
