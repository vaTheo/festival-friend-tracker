// Types of quick-select.mjs for tests/unit/quick-select.test.ts.
export type Decision = {
  mode: 'none' | 'some' | 'full'
  specs: string[]
  reasons: Record<string, string>
  fullReason?: string
}

export function selectE2e(input: {
  changed: string[]
  specFiles: string[]
  readFile: (file: string) => string
  listSrc: () => string[]
}): Decision

export function unitArgs(input: {
  changed: string[]
  mode: Decision['mode']
  exists: (file: string) => boolean
}): string[] | null
