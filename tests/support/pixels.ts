// Pixel reading shared by the @scenes suites (006 f6-pixels, 007 f7-pixels): which device pixels differ
// between two captures of the same stage.
import type { Page } from '@playwright/test'

// A channel step below this is rounding of the same picture, not a character.
const CHANGED = 12

/** A Playwright screenshot (a Node Buffer), typed structurally so this file needs no Node types. */
export interface Png {
  toString(encoding: 'base64'): string
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Device pixels (a channel moved by more than `CHANGED`) that differ between two captures, optionally only in the first `rows` rows. */
export function changedPixels(page: Page, one: Png, other: Png, rows: number): Promise<{ count: number; size: { width: number; height: number } }> {
  return page.evaluate(
    async ({ one, other, rows, changed }) => {
      const read = async (b64: string) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        return { width: bitmap.width, height: bitmap.height, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data }
      }
      const [a, b] = [await read(one), await read(other)]
      let count = 0
      const end = Math.min(a.data.length, Math.min(rows, a.height) * a.width * 4)
      for (let i = 0; i < end; i += 4) {
        if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > changed) count++
      }
      return { count, size: { width: a.width, height: a.height } }
    },
    { one: one.toString('base64'), other: other.toString('base64'), rows, changed: CHANGED },
  )
}

export interface Rgba {
  width: number
  height: number
  /** RGBA bytes, row by row from the top. */
  data: Uint8Array
}

/** Decodes a capture into RGBA bytes (in the page: Node has no PNG decoder here), for suites that read colours. */
export async function rgba(page: Page, png: Png): Promise<Rgba> {
  const { width, height, b64 } = await page.evaluate(async (b64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    const bytes = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data
    let raw = ''
    for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { width: bitmap.width, height: bitmap.height, b64: btoa(raw) }
  }, png.toString('base64'))
  return { width, height, data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }
}
