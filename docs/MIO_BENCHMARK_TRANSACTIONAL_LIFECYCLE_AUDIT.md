# Mio — audit transactionnel du cycle de vie Benchmark

Date : 2 janvier 2027
Périmètre : revue statique du candidat `supabase/mio/candidates/0006_mio_benchmark_foundation.sql`, du contrat API et des adaptateurs/tests sur `mio-logical-isolation`.
Statut : audit de conception uniquement. Aucun changement Supabase distant, aucune migration appliquée.

## Résumé

Le candidat fournit une bonne base de cloisonnement : neuf tables dans `mio`, clés étrangères composites intégrant `owner_id`, RLS activée, politiques SELECT owner-scoped et révocation des écritures directes `authenticated`. Les adaptateurs TypeScript/JavaScript ajoutent des validations métier utiles, mais ils ne constituent pas une frontière d'intégrité PostgreSQL si des écritures futures les contournent.

**Conclusion : ne pas brancher de route de mutation ni appliquer le candidat en l'état.** Plusieurs invariants de cycle de vie et de cohérence inter-tables ne sont pas encore garantis par le schéma. La stratégie de mutation transactionnelle doit être conçue avant d'ajouter les endpoints.

## Constats à traiter avant toute persistance

### B1 — Publication et rapport peuvent référencer des runs différents (bloquant)

`benchmark_publications` référence le rapport par `(report_id, study_id, owner_id)`, et le run par `(analysis_run_id, study_id, owner_id)`. La contrainte ne garantit pas que le rapport référencé a le même `analysis_run_id` que la publication. Une publication peut donc être marquée `published` avec un rapport completed d'un autre run de la même étude.

Correction de conception : ajouter une clé unique candidate sur `benchmark_reports(id, analysis_run_id, study_id, owner_id)`, puis une FK publication composite `(report_id, analysis_run_id, study_id, owner_id)` vers cette clé. Tester explicitement le cas rapport/run croisés.

### B2 — Les statuts sont des domaines, pas des machines à états (bloquant)

Les CHECK autorisent des valeurs de statut mais ne contrôlent pas les transitions. Ils ne garantissent pas notamment :
- étude : draft → collecting → analyzing → published → archived selon des préconditions ;
- run : queued → running → completed/failed, sans réouverture ni modification après completion ;
- rapport : not_started → running → completed/failed avec cohérence fingerprint/run ;
- publication : pending → running → published/failed, avec rapport completed et agrégats publiables.

Correction de conception : fonctions transactionnelles étroitement bornées ou triggers invoker, avec verrouillage `FOR UPDATE`, état attendu, contrôle de l'acteur et invariants immuables. Les transitions multi-tables doivent être atomiques. Aucun SECURITY DEFINER ne doit être introduit sans audit dédié de `search_path`, grants, identité et surface d'appel.

### B3 — Seuil de cohorte déclaré, mais non démontré (bloquant confidentialité)

Les colonnes `cohort_size >= 10` et `peer_count >= 10` ne prouvent pas que le nombre représente des participants distincts ayant un consentement d'agrégation actif, ni que les observations sont vérifiées, éligibles et dédupliquées. Le seuil de l'étude peut être supérieur à 10, mais il n'est pas lié par une contrainte à chaque slice/score.

Correction de conception : calculer les cohortes côté transaction depuis les participants/observations admissibles, consentement actuel, vérification et règles de dimensions ; ne jamais accepter `cohort_size` ou `peer_count` comme preuve fournie par le client. Définir le comportement de retrait : invalidation des résultats et republication/retrait des agrégats déjà publiés selon la politique produit et légale. Le seuil doit être vérifié au moment de l'analyse et de la publication.

### B4 — Consentement et horodatages incomplets

Le candidat contraint plusieurs combinaisons de statuts, mais n'impose pas encore les correspondances temporelles complètes entre `invited_at`, `accepted_at`, `withdrawn_at`, expiration/utilisation d'invitation et statuts. Il ne fixe pas non plus une règle de révocation et de recalcul des résultats quand le consentement est retiré.

Correction de conception : définir une matrice d'états complète et des CHECK/transition tests : invitation utilisée une seule fois avant expiration ; acceptation horodatée et version de consentement présente ; retrait horodaté, consentement d'agrégation désactivé ; aucune nouvelle observation après retrait ; retrait propagé aux analyses/publications concernées.

### B5 — Revue des observations et rôles de l'acteur

