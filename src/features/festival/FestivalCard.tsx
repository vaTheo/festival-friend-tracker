import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateRange } from '@/domain/dates'
import type { Festival, Person } from '@/domain/types'
import { AttendeePicker } from '@/features/festival/AttendeePicker'
import { PersonChoices } from '@/features/people/IdentityPicker'
import { PersonDot } from '@/features/people/PersonDot'

interface FestivalCardProps {
  festival: Festival
  /** People coming, in display order. */
  attendees: Person[]
  /** Everyone, to ask "who are you?" when no identity is chosen. */
  people: Person[]
  /** The chosen identity, if any. */
  me?: Person
  /** "Enregistrer" in the "Qui vient" picker: exactly these people are coming. */
  onSaveAttendees(personIds: string[]): void
  /** "Je viens" / "Je ne viens plus" for the identity. */
  onToggleAttendance(): void
  /** No identity yet: the user picked who they are after pressing "Je viens". */
  onChooseIdentity(personId: string): void
  /** Opens the People screen (when the list is empty). */
  onManagePeople(): void
  /** "Modifier": the panel switches to the pre-filled form. */
  onEdit(): void
  /** Called after the user confirmed "Supprimer ce festival ?". */
  onDelete(): void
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
export function FestivalCard({
  festival,
  attendees,
  people,
  me,
  onSaveAttendees,
  onToggleAttendance,
  onChooseIdentity,
  onManagePeople,
  onEdit,
  onDelete,
}: FestivalCardProps) {
  // Story 4: "Je viens" without an identity asks who you are first.
  const [askingIdentity, setAskingIdentity] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // Story 2 (002): ticks being edited in the "Choisir" picker; null when it is closed.
  const [picking, setPicking] = useState<string[] | null>(null)
  const coming = !!me && attendees.some((p) => p.id === me.id)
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
        <div className="flex items-center justify-between gap-2">
          <h3 id="qui-vient" className="font-semibold">
            Qui vient
          </h3>
          {picking === null && (
            <Button variant="outline" size="sm" onClick={() => setPicking(attendees.map((p) => p.id))}>
              Choisir
            </Button>
          )}
        </div>
        {picking !== null ? (
          <>
            <AttendeePicker people={people} selected={picking} onChange={setPicking} onManagePeople={onManagePeople} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPicking(null)}>
                Annuler
              </Button>
              {people.length > 0 && (
                <Button
                  onClick={() => {
                    onSaveAttendees(picking)
                    setPicking(null)
                  }}
                >
                  Enregistrer
                </Button>
              )}
            </div>
          </>
        ) : attendees.length === 0 ? (
          <p className="text-muted-foreground">Personne pour l’instant</p>
        ) : (
          <ul className="grid gap-1">
            {attendees.map((person) => (
              <li key={person.id} className="flex items-center gap-2">
                <PersonDot color={person.color} />
                {person.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      {picking !== null ? null : askingIdentity && !me ? (
        <section aria-labelledby="qui-es-tu" className="grid gap-2 rounded-md border p-3">
          <h3 id="qui-es-tu" className="font-semibold">
            Qui es-tu ?
          </h3>
          <p className="text-muted-foreground">Choisis ton nom pour dire que tu viens.</p>
          <PersonChoices
            people={people}
            onChoose={(id) => {
              setAskingIdentity(false)
              onChooseIdentity(id)
            }}
          />
          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="link" className="px-0" onClick={onManagePeople}>
              Gérer les personnes
            </Button>
            <Button variant="outline" onClick={() => setAskingIdentity(false)}>
              Annuler
            </Button>
          </div>
        </section>
      ) : (
        <Button
          variant={coming ? 'outline' : 'default'}
          className="justify-self-start"
          onClick={() => (me ? onToggleAttendance() : setAskingIdentity(true))}
        >
          {coming ? 'Je ne viens plus' : 'Je viens'}
        </Button>
      )}

      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button variant="outline" onClick={onEdit}>
          Modifier
        </Button>
        <Button variant="outline" className="text-destructive" onClick={() => setConfirmingDelete(true)}>
          Supprimer
        </Button>
      </div>

      <Dialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <DialogContent role="alertdialog" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Supprimer ce festival ?</DialogTitle>
            <DialogDescription>
              {festival.name} et la liste de qui vient disparaîtront du calendrier.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmingDelete(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmingDelete(false)
                onDelete()
              }}
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
