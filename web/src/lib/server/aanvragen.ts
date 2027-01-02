import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

import { auth } from '@/lib/auth'
import {
  AanvraagFout,
  leesAanvraag,
  leesAlleAanvragen,
  leesMijnAanvragen,
  maakAanvraag,
  zetAanvraagStatus,
} from '@/lib/services/aanvragen'
import {
  aanvraagIdSchema,
  aanvraagInvoerSchema,
  aanvraagStatusSchema,
  type AanvraagItem,
  type AanvraagResultaat,
} from '@/lib/validators/aanvraag.schema'

async function vereisSessie() {
  const session = await auth.api.getSession({ headers: getRequest().headers })
  if (!session?.user) throw new AanvraagFout('Je moet ingelogd zijn om een aanvraag te doen.')
  return session.user
}

async function vereisAdmin() {
  const user = await vereisSessie()
  if ((user as { role?: string }).role !== 'admin') {
    throw new Error('Geen toegang: adminrechten vereist.')
  }
  return user
}

// Eenvoudige rate limit per gebruiker (in het geheugen): max 5 aanvragen per uur.
const hits = new Map<string, number[]>()
function teVeelAanvragen(userId: string): boolean {
  const nu = Date.now()
  const recent = (hits.get(userId) ?? []).filter((t) => nu - t < 60 * 60 * 1000)
  if (recent.length >= 5) {
    hits.set(userId, recent)
    return true
  }
  recent.push(nu)
  hits.set(userId, recent)
  return false
}

export const dienAanvraagIn = createServerFn({ method: 'POST' })
  .validator(aanvraagInvoerSchema)
  .handler(async ({ data }): Promise<AanvraagResultaat> => {
    const user = await vereisSessie()
    if (teVeelAanvragen(user.id)) {
      throw new AanvraagFout('Je hebt te veel aanvragen gedaan. Probeer het later opnieuw.')
    }
    try {
      const { referentie } = await maakAanvraag(
        { id: user.id, name: user.name ?? user.email, email: user.email },
        data,
      )
      return { success: true, referentie }
    } catch (err) {
      if (err instanceof AanvraagFout) throw err
      // Technische fouten (zoals database) niet aan de gebruiker tonen.
      console.error('[aanvraag]', err)
      throw new AanvraagFout('Versturen is niet gelukt. Probeer het later opnieuw.')
    }
  })

/** Alleen de eigen aanvragen van de ingelogde gebruiker. */
export const haalMijnAanvragen = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AanvraagItem[]> => {
    const user = await vereisSessie()
    return leesMijnAanvragen(user.id)
  },
)

/** Eigen aanvraag, of elke aanvraag als admin. */
export const haalAanvraag = createServerFn({ method: 'GET' })
  .validator(aanvraagIdSchema)
  .handler(async ({ data }): Promise<AanvraagItem> => {
    const user = await vereisSessie()
    const rij = await leesAanvraag(data.id, {
      id: user.id,
      isAdmin: (user as { role?: string }).role === 'admin',
    })
    if (!rij) throw new Error('Aanvraag niet gevonden.')
    return rij
  })

export const haalAlleAanvragen = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AanvraagItem[]> => {
    await vereisAdmin()
    return leesAlleAanvragen()
  },
)

export const wijzigAanvraagStatus = createServerFn({ method: 'POST' })
  .validator(aanvraagStatusSchema)
  .handler(async ({ data }) => {
    await vereisAdmin()
    await zetAanvraagStatus(data.id, data.status)
    return { success: true }
  })
