import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { haalMijnAanvragen } from '@/lib/server/aanvragen'
import { AANVRAAG_STATUS_LABEL, type AanvraagStatus } from '@/lib/validators/aanvraag.schema'
import { insuranceTypes } from '@/lib/types/insurance'

const KLEUR: Record<string, string> = {
  ingediend: 'bg-blue-100 text-blue-800',
  in_behandeling: 'bg-amber-100 text-amber-800',
  afgerond: 'bg-green-100 text-green-800',
  geannuleerd: 'bg-gray-200 text-gray-700',
}

export function MijnAanvragen() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['mijn-aanvragen'], queryFn: () => haalMijnAanvragen() })
  const [open, setOpen] = useState<number | null>(null)

  return (
    <section className="mt-4 rounded-[4px] border border-line bg-paper p-5">
      <h2 className="font-slab text-lg font-bold text-ink">Mijn aanvragen</h2>

      {isLoading && <p className="mt-2 text-sm text-ink-soft">Laden...</p>}
      {isError && <p className="mt-2 text-sm text-red-600">Aanvragen laden is mislukt.</p>}
      {data?.length === 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          Je hebt nog niets aangevraagd.{' '}
          <Link to="/vergelijkingen" className="underline">
            Vergelijk verzekeringen
          </Link>
        </p>
      )}

      <ul className="mt-3 space-y-2 text-sm text-ink">
        {data?.map((a) => {
          const typeLabel = insuranceTypes.find((t) => t.value === a.insuranceType)?.label ?? a.insuranceType
          const uitgeklapt = open === a.id
          return (
            <li key={a.id} className="rounded-[4px] border border-line bg-white p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold">
                    {typeLabel}verzekering bij {a.companyNaam}
                  </p>
                  <p className="text-ink-soft">
                    {a.valuta} {a.maandPremie.toFixed(2)} per maand · {new Date(a.createdAt).toLocaleDateString('nl-NL')}
                  </p>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-bold ${KLEUR[a.status] ?? KLEUR.ingediend}`}>
                  {AANVRAAG_STATUS_LABEL[a.status as AanvraagStatus] ?? a.status}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(uitgeklapt ? null : a.id)}
                aria-expanded={uitgeklapt}
                className="mt-2 text-xs underline"
              >
                {uitgeklapt ? 'Verberg details' : 'Bekijk details'}
              </button>
              {uitgeklapt && (
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="text-ink-soft">Referentie</dt>
                  <dd className="font-mono">{a.referentie}</dd>
                  <dt className="text-ink-soft">Gekozen dekking</dt>
                  <dd>{a.gekozenDekking.join(', ')}</dd>
                  <dt className="text-ink-soft">Eigen risico</dt>
                  <dd>
                    {a.valuta} {a.eigenRisico}
                  </dd>
                  {a.telefoon && (
                    <>
                      <dt className="text-ink-soft">Telefoon</dt>
                      <dd>{a.telefoon}</dd>
                    </>
                  )}
                  {a.opmerking && (
                    <>
                      <dt className="text-ink-soft">Opmerking</dt>
                      <dd>{a.opmerking}</dd>
                    </>
                  )}
                </dl>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
