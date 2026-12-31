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

Le client Mio refuse toute configuration incomplète, tout URL/ref incohérent, le projet partagé identifié et tout projet dont l'isolation physique n'a pas été vérifiée et explicitement allowlistée dans le code. L'allowlist est volontairement vide tant qu'aucun projet dédié n'a été vérifié. Il n'existe aucun fallback vers les variables génériques `NEXT_PUBLIC_SUPABASE_*`, réservées aux anciennes pages Benchmark.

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
- L'assistant utilise l'API OpenAI Chat Completions uniquement si `MIO_AI_PROVIDER_ENABLED=true` et `MIO_OPENAI_API_KEY` sont tous deux configurés pour Mio.
- Le fournisseur est désactivé par défaut ; une variable générique `OPENAI_API_KEY` est ignorée. L'activation explicite peut entraîner des coûts et ne doit intervenir qu'après autorisation.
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