La FK `reviewed_by` garantit seulement l'existence d'un utilisateur Auth. Elle ne démontre pas que cet utilisateur est autorisé à vérifier l'observation, ni qu'il est distinct du contributeur si cette séparation est requise. Le contrôle doit être effectué par la voie de mutation transactionnelle, avec audit de l'acteur.

### B6 — Immutabilité des analyses et cohérence des artefacts

Le candidat permet structurellement des mises à jour d'un run terminé et ne relie pas explicitement toutes les versions de méthode/catalogue à une empreinte recalculable par le serveur. Les CHECK de hash valident la forme hexadécimale, pas la provenance ni la correspondance avec le contenu. Les adaptateurs valident la forme et le scope, pas l'existence d'une transaction ni l'intégrité de l'artefact.

Correction de conception : snapshot d'entrée canonique, fingerprint recalculé serveur, run completed immuable, rapport attaché au run/fingerprint exact, checksum calculé après stockage et réconciliation des artefacts partiels avant retry.

### B7 — Périmètre projet

La FK étude/projet vérifie le propriétaire, mais le projet actif est une règle applicative et doit être revalidé sur chaque route et chaque opération de mutation. Les adaptateurs exigent un project scope explicite, ce qui est utile mais ne remplace pas le filtre SQL et la vérification transactionnelle.

## Matrice de transaction proposée

| Opération | Unité atomique minimale | Clé de replay / concurrence |
|---|---|---|
| Créer étude | étude + journal d'activité | idempotency key étude |
| Inviter/ajouter participant | participant + hash invitation + événement | clé invitation unique, expiration |
| Accepter/retirer consentement | participant + consentement horodaté + invalidation des résultats | verrou participant + version |
| Soumettre observation | observation + request_id + événement | owner/request_id et comparaison du payload normalisé |
| Revue | observation verrouillée + statut + acteur + événement | version attendue / état précédent |
| Créer analyse | snapshot des entrées + run queued | fingerprint unique par étude |
| Finaliser analyse | run + agrégats + scores + résumé | run verrouillé, résultat immuable |
| Générer rapport | métadonnées + état Storage reconciliable | run/fingerprint, checksum |
| Publier | publication + rapport exact + agrégats éligibles + état étude | owner/study/idempotency hash |

## Tests requis avant une route de mutation

1. FK composite : rapport d'un autre run refusé pour une publication.
2. Transition : saut d'état, transition inversée et modification d'un run completed refusés.
3. Consentement : retrait simultané à l'analyse, retrait avant publication, invitation expirée/réutilisée et participant retiré.
4. Confidentialité : cohorte sous seuil après déduplication, consentement retiré ou observation rejetée ; valeurs client de cohort_size ignorées.
5. Idempotence : même request_id/même payload = replay ; même request_id/payload différent = 409 ; appels concurrents simultanés.
6. Atomicité : panne simulée à chaque étape multi-table sans état partiel.
7. Autorisation : owner différent, projet différent, reviewer non autorisé et accès direct DML refusés.
8. Artefacts : rapport absent, mauvais run, fingerprint divergent, checksum divergent et Storage partiellement écrit.

## Ordre de réalisation sûr

1. Décider et documenter la politique de consentement/retrait et de rétention des agrégats.
2. Corriger les contraintes de cohérence du candidat et formaliser la machine à états.
3. Écrire des tests d'intégration PostgreSQL sur une base jetable isolée (jamais le projet Supabase partagé).
4. Concevoir une seule tranche verticale transactionnelle, owner-scoped, sans élargir les grants directs.
5. Réconcilier les migrations Mio et établir un chemin d'application contrôlé avant toute migration réelle.

## Limites de la vérification

Cette revue est une inspection statique du SQL et des sources GitHub. Les tests PostgreSQL réels, les courses concurrentes, RLS multi-utilisateur et Storage n'ont pas été exécutés. Les tests statiques existants ne prouvent ni la syntaxe PostgreSQL complète ni l'application effective des contraintes.


## Addendum — correction du lien publication/rapport, 2 janvier 2027

Le blocage B1 a été corrigé dans le candidat non appliqué : `benchmark_reports` expose désormais une clé unique composite `(id, analysis_run_id, study_id, owner_id)`, et la FK de `benchmark_publications` inclut `analysis_run_id`. Une publication ne peut donc plus référencer un rapport d'un autre run de la même étude, même si l'owner et l'étude sont identiques. Le test statique `publication report must belong to the exact analysis run` vérifie cette relation. Cette correction n'a pas été exécutée contre PostgreSQL ; elle doit encore être validée sur une base jetable avant toute migration réelle.
