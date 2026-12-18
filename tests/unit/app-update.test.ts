import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { isBusy, startAppUpdates } from '@/features/shell/app-update'

/** A worker that records the messages the page sends it. */
class FakeWorker extends EventTarget {
  state = 'installing'
  messages: unknown[] = []
  postMessage(message: unknown) {
    this.messages.push(message)
  }
  install() {
    this.state = 'installed'
    this.dispatchEvent(new Event('statechange'))
  }
}

class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null
  installing: FakeWorker | null = null
  updates = 0
  async update() {
    this.updates++
  }
  /** A new version arrives: found, then installed and waiting. */
  arrive(): FakeWorker {
    const next = new FakeWorker()
    this.installing = next
    this.dispatchEvent(new Event('updatefound'))
    this.installing = null
    this.waiting = next
    next.install()
    return next
  }
}

class FakeContainer extends EventTarget {
  registration = new FakeRegistration()
  controller: ServiceWorker | null
  constructor(controlled: boolean) {
    super()
    // An empty stand-in: the code under test only checks that a controller exists.
    this.controller = controlled ? ({} as ServiceWorker) : null
  }
  async register() {
    // Cast: jsdom has no ServiceWorkerRegistration; the fake has the members startAppUpdates reads.
    return this.registration as unknown as ServiceWorkerRegistration
  }
}

const SKIP = { type: 'SKIP_WAITING' }

async function start(controlled: boolean) {
  const container = new FakeContainer(controlled)
  const reload = vi.fn()
  await startAppUpdates({ container, document, reload, base: '/festival-friend-tracker/' })
  return { container, registration: container.registration, reload }
}

function openDialog(): HTMLElement {
  const dialog = document.createElement('div')
  dialog.setAttribute('role', 'dialog')
  document.body.append(dialog)
  return dialog
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('app update (016, owner 2026-12-15)', () => {
  // Given the app open and idle under the current version
  // When a new version finishes downloading
  // Then the page asks it to take over, and reloads once it has
  test('a downloaded version takes over and the page reloads once', async () => {
    const { container, registration, reload } = await start(true)
    const next = registration.arrive()
    expect(next.messages).toEqual([SKIP])
    container.dispatchEvent(new Event('controllerchange'))
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // Given a version downloaded on the previous launch, still waiting
  // When the app starts
  // Then it is applied at once, before anything is open
  test('a version left waiting is applied at launch', async () => {
    const container = new FakeContainer(true)
    const waiting = new FakeWorker()
    waiting.state = 'installed'
    container.registration.waiting = waiting
    await startAppUpdates({ container, document, reload: vi.fn(), base: '/' })
    expect(waiting.messages).toEqual([SKIP])
  })

  // Given the festival form (a dialog) open
  // When a new version is downloaded
  // Then nothing happens until the dialog closes; then it takes over and the page reloads
  test('waits while a dialog is open', async () => {
    const { container, registration, reload } = await start(true)
    const dialog = openDialog()
    const next = registration.arrive()
    vi.advanceTimersByTime(5000)
    expect(next.messages).toEqual([])
    dialog.remove()
    vi.advanceTimersByTime(1000)
    expect(next.messages).toEqual([SKIP])
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // Given another window switched the version while this one has a field being typed in
  // When the new version takes control
  // Then this page reloads only once the field is left
  test('a version switched elsewhere waits for the draft here', async () => {
    const { container, reload } = await start(true)
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    container.dispatchEvent(new Event('controllerchange'))
    vi.advanceTimersByTime(3000)
    expect(reload).not.toHaveBeenCalled()
    field.blur()
    vi.advanceTimersByTime(1000)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // Given the first visit (no worker controls the page yet)
  // When the worker installs and takes control
  // Then the page is not reloaded
  test('the first install never reloads', async () => {
    const { container, registration, reload } = await start(false)
    const next = registration.arrive()
    expect(next.messages).toEqual([])
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()
  })

  // Given the app resumed on a phone (hidden, then shown again)
  // When it shows
  // Then it looks for a new version
  test('looks for a new version each time the app shows', async () => {
    const { registration } = await start(true)
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.updates).toBe(0)
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.updates).toBe(1)
    visibility.mockRestore()
  })
})

describe('isBusy', () => {
  // Given each thing a reload could lose, and things it could not
  // When asked whether the page is busy
  // Then dialogs and focused text fields are busy; a ticked checkbox or nothing open is not
  test('dialogs and text fields are busy; checkboxes and an idle page are not', () => {
    expect(isBusy(document)).toBe(false)
    const alert = document.createElement('div')
    alert.setAttribute('role', 'alertdialog')
    document.body.append(alert)
    expect(isBusy(document)).toBe(true)
    alert.remove()
    const box = document.createElement('input')
    box.type = 'checkbox'
    document.body.append(box)
    box.focus()
    expect(isBusy(document)).toBe(false)
    const text = document.createElement('textarea')
    document.body.append(text)
    text.focus()
    expect(isBusy(document)).toBe(true)
  })
})
