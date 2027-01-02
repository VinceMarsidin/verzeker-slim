import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Check, Eye, ShieldAlert, Star, Trash2, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { Modal } from './modal'
import { PageHeader } from './page-header'
import { SearchInput } from './search-input'
import { StatCard } from './stat-card'
import { avatarKleur } from '#/lib/avatar-color'
import {
    analyseerOngecontroleerdFn,
    analyseerReviewFn,
    haalAlleReviews,
    haalModeratieLog,
    modereerReview,
    verwijderReview,
} from '@/lib/server/admin-reviews'
import {
    STATUS_LABEL,
    risicoVanScore,
    type ModeratieStatus,
    type Risico,
} from '@/lib/validators/moderatie.schema'
import type { ReviewAdmin } from '#/lib/types'

type StatusFilter = 'alle' | 'gemarkeerd' | 'afgewezen' | 'goedgekeurd'

const STATUS_KLEUR: Record<ModeratieStatus, string> = {
    niet_gecontroleerd: 'border-line bg-white text-ink-soft',
    in_orde: 'border-green-200 bg-green-50 text-green-700',
    gemarkeerd: 'border-amber-300 bg-amber-50 text-amber-800',
    goedgekeurd: 'border-green-200 bg-green-50 text-green-700',
    afgewezen: 'border-red-200 bg-red-50 text-red-700',
}

const RISICO_KLEUR: Record<Risico, string> = {
    laag: 'text-green-700',
    midden: 'text-amber-700',
    hoog: 'text-red-700',
}

