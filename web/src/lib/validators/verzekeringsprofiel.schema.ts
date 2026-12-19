import { z } from 'zod'

export const POLIS_OPTIES = [
  { value: 'auto', label: 'Autoverzekering' },
  { value: 'zorg', label: 'Zorgverzekering' },
  { value: 'woon', label: 'Woonverzekering' },
  { value: 'reis', label: 'Reisverzekering' },
  { value: 'leven', label: 'Levensverzekering' },
  { value: 'anders', label: 'Anders' },
  { value: 'geen', label: 'Geen' },
] as const

export const INTERESSE_OPTIES = [
  { value: 'auto', label: 'Autoverzekering' },
  { value: 'woon', label: 'Woonverzekering' },
  { value: 'reis', label: 'Reisverzekering' },
  { value: 'zorg', label: 'Zorgverzekering' },
  { value: 'leven', label: 'Levensverzekering' },
  { value: 'anders', label: 'Anders' },
] as const

export const WOON_OPTIES = [
  { value: 'eigen', label: 'Ik bezit een huis' },
  { value: 'huur', label: 'Ik huur een huis' },
  { value: 'geen', label: 'Geen van beide' },
] as const

export const REIS_OPTIES = [
  { value: 'ja', label: 'Ja' },
  { value: 'soms', label: 'Af en toe' },
  { value: 'nee', label: 'Nee' },
] as const

const polisSchema = z.enum(['auto', 'zorg', 'woon', 'reis', 'leven', 'anders', 'geen'])
const interesseSchema = z.enum(['auto', 'woon', 'reis', 'zorg', 'leven', 'anders'])

/** Alle velden zijn optioneel/null: onbeantwoord blijft onbekend. */
export const verzekeringsprofielSchema = z.object({
  huidigePolissen: z.array(polisSchema).max(7).nullable(),
  heeftVoertuig: z.boolean().nullable(),
  woonsituatie: z.enum(['eigen', 'huur', 'geen']).nullable(),
  reistBuitenland: z.enum(['ja', 'nee', 'soms']).nullable(),
  interesses: z.array(interesseSchema).max(6).nullable(),
})

export type Verzekeringsprofiel = z.infer<typeof verzekeringsprofielSchema>

export const LEGE_PROFIEL: Verzekeringsprofiel = {
  huidigePolissen: null,
  heeftVoertuig: null,
  woonsituatie: null,
  reistBuitenland: null,
  interesses: null,
}

export interface SuggestiesResultaat {
  /** true = gebaseerd op het profiel van de ingelogde gebruiker. */
  persoonlijk: boolean
  suggesties: string[]
  /** true = zinnen komen van het AI-model, false = vaste sjablonen. */
  ai: boolean
}
