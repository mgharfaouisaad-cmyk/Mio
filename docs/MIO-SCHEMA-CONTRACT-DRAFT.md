# Mio — contrat de schéma dérivé du code (BROUILLON NON EXÉCUTABLE)

Date : 31 décembre 2026  
Branche de référence au moment de l'audit : `mio-core`  
Commit observé : `f7cc18aeaefca7b9be1bc984b489fe3f1e0f70cd`

> **Avertissement : ce document n'est pas une migration SQL et ne doit pas être exécuté.**  
> Il inventorie les tables et colonnes réellement demandées par le code applicatif. Il ne prouve ni l'existence de ces objets dans PostgreSQL, ni leurs types, contraintes, index, triggers, politiques RLS ou privilèges. Il sert à comparer les futures migrations exactes au contrat applicatif.

## 1. Sources inspectées

- `src/lib/mio/repository.ts` : projets, éléments de travail, transferts et journal d'activité.
- `src/components/mio/knowledge-workspace.tsx` : dossiers, mémoires, sources, documents, activité et stockage privé.
- `src/app/api/mio/conversations/route.ts` : liste, création et lecture des conversations/messages.
- `src/app/api/mio/assist/route.ts` : lecture contextuelle, persistance des tours, idempotence et réponses.
- `src/app/api/mio/documents/extract/route.ts` : téléchargement Storage et mise à jour des métadonnées d'extraction.
- `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/mio-config.ts` : client isolé et variables d'environnement.

## 2. Tables et colonnes observées

Les colonnes ci-dessous sont celles sélectionnées, filtrées, triées ou écrites explicitement par le code. Les types SQL, valeurs par défaut, nullabilité et contraintes restent à confirmer.

### `mio.projects`
- `id`, `owner_id`, `name`, `description`, `status`, `created_at`, `updated_at`.
- Le code filtre les lignes par `owner_id`; les conversations et éléments de travail référencent le projet.

### `mio.work_items`
- `id`, `owner_id`, `project_id`, `dossier_id`, `source_id`, `kind`, `title`, `content`, `status`, `priority`, `due_at`, `metadata`, `created_at`, `updated_at`.
- Valeurs observées : `kind` = task/note/decision ; état terminé lu comme done/completed ; les écritures utilisent completed/open.

### `mio.dossiers`
- `id`, `owner_id`, `project_id`, `title`, `description`, `status`, `content`, `created_at`, `updated_at`.

### `mio.memories`
- `id`, `owner_id`, `project_id`, `source_id`, `title`, `content`, `category`, `confidence`, `status`, `verified_at`, `created_at`, `updated_at`.

### `mio.sources`
- `id`, `owner_id`, `project_id`, `dossier_id`, `source_type`, `title`, `source_uri`, `excerpt`, `captured_at`, `created_at`.

### `mio.documents`
- `id`, `owner_id`, `project_id`, `dossier_id`, `source_id`, `storage_path`, `filename`, `mime_type`, `size_bytes`, `metadata`, `created_at`.
- `metadata.extraction` contient dans le code un état, un nom de parseur, des horodatages, un nombre de caractères, un nombre de passages, le texte extrait et les passages.

### `mio.activity`
- `id`, `owner_id`, `project_id`, `entity_type`, `entity_id`, `action`, `details`, `created_at`.

### `mio.conversations`
- `id`, `owner_id`, `project_id`, `title`, `status`, `created_at`, `updated_at`.
- États utilisés : active et archived.

### `mio.conversation_messages`
- `id`, `owner_id`, `conversation_id`, `role`, `content`, `metadata`, `created_at`.
- Rôles utilisés : user et assistant. `metadata.request_id`, `metadata.delivery_status`, `metadata.in_reply_to_message_id` et `metadata.actions` sont exploités par le code.

## 3. Contrat Storage observé

