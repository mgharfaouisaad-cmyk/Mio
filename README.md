# GENESIS CORE — Mio

GENESIS CORE est l'espace de travail interne de Mio : projets, dossiers, tâches, décisions, mémoire structurée, conversations persistantes et bibliothèque documentaire. Mio n'est pas un SaaS public et n'est pas destiné à accueillir des comptes externes.

## Dépôt et branche
- Dépôt : `mgharfaouisaad-cmyk/Mio`.
- Branche de travail : `mio-logical-isolation`.
- Branche de base : `mio-core`.
- PR #16 : ouverte en brouillon ; ne pas fusionner sans revue et validation explicites.
- `main` est préservée.
- Visibilité GitHub observée le 2 janvier 2027 : publique. Cette visibilité n'est pas modifiée par ce dépôt de code ; toute décision de confidentialité doit être prise dans les paramètres GitHub avec les droits d'administration appropriés.

## Stack
- Next.js 15, React 19, TypeScript.
- Supabase Auth, PostgREST et Storage pour les données Mio.
- Route principale : `/mio`; connaissances : `/mio/knowledge`.
- Assistant : `/api/mio/assist`; conversations : `/api/mio/conversations`.

## Isolation obligatoire
Mio utilise actuellement un schéma PostgreSQL dédié dans le projet Supabase partagé, avec séparation logique. La direction produit validée est une application interne privée sans inscription ni compte utilisateur classique. L'accès cible passe par la protection privée Vercel et des routes serveur privées. La migration hors de Supabase Auth est en cours de préparation ; ne pas retirer les derniers contrôles d'authentification avant que les routes serveur et les droits limités au schéma mio soient implémentés et testés. Les variables Mio sont exclusivement :
- `NEXT_PUBLIC_MIO_SUPABASE_URL`
- `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`
- `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`

Le client Mio refuse toute configuration incomplète, toute URL/ref incohérente et tout projet non explicitement allowlisté. Le projet actuellement autorisé est partagé avec Benchmark et EnterOS : l'isolation est logique et non physique. Il n'existe aucun fallback vers les variables génériques `NEXT_PUBLIC_SUPABASE_*`, réservées aux anciennes pages Benchmark.

L'environnement Supabase précédemment audité est partagé avec des objets Benchmark et EnterOS. Mio utilise uniquement son schéma dédié et ne doit pas appeler les RPC des autres projets. Voir `docs/MIO_SUPABASE_SETUP.md` et `docs/MIO-AUDIT-2026-12-31.md`.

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
Les fichiers `supabase/mio/migrations/0001_*` et `0002_*` décrivent une ancienne architecture `public.gc_*` et ne doivent pas être appliqués. Les migrations du schéma Mio réellement appliquées sur l'environnement partagé ne sont pas toutes présentes sous forme de sources reproductibles dans ce dépôt. Leur reconstruction et leur revue sont nécessaires avant installation sur un projet dédié. La migration candidate Benchmark `0006_mio_benchmark_foundation.sql` n'est pas appliquée ; l'historique local/distant doit être réconcilié avant toute application.

## Garde-fous
- Ne pas toucher aux ressources Benchmark/EnterOS ni à leurs migrations.
- Ne pas utiliser de clé `service_role` côté navigateur.
- Ne pas créer de service payant, de dépense, de déploiement Production ou de fusion sans autorisation explicite.
- Ne pas réintroduire l'inscription publique, les comptes externes ou un parcours SaaS sans décision explicite de l'utilisateur.
- Préserver les données locales et les transferts cloud explicitement approuvés.
