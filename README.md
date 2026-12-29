# GENESIS CORE — Mio

GENESIS CORE est l'espace de travail central de Mio : continuité des projets, dossiers, tâches, décisions, mémoire explicite et bibliothèque documentaire.

## Fondations livrées
- Interface Next.js 15 / React 19 / TypeScript sur `/mio`.
- Espaces projets isolés dans l'interface ; notes, tâches et décisions.
- Recherche limitée au projet actif ; persistance locale navigateur.
- Migrations Mio isolées dans `supabase/mio/migrations/` : modèle de données, RLS, bibliothèque privée, provenance/confiance et journal d'activité.
- Adaptateur de lecture/enregistrement Supabase et endpoint de contrôle `/api/mio/connection`.
- Procédure de raccordement isolée : `docs/MIO_SUPABASE_SETUP.md`.
- Workflow GitHub Actions pour typecheck et build.

## Activation du backend
1. Créer un NOUVEAU projet Supabase nommé GENESIS CORE dans l'organisation choisie.
2. Appliquer `supabase/migrations/0001_genesis_core.sql` uniquement à ce nouveau projet.
3. Configurer les variables de `.env.example` dans l'environnement.
4. Installer l'authentification puis connecter les écrans au backend.
5. Configurer un fournisseur IA côté serveur avant d'activer les réponses de Mio.

## Limites vérifiées
- Aucun modèle IA n'est connecté ; Mio ne prétend pas raisonner automatiquement.
- Aucun accès automatique aux conversations ChatGPT ou aux comptes externes.
- Stockage actuel local navigateur, sans synchronisation multi-appareils.
- Migration préparée mais non appliquée ; aucun Supabase dédié créé.
- Pas encore d'OCR ni extraction PDF/DOCX.

## Développement
Node.js 20+ : `npm install`, `npm run typecheck`, `npm run build`, `npm run dev`.

## Séparation impérative
Ne jamais réutiliser les ressources du Benchmark historique, d'EduConnect, Riad El Malaika, WA Business AI, Léo, PlanningPZAS ou d'autres projets. Le Benchmark historique reste sauvegardé sur `archive/benchmark-2026-12-29`.
