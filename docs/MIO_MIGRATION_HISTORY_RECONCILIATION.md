# Mio — réconciliation de l'historique des migrations

Date : 2 janvier 2027
Statut : audit en lecture seule ; aucune migration appliquée.

## Constat

Le schéma distant mio a été interrogé via information_schema et pg_policies. Il contient actuellement dix tables de workspace : activity, conversation_messages, conversations, documents, dossiers, memories, profiles, projects, sources et work_items. Les dix ont RLS activé et des politiques authenticated owner-scoped ; aucune politique anon n'a été relevée.

Les relations de projet et de ressources utilisent des FKs composites avec owner_id (par exemple project_id + owner_id vers le projet du même propriétaire). Cette convention est à conserver pour toute future table Benchmark.

L'historique distant supabase_migrations.schema_migrations contient notamment :
- 20261229213026 create_mio_workspace_foundation
- 20261229213210 grant_authenticated_owner_scoped_mio_access
- 20261229213259 expose_mio_schema_to_authenticated_data_api
- 20261230001011 harden_mio_private_document_bucket_limits
- 20261230104848 mio_durable_conversations
- 20261230205345 mio_request_idempotency

## Divergence du dépôt

Le répertoire supabase/mio/migrations contient 0001_genesis_core.sql et 0002_mio_provenance_and_activity.sql qui créent/modifient des tables public.gc_* et mentionnent un projet dédié historique ; ils ne correspondent pas au schéma distant mio.* actuel et leurs versions ne figurent pas dans l'historique distant relevé.

Les fichiers 0003_mio_durable_conversations.sql et 0004_mio_request_idempotency.sql correspondent conceptuellement aux migrations distantes, mais les noms/versions du journal distant sont différents. 0005_mio_rls_initplan_optimization.sql n'apparaît pas dans l'historique distant observé ; il reste une candidate non appliquée.

## Décision de sûreté

- Ne pas appliquer 0001 à 0005 en bloc et ne pas supposer que les numéros locaux représentent l'historique distant.
- Ne pas ajouter une migration Benchmark dans la séquence actuelle avant réconciliation du baseline.
- Garder la proposition Benchmark dans docs/MIO_BENCHMARK_DATA_MODEL.md comme conception seulement.
- Étape préalable : reconstruire un baseline canonique à partir des migrations distantes identifiées et de l'état réel mio, documenter les différences, puis faire vérifier les scripts statiques. Toute application distante restera une action séparée soumise à autorisation explicite.

Aucune ligne métier n'a été lue ou modifiée. Aucune table, policy, extension, bucket ou migration n'a été créée ou appliquée. Aucun objet Benchmark ou EnterOS n'a été touché.