# Règles de code

Les obligations vivent dans `AGENTS.md` (sections « Coding Style & Naming Conventions »
et « Generated Code Objectives ») ; cette page en donne le résumé et le pourquoi.

## Structure

- Logique métier pure dans `src/domain/` (modifications du document dans `edits.ts`), sans React : elle se teste vite en unitaire.
- UI par fonctionnalité dans `src/features/<feature>/` ; composants shadcn/ui dans `src/components/ui/`.
- Une seule porte vers `localStorage` : `src/storage/store.ts`.

## Style

- TypeScript strict, pas de `any`.
- 2 espaces, apostrophes simples, pas de point-virgule.
- Alias `@/` pour les imports applicatifs.
- Composants en PascalCase, modules utilitaires en camelCase ou kebab-case.
- Commentaires courts (1 à 2 lignes) sur le pourquoi.

## Interface

- Textes en français, libellés conformes au contrat UI ([UI Contract](../architecture/030-ui-contract.md)).
- Style Golden Hour : couleurs, polices, rayons, ombres et durées viennent uniquement des tokens de `src/index.css` et de leur miroir `src/domain/golden-hour.ts` ; aucune couleur en dur dans `src/features/`, `src/App.tsx`, `src/lib/` ni `src/components/` hors `ui/` (constitution V).
- Utilisable à 375 px sans défilement horizontal.

## Vérification

`npm run typecheck` applique le typage strict. Il n'y a pas de linter ni de formateur configuré : le style suit le code existant.
