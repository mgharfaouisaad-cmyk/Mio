# GENESIS Benchmark — audit des capacités pour l'intégration dans Mio

Date : 2027-01-02  
Périmètre : lecture du dépôt `mgharfaouisaad-cmyk/Mio`, branche `main` (Benchmark historique) et comparaison avec `mio-logical-isolation` (noyau Mio).  
Aucune ressource Supabase, donnée métier, migration distante ou déploiement n'a été modifié.

## 1. Résultat exécutif

Le code de GENESIS Benchmark est présent dans la branche `main` du dépôt actuellement nommé `Mio`. La branche `mio-logical-isolation` conserve encore une partie substantielle de ces pages, RPC clients, migrations et de la fonction Edge de publication. Le nom actuel du dépôt ne suffit donc pas à établir une séparation réelle entre les deux produits.

L'intégration dans Mio doit porter sur les capacités, les règles métier et les méthodes vérifiables, pas sur une fusion de branches, de tables, de secrets, de clients Supabase ou d'infrastructures. La frontière technique déjà définie reste : données Mio dans le schéma `mio`; Benchmark historique dans `public`. Mio ne doit pas appeler les RPC Benchmark ni lire/écrire directement les tables Benchmark.

## 2. Capacités identifiées dans le code

### A. Référentiel sectoriel et taxonomie
- Taxonomie hiérarchique : secteur, sous-secteur, activité et métier.
- Classification annoncée par l'interface : ISIC Rev.4 ; 21 secteurs racines affichés par la page pilote.
- Libellés localisés, descriptions, codes, ordre et état actif.
- Recherche dans le référentiel et navigation parent/enfant.
- Source consultée : `src/app/dashboard/catalogue/page.tsx`, `src/app/dashboard/pilot/page.tsx`.

### B. Catalogue de métriques
- Catalogue global de métriques : code, nom, catégorie, description, unité, type de valeur, direction de performance et métadonnées.
- Association secteur/activité ↔ métrique avec pertinence (essentielle/importante/optionnelle), exigence de profil et note méthodologique.
- Profil méthodologique par activité et métrique : statut de revue, normalisation, unité canonique, dénominateur, granularité de période et taille minimale d'échantillon.
- La page affiche les formules disponibles dans les métadonnées.
- Source : `src/app/dashboard/catalogue/page.tsx`.

### C. Profil de comparabilité d'une organisation
- Identité et activité, pays/région/ville, taille, devise.
- Effectif, tranche ou montant de chiffre d'affaires et année financière.
- Capacité opérationnelle, unité, modèle économique, site web et année de création.
- Fonction de readiness qui expose dimensions manquantes, pourcentage de complétude et compatibilité comparative.
- Le chiffre d'affaires exact est présenté comme facultatif dans l'interface ; une tranche peut suffire.
- Sources : `src/app/dashboard/company/page.tsx`, migration `20261215204407_benchmark_company_comparison_profiles_v1.sql`, RPC `benchmark_save_company_profile` dans `20261215204453_benchmark_company_profile_registration_rpc_v1.sql`.

### D. Études et programme pilote
- Création et suivi d'études, invitations d'entreprises, réutilisation de profils existants et suivi des statuts.
- Consentement de participation distinct du consentement à l'agrégation.
- Journal de consentement avec version et date de réponse.
- Seuil de cohorte du pilote resserré à 10–100 entreprises dans `docs/sql/20261215194200_tighten_pilot_cohort_and_table_grants.sql`.
- Garde-fou DB sur les périodes d'observation, alignées sur la période de l'étude.
- Sources : `src/app/dashboard/pilot/page.tsx`, `src/app/pilot/respond/page.tsx`, migrations `20261215201000_*`, `20261215201500_*`, `20261215202000_*`, `docs/sql/20261215193305_create_pilot_program_foundation.sql`.

### E. Portail participant et collecte de preuves
- Portail participant à jeton, séparé de l'espace propriétaire.
- Le SQL consulté indique que les jetons sont stockés sous forme de hash SHA-256, avec expiration/révocation et accès direct aux tables refusé.
- Soumission d'observations avec métrique, période, valeur et source ; les nouvelles observations arrivent en statut non vérifié.
- Le responsable du programme peut vérifier ou rejeter les observations avant calcul.
- Sources : `src/app/pilot/respond/page.tsx`, `src/app/pilot/submit/page.tsx`, migration `20261215203000_participant_self_service_portal.sql`, `src/app/dashboard/pilot/page.tsx`.

### F. Comparabilité, agrégation, scoring et rapports
- Matching hiérarchique : une activité descendante peut être incluse dans le périmètre d'un secteur parent.
- Éligibilité conditionnée par le statut de participation, le consentement d'agrégation, le pays, la taille et la complétude du profil.
- Calculs d'agrégats : moyenne, médiane, P25, P75, P90 et taille de cohorte, tels qu'exposés dans le modèle de rapport.
- Scores individuels : percentile, score de performance, médiane comparative et écart en pourcentage.
- Le code de migration versionne la méthodologie d'agrégation en 1.3 et le scoring en 1.2.
- Sources : `src/app/dashboard/reports/page.tsx`, migrations `20261215204933_*`, `20261215205234_*`, `20261215210026_*`, `20261215210137_*`.

## 3. Contrôles de sécurité déjà visibles

