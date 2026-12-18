import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'

import { auth } from '@/lib/auth'
import { leesProfiel } from '@/lib/services/profiel'
import {
  ALGEMENE_SUGGESTIES,
  beschikbareCategorieen,
  bouwKandidaten,
  formuleerMetAi,
} from '@/lib/services/suggesties'
import type { SuggestiesResultaat } from '@/lib/validators/verzekeringsprofiel.schema'

const invoerSchema = z.object({ ai: z.boolean() })

/**
 * Gasten: algemene suggesties. Ingelogd met profiel: persoonlijke suggesties.
 * `ai: false` geeft direct de sjablonen, `ai: true` laat het model ze herschrijven.
 */
export const haalSuggestiesFn = createServerFn({ method: 'POST' })
  .validator(invoerSchema)
  .handler(async ({ data }): Promise<SuggestiesResultaat> => {
    const algemeen: SuggestiesResultaat = {
      persoonlijk: false,
      suggesties: ALGEMENE_SUGGESTIES,
      ai: false,
    }

    try {
      const session = await auth.api.getSession({ headers: getRequest().headers })
      if (!session?.user) return algemeen

      const profiel = await leesProfiel(session.user.id)
      if (!profiel) return algemeen

      const kandidaten = bouwKandidaten(profiel, await beschikbareCategorieen())
      if (kandidaten.length === 0) return algemeen

      if (!data.ai) {
        return { persoonlijk: true, suggesties: kandidaten.map((k) => k.sjabloon), ai: false }
      }
      const { suggesties, ai } = await formuleerMetAi(kandidaten)
      return { persoonlijk: true, suggesties, ai }
    } catch {
      return algemeen
    }
  })
