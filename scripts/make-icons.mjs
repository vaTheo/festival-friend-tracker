// 016: renders the app's PNG icons from their SVG sources (research R6), with the Playwright Chromium the
// project already has, so no image library enters the dependencies. Run after editing an SVG, commit the PNGs.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const icons = path.resolve(import.meta.dirname, '../public/icons')
const OUTPUTS = [
  { svg: 'icon.svg', png: 'icon-192.png', size: 192 },
  { svg: 'icon.svg', png: 'icon-512.png', size: 512 },
  { svg: 'icon-maskable.svg', png: 'icon-maskable-512.png', size: 512 },
  // The iPhone fills transparency with black: the full-bleed sky leaves none, and JPEG-free PNG stays RGB.
  { svg: 'icon.svg', png: 'apple-touch-icon.png', size: 180 },
]

const browser = await chromium.launch()
try {
  for (const { svg, png, size } of OUTPUTS) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    const source = `data:image/svg+xml;base64,${readFileSync(path.join(icons, svg)).toString('base64')}`
    await page.setContent(`<style>html,body{margin:0}img{display:block;width:${size}px;height:${size}px}</style><img src="${source}">`)
    await page.locator('img').evaluate((img) => img.decode())
    await page.screenshot({ path: path.join(icons, png), omitBackground: false })
    await page.close()
    console.log(`make-icons: ${png} (${size} px) from ${svg}`)
  }
} finally {
  await browser.close()
}
