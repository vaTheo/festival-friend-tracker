// The only screen of a configured build before the group code (004 FR-001–FR-004, contracts/ui.md
// "Code screen"): the calendar is not rendered at all, so no shared data is in the page.
import { CircleAlertIcon, EyeIcon, EyeOffIcon, KeyRoundIcon } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MandalaWeb } from '@/features/shell/Mandala'
import { storageMessages } from '@/storage/store'
import type { CodeResult } from '@/sync/join'

export type CodeError = Exclude<CodeResult, { ok: true }>

function errorText(error: CodeError): string {
  switch (error.error) {
    case 'empty':
      return 'Le code est obligatoire'
    case 'wrong':
      return 'Code incorrect'
    case 'offline':
      return 'Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient.'
    case 'locked':
      return `Trop d'essais, réessaie dans ${error.minutes} min`
    case 'storage':
      // The app's banner is not on this screen: the 001 text says why the token cannot be kept.
      return storageMessages.unavailable
  }
}

interface CodeScreenProps {
  /** Gets the raw typed value; trimming and the empty check belong to the engine. */
  onSubmit: (code: string) => void
  pending?: boolean
  error?: CodeError | null
  notice?: 'code-changed' | null
}

export function CodeScreen({ onSubmit, pending = false, error = null, notice = null }: CodeScreenProps) {
  const id = useId()
  const [code, setCode] = useState('')
  const [shown, setShown] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!pending) onSubmit(code)
  }

  return (
    <main
      data-testid="code-screen"
      className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-7 overflow-hidden bg-dusk bg-[radial-gradient(ellipse_at_50%_30%,color-mix(in_srgb,var(--magenta)_45%,transparent)_0%,color-mix(in_srgb,var(--berry)_22%,transparent)_40%,transparent_70%)] px-4 pt-10 pb-14"
    >
      {/* The page loader's string-art web, slowly turning behind the title; clipped by the page. */}
      <svg
        aria-hidden="true"
        viewBox="-100 -100 200 200"
        className="pointer-events-none absolute top-[calc(50%-300px)] left-1/2 -z-10 size-[min(560px,140vw)] -translate-x-1/2 fill-none stroke-[0.6] opacity-25 animate-[spin_var(--dur-mandala)_linear_infinite] max-sm:top-[calc(50%-260px)]"
      >
        <MandalaWeb />
      </svg>

      <h1 className="text-center font-display text-[clamp(28px,7.4vw,52px)] text-balance leading-tight text-sand [text-shadow:0_3px_0_var(--magenta),0_0_24px_color-mix(in_srgb,var(--tangerine)_40%,transparent)]">
        Festivals entre amis
      </h1>

      <form
        noValidate
        onSubmit={submit}
        className="flex w-full max-w-[400px] flex-col gap-4 rounded-card bg-sand p-6 text-foreground shadow-[var(--shadow-toast)] max-sm:p-5"
      >
        {notice === 'code-changed' && (
          <p
            role="status"
            data-testid="code-notice"
            className="rounded-lg border border-sun/70 bg-sun/25 px-3 py-2 text-sm font-semibold"
          >
            Le code du groupe a changé : entre le nouveau code.
          </p>
        )}
        <p className="flex items-start gap-2.5 text-[15px] leading-snug">
          <KeyRoundIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-magenta" />
          Entre le code du groupe pour voir le calendrier partagé.
        </p>

        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-code`} className="font-bold">
            Code du groupe
          </Label>
          <div className="relative">
            <Input
              id={`${id}-code`}
              type={shown ? 'text' : 'password'}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              className="h-11 rounded-xl border-foreground/20 bg-card pr-12 text-base focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sand md:text-base"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={shown ? 'Masquer le code' : 'Afficher le code'}
              aria-pressed={shown}
              // Keeps the caret in the field: a mouse press must not move the focus.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setShown((now) => !now)}
              className="absolute top-1/2 right-1.5 size-8 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground"
            >
              {shown ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
            </Button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            id={`${id}-error`}
            data-testid="code-error"
            // Warm, not alarm red: ink on blush, like the app's storage banner (003 R19).
            className="flex items-start gap-2 rounded-lg border border-terracotta-deep/30 bg-blush/60 px-3 py-2 text-sm font-semibold"
          >
            <CircleAlertIcon aria-hidden className="mt-px size-4 shrink-0 text-terracotta-deep" />
            {errorText(error)}
          </p>
        )}

        <Button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="h-11 w-full rounded-full bg-[linear-gradient(100deg,var(--sun),var(--tangerine)_60%,var(--coral))] text-base font-extrabold text-primary-foreground shadow-glow"
        >
          Entrer
        </Button>
      </form>

      {/* The header's sunset band, at the foot of the page. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-(image:--sunset-gradient)" />
    </main>
  )
}
