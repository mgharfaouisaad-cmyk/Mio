# GENESIS Benchmark → Mio — matrice des capacités

Date : 2 janvier 2027  
Périmètre : audit et intégration logique dans Mio ; aucun partage de base, secret, fonction ou dépôt.

## Synthèse

Mio possède maintenant un premier parcours Benchmark en lecture seule, un catalogue versionné, des diagnostics de qualité méthodologique, des modules purs de calcul et des contrats stricts de persistance. Le moteur de comparaison réel n'est pas activable tant que la gouvernance des métriques n'a pas approuvé les méthodes.

## Matrice capacité / source / maturité / risque / adaptateur / tests

| Capacité | Source Benchmark observée | Maturité source | État et adaptateur Mio | Risques / limites | Tests / preuve |
|---|---|---|---|---|---|
| Taxonomie sectorielle | `benchmark_industries` | Référentiel riche : 21 secteurs, 55 sous-secteurs, 31 activités | Snapshot versionné `catalog-v1.json`, navigation UI, matching hiérarchique | Taxonomie ≠ couverture métrique ; ne pas inférer qu'une activité est comparable | Tests catalogue, cycles, doublons et branches |
| Catalogue KPI | `benchmark_metric_catalog` | 62 métriques globales actives en 8 catégories | Snapshot local, recherche et contexte assistant | 10 métriques sans mapping actif | Tests intégrité catalogue et contexte |
| Mapping secteur ↔ KPI | `benchmark_industry_metric_map` | 59 mappings actifs sur 34 nœuds ; 52/62 KPI couverts | Héritage du mapping des ancêtres dans `benchmark-catalog.mjs` | Tous les mappings observés sur des sous-secteurs ; couverture partielle | Tests d'héritage et de filtrage |
| Profil activité/KPI | `benchmark_activity_metric_profile` | 119 profils ; 59 nœuds ; 0 approuvé | Diagnostics par activité et profil | 6 activités sans profil ; tous les profils en attente | Tests de diagnostic et couverture |
| Méthodologie de comparaison | `benchmark_metric_comparison_rules` + profils | 62 règles actives, 0 approuvée ; 62 dénominateurs absents ; normalisation non définie | `benchmark-diagnostics.mjs` et gate fail-closed dans `benchmark-core.mjs` | Blocage méthodologique total au relevé ; aucune formule ne doit être inventée | Tests pending/blocked et approbation |
| Collecte d'observations | `benchmark_record_observation`, import/review flows | Validation, source et revue humaine | `benchmark-observations.mjs`, mapping persistance strict | Pas de route de mutation ni E2E Auth ; pas de collecte réelle | Tests de consentement, période, source et revue |
| Consentement | Participants et consentements Benchmark | Consentement participation distinct de l'agrégation | Modèle de données + adaptateur participant | Pas de portail externe ni compte participant décidé | Tests refus de consentement et statut |
| Cycle de vie étude | `benchmark_advance_study` | États draft/collecting/analyzing/published/archived | `benchmark-study-lifecycle.mjs` | Non connecté à PostgreSQL ; transaction réelle absente | Tests transitions et cohortes |
| Confidentialité de cohorte | Calcul/score Benchmark | Seuil plancher 10 entreprises distinctes | `getBenchmarkPrivacyThreshold`, agrégats et scores | Sous-groupes doivent appliquer le seuil le plus strict | Tests 9/10, seuil étude et seuil métrique |
| Agrégation | `benchmark_calculate_study` | Agrégation 1.3, verrouillage transactionnel, observation vérifiée et consentement | `benchmarkAggregateSlices` pur : moyenne, médiane, P25/P75/P90, écart-type | Aucune donnée réelle ; le module suppose des observations déjà éligibles | Tests percentiles, doublons, slices sous seuil |
| Scoring | `benchmark_score_study` | Scoring 1.2, percentile rank et direction | `benchmarkScorePeers` pur : higher/lower/target range | Pas de score visible tant que méthode non approuvée | Tests ex æquo, sens, cible, privacy |
| Readiness | `benchmark_study_readiness` et eligibility | Incohérence de matching hiérarchique et contrôle incomplet des approbations | Diagnostics Mio unifiés sur hiérarchie + dimensions + méthode | Ne pas reproduire le readiness source tel quel | Tests hiérarchie et dimensions combinées |
| Rapports | `benchmark_generate_report` | Snapshot rapport, version scoring 1.2 / aggregation 1.3 | Contrat publication et adaptateur report/hash/path | Générateur PDF et Storage non branchés ; reprise partielle à sécuriser | Tests checksum, fingerprint, chemin owner/study/run |
| Publication | Edge Function + trigger aggregate guard | Garde méthodologique strict ; risque de retry après publication partielle | `benchmark-publication.mjs` + candidat de persistance SELECT-only | Aucun endpoint, RPC ou DML ; ne jamais contourner l'approbation | Tests idempotence, fingerprint, report complet |
| Intégration assistant | Contexte Mio existant | N/A | `/api/mio/assist` ajoute du contexte catalogue ciblé | Pas de données privées Benchmark | Tests API et contexte |
| Interface | N/A | N/A | `/mio/benchmark` : secteurs, KPI, diagnostics, règles et profils en revue | Consultation seulement ; aucune comparaison réelle | Build et smoke tests UI/API |

