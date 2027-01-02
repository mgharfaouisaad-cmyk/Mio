# Mio — snapshot vérifié du schéma distant

Date de relevé : 2 janvier 2027
Projet Supabase : GENESIS/Mio, ref thrgplygafnwuntqyqoq
Nature : lecture seule ; instantané descriptif, pas un script de migration.

## 1. Schéma et tables

Le schéma mio existe. authenticated possède USAGE ; anon ne possède pas USAGE. Dix tables de type ordinary table ont été relevées : activity, conversation_messages, conversations, documents, dossiers, memories, profiles, projects, sources et work_items.

Les dix tables appartiennent à postgres, RLS est activé sur chacune, FORCE ROW LEVEL SECURITY est désactivé sur chacune. Aucun objet benchmark_* n'existe dans mio au relevé.

## 2. Principes de structure

- owner_id est présent et NOT NULL sur toutes les tables, sauf profiles où owner_id est la clé primaire et NOT NULL.
- Les références owner vers auth.users sont en ON DELETE CASCADE.
- Les relations project_id/owner_id utilisent des FK composites vers mio.projects(id, owner_id), généralement avec SET NULL sur project_id.
- Les relations dossier/source utilisent aussi des FK composites incluant owner_id.
- conversation_messages référence conversations par (conversation_id, owner_id) avec ON DELETE CASCADE.
- Les contraintes CHECK couvrent les statuts, types, limites de longueur, protocoles d'URL, priorité, valeurs non vides et bornes de taille.

## 3. Index et idempotence

- Index owner/project/status/updated_at sur les listes principales.
- Index de fil sur conversation_messages(conversation_id, created_at).
- Index unique composites (id, owner_id) sur projects, conversations, dossiers et sources pour les FK composites.
- Index unique sur documents.storage_path.
- Index unique partiel mio_conversation_messages_request_id_uidx sur (owner_id, metadata->>'request_id') pour les messages role=user ayant request_id.

## 4. RLS et privilèges

- Toutes les tables ont des politiques authenticated owner-scoped.
- activity distingue INSERT et SELECT ; conversations et conversation_messages ont chacun une politique ALL owner-scoped ; les autres tables ont des politiques SELECT/INSERT/UPDATE/DELETE séparées.
- Aucune politique anon n'a été relevée.
- authenticated possède SELECT/INSERT/UPDATE/DELETE sur les dix tables.
- service_role possède SELECT/INSERT/UPDATE/DELETE sur activity, documents, dossiers, memories, profiles, projects, sources et work_items ; les privilèges sur conversations et conversation_messages n'ont pas été relevés pour service_role dans le contrôle role_table_grants.
- Les default privileges dans mio, grantés par postgres, attribuent authenticated=arwd sur les nouvelles tables et authenticated=rU sur les nouvelles séquences. Toute nouvelle table sensible doit donc révoquer explicitement les écritures si elle n'est pas encore prête.

## 5. Fonctions et triggers observés

- mio.set_updated_at() est un trigger function qui écrit new.updated_at := pg_catalog.now() ; search_path vide.
- Triggers BEFORE UPDATE utilisant set_updated_at sur projects, dossiers, memories, profiles et work_items.
- mio.touch_conversation_updated_at() met à jour conversations.updated_at après INSERT d'un message ; search_path mio.
- Trigger AFTER INSERT sur conversation_messages utilisant touch_conversation_updated_at.
- activity ne montre pas de trigger universel dans le relevé ; l'activité est écrite par les routes applicatives.

## 6. Historique de migrations distant

Les versions Mio visibles dans supabase_migrations.schema_migrations :
- 20261229213026 create_mio_workspace_foundation
- 20261229213210 grant_authenticated_owner_scoped_mio_access
- 20261229213259 expose_mio_schema_to_authenticated_data_api
- 20261230001011 harden_mio_private_document_bucket_limits
- 20261230104848 mio_durable_conversations
- 20261230205345 mio_request_idempotency

Le projet possède aussi des migrations GENESIS Benchmark et EnterOS antérieures. Elles ne doivent pas être modifiées dans le cadre du portage Mio.

## 7. Limites et suite

Cet instantané décrit l'état actuel, pas la chronologie exacte de création de chaque contrainte. Le SQL source des migrations distantes historiques n'a pas été récupéré par l'inventaire. Le dossier local supabase/mio/migrations contient des fichiers dont les numéros/noms ne correspondent pas aux versions distantes ; 0001/0002 visent notamment public.gc_*.

Avant d'appliquer toute migration, il faut reconstruire une baseline locale cohérente, la comparer à cet instantané et la tester sur une base isolée. La candidate Benchmark est conservée hors du dossier migrations et reste SELECT-only. Aucun DDL n'a été exécuté pour produire cet instantané.