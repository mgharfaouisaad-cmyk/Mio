# Mio — modèle de données Benchmark isolé

Date : 2 janvier 2027  
Statut : proposition de conception seulement ; aucune migration n'est appliquée.

## 1. Périmètre

Le catalogue Benchmark reste un snapshot public versionné embarqué dans Mio. Les études, invitations, entreprises participantes, observations, revues, agrégats, scores privés et rapports doivent être stockés uniquement dans le schéma `mio`, jamais dans les tables `public.benchmark_*` du projet partagé.

Le modèle doit respecter les frontières actuelles de Mio :
- chaque ligne métier porte `owner_id` ;
- chaque ressource liée à un projet porte `project_id` nullable ;
- les références de projet utilisent une FK composite `(project_id, owner_id) -> mio.projects(id, owner_id)` ;
- RLS authentifié par propriétaire, avec contrôle explicite du projet dans les API ;
- aucun accès direct au schéma `public` Benchmark, aucun service-role dans le navigateur.

Audit du backend existant : 10 tables dans `mio`, toutes avec `owner_id`, 8 avec `project_id`, RLS activé sur les 10 ; les FK composites projet/propriétaire sont déjà le modèle de référence. Aucune table Benchmark n'existe encore dans `mio`.

## 2. Entités proposées

### `mio.benchmark_studies`
- identité : `id`, `owner_id`, `project_id` nullable ;
- définition : `name`, `description`, `catalog_version`, `industry_code`, `country_code`, `visibility` (`private|aggregated`) ;
- période : `period_start`, `period_end`, `minimum_cohort_size` ;
- cycle : `status` (`draft|collecting|analyzing|published|archived`), timestamps ;
- invariants : dates valides, seuil non inférieur à 10 à l'exécution, transitions contrôlées par le service de domaine.

### `mio.benchmark_subjects`
- organisation participante gérée par le propriétaire de l'étude : `id`, `owner_id`, `name`, `industry_code`, `country_code`, `size_band`, `currency` ;
- ne pas stocker de contact personnel dans cette table ;
- conserver les informations d'identité séparées des agrégats et des rapports publics.

### `mio.benchmark_study_subjects`
- lien étude/organisation : `id`, `owner_id`, `study_id`, `subject_id` ;
- statut : `invited|active|completed|withdrawn` ;
- consentements distincts : `participation_consent_status`, `consent_to_aggregate`, `consent_version`, timestamps ;
- invitation : hash du jeton, expiration, utilisation et révocation ; jamais le jeton brut en base ;
- unicité `(study_id, subject_id)` et FKs composites portant `owner_id`.

### `mio.benchmark_observations`
- rattachement : `owner_id`, `study_id`, `study_subject_id`, `request_id` nullable pour idempotence, `metric_code`, `catalog_version`, `metric_definition_version` ;
- mesure : `numeric_value`, `period_start`, `period_end`, `dimensions jsonb`, `dimension_key` canonique ;
- preuve : `source_title`, `source_url` (URL déclarative, jamais récupérée automatiquement) ;
- revue : `verification_status` (`unverified|verified|rejected`), note, reviewer, date ;
- unicité logique par étude/participant/métrique/période/dimension ; empêcher les doublons de mesure ;
- toute modification après vérification doit invalider la revue ou être interdite.

### `mio.benchmark_analysis_runs`
- une analyse immuable par tentative : `owner_id`, `study_id`, `run_id`, `input_fingerprint`, `status`, `methodology_versions jsonb`, compteurs ;
- le fingerprint couvre les observations éligibles, consentements, définitions et versions de méthodes ;
- une nouvelle entrée de données ou revue crée un nouveau run, ne réécrit pas l'ancien.

### `mio.benchmark_aggregate_slices`
- sorties uniquement agrégées : métrique, période, dimensions, secteur/pays/taille/devise, cohorte distincte, moyenne, médiane, P25/P75/P90, écart-type ;
- stocker la version d'agrégation, l'état draft/published et le run source ;
- refuser la publication si la règle globale et le profil activité/métrique ne sont pas approuvés ou si le seuil distinct n'est pas atteint ;
- ne jamais inclure noms, emails, IDs de sujets, URLs de preuve ou valeurs individuelles.