## État de validation méthodologique relevé

- 62 métriques actives, 0 approuvée, 62 bloquées.
- 62 règles actives en attente de revue ; 0 approuvée.
- 119 profils activité/métrique en attente ; 0 approuvé.
- 59 mappings actifs, 34 nœuds couverts ; 52 métriques mappées et 10 non mappées.
- 25 activités sur 31 ont au moins un profil ; 6 n'en ont pas.

Ces chiffres décrivent le catalogue au moment du relevé. Ils ne valident pas la qualité scientifique des indicateurs et ne constituent pas une preuve de comparabilité.

## Architecture cible Mio

1. Catalogue versionné local, sans accès aux tables Benchmark historiques.
2. Diagnostics de méthode et de couverture, avec blocage explicite.
3. Fonctions pures de matching, éligibilité, agrégation et scoring.
4. Adaptateurs de persistance qui valident owner, project, consentement, preuves, hashes et privacy.
5. API serveur owner/project-scoped et transactions PostgreSQL atomiques.
6. UI et assistant Mio pour expliquer les résultats, leurs sources et leurs limites.

## Garde-fous de persistance

- Le schéma `mio` est logiquement isolé dans le projet Supabase partagé ; aucune table Benchmark n'y existe actuellement.
- Le SQL 0006 est rangé sous `supabase/mio/candidates/`, hors du dossier des migrations applicables.
- Le candidat comporte neuf tables, RLS SELECT owner-scoped, FKs composites owner/project et owner/étude/run, et révoque les privilèges d'écriture par défaut de `authenticated`.
- Aucun chemin d'écriture transactionnel n'est encore autorisé ; aucun objet candidat n'a été créé à distance.
- L'historique des migrations locales et distant n'est pas réconcilié ; aucun fichier local ne doit être appliqué avant reconstruction d'un baseline canonique.
- Aucun appel RPC métier Benchmark, aucune lecture de ligne entreprise/observation, aucune modification Benchmark/EnterOS, aucun déploiement ni fusion.

## Prochaines étapes

1. Terminer CI sur le HEAD courant.
2. Stabiliser le contrat transactionnel de soumission/revue/analyse/publication sans DML direct.
3. Réconcilier les migrations Mio avant toute candidate applicable.
4. Décider l'autorité de revue méthodologique et le modèle d'invitation/compte participant.
5. Obtenir l'approbation scientifique des règles avant d'activer agrégats/scoring.
6. Réaliser des tests contrôlés Auth/Storage sur des comptes et données synthétiques autorisés.
7. Brancher progressivement les routes, puis E2E ; aucune publication réelle avant les gates.