- Bucket attendu : `mio-private-documents`, privé.
- Préfixe des objets : `{owner_id}/{project_id-ou-unassigned}/{uuid}-{nom-sûr}`.
- Limite applicative d'import : 10 Mio.
- Les routes vérifient que le chemin commence par l'identifiant du compte authentifié.
- Les formats applicatifs annoncés : PDF, PNG, JPEG, WebP, TXT, DOCX, XLSX et PPTX.
- Les règles Storage exactes, tailles côté serveur, MIME autorisés et politiques SQL doivent être confirmés avant toute migration.

## 4. Contraintes relationnelles et sécurité à vérifier

1. Chaque ligne privée doit être isolée par `owner_id = auth.uid()` via RLS ; les filtres applicatifs ne remplacent pas RLS.
2. Une ligne liée à un projet doit appartenir au même propriétaire que ce projet. Vérifier les clés étrangères composites ou un mécanisme équivalent.
3. Les références `project_id`, `dossier_id` et `source_id` doivent respecter la propriété du compte et les règles de suppression attendues.
4. Les messages doivent référencer une conversation du même propriétaire ; la migration de conversations versionnée prévoit une FK composite (conversation_id, owner_id).
5. L'index unique partiel d'idempotence attendu porte sur `(owner_id, metadata ->> 'request_id')` pour les messages user qui possèdent request_id.
6. Les colonnes `updated_at` utilisées pour le tri et la synchronisation doivent être présentes et comparables ; le code de synchronisation écrit explicitement une nouvelle valeur strictement supérieure à la version lue, puis conditionne chaque UPDATE à l'ancienne valeur. Le comportement exact du trigger éventuel reste à vérifier.
7. Les permissions du schéma `mio`, l'exposition PostgREST, les grants, les policies RLS et les fonctions SECURITY DEFINER doivent être audités.

## 5. Écart constaté dans le dépôt

- `0001_genesis_core.sql` et `0002_mio_provenance_and_activity.sql` créent une ancienne structure `public.gc_*` : elles ne correspondent pas au contrat applicatif `mio.*`.
- `0003_mio_durable_conversations.sql` suppose déjà l'existence de `mio.projects(id, owner_id)` et de la structure propriétaire de base.
- `0004_mio_request_idempotency.sql` ajoute l'index d'idempotence aux messages ; elle ne crée pas les tables de fondation.
- Les migrations de fondation exactes de `mio.projects`, `work_items`, `dossiers`, `memories`, `sources`, `documents` et `activity` ne sont donc pas reconstructibles à partir des quatre fichiers actuellement versionnés sans hypothèses supplémentaires.

## 6. Décision technique

- Ne pas appliquer `0001` ou `0002` sur un futur projet Mio.
- Ne pas fabriquer des types, triggers, politiques ou clés étrangères manquants.
- Récupérer les sources SQL exactes validées dans un emplacement exclusivement Mio ou obtenir une exportation de schéma d'une base exclusivement Mio autorisée.
- Comparer ensuite chaque migration au présent contrat, faire une revue RLS/Storage, puis exécuter les tests d'intégration sur cette seule base dédiée.
- Le code a été durci avec un contrôle optimiste par enregistrement : lecture de `updated_at`, UPDATE conditionnel sur l'ancienne version, écriture d'une version strictement supérieure, INSERT sans upsert pour les nouvelles lignes, et file d'attente des sauvegardes au sein d'un même onglet.
- Cette protection est une comparaison atomique par ligne si la colonne `updated_at` du schéma réel correspond au contrat. Elle n'est pas une transaction atomique couvrant tout le workspace : un conflit sur un enregistrement peut survenir après que des lignes précédentes ont été enregistrées.
- Les tests réels multi-appareils, la validation de précision/trigger `updated_at`, les transactions multi-lignes et la récupération après conflit restent à effectuer sur une base dédiée. Ne pas déclarer la synchronisation multi-appareils entièrement validée avant ces tests.
