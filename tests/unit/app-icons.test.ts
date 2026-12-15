// 016: the icon set (data-model.md "App icon set", FR-012, FR-013). Reads the files under public/ as they ship.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import * as goldenHour from '@/domain/golden-hour'
import { appManifest } from '../../pwa.config'

const publicDir = path.resolve(import.meta.dirname, '../../public')
const SVGS = ['favicon.svg', 'icons/icon.svg', 'icons/icon-maskable.svg']
const PNGS: Record<string, number> = {
  'icons/icon-192.png': 192,
  'icons/icon-512.png': 512,
  'icons/icon-maskable-512.png': 512,
  'icons/apple-touch-icon.png': 180,
}

// Read as unknown[], not the constants' literal union, so the filter can narrow to plain hex strings.
const exported: unknown[] = Object.values(goldenHour)
const palette = new Set(
  exported.filter((value): value is string => typeof value === 'string' && /^#[0-9A-F]{6}$/.test(value)),
)

/** Width, height and PNG colour type (2 = RGB without alpha) from the IHDR chunk. */
function pngHeader(file: string) {
  const bytes = readFileSync(path.join(publicDir, file))
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colourType: bytes[25] }
}

describe('016 app icons', () => {
  // Given les icônes déclarées dans la description de l'app
  // When on cherche leurs fichiers sous public/
  // Then chacune existe
  test('every declared icon ships', () => {
    for (const icon of appManifest.icons ?? []) expect(existsSync(path.join(publicDir, icon.src)), icon.src).toBe(true)
  })

  // Given les tailles attendues par Android, les ordinateurs et l'iPhone
  // When on lit l'en-tête de chaque PNG
  // Then la taille en pixels est exacte, carrée
  test.each(Object.entries(PNGS))('%s is %i px square', (file, size) => {
    expect(existsSync(path.join(publicDir, file)), file).toBe(true)
    const { width, height } = pngHeader(file)
    expect([width, height]).toEqual([size, size])
  })

  // Given l'iPhone qui remplit la transparence en noir
  // When on lit l'icône de l'écran d'accueil
  // Then elle n'a pas de canal alpha
  test('the iPhone icon is opaque', () => {
    expect(pngHeader('icons/apple-touch-icon.png').colourType).toBe(2)
  })

  // Given la palette Golden Hour (constitution V)
  // When on relève chaque couleur des dessins
  // Then aucune n'en sort
  test.each(SVGS)('%s uses only Golden Hour colours', (file) => {
    const svg = readFileSync(path.join(publicDir, file), 'utf8')
    const colours = [...svg.matchAll(/#[0-9A-Fa-f]{3,8}\b/g)].map((match) => match[0].toUpperCase())
    expect(colours.length).toBeGreaterThan(0)
    expect(colours.filter((colour) => !palette.has(colour))).toEqual([])
    expect(svg).not.toMatch(/\b(rgb|hsl)a?\(|display-p3/)
  })

  // Given l'éclair violet par défaut de l'outil de build
  // When on lit l'icône de l'onglet
  // Then il a disparu au profit du dessin des copaines
  test('the tab icon is no longer the build tool bolt', () => {
    const favicon = readFileSync(path.join(publicDir, 'favicon.svg'), 'utf8')
    expect(favicon).not.toContain('#863bff')
    expect(favicon).toContain(goldenHour.SUN)
  })
})
