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
import { dotColour } from '@/domain/outfit'
import { effectiveScene, SCENE_NAMES } from '@/domain/scene-pick'
import type { Festival, Person } from '@/domain/types'
import { AmbianceSwitch } from '@/features/festival/AmbianceSwitch'
import { AttendeePicker } from '@/features/festival/AttendeePicker'
import { CardStage } from '@/features/festival/CardStage'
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
  /** Called after the user confirmed "Supprimer ce festival ?". */
  onDelete(): void
}

const yesNo = (value: boolean) => (value ? 'Oui' : 'Non')

// Warm white section on the sand panel (003 FR-009); shared by the card blocks.
const SECTION = 'rounded-2xl bg-card p-4 shadow-xs ring-1 ring-border'

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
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
      className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-magenta"
    >
      {children}
    </a>
  )
}

/**
 * Read mode of the festival panel (contracts/ui.md). The name and "Modifier"
 * are the panel header (002 FR-009b); empty optional fields are left out.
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
      {/* The dates sit on the stage's dusk sky, outside its aria-hidden box so they stay readable;
          top-left keeps them off the characters standing at the bottom. */}
      <div className="relative">
        <CardStage festival={festival} attendees={attendees} />
        <p className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] rounded-xl bg-dusk/85 px-3 py-1.5 text-base font-semibold text-background">
          {formatDateRange(festival)}
        </p>
      </div>

      <AmbianceSwitch festival={festival} />

      <dl className={`${SECTION} divide-y divide-border py-1`}>
        <Row label="Camping">{yesNo(festival.camping)}</Row>
        {festival.musicStyle && <Row label="Style">{festival.musicStyle}</Row>}
        {/* Screen readers stumble on the median point: they get the spelled-out pair instead. */}
        <Row
          label={
            <>
              <span aria-hidden="true">Bénévoles recherché·es</span>
              <span className="sr-only">Bénévoles recherchés ou recherchées</span>
            </>
          }
        >
          {yesNo(festival.volunteering)}
        </Row>
      </dl>

      <p className="px-1 text-muted-foreground">Scène : {SCENE_NAMES[effectiveScene(festival)]}</p>

      {links.length > 0 && (
        <div className="flex flex-wrap gap-4 px-1">
          {links.map((link) => (
            <ExternalLink key={link.label} href={link.href}>
              {link.label}
            </ExternalLink>
          ))}
        </div>
      )}

      {festival.notes && (
        <p data-testid="festival-notes" className={`${SECTION} whitespace-pre-wrap break-words`}>
          {festival.notes}
        </p>
      )}

      <section aria-labelledby="qui-vient" className={`${SECTION} grid gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h3 id="qui-vient" className="font-display text-lg leading-tight font-normal">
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
          <ul className="flex flex-wrap gap-2">
            {attendees.map((person) => (
              <li
                key={person.id}
                className="flex min-w-0 items-center gap-1.5 rounded-full bg-background py-1 pr-3 pl-1.5 font-medium break-words ring-1 ring-border"
              >
                <PersonDot color={dotColour(person)} />
                {person.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      {picking !== null ? null : askingIdentity && !me ? (
        <section aria-labelledby="qui-es-tu" className="grid gap-2 rounded-2xl bg-card p-4 shadow-glow">
          <h3 id="qui-es-tu" className="font-display text-lg leading-tight font-normal">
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

      <div className="border-t border-border pt-4">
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
