# Mio — audit des migrations, dépendances et capacités Benchmark / EnterOS

Date : 31 décembre 2026
Branche cible de documentation : `mio-core`
Périmètre : audit en lecture seule des sources du dépôt et des têtes de PR #13 / #14. Aucune migration distante, aucun secret, aucune base et aucune ressource d'un autre projet n'ont été modifiés.

## 1. Synthèse exécutive

| Domaine | Constat | Décision |
|---|---|---|
| Fondations SQL Mio | Les migrations retrouvées ne créent pas la totalité du schéma applicatif `mio.*`. Les deux premières créent l'ancien modèle `public.gc_*`, alors que 0003/0004 ciblent `mio.*`. | Ne rien appliquer. Obtenir ou reconstruire à partir d'une source de schéma autorisée la fondation exacte, puis revue SQL/RLS/Storage. |
| Conversations | 0003/0004 couvrent les conversations, les messages, RLS, FK propriétaire et index request_id, mais supposent que `mio.projects` existe déjà. | Conserver ces migrations comme modules dépendants, pas comme bootstrap autonome. |
| Storage Mio | Le contrat applicatif attend `mio-private-documents`; l'ancienne migration crée `genesis-core-private`. | Migration bucket/policies Mio manquante à valider. Ne pas réutiliser le bucket historique. |
| Dépendances | `package.json` utilise des plages semver et aucun lockfile npm/pnpm/yarn/bun n'a été trouvé à la racine de la branche. Vercel avait signalé une vulnérabilité modérée, une élevée et un script d'installation tesseract.js non autorisé. | Audit reproductible impossible sans lockfile. Ne pas faire de mise à jour aveugle. |
| Benchmark | Catalogue métrique, règles de comparabilité, audit de méthodologie et garde de publication présents dans les changements PR #13/#14. | Adapter en lecture seule dans Mio, avec provenance et statut de validation. |
| EnterOS | Orchestration de missions, file de tâches, worker MOCK, approbations, budgets et registre de sources présents dans les changements PR #13. | Réutiliser d'abord les contrats et le mode MOCK. Ne pas activer LIVE. |

## 2. Séquence SQL Mio — état réel et ordre de dépendances

### 2.1 Sources identifiées

- `supabase/mio/migrations/0001_genesis_core.sql`
- `supabase/mio/migrations/0002_mio_provenance_and_activity.sql`
- `supabase/mio/migrations/0003_mio_durable_conversations.sql`
- `supabase/mio/migrations/0004_mio_request_idempotency.sql`
- `docs/MIO-SCHEMA-CONTRACT-DRAFT.md`

### 2.2 Incompatibilité de fondation

- 0001 crée `public.gc_projects`, `gc_dossiers`, `gc_work_items`, `gc_memories`, `gc_documents` et `gc_activity`.
- 0002 ajoute provenance, triggers d'activité et colonnes à ces tables `gc_*`.
- L'application Mio actuelle interroge le schéma `mio` et attend `projects`, `work_items`, `dossiers`, `memories`, `sources`, `documents`, `activity`, `conversations` et `conversation_messages`.
- 0003 crée uniquement `mio.conversations` et `mio.conversation_messages`, avec une FK vers `mio.projects(id, owner_id)`. Il ne crée ni le schéma `mio`, ni la table `mio.projects`, ni la contrainte unique correspondante sur `(id, owner_id)`.
- 0004 ajoute l'index unique partiel d'idempotence sur les messages user. Il dépend donc de 0003 et de la fondation `mio.*`.

**Conséquence :** l'exécution de 0003 sur une base vide échouera si le schéma et la fondation `mio.projects` n'existent pas. L'exécution de 0001/0002 ne corrige pas ce manque : elle crée un autre modèle de données.

### 2.3 Ordre cible, sous réserve de sources exactes

1. Bootstrap du schéma Mio, privilèges `USAGE`, tables de fondation et contraintes propriétaires composites.
2. Index et fonctions/triggers `updated_at` nécessaires au repository, avec comportement monotone compatible avec le contrôle optimiste de synchronisation.
3. RLS par table, grants explicites et tests négatifs à deux propriétaires.
4. Bucket privé `mio-private-documents`, limites MIME/taille, politiques Storage liées à `auth.uid()` et au préfixe propriétaire.
5. Migration de conversations 0003 après vérification de ses prérequis.
6. Migration d'idempotence 0004.
7. Contrôles de sécurité (policies, privilèges, vues, fonctions SECURITY DEFINER), puis tests d'intégration.

Cet ordre est un plan de dépendances, pas un script à exécuter. Les types SQL, valeurs par défaut, suppressions en cascade, index et politiques des tables de fondation restent à obtenir d'une source fiable.

### 2.4 Risques de sécurité repérés dans l'ancien modèle

- 0001 crée `public.gc_is_project_owner(uuid)` en `SECURITY DEFINER` sans révocation explicite de l'EXECUTE à PUBLIC/anon/authenticated.
- 0002 crée `public.gc_record_activity()` en `SECURITY DEFINER`, également sans révocation explicite de l'EXECUTE.
- Les fonctions `SECURITY DEFINER` exposées dans `public` doivent être revues et ne doivent pas être reprises telles quelles. Ne pas utiliser ces anciennes migrations pour initialiser Mio.
- Le bucket historique `genesis-core-private` ne correspond pas au bucket privé attendu par Mio.

