import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

import { db } from '@/db'
import { gebruikerProfielen } from '@/db/schema'
import { auth } from '@/lib/auth'
import { leesProfiel } from '@/lib/services/profiel'
import {
  verzekeringsprofielSchema,
  type Verzekeringsprofiel,
} from '@/lib/validators/verzekeringsprofiel.schema'

/** Haalt de ingelogde gebruiker uit de sessie. Het ID komt nooit uit de invoer. */
async function vereisSessie() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new Error('Niet ingelogd.')
  return session.user
}

export const haalMijnProfiel = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Verzekeringsprofiel | null> => {
    const user = await vereisSessie()
    return leesProfiel(user.id)
  },
)

export const bewaarMijnProfiel = createServerFn({ method: 'POST' })
  .validator(verzekeringsprofielSchema)
  .handler(async ({ data }): Promise<{ success: true }> => {
    const user = await vereisSessie()
    const values = {
      huidigePolissen: data.huidigePolissen,
      heeftVoertuig: data.heeftVoertuig,
      woonsituatie: data.woonsituatie,
      reistBuitenland: data.reistBuitenland,
      interesses: data.interesses,
    }
    await db
      .insert(gebruikerProfielen)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({
        target: gebruikerProfielen.userId,
        set: { ...values, updatedAt: new Date() },
      })
    return { success: true }
  })