- Plusieurs RPC métier sont déclarées `SECURITY INVOKER` et accordées uniquement à `authenticated`, avec contrôles du propriétaire via `auth.uid()`.
- Les tables de programme pilote ont des politiques RLS owner-scoped ; les droits anon sont révoqués dans le SQL consulté.
- Le portail participant repose sur des fonctions token-scoped et des tables de jetons non accessibles directement.
- La fonction Edge de publication valide le Bearer token via `auth.getUser()`, contrôle que l'étude appartient à l'utilisateur, exige la visibilité agrégée, vérifie le readiness, puis déclenche scoring, agrégation et rapport.
- La fonction Edge utilise une clé service-role uniquement côté serveur pour l'agrégation. Elle ne doit jamais être réutilisée dans le navigateur ou dans Mio.

## 4. Lacunes et risques à résoudre avant toute réutilisation

1. **Reproductibilité incomplète :** les migrations présentes dans le dépôt sont principalement des extensions tardives. Les définitions de base de plusieurs fonctions appelées par le moteur (notamment calcul, scoring, readiness et génération de rapport) ne sont pas disponibles comme migrations initiales autonomes dans l'arborescence consultée. Certaines migrations modifient dynamiquement des définitions via `pg_get_functiondef` et remplacement de chaînes ; elles dépendent donc d'une version préalable précise.
2. **Pas de portage algorithmique validé :** les pages et contrats d'API révèlent les entrées/sorties, mais ne suffisent pas à reconstruire les formules complètes ni leurs invariants.
3. **Publication à auditer davantage :** la fonction Edge a un CORS `*` et un chemin de publication multi-étapes. L'authentification et le contrôle propriétaire sont présents, mais les scénarios de concurrence, d'idempotence, de limitation de débit et de compensation après échec doivent être vérifiés sur les définitions complètes du moteur.
4. **Données sensibles :** les profils peuvent contenir des données financières et opérationnelles. Toute capacité reprise dans Mio doit conserver minimisation, consentement, vérification, seuils d'anonymisation et séparation des propriétaires.
5. **Résidus d'architecture dans la branche Mio :** `mio-logical-isolation` contient encore les pages `/dashboard/*`, `/pilot/*`, la fonction `genesis-benchmark-publish` et les migrations Benchmark `public`. Leur présence n'autorise pas leur usage par le noyau Mio ; ils constituent un périmètre legacy à isoler explicitement, sans suppression précipitée.

## 5. Découpage recommandé pour Mio

| Capacité | Forme cible dans Mio | Condition préalable |
|---|---|---|
| Taxonomie sectorielle | Référentiel versionné, consultable par Mio | Export source complet et licence/provenance confirmées |
| Catalogue de métriques | Définitions typées + formules versionnées | Audit de chaque unité, dénominateur et direction |
| Profil de comparabilité | Objets de connaissance structurés, champs minimisés | Règles de confidentialité et provenance |
| Études / cohortes | Planification, suivi et orchestration internes | Modèle d'autorisation Mio et consentement explicite |
| Collecte / vérification | Workflow de sources, preuves, validation et historique | Traçabilité et séparation des rôles |
| Agrégation / scoring | Moteur pur versionné, testé hors base | Récupération des fonctions SQL complètes et jeux de référence |
| Rapports | Synthèses explicables, provenance et limites | Validation des calculs et seuils de confidentialité |

## 6. Ordre d'exécution

1. Récupérer en lecture seule les définitions complètes des fonctions et les versions de méthodologie réellement présentes dans le backend Benchmark ; ne rien modifier dans Supabase.
2. Établir un inventaire métrique par métrique : formule, unité, sens, période, normalisation, taille minimale, source et statut de validation.
3. Reconstituer les invariants de matching, consentement, agrégation et scoring, avec tests de référence indépendants.
4. Concevoir les interfaces internes Mio pour exposer ces capacités sans RPC Benchmark ni dépendance à son schéma `public`.
5. Implémenter d'abord les composants purs et non destructifs (taxonomie, catalogue, readiness), puis les workflows de collecte et enfin le moteur comparatif.
6. Ajouter tests de non-régression et tests de confidentialité ; conserver les tests réels Auth/Storage de Mio comme contrôle séparé.
7. Ne pas appliquer de migration distante, ne pas modifier Benchmark/EnterOS, ne pas fusionner PR #16 et ne pas déployer Production sans autorisation explicite.

## 7. État de preuve

Audit effectué à partir des fichiers GitHub de la branche `main` et comparaison de l'arborescence avec `mio-logical-isolation`, le 2 janvier 2027. Aucune exécution des fonctions SQL Benchmark, aucun test E2E, aucune lecture de données métier et aucune modification Supabase n'ont été réalisés dans cet audit. Les points décrits comme fonctionnalités sont ceux démontrés par les interfaces, migrations et appels RPC visibles ; les formules internes des fonctions absentes restent à récupérer avant portage.


## 8. Audit approfondi des fonctions SQL — lecture seule, 2 janvier 2027

Les définitions ont été lues directement dans le projet Supabase partagé `thrgplygafnwuntqyqoq`. Aucun appel de fonction métier, aucune lecture de ligne d'entreprise/observation, aucune écriture et aucun DDL n'ont été exécutés.

### Inventaire du référentiel observé
- Nœuds actifs : 21 secteurs, 55 sous-secteurs, 31 activités.
- Métriques globales actives : 62, réparties entre clients (10), finance (15), opérations (19), personnes (1), productivité (5), qualité (6), risque (1), durabilité (5).
- Règles de comparaison actives : 62 en `pending_review`, 0 approuvée, 0 bloquée.
- Profils méthodologiques activité/métrique : 119 en `pending_review`, 0 approuvé, 0 bloqué.
- Ces statuts sont un état de configuration relevé au moment de l'audit ; ils ne constituent pas une validation scientifique des métriques.