### `mio.benchmark_subject_scores`
- scores individuels strictement privés, visibles uniquement par le propriétaire de l'étude ;
- FK vers le run et le sujet, versions de scoring et de catalogue ;
- jamais exposés dans les agrégats ou dans une API publique ;
- ne pas activer avant validation de la méthode de score.

### `mio.benchmark_reports`
- un rapport par run : `owner_id`, `study_id`, `run_id`, `input_fingerprint`, `status`, `storage_path`, `checksum`, erreurs expurgées ;
- bucket privé dédié, chemin incluant owner/study/run, taille/MIME limités ;
- un rapport completed doit avoir artefact et checksum ; un artefact partiel doit être réconcilié avant retry.

### `mio.benchmark_publications`
- journal d'idempotence : `owner_id`, `study_id`, `run_id`, `input_fingerprint`, `idempotency_key_hash`, état, rapport et agrégats associés ;
- contrainte unique sur propriétaire/étude/clé ;
- finalisation publication et changement de statut dans une transaction atomique ;
- replay de même clé + fingerprint renvoie le résultat déjà publié ; autre fingerprint = conflit.

## 3. Sécurité et isolation

- RLS activé sur chaque table, politiques `authenticated` owner-scoped ; aucune policy `anon`.
- FKs composites avec `owner_id` sur toutes les relations métier afin qu'une ligne ne puisse référencer l'étude ou le sujet d'un autre propriétaire.
- `project_id` est nullable, mais s'il est renseigné, le projet doit appartenir au même propriétaire.
- Les routes utilisent la session Supabase serveur, récupèrent `auth.getUser()`, imposent l'origine sur POST/PATCH/DELETE, vérifient le propriétaire et le projet dans chaque requête.
- Les utilisateurs ne choisissent jamais `owner_id` ; il est dérivé de l'identité authentifiée.
- Les jetons d'invitation sont générés aléatoirement, hachés avant stockage, à usage unique, expirables et révocables.
- Aucun email personnel, token, source URL ou valeur individuelle ne figure dans les réponses agrégées.
- Pas de RPC `SECURITY DEFINER` pour contourner RLS ; toute fonction privilégiée éventuelle devra faire l'objet d'un audit séparé.

## 4. Transactions et concurrence

1. Invitation : création participant + hash de jeton dans une transaction.
2. Soumission : vérification statut/consentement/métrique/période, insertion idempotente de l'observation, audit.
3. Revue : verrouiller l'observation, vérifier reviewer/état courant, écrire décision et note dans la même transaction.
4. Analyse : figer l'input fingerprint et les versions ; calculer uniquement sur observations vérifiées et consentements valides.
5. Agrégation : créer les slices en draft, vérifier les seuils distincts et approbations ; pas de publication partielle.
6. Rapport : génération retryable par run/fingerprint, checksum obligatoire.
7. Publication : verrouiller l'étude et la clé d'idempotence ; vérifier rapport + agrégats ; passer à published atomiquement.

Les retries ne doivent jamais recalculer silencieusement un run déjà publié. Les erreurs doivent laisser l'étude dans un état reprenable.

## 5. Index à prévoir

- `benchmark_studies(owner_id, project_id, status, updated_at desc)` ;
- `benchmark_study_subjects(owner_id, study_id, participation_status)` ;
- `benchmark_observations(owner_id, study_id, metric_code, period_start, period_end)` ;
- index unique observation par participant/métrique/période/dimension ;
- `benchmark_analysis_runs(owner_id, study_id, run_id)` unique ;
- `benchmark_aggregate_slices(owner_id, study_id, run_id, status)` ;
- `benchmark_reports(owner_id, study_id, run_id)` unique ;
- `benchmark_publications(owner_id, study_id, idempotency_key_hash)` unique.

## 6. Décisions à maintenir ouvertes