function StatusBadge({ review }: { review: ReviewAdmin }) {
    const status = (review.moderatieStatus as ModeratieStatus) in STATUS_LABEL
        ? (review.moderatieStatus as ModeratieStatus)
        : 'niet_gecontroleerd'
    const risico = risicoVanScore(review.spamScore)
    return (
        <div className="flex flex-col items-start gap-1">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_KLEUR[status]}`}>
                {STATUS_LABEL[status]}
            </span>
            {risico && review.spamScore !== null && (
                <span className={`text-xs font-medium ${RISICO_KLEUR[risico]}`}>
                    Risico {risico} ({review.spamScore})
                </span>
            )}
        </div>
    )
}

function ReviewDetail({
    review,
    onSluiten,
    onKlaar,
}: {
    review: ReviewAdmin
    onSluiten: () => void
    onKlaar: () => void
}) {
    const queryClient = useQueryClient()
    const [opmerking, setOpmerking] = useState('')
    const [fout, setFout] = useState<string | null>(null)

    const { data: log = [] } = useQuery({
        queryKey: ['review-log', review.id],
        queryFn: () => haalModeratieLog({ data: { id: review.id } }),
    })

    const besluit = useMutation({
        mutationFn: (b: 'goedgekeurd' | 'afgewezen' | 'gemarkeerd') =>
            modereerReview({ data: { id: review.id, besluit: b, opmerking: opmerking || undefined } }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
            queryClient.invalidateQueries({ queryKey: ['review-log', review.id] })
            onKlaar()
        },
        onError: () => setFout('Opslaan is niet gelukt.'),
    })

    const heranalyse = useMutation({
        mutationFn: () => analyseerReviewFn({ data: { id: review.id } }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
            queryClient.invalidateQueries({ queryKey: ['review-log', review.id] })
            onKlaar()
        },
        onError: () => setFout('Analyseren is niet gelukt.'),
    })

    const bezig = besluit.isPending || heranalyse.isPending
    const adminBesluit = review.moderatieStatus === 'goedgekeurd' || review.moderatieStatus === 'afgewezen'

    return (
        <Modal title={review.title} onClose={onSluiten}>
            <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-soft">
                        {review.userName} over {review.companyName}
                    </span>
                    <StatusBadge review={review} />
                </div>

                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md bg-[#f8fafd] p-3 text-ink">
                    {review.body}
                </p>

                <div>
                    <p className="mb-1 font-mono text-xs uppercase tracking-wide text-ink-soft">
                        Waarom gemarkeerd
                    </p>
                    {review.spamRedenen && review.spamRedenen.length > 0 ? (
                        <ul className="list-disc space-y-0.5 pl-5 text-ink">
                            {review.spamRedenen.map((r) => (
                                <li key={r}>{r}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-ink-soft">
                            {review.spamScore === null ? 'Nog niet geanalyseerd.' : 'Geen verdachte signalen gevonden.'}
                        </p>
                    )}
                    {review.analyseBron === 'regels' && (
                        <p className="mt-1 text-xs text-ink-soft">
                            Alleen de vaste regels zijn gebruikt (AI was niet beschikbaar).
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="mod-opmerking" className="mb-1 block text-xs text-ink-soft">
                        Opmerking bij je besluit (optioneel)
                    </label>
                    <textarea
                        id="mod-opmerking"
                        value={opmerking}
                        onChange={(e) => setOpmerking(e.target.value)}
                        maxLength={500}
                        rows={2}
                        className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-stamp-dark"
                    />
                </div>

                {fout && <p className="text-sm text-red-600">{fout}</p>}

                <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={bezig} onClick={() => besluit.mutate('goedgekeurd')}
                        className="bg-green-700 hover:bg-green-700/90">
                        <Check className="h-4 w-4" /> Goedkeuren
                    </Button>
                    <Button size="sm" disabled={bezig} onClick={() => besluit.mutate('afgewezen')}
                        className="bg-red-700 hover:bg-red-700/90">
                        <X className="h-4 w-4" /> Afwijzen
                    </Button>
                    {adminBesluit && (
                        <Button size="sm" variant="outline" disabled={bezig} onClick={() => besluit.mutate('gemarkeerd')}>
                            Terugzetten ter controle
                        </Button>
                    )}
                    {!adminBesluit && (
                        <Button size="sm" variant="outline" disabled={bezig} onClick={() => heranalyse.mutate()}>
                            Opnieuw analyseren
                        </Button>
                    )}
                </div>
                <p className="text-xs text-ink-soft">
                    Afwijzen verbergt de review voor bezoekers maar verwijdert hem niet.
                </p>

                <div>
                    <p className="mb-1 font-mono text-xs uppercase tracking-wide text-ink-soft">Logboek</p>
                    {log.length === 0 ? (
                        <p className="text-ink-soft">Nog geen besluiten vastgelegd.</p>
                    ) : (
                        <ul className="max-h-36 space-y-1.5 overflow-y-auto">
                            {log.map((l) => (
                                <li key={l.id} className="rounded-md border border-line px-3 py-1.5 text-xs">
                                    <span className="font-medium text-ink">
                                        {l.adminNaam ?? 'Automatische analyse'}
                                    </span>{' '}
                                    <span className="text-ink-soft">
                                        {STATUS_LABEL[l.vorigeStatus as ModeratieStatus] ?? l.vorigeStatus} {'\u2192'}{' '}
                                        {STATUS_LABEL[l.nieuweStatus as ModeratieStatus] ?? l.nieuweStatus}
                                        {l.createdAt ? `, ${new Date(l.createdAt).toLocaleString('nl-NL')}` : ''}
                                    </span>
                                    {l.opmerking && <p className="mt-0.5 text-ink-soft">{l.opmerking}</p>}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </Modal>
    )
}

export function ReviewsSectie() {
    const queryClient = useQueryClient()
    const [zoekterm, setZoekterm] = useState('')
    const [gekozenMaatschappij, setGekozenMaatschappij] = useState('')
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('alle')
    const [geselecteerdId, setGeselecteerdId] = useState<number | null>(null)
    const [analyseMelding, setAnalyseMelding] = useState<string | null>(null)

    const { data: reviews = [], isLoading } = useQuery<ReviewAdmin[]>({
        queryKey: ['admin-reviews'],
        queryFn: () => haalAlleReviews(),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => verwijderReview({ data: id }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
        },
    })

    const analyseMutation = useMutation({
        mutationFn: () => analyseerOngecontroleerdFn(),
        onSuccess: (r) => {
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] })
            setAnalyseMelding(
                r.over > 0
                    ? `${r.verwerkt} reviews geanalyseerd, nog ${r.over} te gaan. Klik opnieuw om door te gaan.`
                    : `${r.verwerkt} reviews geanalyseerd.`,
            )
        },
        onError: () => setAnalyseMelding('Analyseren is niet gelukt.'),
    })

    const formatDatum = (datum: Date | null) => {
        if (!datum) return '—'
        return new Date(datum).toLocaleDateString('nl-NL', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        })
    }

    const gemiddeldeRating = reviews.length
        ? (reviews.reduce((som, r) => som + r.rating, 0) / reviews.length).toFixed(1)
        : '—'
    const aantalMaatschappijen = new Set(reviews.map((r) => r.companySlug)).size
    const aantalGemarkeerd = reviews.filter((r) => r.moderatieStatus === 'gemarkeerd').length
    const aantalOngecontroleerd = reviews.filter((r) => r.moderatieStatus === 'niet_gecontroleerd').length
    const geselecteerd = reviews.find((r) => r.id === geselecteerdId) ?? null

    // Unieke maatschappijen afgeleid uit de al opgehaalde reviews, gesorteerd
    // op naam — geen aparte databasecall nodig voor de filter-dropdown.
    const maatschappijOpties = Array.from(
        new Map(reviews.map((r) => [r.companySlug, r.companyName])).entries(),
    ).sort((a, b) => a[1].localeCompare(b[1]))

    const gefilterd = reviews.filter((r) => {
        if (gekozenMaatschappij && r.companySlug !== gekozenMaatschappij) return false
        if (statusFilter !== 'alle' && r.moderatieStatus !== statusFilter) return false

        const q = zoekterm.trim().toLowerCase()
        if (!q) return true
        return (
            r.companyName.toLowerCase().includes(q) ||
            r.userName.toLowerCase().includes(q) ||
            r.title.toLowerCase().includes(q)
        )
    })

    return (
        <div>
            <PageHeader
                title="Reviews"
                description="Alle reviews die gebruikers hebben geplaatst bij maatschappijen."
            />

            <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Totaal reviews" value={reviews.length} />
                <StatCard label="Gemiddelde rating" value={gemiddeldeRating} />
                <StatCard label="Maatschappijen met reviews" value={aantalMaatschappijen} />
                <StatCard label="Gemarkeerd voor controle" value={aantalGemarkeerd} />
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter op status">
                    {(['alle', 'gemarkeerd', 'afgewezen', 'goedgekeurd'] as StatusFilter[]).map((f) => (
                        <button
                            key={f}
                            type="button"
                            role="tab"
                            aria-selected={statusFilter === f}
                            onClick={() => setStatusFilter(f)}
                            className={`rounded-full border px-3.5 py-1 text-sm capitalize transition-colors ${statusFilter === f
                                    ? 'border-stamp-dark bg-stamp-dark text-white'
                                    : 'border-line bg-white text-ink hover:border-stamp-dark'
                                }`}
                        >
                            {f}
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-3">
                    {analyseMelding && <span className="text-xs text-ink-soft">{analyseMelding}</span>}
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={analyseMutation.isPending || aantalOngecontroleerd === 0}
                        onClick={() => {
                            setAnalyseMelding(null)
                            analyseMutation.mutate()
                        }}
                    >
                        <ShieldAlert className="h-4 w-4" />
                        {analyseMutation.isPending
                            ? 'Bezig met analyseren...'
                            : `Analyseer niet-gecontroleerde reviews (${aantalOngecontroleerd})`}
                    </Button>
                </div>
            </div>

            <Card className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line bg-[#f8fafd] px-4 py-3">
                    <SearchInput
                        value={zoekterm}
                        onChange={setZoekterm}
                        placeholder="Zoek op maatschappij, naam of titel..."
                    />
                    <div className="flex shrink-0 items-center gap-3">
                        <select
                            value={gekozenMaatschappij}
                            onChange={(e) => setGekozenMaatschappij(e.target.value)}
                            className="rounded-[6px] border border-line bg-white px-3 py-1.5 text-sm text-ink outline-none focus:border-stamp-dark"
                        >
                            <option value="">Alle maatschappijen</option>
                            {maatschappijOpties.map(([slug, naam]) => (
                                <option key={slug} value={slug}>
                                    {naam}
                                </option>
                            ))}
                        </select>
                        {(zoekterm || gekozenMaatschappij) && (
                            <span className="text-xs text-ink-soft">
                                {gefilterd.length} van {reviews.length}
                            </span>
                        )}
                    </div>
                </div>

                {isLoading ? (
                    <p className="p-8 text-center text-sm text-ink-soft">Data laden...</p>
                ) : reviews.length === 0 ? (
                    <EmptyState label="Nog geen reviews geplaatst." />
                ) : gefilterd.length === 0 ? (
                    <EmptyState label="Geen reviews gevonden voor deze zoekopdracht/filter." />
                ) : (
                    <table className="w-full border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-line font-mono text-xs font-semibold uppercase tracking-wider text-ink-soft">
                                <th className="p-4 text-left">Gebruiker</th>
                                <th className="p-4 text-left">Maatschappij</th>
                                <th className="p-4 text-left">Rating</th>
                                <th className="p-4 text-left">Review</th>
                                <th className="p-4 text-left">Status</th>
                                <th className="p-4 text-left">Datum</th>
                                <th className="p-4 text-right">Acties</th>
                            </tr>
                        </thead>
                        <tbody>
                            {gefilterd.map((review) => (
                                <tr
                                    key={review.id}
                                    className="border-b border-line last:border-0 hover:bg-[#f8fafd]"
                                >
                                    <td className="p-4">
                                        <div className="flex items-center gap-3">
                                            <div
                                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${avatarKleur(review.userName)}`}
                                            >
                                                {review.userName.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="font-medium text-ink">{review.userName}</span>
                                        </div>
                                    </td>
                                    <td className="p-4 text-ink-soft">{review.companyName}</td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-0.5">
                                            {Array.from({ length: 5 }).map((_, i) => (
                                                <Star
                                                    key={i}
                                                    className={`h-3.5 w-3.5 ${i < review.rating
                                                            ? 'fill-stamp-dark text-stamp-dark'
                                                            : 'text-line'
                                                        }`}
                                                />
                                            ))}
                                        </div>
                                    </td>
                                    <td className="max-w-xs p-4">
                                        <div className="font-medium text-ink">{review.title}</div>
                                        <div className="line-clamp-1 text-xs text-ink-soft" title={review.body}>
                                            {review.body}
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <StatusBadge review={review} />
                                        {review.moderatieStatus === 'gemarkeerd' && review.spamRedenen?.[0] && (
                                            <p className="mt-1 max-w-[14rem] text-xs text-amber-800">
                                                {review.spamRedenen[0]}
                                            </p>
                                        )}
                                    </td>
                                    <td className="whitespace-nowrap p-4 text-ink-soft">
                                        {formatDatum(review.createdAt)}
                                    </td>
                                    <td className="p-4">
                                        <div className="flex justify-end gap-2">
                                            <IconButton
                                                variant="default"
                                                title="Bekijken en beoordelen"
                                                onClick={() => setGeselecteerdId(review.id)}
                                            >
                                                <Eye className="h-3.5 w-3.5" />
                                            </IconButton>
                                            <IconButton
                                                variant="danger"
                                                title="Verwijderen"
                                                onClick={() => {
                                                    if (confirm('Weet je zeker dat je deze review wilt verwijderen?')) {
                                                        deleteMutation.mutate(review.id)
                                                    }
                                                }}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </IconButton>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            {geselecteerd && (
                <ReviewDetail
                    review={geselecteerd}
                    onSluiten={() => setGeselecteerdId(null)}
                    onKlaar={() => undefined}
                />
            )}
        </div>
    )
}