### Règles de calcul confirmées
- `benchmark_calculate_study` est `SECURITY DEFINER`, exige explicitement le rôle `service_role`, verrouille l'étude et prend un advisory lock transactionnel ; agrège uniquement les observations numériques vérifiées, les participants actifs/terminés avec consentement, les métriques actives et les périodes/périmètres admissibles. Le seuil est `greatest(10, minimum_cohort_size)`.
- `benchmark_score_study` est `SECURITY DEFINER`, mais vérifie le propriétaire pour les utilisateurs non service-role. Le scoring 1.2 calcule le percentile et tient compte du sens de la métrique ; les plages cibles sont traitées séparément.
- `benchmark_generate_report` est invoker (pas SECURITY DEFINER), vérifie le propriétaire, et crée un snapshot de scores et d'agrégats publiés. Les métadonnées indiquent scoring 1.2 et agrégation 1.3.
- L'unicité des observations est contrainte par (participant, métrique, période, dimension), ce qui empêche plusieurs lignes identiques dans un même compartiment de gonfler simplement le nombre de pairs.
- Les changements de statut et de vérification sont encadrés par des triggers. Une observation nouvelle doit rester `unverified` ; sa vérification passe par le workflow contrôlé avec note.

### Anomalies / blocages confirmés par le code et la configuration
1. **Incohérence du matching hiérarchique dans le readiness.** `benchmark_calculate_study`, `benchmark_score_study` et `benchmark_study_comparison_eligibility` utilisent `benchmark_industry_scope_matches`. En revanche, `benchmark_study_readiness` conserve un test d'égalité stricte `s.industry_id = v_study.industry_id`. Un participant rattaché à une activité enfant peut donc être accepté par le matching hiérarchique et le calcul, mais ignoré par le contrôle readiness lorsque l'étude cible un secteur parent. Le contrôle readiness peut alors bloquer une cohorte qui serait admissible au calcul.
2. **Readiness ne contrôle pas l'approbation méthodologique.** Le readiness compte les cohortes à partir des métriques actives et des observations vérifiées, sans joindre la règle de comparaison approuvée. Or le trigger `benchmark_aggregate_publication_guard` refuse toute agrégation publiée si la métrique n'a pas de règle active avec `review_status='approved'`.
3. **Blocage de publication dans l'état actuel du catalogue.** Au relevé, les 62 règles actives sont toutes `pending_review` et aucune n'est approuvée. Le trigger de publication est bien attaché à `benchmark_aggregate_results`. Dans cet état, une agrégation destinée à être publiée est donc bloquée par le garde-fou méthodologique, même si le readiness annonce des cohortes admissibles. Ne pas contourner ce garde-fou ; les règles doivent être examinées et approuvées selon le processus de gouvernance.
4. **Reprise de publication après échec partiel.** La fonction Edge passe l'étude à `analyzing`, calcule les scores, publie les agrégats (ce qui peut faire passer l'étude à `published`), puis crée le rapport. Si la création du rapport échoue après la publication des agrégats, une nouvelle tentative via la même fonction Edge est rejetée car l'étude est déjà `published`. La récupération de ce cas n'est pas démontrée par le code consulté. Un échec réseau après succès peut aussi empêcher le client de récupérer le résultat sans procédure dédiée.
5. **CORS de la fonction Edge.** La fonction publie `Access-Control-Allow-Origin: *`. L'authentification Bearer et le contrôle propriétaire sont présents, mais la politique d'origine doit être réévaluée avant toute exposition élargie ; ne pas traiter CORS seul comme un contrôle d'autorisation.

### Conséquence pour Mio
- Ne pas porter les RPC ou le trigger tels quels.
- Reproduire d'abord la logique de matching dans un module pur testé, puis aligner readiness, eligibility et calculation sur une même fonction canonique.
- Le readiness doit intégrer l'état d'approbation des règles de comparaison et exposer explicitement les métriques bloquées.
- Le pipeline de publication doit être modélisé comme une opération récupérable/idempotente, avec états intermédiaires et identifiant de publication.
- Aucune métrique ne doit être présentée comme prête à comparer tant que ses règles et profils méthodologiques ne sont pas validés.


## 9. Audit du catalogue de métriques — 2 janvier 2027

Lecture agrégée et lecture des définitions du catalogue global actif, sans accéder aux valeurs d'entreprises ou observations :
- 62 métriques globales actives dans 8 catégories : clients (10), finance (15), opérations (19), personnes (1), productivité (5), qualité (6), risque (1), durabilité (5).
- Le catalogue n'est donc pas limité à dix KPI génériques : il contient déjà des métriques spécialisées telles que réinscription et présence des élèves, ratio élèves/enseignant ETP, ADR/RevPAR et occupation hôtelière, rendement agricole, OEE industriel, délai de règlement des sinistres, intensité énergétique et hydrique, etc.
- Les formules de base sont renseignées dans les métadonnées pour les métriques examinées ; les règles de comparaison actives ont toutefois `normalization_method='none'` et `denominator IS NULL`.
- Le RPC `benchmark_metric_methodology_audit()` retourne : 62 métriques totales, 0 approuvée, 62 bloquées, 0 prête pour revue humaine. Bloqueurs : `denominator_missing` 62, `methodology_not_approved` 62, `normalization_not_defined_or_not_required` 62.
- Les 119 profils activité/métrique sont également tous `pending_review`.
- Interprétation : les définitions de KPI constituent une bonne base de catalogue, mais le moteur comparatif ne doit pas traiter ces métriques comme validées. Les dénominateurs, méthodes de normalisation, dimensions, périodes et règles d'approbation doivent être complétés/revus avant publication ou scoring exploitable.


