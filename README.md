# GENESIS CORE — Mio

GENESIS CORE est l'espace de travail central de Mio : continuité des projets, dossiers, tâches, décisions, mémoire explicite et bibliothèque documentaire.

## Architecture de référence
- Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`, branche de travail `mio-core`.
- Interface : Next.js 15 / React 19 / TypeScript, route `/mio`.
- Base officielle Mio : Supabase `thrgplygafnwuntqyqoq`, URL `https://thrgplygafnwuntqyqoq.supabase.co`.
- Schéma applicatif : `mio` (profiles, projects, dossiers, sources, work_items, memories, documents, activity).
- RLS activé sur les huit tables ; isolation par `auth.uid() = owner_id`.
- Stockage : bucket privé existant `mio-private-documents`.
- Le schéma `mio` est déjà exposé à PostgREST et les privilèges authentifiés sont présents.

## Intégration livrée sur mio-core
- Client Supabase compatible avec la clé publique `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (fallback anon conservé).
- Dépôt de données raccordé au schéma existant `mio`, et non aux anciennes tables hypothétiques `gc_*`.
- Connexion par Supabase Auth depuis la page Mio.
- Chargement cloud des projets et work_items après authentification.
- Transfert initial des données locales vers le cloud uniquement après action explicite.
- Après activation, synchronisation des projets et éléments ; suppressions transmises au cloud.
- Métadonnées de provenance, confiance et vérification stockées dans `work_items.metadata`.
- Journal `mio.activity` alimenté lors des synchronisations et suppressions.
- Variables Vercel de prévisualisation configurées pour la branche `mio-core` uniquement.

## Règles de sécurité et de continuité
- Ne jamais créer un second projet Supabase pour Mio.
- Ne jamais appliquer les anciennes migrations `gc_*` ; elles ne correspondent pas à la base réelle.
- Ne pas modifier les tables Benchmark/EnterOS historiques.
- Ne pas utiliser de clé `service_role` dans le navigateur.
- Aucun transfert local vers le cloud sans action explicite de départ.
- Aucun appel IA payant ni configuration de fournisseur IA sans autorisation explicite.
- Conserver les sauvegardes JSON locales pendant la phase de raccordement.

## Prochaines intégrations
1. OCR des images PNG/JPEG/WebP importées seules ; l'OCR à la demande des PDF scannés est désormais disponible.
2. Recherche documentaire plus fine avec citations de passages et filtres par dossier.
3. Journal d'activité unifié et vérification des opérations multi-appareils.
4. Résolution de conflits et tests de restauration.
5. Coordination des modules Mio et des missions EnterOS avec autorisations explicites.

## Limites
- Le raccordement initial projets / éléments de travail est en cours de validation sur la prévisualisation `mio-core`.
- Les données historiques des conversations ChatGPT ne sont pas importées automatiquement.
- Mio n'accède qu'aux informations fournies, enregistrées ou rendues disponibles dans son espace.
- L'assistance IA reste désactivée tant qu'aucun fournisseur n'est autorisé.

## Développement
Node.js 20+ : `npm install`, `npm run typecheck`, `npm run build`, `npm run dev`.
