import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { klantVerzekeringen } from '@/db/schema'
import { auth } from '@/lib/auth'

async function huidigeGebruiker() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new Error('Niet ingelogd.')
  return session.user.id
}

export const haalMijnVerzekeringen = createServerFn({ method: 'GET' }).handler(async () => {
  const userId = await huidigeGebruiker()
  const [rij] = await db.select().from(klantVerzekeringen).where(eq(klantVerzekeringen.userId, userId))
  return rij?.soorten ?? []
})

export const bewaarMijnVerzekeringen = createServerFn({ method: 'POST' })
  .validator(z.array(z.enum(['motor', 'reis', 'woon', 'leven'])))
  .handler(async ({ data }) => {
    const userId = await huidigeGebruiker()
    await db
      .insert(klantVerzekeringen)
      .values({ userId, soorten: data })
      .onConflictDoUpdate({ target: klantVerzekeringen.userId, set: { soorten: data } })
  })
