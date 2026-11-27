import type { ReactNode } from 'react'
import { formatDateRange } from '@/domain/dates'
import type { Festival, Person } from '@/domain/types'

interface FestivalCardProps {
  festival: Festival
  /** People coming, in display order. */
  attendees: Person[]
}

const yesNo = (value: boolean) => (value ? 'Oui' : 'Non')

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium break-words">{children}</dd>
    </div>
  )
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-4"
    >
      {children}
    </a>
  )
}

/**
 * Read mode of the festival panel (contracts/ui.md). The name is the panel
 * title; empty optional fields are left out.
 */
export function FestivalCard({ festival, attendees }: FestivalCardProps) {
  const links = [
    festival.eventUrl && { href: festival.eventUrl, label: 'Site du festival' },
    festival.ticketUrl && { href: festival.ticketUrl, label: 'Billetterie' },
  ].filter((link) => !!link)

  return (
    <div className="grid gap-4 text-sm">
      <p className="text-base">{formatDateRange(festival)}</p>

      <dl className="divide-y border-y">
        <Row label="Camping">{yesNo(festival.camping)}</Row>
        {festival.musicStyle && <Row label="Style">{festival.musicStyle}</Row>}
        <Row label="Bénévoles recherchés">{yesNo(festival.volunteering)}</Row>
      </dl>

      {links.length > 0 && (
        <div className="flex flex-wrap gap-4">
          {links.map((link) => (
            <ExternalLink key={link.label} href={link.href}>
              {link.label}
            </ExternalLink>
          ))}
        </div>
      )}

      {festival.notes && (
        <p data-testid="festival-notes" className="whitespace-pre-wrap break-words">
          {festival.notes}
        </p>
      )}

      <section aria-labelledby="qui-vient" className="grid gap-2">
        <h3 id="qui-vient" className="font-semibold">
          Qui vient
        </h3>
        {attendees.length === 0 ? (
          <p className="text-muted-foreground">Personne pour l’instant</p>
        ) : (
          <ul className="grid gap-1">
            {attendees.map((person) => (
              <li key={person.id} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: person.color }}
                />
                {person.name}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
