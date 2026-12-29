# Raccordement Supabase — GENESIS CORE / Mio

## Décision définitive
Le projet Supabase de référence pour Mio est `thrgplygafnwuntqyqoq`, URL `https://thrgplygafnwuntqyqoq.supabase.co`. L'utilisateur a confirmé que la base qu'il appelait précédemment « Riad El Malaika » est bien celle de Mio ; le nom affiché n'avait simplement pas encore été renommé. Ne pas créer de seconde base et ne pas la confondre avec le dossier opérationnel Riad El Malaika.

## Architecture réelle vérifiée
- Projet Supabase : `thrgplygafnwuntqyqoq`, région `eu-central-1`, statut `ACTIVE_HEALTHY`.
- Schéma dédié `mio` avec huit tables : `profiles`, `projects`, `dossiers`, `sources`, `work_items`, `memories`, `documents`, `activity`.
- RLS activé sur les huit tables. Les politiques authentifiées limitent les opérations à `auth.uid() = owner_id`.
- Le rôle `authenticator` expose déjà `mio` dans `pgrst.db_schemas=public,graphql_public,mio`.
- Le rôle `authenticated` dispose de l'usage du schéma et des droits de lecture/écriture nécessaires sur les tables Mio.
- Bucket privé existant : `mio-private-documents`, actuellement sans objets.
- Les tables Mio sont vides au moment de l'audit ; un utilisateur Auth existe déjà.
- Les couches Benchmark et EnterOS existent également dans la même base, avec leurs propres tables, migrations et fonctions. Elles doivent rester intactes.

## Modèle de données
- `mio.projects` : espaces de travail, statut `idea|active|paused|completed|archived`.
- `mio.work_items` : notes, tâches et décisions ; statut `open|in_progress|blocked|completed|cancelled|archived`.
- Provenance, confiance et vérification sont conservées dans `work_items.metadata` pour l'interface actuelle.
- `mio.memories` : mémoire structurée, confiance `confirmed|probable|unverified|assumption`.
- `mio.sources` : conversation, document importé, URL ou source manuelle.
- `mio.dossiers`, `mio.documents`, `mio.activity` : classement, pièces jointes et historique.
- Relations projet/propriétaire protégées par clés étrangères composites.

## Intégration applicative
Le dépôt de code est `mgharfaouisaad-cmyk/genesis-benchmark`, branche `mio-core`.
- Le client Supabase privilégie `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, avec compatibilité de l'ancienne clé anon.
- L'adaptateur `src/lib/mio/repository.ts` utilise explicitement `client.schema("mio")`.
- La page `/mio` propose la connexion par e-mail/mot de passe.
- Après connexion, Mio charge les projets et éléments de travail du compte.
- Si la base est vide, le transfert des données locales nécessite un clic explicite ; aucun import silencieux.
- Une fois la synchronisation activée, les modifications sont envoyées au cloud. Les suppressions sont effectuées uniquement après les actions explicites de suppression dans l'interface.
- Le journal `mio.activity` reçoit les événements de synchronisation et de suppression ; aucune donnée des tables Benchmark/EnterOS n'est utilisée.
- Les sauvegardes JSON locales restent disponibles.

## Variables Vercel
Les variables suivantes sont configurées pour la prévisualisation de la branche `mio-core` uniquement :
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Les variables de production ne sont pas modifiées dans le cadre de ce raccordement.

## Anciennes migrations gc_*
Les migrations `supabase/mio/migrations/0001_genesis_core.sql` et `0002_mio_provenance_and_activity.sql` décrivent une ancienne architecture `gc_*` et un bucket différent. Ne pas les appliquer à cette base. Elles sont conservées comme archive de conception, mais ne sont pas le schéma actif.

## Sécurité / périmètre
- Aucun usage de `service_role` côté client.
- Aucun changement de schéma SQL nécessaire pour la première intégration projets / éléments.
- Aucun changement aux tables Benchmark, EnterOS ou à leurs Edge Functions.
- Aucun appel API IA payant ; la route d'assistance reste inactive sans clé autorisée.
- Aucune conversation ChatGPT n'est importée automatiquement.

## Étapes restantes
1. Valider le build et la connexion réelle sur la preview `mio-core`.
2. Tester lecture/écriture avec le compte Auth existant.
3. Ajouter le raccordement des dossiers, mémoires, sources et documents.
4. Utiliser le bucket privé existant avec chemins `<owner_id>/...` et politiques Storage vérifiées.
5. Tester les suppressions, conflits, sauvegardes et restauration multi-appareils.
6. Construire la coordination entre Mio et les modules GENESIS/EnterOS sans autoriser d'actions payantes ou externes par défaut.