### 2.5 Contrôles d'acceptation SQL requis

- Deux utilisateurs A/B : A ne peut ni lire, ni modifier, ni supprimer les lignes ou objets de B.
- Impossible de créer une ligne enfant rattachée à un projet, dossier ou source d'un autre propriétaire.
- Les conversations et messages sont strictement liés au même owner via FK composite et RLS.
- Deux requêtes concurrentes de même `request_id` ne créent qu'un seul message utilisateur et un seul rejeu autorisé dans le bon fil/projet.
- Deux appareils modifiant la même ligne produisent un conflit explicite, sans écrasement silencieux.
- Un changement d'`updated_at` est strictement monotone même à l'intérieur de la précision de l'horloge SQL.
- Upload, lecture signée, suppression et nettoyage des objets orphelins testés sur le bucket Mio.
- Vérifier `USAGE` du schéma, grants Data API, RLS, policies Storage et toutes les fonctions privilégiées.

## 3. Audit des dépendances

### 3.1 Manifest observé

Dépendances déclarées dans `package.json` :
- `next ^15.5.0`
- `react ^19.1.0`, `react-dom ^19.1.0`
- `@supabase/ssr ^0.7.0`, `@supabase/supabase-js ^2.57.0`
- `lucide-react ^0.468.0`
- `officeparser 8.9.1`
- TypeScript `^5.8.3`, types Node/React en plages semver.

Le champ `engines` exige Node >=22.23.4 <23, >=24.22.1 <25 ou >=26.12.1.

### 3.2 Reproductibilité et alertes

- Aucun `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock` ou `bun.lockb` n'a été trouvé à la racine de `mio-core`.
- Les plages semver autorisent la résolution de versions différentes selon la date et l'environnement de build.
- Le dernier signalement Vercel consulté faisait état d'une vulnérabilité modérée, d'une vulnérabilité élevée et d'un script d'installation `tesseract.js@7.0.0` non autorisé.
- Sans lockfile ni arbre de dépendances exact, les paquets vulnérables, versions transitives, chemins de dépendance et correctifs minimaux ne peuvent pas être attribués avec fiabilité.

### 3.3 Actions requises avant remédiation