## 10. Couverture réelle des mappings — 2 janvier 2027

Comptages agrégés en lecture seule :
- 59 mappings actifs couvrent 34 nœuds du référentiel ; les 34 nœuds sont des sous-secteurs.
- 52 des 62 métriques globales actives ont au moins un mapping ; 10 n'ont aucun mapping actif.
- 119 profils activité/métrique concernent 59 nœuds : 34 sous-secteurs (59 profils) et 25 activités (60 profils).
- Sur les 31 activités actives du référentiel, 25 ont au moins un profil ; 6 n'en ont pas encore.
- Tous les 119 identifiants de profil correspondent à un nœud existant du référentiel (aucun orphelin dans ce contrôle).

Conséquence : la taxonomie est plus riche que sa couverture opérationnelle actuelle. L'intégration Mio doit distinguer « référencé », « mappé », « profil méthodologique présent » et « méthode approuvée » ; ne jamais déduire qu'une activité est benchmarkable simplement parce qu'elle figure dans la taxonomie.


## 11. Premier noyau de capacité intégré dans Mio — 2 janvier 2027

Un premier module métier pur, sans accès réseau ni dépendance au schéma Benchmark, a été ajouté dans `src/lib/mio/benchmark-core.mjs` avec ses types `.d.mts` et ses tests `scripts/test-mio-benchmark-core.mjs`.

Fonctions livrées :
- matching sectoriel hiérarchique avec rejet des nœuds inactifs, absents ou des cycles ;
- seuil de confidentialité effectif égal au maximum de 10, du minimum de l'étude et du minimum de la métrique ;
- comptage de cohorte par identifiants d'organisations distincts, jamais par nombre de lignes d'observation ;
- blocage strict d'une métrique tant que la règle globale et le profil activité/métrique ne sont pas approuvés et complets ;
- évaluation d'une observation selon le consentement, le statut participant, la vérification, le type numérique, le pays, le périmètre sectoriel, la période et la méthode approuvée.

Tests de non-régression : matching descendant/sibling/inactif/cycle, seuil minimum et seuils renforcés, déduplication des sujets, méthode en attente ou incomplète, méthode approuvée, observation vérifiée/consentie, période ISO, pays, industrie, profil d'activité et étude sans périmètre sectoriel.

