import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { IsoDate } from '@/domain/types'
import { RollingCalendar, type RollingCalendarHandle } from '@/features/calendar/RollingCalendar'
import { FestivalCard } from '@/features/festival/FestivalCard'
import { FestivalForm, festivalToForm } from '@/features/festival/FestivalForm'
import { FestivalPanel } from '@/features/festival/FestivalPanel'
import { IdentityPicker } from '@/features/people/IdentityPicker'
import { PeopleScreen } from '@/features/people/PeopleScreen'
import { useAppData, type AppStore } from '@/storage/store'

/** What the festival panel shows: the add form (maybe with dates), a festival card, or its edit form. */
type Panel =
  | { mode: 'add'; startDate?: IsoDate; endDate?: IsoDate }
  | { mode: 'view' | 'edit'; festivalId: string }

interface AppProps {
  /** Injected in tests; the app uses the default localStorage store. */
  store?: AppStore
}

export default function App({ store }: AppProps) {
  const {
    data,
    me,
    error,
    dismissError,
    addFestival,
    updateFestival,
    deleteFestival,
    setMe,
    toggleAttendance,
    addPerson,
    updatePerson,
    deletePerson,
  } = useAppData(store)
  const person = data.people.find((p) => p.id === me)
  const calendar = useRef<RollingCalendarHandle>(null)

  const [panel, setPanel] = useState<Panel | null>(null)
  const [peopleOpen, setPeopleOpen] = useState(false)
  // Story 3: the calendar is back at the same place when the panel closes.
  const savedScroll = useRef(0)
  const openPanel = (next: Panel) => {
    savedScroll.current = calendar.current?.getScrollTop() ?? 0
    setPanel(next)
  }
  const closePanel = () => {
    setPanel(null)
    const top = savedScroll.current
    calendar.current?.setScrollTop(top)
    // Focus returning to the page can move the scroller; restore after it too.
    requestAnimationFrame(() => calendar.current?.setScrollTop(top))
  }

  const viewed = panel && panel.mode !== 'add' ? data.festivals.find((f) => f.id === panel.festivalId) : undefined
  const attendees = viewed
    ? data.people.filter((p) =>
        data.attendance.some((a) => a.festivalId === viewed.id && a.personId === p.id),
      )
    : []

  return (
    <div className="min-h-svh bg-background text-foreground">
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive"
        >
          <p>{error}</p>
          <Button variant="ghost" size="sm" onClick={dismissError}>
            Fermer
          </Button>
        </div>
      )}

      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <h1 className="mr-auto text-lg font-semibold">Festivals entre amis</h1>
        <IdentityPicker
          people={data.people}
          me={person}
          onChoose={setMe}
          onManagePeople={() => setPeopleOpen(true)}
        />
        <Button variant="outline" onClick={() => calendar.current?.scrollToToday()}>
          Aujourd'hui
        </Button>
        <Button onClick={() => openPanel({ mode: 'add' })}>Ajouter un festival</Button>
        <Button variant="outline" onClick={() => setPeopleOpen(true)}>
          Personnes
        </Button>
      </header>

      <main className="px-4 pb-4">
        <RollingCalendar
          ref={calendar}
          festivals={data.festivals}
          people={data.people}
          attendance={data.attendance}
          onSelectRange={(startDate, endDate) => openPanel({ mode: 'add', startDate, endDate })}
          onFestivalClick={(festivalId) => openPanel({ mode: 'view', festivalId })}
        />
      </main>

      <FestivalPanel
        open={panel?.mode === 'add' || !!viewed}
        onOpenChange={(open) => !open && closePanel()}
        title={viewed ? viewed.name : 'Ajouter un festival'}
      >
        {panel?.mode === 'add' && (
          <FestivalForm
            defaultValues={{ startDate: panel.startDate ?? '', endDate: panel.endDate ?? '' }}
            onSubmit={(values) => {
              if (addFestival(values)) closePanel()
            }}
            onCancel={closePanel}
          />
        )}
        {viewed && panel?.mode === 'edit' && (
          <FestivalForm
            key={viewed.id}
            defaultValues={festivalToForm(viewed)}
            onSubmit={(values) => {
              if (updateFestival(viewed.id, values)) setPanel({ mode: 'view', festivalId: viewed.id })
            }}
            onCancel={() => setPanel({ mode: 'view', festivalId: viewed.id })}
          />
        )}
        {viewed && panel?.mode === 'view' && (
          <FestivalCard
            key={viewed.id}
            festival={viewed}
            attendees={attendees}
            people={data.people}
            me={person}
            onToggleAttendance={() => toggleAttendance(viewed.id)}
            onChooseIdentity={(personId) => {
              setMe(personId)
              // They pressed "Je viens": mark them unless they already are.
              if (!data.attendance.some((a) => a.festivalId === viewed.id && a.personId === personId)) {
                toggleAttendance(viewed.id)
              }
            }}
            onManagePeople={() => {
              closePanel()
              setPeopleOpen(true)
            }}
            onEdit={() => setPanel({ mode: 'edit', festivalId: viewed.id })}
            onDelete={() => {
              if (deleteFestival(viewed.id)) closePanel()
            }}
          />
        )}
      </FestivalPanel>

      <FestivalPanel open={peopleOpen} onOpenChange={setPeopleOpen} title="Personnes">
        <PeopleScreen
          people={data.people}
          attendance={data.attendance}
          onAdd={(values) => addPerson(values) !== null}
          onUpdate={updatePerson}
          onDelete={deletePerson}
        />
      </FestivalPanel>
    </div>
  )
}
