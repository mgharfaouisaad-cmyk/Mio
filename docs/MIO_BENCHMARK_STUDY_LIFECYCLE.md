# Mio — cycle de vie des études Benchmark

Date : 2 janvier 2027  
Statut : contrat métier pur, testé ; non connecté à une base ou à une API de mutation.

## États et transitions

| État courant | État cible | Conditions |
|---|---|---|
| `draft` | `collecting` | Au moins une invitation émise ou un participant ayant accepté la participation |
| `collecting` | `analyzing` | Au moins une observation vérifiée et aucune observation acceptée encore en attente de revue |
| `analyzing` | `published` — étude agrégée | Cohorte éligible, rapport prêt et au moins un agrégat publiable |
| `analyzing` | `published` — étude privée | Rapport privé prêt et au moins une observation vérifiée |
| Tout état non archivé | `archived` | Archivage explicite |
| `archived` | Tout autre état | Interdit |

Aucune transition directe de `draft` ou `collecting` vers `published`. Aucun retour depuis `archived`.

## Invariants de participation et consentement

- `participationConsent` et `consentToAggregate` sont deux champs distincts.
- Une observation n'est utilisable qu'avec un participant `active` ou `completed` dont le consentement de participation est `accepted`.
- Une cohorte agrégée exige en plus `consentToAggregate=true`.
- Les participants `invited`, `withdrawn`, refusés ou sans consentement accepté n'alimentent pas l'analyse.
- Les observations `unverified` bloquent le passage à l'analyse ; les observations `rejected` sont exclues.

## Invariants métriques et cohorte

Une observation ne peut contribuer à une cohorte agrégée que si :
1. la métrique est active et numérique ;
2. la métrique est mappée au secteur/sous-secteur/activité applicable ;
3. la règle globale de comparaison est approuvée ;
4. le profil activité/métrique est approuvé ;
5. la valeur est numérique finie et la période est ISO valide, dans la période d'étude ;
6. le pays et le périmètre sectoriel correspondent à l'étude ;
7. le participant a accepté la participation et l'agrégation.

La cohorte est regroupée par métrique, industrie de l'entreprise, pays, tranche de taille, devise, période et clé de dimensions. Le nombre de sujets est dédupliqué par identifiant d'organisation.

Seuil effectif :

`max(10, study.minimumCohortSize, metric.minimumSampleSize)`

Le minimum de confidentialité de dix organisations ne peut pas être abaissé par la configuration d'une étude.

## Différence entre étude privée et agrégée

- Une étude privée peut passer à l'analyse avec des observations vérifiées de participants ayant accepté la participation, même sans consentement d'agrégation. Elle ne produit pas de benchmark inter-entreprises.
- Une étude agrégée doit disposer d'au moins une cohorte respectant le seuil de confidentialité et les deux approbations méthodologiques.
- La publication exige un rapport prêt ; pour l'agrégé, au moins un agrégat publiable ; pour le privé, un rapport privé prêt.
- Ce module n'effectue aucun calcul de score, percentile, moyenne, agrégat ou rapport. Il ne fait qu'autoriser/refuser une transition et expliquer les bloqueurs.

## Implémentation

- `src/lib/mio/benchmark-study-lifecycle.mjs`
- `src/lib/mio/benchmark-study-lifecycle.d.mts`
- `scripts/test-mio-benchmark-study-lifecycle.mjs`

Le module est pur, sans I/O, sans mutation et sans dépendance au schéma public Benchmark. Il ne constitue pas une migration de base ni une activation de workflow en production.
