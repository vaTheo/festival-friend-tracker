// 016: the app description and worker options (data-model.md "App description", "Kept app files";
// research R2, R4, R5). Guards constitution I (no runtime route) and FR-009 (no forced update).
import { describe, expect, test } from 'vitest'
import { DUSK, SAND } from '@/domain/golden-hour'
import { appManifest, pwaOptions } from '../../pwa.config'
import indexHtml from '../../index.html?raw'

describe('016 app description', () => {
  // Given le nom choisi par la propriétaire
  // When le navigateur lit la description de l'app
  // Then il voit le nom complet, un nom court qui tient sous l'icône, en français
  test('names the app in French', () => {
    expect(appManifest.name).toBe('Festivals entre copaines')
    expect(appManifest.short_name).toBe('Festivals')
    expect(appManifest.short_name!.length).toBeLessThanOrEqual(12)
    expect(appManifest.lang).toBe('fr')
    expect(appManifest.description).toMatch(/festival/i)
  })

  // Given un site publié sous un sous-dossier (GitHub Pages) ou à la racine
  // When l'app installée démarre
  // Then son adresse de départ et sa portée suivent la base, sans chemin en dur (FR-007)
  test('starts at the base, in its own window', () => {
    expect(appManifest.start_url).toBe('./')
    expect(appManifest.scope).toBe('./')
    expect(appManifest.display).toBe('standalone')
  })

  // Given la palette Golden Hour (constitution V)
  // When on lit les couleurs de la fenêtre et de l'écran de lancement
  // Then elles viennent des jetons, pas d'un hex tapé à nouveau
  test('takes its colours from the Golden Hour palette', () => {
    expect(appManifest.theme_color).toBe(DUSK)
    expect(appManifest.background_color).toBe(SAND)
  })

  // Given les tailles demandées par Android, les ordinateurs et les lanceurs qui rognent en rond
  // When on liste les icônes déclarées
  // Then 192 et 512 « any », 512 « maskable » et le SVG sont là
  test('declares the icon set', () => {
    const icons = (appManifest.icons ?? []).map((icon) => `${icon.src} ${icon.sizes} ${icon.purpose ?? 'any'}`)
    expect(icons).toEqual([
      'icons/icon-192.png 192x192 any',
      'icons/icon-512.png 512x512 any',
      'icons/icon-maskable-512.png 512x512 maskable',
      'favicon.svg any any',
    ])
  })
})

describe('016 worker options', () => {
  // Given une nouvelle version publiée pendant qu'une fenêtre est ouverte
  // When le worker s'installe
  // Then il ne prend pas la main seul : c'est la page qui le lui demande une fois libre (app-update.ts)
  test('never takes over by itself: the page asks once idle', () => {
    expect(pwaOptions.registerType).toBe('prompt')
    expect(pwaOptions.injectRegister).toBe(false)
    expect(pwaOptions.workbox?.skipWaiting).not.toBe(true)
    expect(pwaOptions.workbox?.clientsClaim).not.toBe(true)
  })

  // Given la seule adresse réseau permise est le projet Supabase (constitution I)
  // When on lit les routes du worker
  // Then aucune route d'exécution : il ne sert que les fichiers de l'app
  test('has no runtime route', () => {
    expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined()
    expect(pwaOptions.workbox?.navigateFallback).toBe('index.html')
  })

  // Given le serveur de dev des tests e2e
  // When il sert l'app
  // Then aucun worker n'est enregistré (seul le build de production en a un)
  test('never runs on the dev server', () => {
    expect(pwaOptions.devOptions?.enabled).not.toBe(true)
  })

  // Given les écrans chargés à la demande (calendrier, scènes) et les polices
  // When le premier passage garde les fichiers
  // Then le motif couvre scripts, styles, page, polices, images et la description (FR-003)
  test('keeps every kind of built file', () => {
    expect(pwaOptions.workbox?.globPatterns).toEqual(['**/*.{js,css,html,woff,woff2,svg,png,webmanifest}'])
  })
})

describe('016 index.html', () => {
  // Given la page servie avant tout script
  // When le navigateur colore sa barre et l'iPhone ajoute l'app à l'écran d'accueil
  // Then la couleur est DUSK, l'icône iPhone et le nom court sont déclarés
  test('declares the window colour, the iPhone icon and title', () => {
    expect(indexHtml).toContain(`<meta name="theme-color" content="${DUSK}" />`)
    expect(indexHtml).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />')
    expect(indexHtml).toContain(`<meta name="apple-mobile-web-app-title" content="${appManifest.short_name}" />`)
  })
})
