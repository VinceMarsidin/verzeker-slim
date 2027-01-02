import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { gebruikerProfielen } from '@/db/schema'
import { auth } from '@/lib/auth'
import { polissenNaarSoorten, soortenNaarPolissen } from '@/lib/services/polis-mapping'

// Dit leest en schrijft nu het verzekeringsprofiel (gebruiker_profielen).
// Zo is er maar één plek waar staat welke verzekeringen iemand al heeft.

async function huidigeGebruiker() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new Error('Niet ingelogd.')
  return session.user.id
}

export const haalMijnVerzekeringen = createServerFn({ method: 'GET' }).handler(async () => {
  const userId = await huidigeGebruiker()
  const [rij] = await db
    .select({ polissen: gebruikerProfielen.huidigePolissen })
    .from(gebruikerProfielen)
    .where(eq(gebruikerProfielen.userId, userId))
  return polissenNaarSoorten(rij?.polissen) ?? []
})

export const bewaarMijnVerzekeringen = createServerFn({ method: 'POST' })
  .validator(z.array(z.enum(['motor', 'reis', 'woon', 'leven'])))
  .handler(async ({ data }) => {
    const userId = await huidigeGebruiker()
    const [rij] = await db
      .select({ polissen: gebruikerProfielen.huidigePolissen })
      .from(gebruikerProfielen)
      .where(eq(gebruikerProfielen.userId, userId))
    const polissen = soortenNaarPolissen(rij?.polissen, data)
    await db
      .insert(gebruikerProfielen)
      .values({ userId, huidigePolissen: polissen })
      .onConflictDoUpdate({
        target: gebruikerProfielen.userId,
        set: { huidigePolissen: polissen, updatedAt: new Date() },
      })
  })
