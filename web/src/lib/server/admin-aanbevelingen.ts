import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { asc, eq } from 'drizzle-orm'

import { db } from '@/db'
import { gebruikerProfielen, user } from '@/db/schema'
import { auth } from '@/lib/auth'
import { polissenNaarSoorten } from '@/lib/services/polis-mapping'

// Zelfde volgorde als in de Python-bot
const VOLGORDE = ['leven', 'woon', 'motor', 'reis']

export const haalAanbevelingen = createServerFn({ method: 'GET' }).handler(async () => {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'admin') throw new Error('Geen toegang: adminrechten vereist.')

  const rijen = await db
    .select({ id: user.id, naam: user.name, email: user.email, role: user.role, polissen: gebruikerProfielen.huidigePolissen })
    .from(user)
    .leftJoin(gebruikerProfielen, eq(gebruikerProfielen.userId, user.id))
    .orderBy(asc(user.name))

  return rijen
    .filter((r) => r.role !== 'admin')
    .map((r) => {
      const soorten = polissenNaarSoorten(r.polissen)
      // null = de klant heeft nog niets opgegeven, dan geven we geen advies
      const ontbreekt = soorten ? VOLGORDE.filter((s) => !soorten.includes(s as never)) : []
      return {
        id: r.id,
        naam: r.naam,
        email: r.email,
        heeft: soorten,
        ontbreekt,
        advies: ontbreekt[0] ?? null,
      }
    })
})
