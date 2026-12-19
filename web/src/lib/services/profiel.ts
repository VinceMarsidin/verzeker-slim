import { eq } from 'drizzle-orm'

import { db } from '@/db'
import { gebruikerProfielen } from '@/db/schema'
import type { Verzekeringsprofiel } from '@/lib/validators/verzekeringsprofiel.schema'

/** Gewone databasefunctie (geen serverfunctie), alleen op de server importeren. */
export async function leesProfiel(userId: string): Promise<Verzekeringsprofiel | null> {
  const [row] = await db
    .select()
    .from(gebruikerProfielen)
    .where(eq(gebruikerProfielen.userId, userId))
    .limit(1)
  if (!row) return null
  return {
    huidigePolissen: (row.huidigePolissen as Verzekeringsprofiel['huidigePolissen']) ?? null,
    heeftVoertuig: row.heeftVoertuig,
    woonsituatie: (row.woonsituatie as Verzekeringsprofiel['woonsituatie']) ?? null,
    reistBuitenland: (row.reistBuitenland as Verzekeringsprofiel['reistBuitenland']) ?? null,
    interesses: (row.interesses as Verzekeringsprofiel['interesses']) ?? null,
  }
}