Validation CI du HEAD `166bccb36c34593ec535e5ec518c7115b9027bc7` :
- run `53288860139` : succès complet, dont typecheck, tous les tests Mio, nouveau test Benchmark et build de production ;
- run `53288863978` : succès complet, mêmes contrôles.
- Les premiers essais du nouveau test ont révélé deux défauts de fixture/validation (profil d'activité absent du jeu de test et motif ISO échappé incorrect) ; ils ont été corrigés avant les runs réussis. Aucun défaut de production n'a été masqué.

Limites actuelles : ce noyau est une fondation testée, pas encore reliée à l'interface Mio, à une source de taxonomie, à une base ou à un moteur de scoring. Il ne calcule aucun score et ne publie aucune comparaison. Cette retenue est volontaire tant que les 62 règles et 119 profils de Benchmark restent en attente de validation méthodologique.


## 12. Référentiel local versionné — 2 janvier 2027

Un instantané statique du seul référentiel de référence a été exporté en lecture seule vers `src/lib/mio/benchmark/catalog-v1.json`. Il ne contient ni profils d'entreprises, ni participants, ni observations, ni rapports, ni jetons, ni données personnelles.

Contenu de l'instantané :
- 107 nœuds de taxonomie ;
- 62 métriques globales ;
- 62 règles de comparaison actives ;
- 59 mappings secteur/sous-secteur ↔ métrique ;
- 119 profils activité/métrique.

Le module `src/lib/mio/benchmark-catalog.mjs` fournit validation structurelle (références, parenté, cycles, couverture des règles), résumé des catégories/statuts, recherche de métriques héritées depuis le sous-secteur parent et accès aux profils méthodologiques. Il reste local et statique : aucune requête Benchmark distante n'est nécessaire à l'exécution de ces fonctions.

Validation CI sur le commit `830e37e1896da311cb1b5da23cd11ce56161f66c` :
- run `53289287101` : succès complet, nouveau test d'intégrité du catalogue inclus ;
- run `53289291996` : succès complet, nouveau test d'intégrité du catalogue inclus.
- Les contrôles confirment l'intégrité des références du snapshot et préservent explicitement les statuts non approuvés. Aucun indicateur n'est activé pour scoring/publication.

La donnée est un snapshot daté, pas une synchronisation automatique. Toute mise à jour future doit être explicitement versionnée, auditable et revalidée ; ne pas écraser silencieusement ce référentiel.


## 13. Exposition interne et exploration dans Mio — 2 janvier 2027

- API GET `/api/mio/benchmark/catalog` : authentification par la session Mio, réponse `private, no-store`, résumé des catégories et nœuds taxonomiques ; `?industry=<code>` retourne les métriques héritées et leurs statuts de méthode.
- Le référentiel est lu depuis le snapshot local versionné. L'API n'interroge aucune table Benchmark, n'appelle aucun RPC Benchmark et ne manipule aucune clé service-role.
- Page `/mio/benchmark` ajoutée à la navigation Mio : exploration par secteur, sous-secteur ou activité, recherche d'indicateurs, formule/unité/direction, mapping parent, état de revue, bloqueurs et seuil de cohorte.
- La page indique explicitement qu'aucun score n'est calculé dans cette version. Les métriques en attente sont présentées comme « En revue » et ne sont pas annoncées comme comparables.
- Tests statiques de frontière API : authentification obligatoire, absence de client/service-role/lecture du schéma public, usage du snapshot local, validation des codes de taxonomie et lien de navigation.
- CI sur le HEAD `82b05289f9f728b8548a3bb5e0b595eaaa0e6fda` : runs `53289695146` et `53289699769` réussis, incluant typecheck, noyau, catalogue, tests de frontière API, tests Mio existants et build Production.
- Limite : l'API et la page sont couvertes par tests statiques, typecheck et build ; aucun parcours navigateur authentifié réel n'a encore été exécuté. Aucun score, rapport, étude, observation ou agrégat n'a été créé.


## 14. Contexte Benchmark dans l'assistant Mio — 2 janvier 2027

- `getBenchmarkCatalogContext` construit un contexte court et pertinent à partir de la requête : indicateurs correspondants, secteurs, formules, unités, sens, statuts des règles et profils, seuils de confidentialité et limites.
- Aucun contexte Benchmark n'est ajouté pour une requête sans rapport avec le catalogue ; une demande explicite de Benchmark reçoit un résumé borné.
- `src/app/api/mio/assist/route.ts` injecte ce contexte local dans `benchmark_reference` et rappelle au modèle que les statuts non approuvés ne sont pas validés, qu'aucun score/percentile/classement ne doit être calculé et qu'il ne faut jamais prétendre à une comparaison disponible sans preuve.
- Le code ne fait aucun appel aux RPC Benchmark. Le fournisseur IA reste désactivé par défaut ; aucune requête payante n'a été lancée pendant cette intégration.
- Tests : pertinence du contexte (métrique éducation), absence de contexte hors sujet, limites de taille, statut non approuvé, absence de calcul et frontière locale dans la route assistant.
- CI sur le HEAD `116a30d31ed5636fe57cae556ec8e8e5f08e071e` : runs `53290047834` et `53290054861` réussis, typecheck, tests de noyau, catalogue, API, routes Mio et build Production.
- Aucun appel du modèle IA, aucune mutation Supabase, aucune publication Benchmark. L'intégration assistant est préparée et testée statiquement ; un test navigateur authentifié réel reste à faire.


## 15. Diagnostic explicable des préconditions — 2 janvier 2027

- Module `src/lib/mio/benchmark-diagnostics.mjs` : pour un secteur/une activité, identifie les métriques héritées, dimensions exigées, dimensions absentes, statuts de revue, dénominateur manquant, normalisation manquante, seuil de confidentialité et actions recommandées.
- L'API catalogue accepte `?industry=<code>&dimensions=<liste>` ; la liste de dimensions est bornée et validée. La réponse distingue explicitement `definitionReady` de la disponibilité d'une comparaison réelle.
- La page affiche les préconditions et bloqueurs par indicateur. Elle n'affirme jamais qu'une comparaison est réellement prête : aucune cohorte, aucune entreprise et aucune observation réelle ne sont vérifiées par ce diagnostic.
- Une correction sémantique a été appliquée après revue : le terme ambigu « prêt à comparer » a été remplacé par « définitions complètes » ; le contexte assistant précise `cohortVerified=false`.
- Tests sur le snapshot réel : règles en attente restent bloquées même lorsque les dimensions sont fournies ; seuil de confidentialité minimum 10 et seuil renforcé conservés.
- Test synthétique isolé : une règle/profil entièrement approuvés et des dimensions fournies passent uniquement le contrôle de définition, sans calculer de score ni prétendre qu'une cohorte réelle existe.
- CI sur le HEAD `3fe85b9f68ccd2bcf510600f4c4e067916f379c8` : runs `53290587285` et `53290593245` réussis, typecheck, tous tests Mio/Benchmark et build Production.
- Aucun score, percentile, agrégat, rapport ou donnée d'entreprise créé ; aucune mutation Supabase et aucun appel au moteur Benchmark historique.


## 16. Workflow de consentement, collecte et écart entre catalogue et moteur — 2 janvier 2027

### Contrôles participant confirmés
- La réponse à une invitation est à usage unique : jeton d'invitation haché SHA-256, expiration, révocation et contrôle de réponse antérieure.
- Participation et consentement à l'agrégation sont deux choix distincts. Le trigger `pilot_capture_invitation_consent` crée un enregistrement versionné dans `pilot_consent_records` (version, acceptation de participation, consentement agrégé, date).
- Le jeton d'accès portail est aléatoire, stocké sous forme de hash, révocable et expirant après 30 jours.
- Le contexte et la soumission portail exigent invitation acceptée, participant actif/terminé, étude en collecte et jeton valide.
- La soumission exige une valeur numérique, une période valide, un titre de source et une URL HTTP(S) ; l'observation est créée en `unverified`.
- La revue exige une décision verified/rejected et une note d'au moins 12 caractères ; la vérification positive exige un titre et une URL de source.

### Écart majeur : mappings/profils non appliqués par le moteur historique
Lecture des corps SQL des fonctions dans le backend :
- `benchmark_calculate_study`, `benchmark_score_study`, `benchmark_study_comparison_eligibility` et `benchmark_study_readiness` ne référencent ni `benchmark_industry_metric_map` ni `benchmark_activity_metric_profile`.
- `benchmark_participant_portal_context` retourne tous les indicateurs numériques actifs ; `benchmark_submit_participant_observation` accepte tout indicateur numérique actif admissible. Aucun des deux ne filtre selon le mapping sectoriel ou le profil activité/métrique.
- Le calcul utilise bien le matching hiérarchique pour le périmètre des entreprises, mais agrège par métrique soumise sans vérifier que cette métrique est mappée à l'activité du participant.
- La garde de publication vérifie l'approbation d'une règle globale par métrique ; elle ne vérifie pas le profil méthodologique activité/métrique.
- Ainsi, le référentiel de mapping et les profils d'activité sont présents dans la base et l'interface, mais ne sont pas des garde-fous effectifs du pipeline historique. Une métrique non mappée peut entrer dans la collecte et être calculée si sa règle globale satisfait la garde de publication.
- `benchmark_study_readiness` conserve en plus l'égalité stricte secteur/activité déjà signalée, contrairement au matching hiérarchique des fonctions de calcul et d'éligibilité.

### Décision d'architecture pour Mio
- Le noyau Mio n'héritera pas de cette incohérence : seules les métriques mappées au nœud sectoriel sélectionné seront proposées.
- L'éligibilité exigera à la fois une règle globale approuvée et un profil activité/métrique approuvé, avec dénominateur, normalisation, unité et période définis.
- Le matching hiérarchique sera une fonction canonique commune au catalogue, au diagnostic et aux futurs calculs.
- Le portail devra filtrer les métriques par étude/activité ; les consentements participation/agrégation resteront distincts et versionnés.
- Les observations resteront non vérifiées jusqu'à revue ; aucune observation non vérifiée ou non consentie ne pourra alimenter une cohorte agrégée.
- Aucun correctif n'a été appliqué au moteur historique ; les constats sont destinés à éviter leur reproduction dans Mio.


## 17. Cycle de vie d'étude/cohorte dans Mio — 2 janvier 2027

Le contrat pur `src/lib/mio/benchmark-study-lifecycle.mjs` a été ajouté et testé. Il définit les transitions draft → collecting → analyzing → published, avec archivage terminal.

Garde-fous :
- consentement de participation accepté pour toute observation utilisée ;
- consentement d'agrégation distinct et obligatoire pour les cohortes agrégées ;
- observations en attente de revue bloquantes ; observations rejetées exclues ;
- métrique active et numérique, mappée au bon périmètre, règle globale approuvée et profil activité/métrique approuvé ;
- période ISO valide, dans la période d'étude ; périmètre sectoriel hiérarchique et pays cohérents ;
- cohortes dédupliquées par organisation et segmentées par métrique, industrie, pays, taille, devise, période et dimensions ;
- seuil effectif `max(10, minimum étude, minimum métrique)` ;
- publication uniquement avec rapport prêt et preuve d'agrégat/rapport privé.

Le parcours privé permet une analyse d'observations vérifiées sans consentement d'agrégation, mais ne crée pas de benchmark inter-entreprises. Le parcours agrégé exige tous les garde-fous méthodologiques et de confidentialité.

Tests de non-régression couvrant transitions, invitation, double consentement, retrait, revue des observations, doublons, seuil de dix organisations, mapping, approbation globale/profil, étude privée, publication et archivage.

CI sur le HEAD `160c0812bb1b874058cdb28eea3ac4287cb78b54` : runs `53291124527` et `53291130880` réussis, incluant typecheck, tous les tests Mio/Benchmark et build Production.

Ce contrat est un module pur uniquement : aucun workflow d'étude n'est encore persistant ou exposé par API ; aucune donnée de participant, observation ou rapport n'a été créée.


## 18. Contrat de soumission et revue d'observations — 2 janvier 2027

Le module pur `src/lib/mio/benchmark-observations.mjs` complète le cycle de vie :
- soumission seulement pendant une étude en collecte, par un participant actif ayant accepté la participation ;
- métrique active, numérique, mappée, avec règle globale et profil présents ;
- scope sectoriel hiérarchique, pays et dates contrôlés ;
- valeur numérique finie, source titrée et URL HTTP(S) sans identifiants intégrés ;
- dimensions requises non vides, valeurs scalaires finies et absence de clés inattendues ;
- consentement agrégé conservé séparément ; une soumission pilote peut être acceptée avec méthode en attente, mais est explicitement marquée `methodologyPending` et ne passe pas la porte de cohorte.

La revue humaine est une opération distincte : propriétaire de l'étude ou administrateur plateforme, observation actuellement `unverified`, décision verified/rejected, note 12–2 000 caractères ; une décision verified exige la source, une valeur numérique et une période valide. Le module retourne un patch proposé et ne persiste rien.

Tests de non-régression : consentements distincts, méthode en attente, mapping, scope, pays, période, source, URL dangereuse/avec identifiants, dimensions absentes/blanches/inattendues/invalides, autorisation reviewer, note, validation et rejet.

CI sur le HEAD code `0071d1a05f8120646af15b3f524bf538c6c61df1` : runs `53291509077` et `53291514529` réussis, typecheck, tous tests Mio/Benchmark et build Production.

Aucune route de mutation, aucune table, aucun participant, aucune observation ou revue réelle créée. L'authentification, l'autorisation, la journalisation transactionnelle et les tests Auth/Storage restent nécessaires avant toute persistance.


## 19. Validation d'observation et revue humaine dans Mio — 2 janvier 2027

Le contrat `src/lib/mio/benchmark-observations.mjs` a été ajouté :
- collecte autorisée uniquement en état collecting, par un participant actif ayant accepté la participation ;
- métrique active, numérique et mappée, règle globale et profil présents ;
- validation du pays, du matching sectoriel hiérarchique, des périodes ISO et des dimensions requises ;
- preuve documentaire obligatoire : titre et URL HTTP(S), rejet des schémas dangereux et des URL contenant des identifiants ;
- dimensions limitées aux clés requises, valeurs scalaires valides, absence de clés inattendues ;
- méthodes pending acceptées uniquement pour collecte pilote et explicitement marquées, jamais agrégées ;
- consentement d'agrégation indépendant et conservé dans le résultat normalisé.

La revue est une action séparée, réservée au propriétaire de l'étude ou à l'administrateur plateforme, uniquement sur une observation `unverified`, avec décision et note de 12 à 2 000 caractères. Une vérification positive exige la preuve, la valeur numérique et la période valide.

CI sur le HEAD `0071d1a05f8120646af15b3f524bf538c6c61df1` : runs `53291509077` et `53291514529` réussis, typecheck, tests Mio/Benchmark et build Production.

Aucune route de mutation ou persistance n'est créée. Le contrat doit encore être enveloppé par une API authentifiée, une autorisation serveur, une transaction et un journal d'audit avant tout usage réel.


## 11. Portage du noyau de calcul vers Mio — 2 janvier 2027

Un premier module pur et indépendant du backend a été ajouté à Mio : `src/lib/mio/benchmark-core.mjs`, avec ses types `.d.mts` et tests `scripts/test-mio-benchmark-core.mjs`.

Capacités implémentées :
- matching de hiérarchie sectorielle avec refus fermé en cas de nœud absent, inactif ou de cycle ;
- seuil de confidentialité `max(10, seuil étude, minimum métrique)` et comptage d'identifiants de participants distincts ;
- gate méthodologique bloquant tant que règle globale et profil activité ne sont pas approuvés et renseignés ;
- contrôle d'admissibilité des observations : participation, consentement, vérification, type numérique, pays, période et correspondance du profil d'activité ;
- agrégats par métrique/période/dimension/secteur/pays/taille/devise, avec moyenne, médiane, P25/P75/P90 et écart-type d'échantillon ; suppression des slices sous le seuil ;
- scoring directionnel 1.2 (higher/lower/target range), percentile rank avec rang initial pour les ex æquo, médiane et écart relatif à la médiane.

Garde-fous supplémentaires du portage :
- chaque participant ne peut contribuer qu'une fois à une slice d'agrégation ou de scoring ; un doublon est rejeté au lieu de gonfler ou biaiser la cohorte ;
- les valeurs individuelles ne sont pas renvoyées pour une cohorte sous le seuil ;
- le module ne lit aucune base, ne publie rien et n'est pas encore branché à une route/API ou à une UI ;
- les données doivent être filtrées et validées en amont ; le module est un noyau déterministe de calcul, pas une couche d'accès aux données.

Les versions 1.2 et 1.3 sont portées comme références de comportement observé dans Benchmark ; elles ne signifient pas que les règles métier du catalogue sont approuvées. Le blocage méthodologique observé (62 métriques bloquées) reste prioritaire et ne doit pas être contourné.


## 20. Audit du pipeline de rapport/publication historique — 2 janvier 2027

Lecture de la fonction Edge active `genesis-benchmark-publish` v2 (JWT requis) et du corps SQL de `benchmark_calculate_study` :
- l'Edge vérifie la session et le propriétaire de l'étude, contrôle la readiness, passe l'étude en analyzing, puis appelle scoring, agrégation avec `p_publish=true`, enfin génération du rapport ;
- `benchmark_calculate_study` prend un verrou transactionnel, supprime les agrégats précédents de la même étude/version de méthodologie avant recalcul, groupe les observations vérifiées avec consentement d'agrégation, applique `max(10, study.minimum_cohort_size)`, puis met l'étude en `published` dès qu'au moins une tranche est écrite ;
- la fonction Edge vérifie `study.status === published` au début et refuse la relance avec `study_already_published` ;
- si `benchmark_generate_report` échoue après la réussite de l'agrégation, l'étude est déjà publiée et l'Edge ne permet plus de relancer la génération du rapport ;
- aucun identifiant d'idempotence ni fingerprint d'entrée n'est passé à cette orchestration ;
- le calcul SQL n'utilise toujours pas les mappings secteur/métrique ni les profils activité/métrique, comme décrit en section 16.

Conséquence : le pipeline historique couple trop tôt l'état publié à l'agrégation, avant la disponibilité du rapport. Le contrat Mio sépare analyse, rapport et publication : rapport retryable tant que l'étude reste analyzing, même run et même fingerprint, checksum obligatoire, nettoyage des artefacts partiels, puis publication finale idempotente.

Aucun déploiement, aucun appel de l'Edge, aucun RPC métier, aucune suppression/recréation d'agrégat et aucune modification Supabase n'a été effectué pendant cet audit.


## 12. Frontière de persistance Mio — audit du 2 janvier 2027

Inspection en lecture seule du schéma `mio` dans Supabase :
- 10 tables existantes ; toutes portent `owner_id`, 8 portent `project_id` nullable ; RLS est activé sur les 10.
- Les relations projet utilisent déjà des FKs composites `(project_id, owner_id) -> mio.projects(id, owner_id)`, ce qui empêche une ressource d'un propriétaire de se rattacher au projet d'un autre.
- Aucune table Benchmark n'existe dans `mio`. Le snapshot JSON versionné est donc la seule donnée Benchmark locale actuellement consommée par Mio.
- Les politiques RLS existantes sont majoritairement owner-scoped pour `authenticated`, sans politique `anon` relevée dans l'inventaire.

Conséquence :
- ne pas réutiliser les tables `public.benchmark_*` ;
- créer les futurs objets uniquement dans `mio`, tous avec `owner_id` et FK composites owner/project ;
- séparer identité des entreprises, consentements, observations, agrégats, scores privés et rapports ;
- ne pas activer d'invitation publique ou de portail externe tant que le choix compte participant vs jeton d'invitation n'est pas tranché ;
- ne pas appliquer de migration tant que le modèle et la politique de conservation/revue ne sont pas validés.

La proposition détaillée est dans `docs/MIO_BENCHMARK_DATA_MODEL.md`. Elle est documentaire uniquement et ne crée aucun objet.


## 21. Modèle de persistance isolé proposé — 2 janvier 2027

Le dépôt contient `docs/MIO_BENCHMARK_DATA_MODEL.md`, proposition de conception pour les futures tables `mio.benchmark_*` : études, sujets, liens participants/consentements, observations, runs immuables, agrégats, scores privés, rapports et journal de publication idempotent.

La proposition respecte les contrats déjà préparés :
- owner/project isolation et FK composites ;
- consentement participation/agrégation distinct et versionné ;
- observation revue avant agrégation ;
- fingerprint d'analyse et versions de méthode ;
- agrégats sans identifiants individuels ;
- scores individuels privés ;
- rapports privés et publication atomique/idempotente.

Les décisions invitation sans compte, séparation des reviewers, durée de conservation et collaboration d'équipe restent ouvertes. Aucun SQL de migration n'a été créé ou appliqué ; aucun bucket ni table n'a été créé.


## 13. Privilèges par défaut des futures tables Mio — 2 janvier 2027

L'audit de `pg_default_acl` a relevé `authenticated=arwd` pour les nouvelles tables du schéma `mio`. Sans révocation explicite, les nouvelles tables hériteraient donc de droits INSERT/SELECT/UPDATE/DELETE, même si le développeur pensait s'appuyer uniquement sur des politiques RLS SELECT.

Le candidat `0006_mio_benchmark_foundation.sql` révoque explicitement INSERT/UPDATE/DELETE à `authenticated`, puis accorde SELECT seulement et définit des politiques owner-scoped SELECT sur les neuf tables. Aucun droit `anon`, aucune fonction SECURITY DEFINER et aucune écriture directe ne sont autorisés dans ce candidat.

Cette décision maintient les nouvelles données Benchmark en lecture seule jusqu'à ce que les routes et transactions de mutation soient auditées. Le candidat n'est pas appliqué.


## 22. Candidate de persistance Benchmark isolée — 2 janvier 2027

La candidate `supabase/mio/candidates/0006_mio_benchmark_foundation.sql` définit neuf tables dans le schéma Mio : études, sujets, participations/consentements, observations, runs, agrégats, scores privés, rapports et publications idempotentes.

Le contrôle des default privileges distants a révélé `authenticated=arwd` par défaut pour les nouvelles tables du schéma `mio`. La candidate révoque explicitement INSERT/UPDATE/DELETE pour authenticated et n'accorde que SELECT ; cela empêche l'auto-vérification des observations ou l'auto-publication via DML direct avant que les routes serveur transactionnelles et les contrôles de cycle de vie soient implémentés.

La candidate ajoute les FK composites de propriétaire, les contraintes de consentement, l'unicité des observations, la validation de l'état de revue, le seuil minimum de dix sur agrégats et scores, les fingerprints SHA-256, le checksum SHA-256 des rapports terminés, les politiques RLS SELECT owner-scoped et les triggers updated_at basés sur la fonction Mio existante.

Le test statique couvre les neuf tables, leurs RLS/policies, les relations owner, les droits read-only, les invariants critiques, l'équilibre des chaînes/parenthèses et le nombre de blocs transactionnels. Il ne prouve pas que le SQL a été exécuté par PostgreSQL.

La candidate n'a pas été appliquée. La séquence locale des migrations demeure en divergence avec l'historique distant ; reconstruire le baseline reste obligatoire avant toute exécution, même sur Preview. Aucun objet Benchmark n'a été créé dans Supabase.


## 14. Réutilisation du trigger `updated_at` — lecture seule

La fonction existante `mio.set_updated_at()` a été inspectée : elle est `SECURITY INVOKER`, avec `search_path` vide, et ne fait que mettre `NEW.updated_at = pg_catalog.now()`. Le candidat de migration l'utilise sur les six tables mutables qui possèdent `updated_at`. Aucune nouvelle fonction privilégiée n'est créée.


## 15. Fonctions PostgreSQL déjà présentes dans `mio` — lecture seule

Inventaire de `pg_proc` dans le schéma `mio` :
- `mio.set_updated_at()` et `mio.touch_conversation_updated_at()` uniquement ;
- les deux sont des fonctions trigger invoker, aucune RPC métier ou fonction SECURITY DEFINER de mutation n'a été relevée.

Conséquence : les transitions d'étude, soumissions/revues, runs, agrégations et publications ne peuvent pas s'appuyer sur une infrastructure transactionnelle métier déjà présente. Il faut la concevoir et l'auditer avant d'accorder des droits d'écriture. Le candidat 0006 reste donc SELECT-only.
