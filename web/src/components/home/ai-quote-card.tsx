import { Link } from '@tanstack/react-router'
import { ArrowRight, ExternalLink, MessageSquare, Star } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CompanyLogo } from '@/components/companies/company-logo'
import { AanvraagKnop } from '@/components/aanvraag/aanvraag-knop'
import { getCompanyBySlug } from '@/lib/data/companies'
import type { InsuranceType } from '@/lib/types/insurance'
import type { AiQuote } from '@/lib/validators/ai-search.schema'

/**
 * Compacte resultaatkaart voor de AI-zoekwidget. De QuoteCard van de
 * vergelijkpagina is voor een brede pagina gemaakt en past niet in deze
 * smallere widget, daarom een eigen verticale opbouw die vanzelf meebuigt.
 */
export function AiQuoteCard({ quote, category }: { quote: AiQuote; category: InsuranceType }) {
  const website = getCompanyBySlug(quote.companySlug)?.website
  const logoUrl = getCompanyBySlug(quote.companySlug)?.logoUrl

  return (
    <Card className="border-line bg-paper-raised p-4 sm:p-5">
      <div className="flex items-start gap-3 sm:gap-4">
        <CompanyLogo name={quote.insurer} logoInitial={quote.logoInitial} logoUrl={logoUrl} size="md" />

        <div className="min-w-0 flex-1">
          <h4 className="font-slab text-base font-bold leading-snug text-ink sm:text-lg">
            <Link
              to="/maatschappijen/$slug"
              params={{ slug: quote.companySlug }}
              search={{ tab: 'premiums' }}
              className="transition-colors hover:text-trust"
            >
              {quote.insurer}
            </Link>
          </h4>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft sm:text-sm">
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-stamp-dark text-stamp-dark" />
              {quote.rating.toFixed(1)}
            </span>
            <span aria-hidden="true">•</span>
            <span>
              Eigen risico {quote.currency} {quote.deductible}
            </span>
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="whitespace-nowrap font-mono text-lg font-bold tabular-nums text-ink sm:text-2xl">
            {quote.currency} {quote.monthlyPremium}
          </p>
          <p className="text-xs text-ink-soft">per maand</p>
        </div>
      </div>

      {quote.coverage.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {quote.coverage.map((c) => (
            <Badge key={c} variant="outline" className="border-line text-ink-soft">
              {c}
            </Badge>
          ))}
        </div>
      )}

      {quote.missingNeeds.length > 0 && (
        <p className="mt-2 text-xs text-ink-soft">
          Niet terug te vinden in de dekking: {quote.missingNeeds.join(', ')}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <AanvraagKnop
          pakket={{
            premiumId: quote.premiumId,
            insurer: quote.insurer,
            monthlyPremium: quote.monthlyPremium,
            currency: quote.currency,
            deductible: quote.deductible,
            coverage: quote.coverage,
          }}
          insuranceType={category}
        />
        <Button asChild variant="outline" size="sm">
          <Link
            to="/maatschappijen/$slug"
            params={{ slug: quote.companySlug }}
            search={{ tab: 'premiums', type: category }}
          >
            Bekijk opties <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/maatschappijen/$slug" params={{ slug: quote.companySlug }} search={{ tab: 'reviews' }}>
            <MessageSquare className="h-4 w-4" /> Reviews
          </Link>
        </Button>
        {website && (
          <Button asChild variant="outline" size="sm">
            <a href={website} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" /> Website
            </a>
          </Button>
        )}
      </div>
    </Card>
  )
}
