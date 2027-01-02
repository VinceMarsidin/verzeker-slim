import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Eye } from 'lucide-react'

import { Card } from '@/components/ui/card'

import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { Modal } from './modal'
import { PageHeader } from './page-header'
import { SearchInput } from './search-input'
import { StatCard } from './stat-card'
import { haalAlleAanvragen, wijzigAanvraagStatus } from '@/lib/server/aanvragen'
import {
  AANVRAAG_STATUSSEN,
  AANVRAAG_STATUS_LABEL,
  type AanvraagItem,
  type AanvraagStatus,
} from '@/lib/validators/aanvraag.schema'

const formatDatum = (d: Date | string) =>
  new Date(d).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function AanvragenSectie() {
  const queryClient = useQueryClient()
  const [zoekterm, setZoekterm] = useState('')
  const [bekijken, setBekijken] = useState<AanvraagItem | null>(null)

  const { data: aanvragen = [], isLoading } = useQuery<AanvraagItem[]>({
    queryKey: ['admin-aanvragen'],
    queryFn: () => haalAlleAanvragen(),
  })

  const statusMutation = useMutation({
    mutationFn: (v: { id: number; status: AanvraagStatus }) => wijzigAanvraagStatus({ data: v }),
    onSuccess: (_r, v) => {
      queryClient.invalidateQueries({ queryKey: ['admin-aanvragen'] })
      setBekijken((b) => (b && b.id === v.id ? { ...b, status: v.status } : b))
    },
  })

  const q = zoekterm.trim().toLowerCase()
  const gefilterd = aanvragen.filter(
    (a) =>
      !q ||
      a.referentie.toLowerCase().includes(q) ||
      a.naam.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      a.companyNaam.toLowerCase().includes(q),
  )
  const nieuw = aanvragen.filter((a) => a.status === 'ingediend').length
  const inBehandeling = aanvragen.filter((a) => a.status === 'in_behandeling').length

  function StatusSelect({ aanvraag }: { aanvraag: AanvraagItem }) {
    return (
      <select
        value={aanvraag.status}
        disabled={statusMutation.isPending}
        onChange={(e) => statusMutation.mutate({ id: aanvraag.id, status: e.target.value as AanvraagStatus })}
        aria-label={`Status van ${aanvraag.referentie}`}
        className="rounded-[6px] border border-line bg-white px-2 py-1 text-sm text-ink outline-none focus:border-stamp-dark"
      >
        {AANVRAAG_STATUSSEN.map((s) => (
          <option key={s} value={s}>
            {AANVRAAG_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
    )
  }

  return (
    <div>
      <PageHeader title="Aanvragen" description="Verzekeringsaanvragen die gebruikers hebben ingediend." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="Totaal aanvragen" value={aanvragen.length} />
        <StatCard label="Nieuw (ingediend)" value={nieuw} />
        <StatCard label="In behandeling" value={inBehandeling} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line bg-[#f8fafd] px-4 py-3">
          <SearchInput
            value={zoekterm}
            onChange={setZoekterm}
            placeholder="Zoek op referentie, naam, e-mail of maatschappij..."
          />
        </div>

        {isLoading ? (
          <p className="p-8 text-center text-sm text-ink-soft">Data laden...</p>
        ) : aanvragen.length === 0 ? (
          <EmptyState label="Nog geen aanvragen ontvangen." />
        ) : gefilterd.length === 0 ? (
          <EmptyState label="Geen aanvragen gevonden voor deze zoekopdracht." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line font-mono text-xs font-semibold uppercase tracking-wider text-ink-soft">
                  <th className="p-4 text-left">Referentie</th>
                  <th className="p-4 text-left">Klant</th>
                  <th className="p-4 text-left">Maatschappij</th>
                  <th className="p-4 text-left">Premie</th>
                  <th className="p-4 text-left">Datum</th>
                  <th className="p-4 text-left">Status</th>
                  <th className="p-4 text-right">Acties</th>
                </tr>
              </thead>
              <tbody>
                {gefilterd.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-0 hover:bg-[#f8fafd]">
                    <td className="whitespace-nowrap p-4 font-mono text-xs text-ink">{a.referentie}</td>
                    <td className="p-4">
                      <div className="font-medium text-ink">{a.naam}</div>
                      <div className="text-xs text-ink-soft">{a.email}</div>
                    </td>
                    <td className="p-4 text-ink-soft">
                      {a.companyNaam}
                      <div className="text-xs capitalize">{a.insuranceType}</div>
                    </td>
                    <td className="whitespace-nowrap p-4 font-mono text-ink">
                      {a.valuta} {a.maandPremie}
                    </td>
                    <td className="whitespace-nowrap p-4 text-ink-soft">{formatDatum(a.createdAt)}</td>
                    <td className="p-4">
                      <StatusSelect aanvraag={a} />
                    </td>
                    <td className="p-4">
                      <div className="flex justify-end">
                        <IconButton variant="default" title="Details bekijken" onClick={() => setBekijken(a)}>
                          <Eye className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {bekijken && (
        <Modal title={`Aanvraag ${bekijken.referentie}`} onClose={() => setBekijken(null)}>
          <dl className="space-y-3 text-sm">
            <Rij label="Klant">
              {bekijken.naam}, {bekijken.email}
              {bekijken.telefoon ? `, ${bekijken.telefoon}` : ''}
            </Rij>
            <Rij label="Maatschappij">
              {bekijken.companyNaam} ({bekijken.insuranceType})
            </Rij>
            <Rij label="Indicatieve premie">
              {bekijken.valuta} {bekijken.maandPremie} per maand, eigen risico {bekijken.valuta}{' '}
              {bekijken.eigenRisico}
            </Rij>
            <Rij label="Gekozen dekking">{bekijken.gekozenDekking.join(', ')}</Rij>
            <Rij label="Opmerking">{bekijken.opmerking || 'Geen'}</Rij>
            <Rij label="Ingediend op">{new Date(bekijken.createdAt).toLocaleString('nl-NL')}</Rij>
            <Rij label="Status">
              <StatusSelect aanvraag={bekijken} />
            </Rij>
          </dl>
        </Modal>
      )}
    </div>
  )
}

function Rij({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-mono text-xs uppercase tracking-wide text-ink-soft">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  )
}
