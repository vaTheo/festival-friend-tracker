// 016, revised by the owner 2026-12-15: a new version runs as soon as it is downloaded, by one reload,
// but never while a dialog, a picker or a text field is in use; until then the old version keeps
// running on its own cached files. The worker only skips waiting when this page asks (SKIP_WAITING).

/** What the updater needs from the browser (a fake in unit tests). */
export interface UpdateEnv {
  container: Pick<ServiceWorkerContainer, 'register' | 'controller' | 'addEventListener'>
  document: Document
  reload: () => void
  /** The Vite base: the worker and its scope live there. */
  base: string
}

// A checkbox or a button keeps nothing typed: only fields that hold a draft count.
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable="true"]'
const IDLE_CHECK_MS = 1000

/** Something open that a reload would lose: a dialog (festival form, pickers, confirmations) or a focused field. */
export function isBusy(doc: Document): boolean {
  if (doc.querySelector('[role="dialog"], [role="alertdialog"]')) return true
  const active = doc.activeElement
  return !!active && active.matches(FIELD)
}

/** Registers the offline worker and applies each new version once the page is idle. */
export async function startAppUpdates(env: UpdateEnv): Promise<void> {
  const { container, document: doc, base } = env
  // The very first install takes over no page: there is nothing to reload then.
  const hadController = !!container.controller
  const registration = await container.register(`${base}sw.js`, { scope: base })
  let reloading = false
  let timer: ReturnType<typeof setInterval> | null = null

  function whenIdle(action: () => void) {
    if (!isBusy(doc)) return action()
    if (timer) return
    timer = setInterval(() => {
      if (isBusy(doc)) return
      if (timer) clearInterval(timer)
      timer = null
      action()
    }, IDLE_CHECK_MS)
  }

  function apply() {
    if (!registration.waiting || !container.controller) return
    whenIdle(() => registration.waiting?.postMessage({ type: 'SKIP_WAITING' }))
  }

  container.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return
    // Another window may have switched the version: this one still waits for its own draft.
    whenIdle(() => {
      if (reloading) return
      reloading = true
      env.reload()
    })
  })
  registration.addEventListener('updatefound', () => {
    const next = registration.installing
    next?.addEventListener('statechange', () => {
      if (next.state === 'installed') apply()
    })
  })
  // A phone often resumes the app instead of relaunching it: look for a new version each time it shows.
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') registration.update().catch(() => {})
  })
  // Downloaded on an earlier launch and still waiting: applied now, before anything is open.
  apply()
}
