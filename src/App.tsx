import { Button } from '@/components/ui/button'
import { useAppData, type AppStore } from '@/storage/store'

interface AppProps {
  /** Injected in tests; the app uses the default localStorage store. */
  store?: AppStore
}

export default function App({ store }: AppProps) {
  const { data, me, error, dismissError } = useAppData(store)
  const person = data.people.find((p) => p.id === me)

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
        {/* Slots: wired to the identity picker, calendar and panels in later stories. */}
        <Button variant="outline">
          {person ? (
            <>
              <span
                aria-hidden="true"
                className="size-3 rounded-full"
                style={{ backgroundColor: person.color }}
              />
              Je suis : {person.name}
            </>
          ) : (
            'Qui es-tu ?'
          )}
        </Button>
        <Button variant="outline">Aujourd'hui</Button>
        <Button>Ajouter un festival</Button>
        <Button variant="outline">Personnes</Button>
      </header>

      <main className="p-4">{/* Calendar slot (Story 1). */}</main>
    </div>
  )
}
