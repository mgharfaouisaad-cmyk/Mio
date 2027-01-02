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
