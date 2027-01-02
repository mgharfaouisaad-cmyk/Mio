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

## Inventaire structurel complémentaire

Le relevé PostgreSQL des contraintes confirme :
- clés primaires sur les dix tables ;
- FK owner vers auth.users ;
- FK composites owner/project pour activity, conversations, documents, dossiers, memories, sources et work_items ;
- FK composites owner/source ou owner/dossier sur les objets concernés ;
- FK composite conversation_messages → conversations avec cascade ;
- contraintes CHECK sur statuts, types, tailles, protocoles d'URL, priorité et valeurs non vides ;
- index uniques composites (id, owner_id) là où ils sont requis pour les FK d'appartenance, et index de lecture owner/project/status/updated_at ;
- index unique partiel d'idempotence des messages utilisateur sur owner_id + metadata.request_id.

Les triggers observés sont : mise à jour updated_at sur projects/dossiers/memories/profiles/work_items via mio.set_updated_at(), et mise à jour de conversations après insertion d'un message via mio.touch_conversation_updated_at(). Le journal activity est alimenté par les routes applicatives, pas par un trigger universel constaté dans cet inventaire.

Les dix politiques RLS restent owner-scoped pour authenticated. Les tables conversations et conversation_messages ont leurs politiques dédiées ; activity distingue insert et select. Aucun rôle anon n'est inclus.

## Limite de reconstruction

Les relevés décrivent l'état actuel, mais ne prouvent pas l'historique de chaque contrainte ni les définitions exactes des migrations distantes. La reconstruction doit préserver l'état observé et être testée sur une base de test isolée avant toute application. Les fonctions/trigger, privilèges de schéma et grants doivent être comparés séparément ; ne pas inférer leur définition à partir du seul nom.


## Mise en quarantaine de la candidate Benchmark

Le SQL Benchmark a été déplacé hors du répertoire de migrations vers `supabase/mio/candidates/0006_mio_benchmark_foundation.sql`. Le fichier ne peut donc plus être pris pour une migration numérotée à appliquer par erreur dans cette séquence locale. Le test statique lit désormais le chemin de candidate. Les migrations 0001 à 0005 restent non réconciliées ; ne pas les pousser en bloc vers le projet distant.


L'instantané descriptif des colonnes, contraintes, index, RLS, grants, fonctions et triggers relevés est consigné dans `docs/MIO_SCHEMA_BASELINE_SNAPSHOT.md`. Il décrit l'état actuel, sans prétendre reconstituer le SQL historique exact.


## Relevé complémentaire — état Supabase et avertissements, 2 janvier 2027

Un nouvel inventaire en lecture seule a été effectué sur le projet Supabase partagé `thrgplygafnwuntqyqoq`.

- L'historique distant contient 50 migrations observées, dont les six migrations Mio déjà listées ci-dessus (fondation workspace, grants owner-scoped, exposition du schéma, limites bucket, conversations durables, idempotence).
- L'inventaire détaillé du schéma `mio` retrouve les dix tables attendues, toutes avec RLS activé et zéro ligne au moment du relevé.
- Les deux politiques RLS des conversations et messages déclenchent toujours l'avertissement `auth_rls_initplan` ; la candidate 0005 propose l'optimisation avec `(select auth.uid())`, mais elle n'est pas confirmée appliquée. Ne pas l'appliquer avant réconciliation du baseline et test sur une base isolée.
- Les advisors signalent également quatre fonctions SECURITY DEFINER publiques accessibles à `anon`, sept fonctions SECURITY DEFINER accessibles à `authenticated`, et la protection des mots de passe compromis désactivée. Ces objets relèvent de Benchmark/EnterOS ou de la configuration Auth partagée ; ils ne sont pas modifiés dans le périmètre Mio. Toute remédiation doit être auditée et autorisée séparément pour éviter une régression des autres produits.
- Les avertissements sur les fonctions publiques ne prouvent pas à eux seuls une vulnérabilité exploitable : les corps, contrôles de jetons, search_path, grants et chemins d'appel doivent être audités individuellement. Aucune révocation de privilège n'a été effectuée.
- La reconstruction canonique des migrations Mio reste bloquée par l'absence, dans le dépôt, des sources exactes de toutes les migrations distantes. L'état de schéma actuel ne suffit pas à prouver l'ordre ni les opérations exactes qui l'ont produit.

Aucun DDL, DML, changement de privilège, changement Auth, changement de bucket ou déploiement n'a été effectué pendant ce relevé.