- Les invitations et la saisie externe doivent-elles être accessibles via un portail sans compte Mio, ou exiger un compte participant ? Aucun choix n'est codé.
- Le propriétaire d'étude reste-t-il seul reviewer, ou faut-il un rôle d'administrateur plateforme avec audit et séparation des tâches ?
- La durée de conservation des observations et preuves doit être fixée avant collecte réelle.
- La portée des projets Mio (étude personnelle ou étude partagée par une équipe) doit être tranchée avant d'ajouter un rôle collaborateur.
- La méthode de normalisation de chaque métrique doit être approuvée par la gouvernance Benchmark ; aucune formule n'est inventée par Mio.

## 7. État

Ce document n'est pas une migration SQL. Aucun objet n'a été créé dans Supabase, aucune donnée n'a été écrite, aucun bucket n'a été créé. La suite sûre est de transformer ce modèle en migration locale candidate et en tests statiques RLS/FK, puis de faire relire les contrats avant toute demande d'autorisation d'application distante.


## 8. Contrôle des privilèges par défaut du schéma Mio

L'audit PostgreSQL a relevé un privilège par défaut `authenticated=arwd` pour les nouvelles tables du schéma `mio` (INSERT, SELECT, UPDATE, DELETE). Une simple absence de politique RLS d'écriture ne doit donc pas être considérée comme une révocation de privilèges.

Le candidat `supabase/mio/candidates/0006_mio_benchmark_foundation.sql` :
- active RLS et crée uniquement des politiques SELECT owner-scoped ;
- révoque explicitement INSERT/UPDATE/DELETE de `authenticated` sur les neuf tables ;
- accorde explicitement SELECT ;
- n'accorde rien à `anon` et ne crée aucune fonction SECURITY DEFINER.

C'est volontairement une fondation en lecture seule. Les écritures ne seront autorisées qu'après définition des routes owner/project-scoped et de transactions ou RPC invoker/contrôlées qui protègent les transitions de cycle de vie, la revue, l'idempotence et la publication. Le candidat reste non appliqué et ne doit pas être considéré comme prêt pour production.


## 8. Candidate SQL locale — 2 janvier 2027

Une candidate non appliquée existe désormais dans `supabase/mio/candidates/0006_mio_benchmark_foundation.sql`. Elle matérialise les neuf tables décrites plus haut, les FKs composites owner/study/project, les contraintes de consentement, de revue, de confidentialité, d'idempotence et de checksum, les index, RLS et les triggers updated_at réutilisant `mio.set_updated_at()`.

Garde-fous spécifiques à cette candidate :
- transaction SQL unique ;
- aucun objet `public.benchmark_*`, aucun accès anon, aucun SECURITY DEFINER, aucun bucket ;
- politiques SELECT owner-scoped uniquement ;
- révocation explicite de INSERT/UPDATE/DELETE à authenticated, car l'audit des default privileges du schéma mio a confirmé un ACL par défaut `authenticated=arwd` pour les nouvelles tables ;
- SELECT accordé à authenticated, aucune route de mutation créée ;
- candidate encore non applicable : les contrôles métier de transition, de méthode approuvée et de publication doivent être portés par des écritures serveur contrôlées avant d'ouvrir les droits DML.

Le test statique `scripts/test-mio-benchmark-schema-candidate.mjs` vérifie la structure, l'isolation, les FKs, le RLS, la révocation des droits d'écriture, les contraintes critiques et l'équilibre lexical SQL. Ces tests statiques ne remplacent pas une exécution PostgreSQL sur une base de test isolée.

**Important :** le fichier 0006 reste une candidate de conception, pas une migration autorisée. La divergence du baseline local/distant documentée dans `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md` doit être résolue avant toute application, même en environnement Preview.


## 9. Horodatage et cycle de vie du candidat SQL

Le candidat ajoute des triggers `BEFORE UPDATE` sur les six tables mutables qui portent `updated_at`, en réutilisant `mio.set_updated_at()`. La fonction existante a été lue en lecture seule : elle est invoker (pas SECURITY DEFINER), utilise un `search_path` vide et met `new.updated_at` à l'heure PostgreSQL.

Les tables d'analyse, agrégats et scores sont des snapshots de run et ne possèdent pas de champ `updated_at`. Cela évite de suggérer qu'un résultat historique peut être modifié en place.
