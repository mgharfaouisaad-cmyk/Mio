# GENESIS CORE — Mio

GENESIS CORE est l'espace de travail de Mio : projets, dossiers, tâches, décisions, mémoire structurée, conversations persistantes et bibliothèque documentaire.

## Dépôt et branche
- Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`.
- Branche de travail : `mio-core`.
- PR #15 : ouverte en brouillon ; ne pas fusionner sans revue et validation explicites.
- `main` est préservée.

## Stack
- Next.js 15, React 19, TypeScript.
- Supabase Auth, PostgREST et Storage pour les données Mio.
- Route principale : `/mio`; connaissances : `/mio/knowledge`.
- Assistant : `/api/mio/assist`; conversations : `/api/mio/conversations`.

## Isolation obligatoire
Mio exige un projet Supabase physiquement dédié. Les variables Mio sont exclusivement :
- `NEXT_PUBLIC_MIO_SUPABASE_URL`
- `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`
- `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`

Le client Mio refuse toute configuration incomplète, tout URL/ref incohérent et le projet Supabase historique partagé identifié dans l'audit du 31 décembre 2026. Il ne fait aucun fallback vers les variables génériques `NEXT_PUBLIC_SUPABASE_*`, réservées à la compatibilité des anciennes pages Benchmark. Ne configure pas les variables Mio avant d'avoir vérifié qu'elles pointent vers un projet exclusivement dédié à Mio.

L'environnement Supabase précédemment référencé a été constaté comme partagé avec des objets Benchmark et EnterOS. Il est donc bloqué pour Mio. Voir `docs/MIO_SUPABASE_SETUP.md` et `docs/MIO-AUDIT-2026-12-31.md`.

## Développement
Node.js conforme au champ `engines` de `package.json`.

```bash
npm install
npm run typecheck
npm run test:mio-isolation
npm run test:documents
npm run build
npm run dev
```

## IA et limites opérationnelles
- L'assistant utilise actuellement l'API OpenAI Chat Completions et exige `OPENAI_API_KEY`.
- Aucune clé n'est incluse dans le dépôt ; aucun appel payant n'est effectué sans configuration explicite.
- Sans projet Supabase Mio isolé et sans fournisseur IA autorisé, Mio reste en mode local/fondation et ne doit pas être présenté comme entièrement opérationnel.
- L'OCR des PDF scannés est prévu dans le code ; l'OCR autonome des images seules n'est pas livré.
- Aucun accès automatique aux conversations ChatGPT ni aux comptes externes.

## Migrations
Les fichiers `supabase/mio/migrations/0001_*` et `0002_*` décrivent une ancienne architecture `public.gc_*` et ne doivent pas être appliqués. Les migrations du schéma Mio réellement appliquées sur l'environnement partagé ne sont pas toutes présentes sous forme de sources reproductibles dans ce dépôt. Leur reconstruction et leur revue sont nécessaires avant installation sur un projet dédié.

## Garde-fous
- Ne pas toucher aux ressources Benchmark/EnterOS ni à leurs migrations.
- Ne pas utiliser de clé `service_role` côté navigateur.
- Ne pas créer de service payant, de dépense, de déploiement Production ou de fusion sans autorisation explicite.
- Préserver les données locales et les transferts cloud explicitement approuvés.
