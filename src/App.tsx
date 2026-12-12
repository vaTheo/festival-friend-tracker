import { PencilIcon, Undo2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { isoToDisplay } from '@/domain/dates'
import { festivalSchema } from '@/domain/schema'
import type { Festival, IsoDate } from '@/domain/types'
import { RollingCalendar, type CalendarPosition, type RollingCalendarHandle } from '@/features/calendar/RollingCalendar'
import { FestivalCard } from '@/features/festival/FestivalCard'
import { FestivalForm, festivalToForm } from '@/features/festival/FestivalForm'
import { FestivalPanel } from '@/features/festival/FestivalPanel'
import { IdentityPicker } from '@/features/people/IdentityPicker'
import { PeopleScreen } from '@/features/people/PeopleScreen'
import { Mandala } from '@/features/shell/Mandala'
import { PageLoader, usePageLoader } from '@/features/shell/PageLoader'
import { CodeScreen } from '@/features/sync/CodeScreen'
import { SyncStatus } from '@/features/sync/SyncStatus'
import { useSync } from '@/features/sync/useSync'
import { getAppStore, useAppData, type AppStore } from '@/storage/store'
import type { SyncView } from '@/sync/engine'
import type { SyncConfig } from '@/sync/types'

/** What the festival panel shows: the add form (maybe with dates), a festival card, or its edit form. */
type Panel =
  | { mode: 'add'; startDate?: IsoDate; endDate?: IsoDate }
  | { mode: 'view' | 'edit'; festivalId: string }

/** One toast for date moves: a new move replaces it, so only the last one can be undone (research.md R4). */
const MOVE_TOAST = 'festival-move'
/** Errors get their own toast so they never replace a still-valid undo. */
const MOVE_ERROR_TOAST = 'festival-move-error'
const dayMonth = (iso: IsoDate) => isoToDisplay(iso).slice(0, 5)
// The sunrise lasts under 1 s; past this bound a bar that never mounted (week off-screen) or never
// reported its rays' end must not rise later when scrolled to.
const FRESH_MAX_MS = 1500

/** Runs `run` on the first frame without any open dialog (a closing sheet stays until its slide ends). */
function whenDialogsGone(run: () => void): () => void {
  let frame = 0
  const check = () => {
    if (document.querySelector('[role=dialog]')) frame = requestAnimationFrame(check)
    else run()
  }
  check()
  return () => cancelAnimationFrame(frame)
}

interface AppProps {
  /** Injected in tests; the app uses the default localStorage store. */
  store?: AppStore
  /** Set by a configured build (004): the store must then be created with `{ sync: true }`. */
  syncConfig?: SyncConfig | null
}

/** FR-001: without a device token only the code screen renders, never the calendar or its data. */
export default function App({ store = getAppStore(), syncConfig = null }: AppProps) {
  const sync = useSync(store, syncConfig)
  if (sync.needsCode) {
    return <CodeScreen onSubmit={sync.submit} pending={sync.pending} error={sync.error} notice={sync.notice} />
  }
  return <CalendarApp store={store} syncView={sync.view} />
}

/** `syncView` is null in a local-only build: no indicator at all (FR-007). */
function CalendarApp({ store, syncView }: { store: AppStore; syncView: SyncView | null }) {
  const {
    data,
    me,
    readOnly,
    error,
    dismissError,
    getData,
    storageFailed,
    addFestival,
    updateFestival,
    deleteFestival,
    moveFestivalDates,
    setMe,
    toggleAttendance,
    markComing,
    setAttendees,
    addPerson,
    updatePerson,
    deletePerson,
    setOutfit,
  } = useAppData(store)
  const person = data.people.find((p) => p.id === me)
  const calendar = useRef<RollingCalendarHandle>(null)
  const [loader, loaderGone] = usePageLoader()

  const [panel, setPanel] = useState<Panel | null>(null)
  // 003 R14 sunrise: the festival just added, until its last ray has faded. It waits for the add
  // panel to be gone, or it would rise unseen behind the closing sheet.
  const [freshFestivalId, setFreshFestivalId] = useState<string | null>(null)
  const [addedFestivalId, setAddedFestivalId] = useState<string | null>(null)
  useEffect(() => {
    if (!addedFestivalId || panel) return
    return whenDialogsGone(() => {
      setFreshFestivalId(addedFestivalId)
      setAddedFestivalId(null)
    })
  }, [addedFestivalId, panel])
  useEffect(() => {
    if (!freshFestivalId) return
    // The bar lives inside FullCalendar's tree: listen on the document. `sun-ray` ends last;
    // under reduced motion the animations last 0.01 ms, so this still fires.
    const ended = (event: AnimationEvent) => {
      if (event.animationName === 'sun-ray') setFreshFestivalId(null)
    }
    document.addEventListener('animationend', ended)
    const bound = window.setTimeout(() => setFreshFestivalId(null), FRESH_MAX_MS)
    return () => {
      document.removeEventListener('animationend', ended)
      window.clearTimeout(bound)
    }
  }, [freshFestivalId])
  const [peopleOpen, setPeopleOpen] = useState(false)
  // Story 3: the calendar is back at the same place when a panel closes.
  const savedScroll = useRef<CalendarPosition | null>(null)
  // T049: keyboard users land back on the bar or button that opened the panel.
  const returnFocus = useRef<HTMLElement | null>(null)
  const peopleButton = useRef<HTMLButtonElement>(null)
  /** `fallback` gets focus back when the opener sits in a panel or popover that will be gone. */
  const saveScroll = (fallback: HTMLElement | null = null) => {
    savedScroll.current = calendar.current?.getPosition() ?? null
    const active = document.activeElement
    returnFocus.current = active instanceof HTMLElement && !active.closest('[role=dialog]') ? active : fallback
    // A pending phone range start would otherwise finish on the next tap.
    calendar.current?.cancelRangeSelection()
  }
  const restoreScroll = () => {
    // A week row, not pixels: rows may have changed height meanwhile (banner, resize).
    const saved = savedScroll.current
    calendar.current?.setPosition(saved)
    // Focus returning to the page can move the scroller; restore after it too.
    requestAnimationFrame(() => calendar.current?.setPosition(saved))
  }
  const openPanel = (next: Panel) => {
    saveScroll()
    setPanel(next)
  }
  const closePanel = () => {
    setPanel(null)
    restoreScroll()
  }
  const openPeople = () => {
    saveScroll(peopleButton.current)
    setPeopleOpen(true)
  }
  /** "Gérer les personnes" from the festival panel: the People screen replaces it. */
  const managePeople = () => {
    closePanel()
    openPeople()
  }
  const closePeople = () => {
    setPeopleOpen(false)
    restoreScroll()
  }

  /** A bar dragged or stretched on the calendar (002 Story 3); false puts the bar back. */
  const moveDates = (id: string, startDate: IsoDate, endDate: IsoDate) => {
    const before = data.festivals.find((f) => f.id === id)
    if (!before) return false
    if (!festivalSchema.safeParse({ ...before, startDate, endDate }).success) {
      toast.error('Dates impossibles', { id: MOVE_ERROR_TOAST })
      return false
    }
    if (!moveFestivalDates(id, startDate, endDate)) {
      // A storage failure shows the banner; anything else (e.g. fresher data from another
      // tab breaks the time rule) must not revert silently.
      if (!storageFailed()) toast.error('Dates impossibles', { id: MOVE_ERROR_TOAST })
      return false
    }
    toast(`« ${before.name} » déplacé du ${dayMonth(startDate)} au ${dayMonth(endDate)}`, {
      id: MOVE_TOAST,
      duration: 6000,
      action: {
        // Icon is aria-hidden so the button's accessible name stays exactly « Annuler ».
        label: (
          <>
            <Undo2Icon aria-hidden className="size-3.5 animate-spin-once" />
            Annuler
          </>
        ),
        onClick: () => undoMove(id, startDate, endDate, before),
      },
    })
    return true
  }

  /** Puts `previous` dates back, unless the festival changed since (another tab) or is gone. */
  const undoMove = (id: string, movedStart: IsoDate, movedEnd: IsoDate, previous: Festival) => {
    const now = getData().festivals.find((f) => f.id === id)
    const back = now && { ...now, startDate: previous.startDate, endDate: previous.endDate }
    if (!back || now.startDate !== movedStart || now.endDate !== movedEnd || !festivalSchema.safeParse(back).success) {
      toast.error("Impossible d'annuler", { id: MOVE_ERROR_TOAST })
      return
    }
    // A storage failure shows the error banner.
    moveFestivalDates(id, previous.startDate, previous.endDate)
  }

  const current = panel && panel.mode !== 'add' ? data.festivals.find((f) => f.id === panel.festivalId) : undefined
  // While the panel slides out, keep showing what it showed (also after a delete).
  const [shown, setShown] = useState<{ panel: Panel; festival?: Festival } | null>(null)
  if (panel && (shown?.panel !== panel || shown.festival !== current)) setShown({ panel, festival: current })
  const open = panel?.mode === 'add' || !!current
  // The festival was deleted in another tab: close its panel as if the user had.
  const gone = !!panel && panel.mode !== 'add' && !current
  useEffect(() => {
    if (gone) closePanel()
  })
  const shownPanel = panel ?? shown?.panel
  const viewed = panel ? current : shown?.festival
  const attendees = viewed
    ? data.people.filter((p) =>
        data.attendance.some((a) => a.festivalId === viewed.id && a.personId === p.id),
      )
    : []
  const title =
    shownPanel?.mode === 'edit' ? 'Modifier le festival' : viewed && shownPanel?.mode === 'view' ? viewed.name : 'Ajouter un festival'

  return (
    <>
      {/* Story 1 (002): exactly the window height; the calendar takes what the header leaves.
          Busy while the page loader covers it (T082); the loader sits outside so it is still read. */}
      <div aria-busy={loader === 'shown' || undefined} className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        {error && (
          <div
            role="alert"
            // Warm, not alarm red: ink on blush stays AA (003 R19).
            className="flex shrink-0 items-center justify-between gap-3 border-b border-terracotta-deep/30 bg-blush/60 px-4 py-2 text-sm font-medium text-foreground"
          >
            <p>{error}</p>
            {/* Read-only: the reason stays on screen, since nothing will be saved (FR-013). */}
            {!readOnly && (
              <Button variant="ghost" size="sm" onClick={dismissError}>
                Fermer
              </Button>
            )}
          </div>
        )}

        {/* Dusk header (003 R19); `isolate` keeps the mandala layer behind the content and inside the header. */}
        <header className="relative isolate flex min-h-16 shrink-0 flex-wrap items-center gap-2 overflow-hidden bg-dusk px-4 pt-3 pb-[calc(0.75rem+6px)] text-background max-[700px]:px-3">
          {/* Absolute and clipped: never widens the page; Mandala hides itself below 700 px. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <Mandala />
          </div>
          {/* Smaller on phones so the title, the identity button and the outfit invitation share one row (007). */}
          <h1 className="mr-auto font-display text-[25px] leading-tight whitespace-nowrap text-background [text-shadow:0_2px_0_var(--magenta),0_0_18px_color-mix(in_srgb,var(--tangerine)_33%,transparent)] max-[700px]:text-base max-[639px]:text-[15px] max-[374px]:text-sm">
            Festivals entre amis
          </h1>
          <IdentityPicker
            people={data.people}
            me={person}
            onChoose={setMe}
            onManagePeople={openPeople}
            onSaveOutfit={setOutfit}
          />
          {/* Next to who I am; on a phone the offline sentence takes its own line under the buttons. */}
          {syncView && <SyncStatus {...syncView} className={syncView.status === 'offline' ? 'max-sm:order-last max-sm:w-full' : undefined} />}
          {/* On a phone the three actions share one row under the title. */}
          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
            <Button variant="outline" className="text-foreground max-sm:px-2 max-sm:text-[13px]" onClick={() => calendar.current?.scrollToToday()}>
              Aujourd'hui
            </Button>
            <Button
              className="h-[38px] rounded-full bg-[linear-gradient(100deg,var(--sun),var(--tangerine)_60%,var(--coral))] px-4 font-extrabold text-primary-foreground shadow-glow max-sm:h-8 max-sm:px-3 max-sm:text-[13px]"
              onClick={() => openPanel({ mode: 'add' })}
            >
              Ajouter un festival
            </Button>
            <Button ref={peopleButton} variant="outline" className="text-foreground max-sm:px-2 max-sm:text-[13px]" onClick={openPeople}>
              Personnes
            </Button>
          </div>
          {/* The sunset band is its own strip, so the header's computed background stays dusk. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-(image:--sunset-gradient)" />
        </header>

        <main className="flex min-h-0 flex-1 flex-col px-4">
          <RollingCalendar
            ref={calendar}
            festivals={data.festivals}
            people={data.people}
            attendance={data.attendance}
            freshFestivalId={freshFestivalId}
            onSelectRange={(startDate, endDate) => openPanel({ mode: 'add', startDate, endDate })}
            onFestivalClick={(festivalId) => openPanel({ mode: 'view', festivalId })}
            onMoveFestival={moveDates}
          />
        </main>

        <FestivalPanel
          open={open}
          onOpenChange={(open) => !open && closePanel()}
          title={title}
          action={
            viewed &&
            shownPanel?.mode === 'view' && (
              <Button variant="outline" size="sm" onClick={() => setPanel({ mode: 'edit', festivalId: viewed.id })}>
                <PencilIcon />
                Modifier
              </Button>
            )
          }
          returnFocus={returnFocus}
        >
          {shownPanel?.mode === 'add' && (
            <FestivalForm
              defaultValues={{ startDate: shownPanel.startDate ?? '', endDate: shownPanel.endDate ?? '' }}
              people={data.people}
              defaultAttendees={person ? [person.id] : []}
              onSubmit={(values, attendeeIds) => {
                const id = addFestival(values, attendeeIds)
                if (!id) return
                setAddedFestivalId(id)
                closePanel()
              }}
              onCancel={closePanel}
              onManagePeople={managePeople}
            />
          )}
          {viewed && shownPanel?.mode === 'edit' && (
            <FestivalForm
              key={viewed.id}
              defaultValues={festivalToForm(viewed)}
              people={data.people}
              defaultAttendees={attendees.map((p) => p.id)}
              onSubmit={(values, attendeeIds) => {
                if (updateFestival(viewed.id, values, attendeeIds)) setPanel({ mode: 'view', festivalId: viewed.id })
              }}
              onCancel={() => setPanel({ mode: 'view', festivalId: viewed.id })}
              onManagePeople={managePeople}
            />
          )}
          {viewed && shownPanel?.mode === 'view' && (
            <FestivalCard
              key={viewed.id}
              festival={viewed}
              attendees={attendees}
              people={data.people}
              me={person}
              onSaveAttendees={(personIds) => setAttendees(viewed.id, personIds)}
              onToggleAttendance={() => toggleAttendance(viewed.id)}
              onChooseIdentity={(personId) => {
                // They pressed "Je viens": mark them unless they already are.
                if (setMe(personId)) markComing(viewed.id, personId)
              }}
              onManagePeople={managePeople}
              onDelete={() => {
                if (deleteFestival(viewed.id)) closePanel()
              }}
            />
          )}
        </FestivalPanel>

        <FestivalPanel open={peopleOpen} onOpenChange={(open) => (open ? openPeople() : closePeople())} title="Personnes" returnFocus={returnFocus}>
          <PeopleScreen
            people={data.people}
            attendance={data.attendance}
            me={person}
            onAdd={(values) => addPerson(values) !== null}
            onUpdate={updatePerson}
            onDelete={deletePerson}
            onSaveOutfit={setOutfit}
          />
        </FestivalPanel>
      </div>
      {loader !== 'gone' && <PageLoader leaving={loader === 'leaving'} onGone={loaderGone} />}
    </>
  )
}