1. Générer et committer un unique lockfile correspondant au gestionnaire utilisé en CI/Vercel.
2. Capturer `npm audit --json` (ou l'équivalent du gestionnaire réellement utilisé) sur cet arbre verrouillé.
3. Identifier pour chaque advisory : package direct/transitif, version affectée, version corrigée, chemin, impact runtime et disponibilité d'un correctif non cassant.
4. Examiner pourquoi `tesseract.js` est installé via la chaîne documentaire, et si son script est réellement nécessaire au runtime de Mio.
5. Tester extraction PDF/DOCX/XLSX/PPTX et build après chaque mise à jour ciblée.
6. Éviter `npm audit fix --force` et les mises à niveau majeures automatiques.

Aucune dépendance n'a été modifiée durant cet audit.

## 4. Matrice des capacités à intégrer dans Mio

Échelle de maturité : **présent dans le code** ne signifie pas **validé en production**. Les changements PR #13/#14 ont été lus à partir de leurs têtes de PR ; cela ne vaut ni merge, ni déploiement, ni preuve d'exécution sur une base active.

| Capacité | Source actuelle observée | Maturité / limites | Adaptateur cible Mio | Tests d'acceptation |
|---|---|---|---|---|
| Catalogue de métriques | Benchmark : `benchmark_metric_catalog` | Schéma référencé par les migrations ; couverture métier réelle à inventorier | `BenchmarkCatalogReader` read-only | Catalogue paginé, filtres, version et provenance |
| Règles de comparabilité | `benchmark_metric_comparison_rules` | Règles versionnées : unité canonique, dénominateur, normalisation, granularité, dimensions, échantillon, méthodologie | `BenchmarkMethodologyReader` | Refuser les comparaisons avec règles absentes/inactives |
| Audit méthodologique | `benchmark_metric_methodology_audit()` | Signale les blockers et « ready_for_human_review » ; ne valide pas automatiquement | `BenchmarkAuditAdapter` | Résultats reproductibles, blockers explicites, aucune approbation automatique |
| Garde de publication | Trigger `benchmark_guard_aggregate_publication` | Bloque publication sans règle active approuvée ; ne remplace pas l'audit des données d'un agrégat | Règle de sécurité côté source | INSERT/UPDATE published refusés si non approuvés |
| Registre des sources | EnterOS : `enteros_sources`, `enteros_source_readiness()` | Statuts, scope, trust score, fraîcheur, expiration, hash ; score non nul ne prouve pas la vérité | `EvidenceRegistryReader` | Propriétaire isolé, source périmée/indisponible clairement signalée |
| Décomposition de mission | `enteros_prepare_mock_plan` | Plan MOCK à cinq étapes : inventaire, qualité, risques, opportunités, synthèse | `MissionPlannerAdapter` | Plan déterministe, étapes traçables, version et idempotence |
| File d'exécution | `enteros_task_queue` | États, tentatives, plan/étape, exécution différée | `ExecutionQueueAdapter` | Claim concurrent unique, reprise, timeout et tâches bloquées |
| Worker MOCK | `Enteros-worker` | Produit explicitement un résultat simulé, zéro appel IA payant, zéro action externe | `MockExecutionAdapter` | Toute sortie porte `simulated=true`, aucune preuve métier inventée |
| Contrôle d'approbation | `enteros_decide_approval`, champs approval_status | Décision propriétaire ; séparation des rôles/approbateur distinct non démontrée | `ApprovalGate` Mio | Aucun outil LIVE sans approbation explicite et vérifiable |
| Contrôle budgétaire | `enteros_runtime_controls`, `enteros_cost_ledger`, RPC approve/reserve/settle/release | Plafonds tâche/jour/mois et ledger présents ; le worker livré est MOCK, pas un exécuteur LIVE complet | `BudgetGuard` | Réservations atomiques, idempotentes, plafonds et rapprochement exact |
| Planification/dispatch | Cron `enteros-safe-mock-dispatch` + Edge Function | Dispatcher MOCK planifié ; état bloqué après crash à auditer (lease/reaper) | `SchedulerAdapter` | Reprise des tâches running expirées, absence de double exécution |
| Journal d'activité | `enteros_activity_logs` et résultats queue | Log d'activité écrit après résultat ; échec du log actuellement seulement journalisé | `ExecutionEvidenceWriter` | Journal durable ou échec visible, corrélation mission/plan/étape |
| Rapport explicable | Étape `executive_synthesis`, méthodologie Benchmark | Modèle de livrable décrit, pas une preuve que le rapport métier complet existe | `EvidenceReportBuilder` | Séparer observé, inféré, hypothèse, inconnu et simulation |

## 5. Risques techniques prioritaires avant intégration

### P0 — fondation et sécurité
- Ne pas brancher Mio sur la base partagée Benchmark/EnterOS.
- Obtenir le schéma de fondation Mio et ses migrations source exactes.
- Revoir les anciennes fonctions SECURITY DEFINER du modèle `gc_*`.
- Verrouiller les dépendances avec un lockfile et produire un audit d'advisories exact.

### P1 — fiabilité EnterOS
- Le worker peut laisser une tâche `running` si le processus est interrompu après le claim et avant l'enregistrement final ; prévoir lease, heartbeat et reaper idempotent.
- Le log d'activité est actuellement secondaire : son échec est seulement loggé. Décider si l'absence de preuve doit faire échouer la tâche ou créer un état d'alerte durable.
- La séparation des rôles entre demandeur et approbateur n'est pas prouvée par les RPC examinées.
- Le ledger est une fondation de contrôle de coût, pas la preuve d'un chemin LIVE complet. Le mode LIVE reste désactivé.

### P1 — qualité Benchmark
- « ready_for_human_review » ne doit jamais être interprété comme « approved ».
- La correction du plancher d'échantillon dans la seconde migration PR #14 retire le blocage automatique `minimum_sample_size < 10`; l'acceptation métier et les règles de confidentialité doivent être définies séparément avant publication.
- Le trigger de publication vérifie l'existence d'une règle active approuvée, pas à lui seul la validité de toutes les observations sources ni le respect d'un plancher réel sur chaque agrégat.

## 6. Architecture d'intégration proposée

Mio ne se connecte pas directement aux bases des anciens projets. Il consomme des interfaces/adaptateurs versionnés, d'abord en lecture seule :

- `BenchmarkCatalogReader` : catalogue et règles versionnées.
- `BenchmarkAuditAdapter` : audits et comparabilité, avec preuves et blockers.
- `EvidenceRegistryReader` : sources, fraîcheur, confiance et périmètre.
- `MissionPlannerAdapter` : transforme une demande Mio en plan structuré.
- `MockExecutionAdapter` : simulation uniquement.
- `ApprovalGate` + `BudgetGuard` : contrôles centralisés côté Mio avant toute action future.
- `ExecutionEvidenceWriter` : résultat, provenance, coûts, statut simulé/réel et journal.

Chaque résultat transporté vers Mio doit inclure au minimum : `source_project`, `source_record_id`, `source_version`, `observed_at`, `status` (observed/simulated/derived), `confidence`, `limitations` et `approval_state`.

Pas de copie massive des données, pas de partage de secrets, pas d'écriture distante, pas d'activation LIVE.

## 7. Décisions de sortie de cet audit

- Aucun SQL exécuté.
- Aucune base, table, fonction, policy, bucket ou donnée distante modifiée.
- Aucune dépendance mise à jour.
- Aucun merge PR #13/#14/#15, aucun déploiement Production.
- Les prochaines tâches de code sûres : ajouter les contrats TypeScript des adaptateurs en lecture seule, écrire les tests contractuels sur fixtures synthétiques, et ajouter un contrôle de reprise/reaper au worker uniquement dans sa branche d'origine après tests dédiés.
