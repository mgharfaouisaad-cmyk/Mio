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


## Addendum — première barrière de machine à états, 2 janvier 2027

Le blocage B2 a reçu une première correction dans le candidat SQL non appliqué :
- fonction invoker `mio.enforce_benchmark_lifecycle_initial_state()` et triggers BEFORE INSERT qui imposent un état initial unique pour étude, participant, observation, run, agrégat, rapport et publication ;
- fonction invoker `mio.enforce_benchmark_lifecycle_transition()` et triggers BEFORE UPDATE qui refusent les transitions non autorisées, protègent les identifiants/propriétaires/horodatages de création, figent les snapshots d'analyse, les valeurs d'agrégats et les états terminaux ;
- préconditions de démarrage/finalisation : étude en analyse avant démarrage d'un run, run terminé et fingerprint identique avant rapport, rapport exact et run terminé avant publication, run terminé avant publication d'un agrégat, publication existante avant passage de l'étude à published ;
- une étude publiée ne peut être modifiée avant son archivage ; un run completed/failed est terminal ; un rapport completed et une publication published sont terminaux ; les rapports/publications failed peuvent reprendre par failed → running.

La machine à états est une première barrière, pas encore une preuve d'atomicité concurrente. Les contrôles inter-tables font des lectures de précondition mais ne prennent pas encore les verrous de sérialisation nécessaires contre toutes les courses concurrentes. Les futurs points d'entrée transactionnels devront verrouiller l'étude et le run (`FOR UPDATE`), vérifier la version/état attendu et effectuer toutes les mutations en une transaction. Aucun accès DML authenticated n'est accordé par ce candidat.

Les tests ajoutés sont des assertions statiques sur le candidat SQL. Aucune exécution PostgreSQL, test de course, ni application de migration n'a été effectuée. B3–B7 restent ouverts ; les règles détaillées de consentement/retrait et les seuils de cohortes ne sont pas prétendus résolus par cette étape.


## Addendum — garde de cohorte calculée à partir des preuves, 2 janvier 2027

Le blocage B3 est partiellement réduit dans le candidat non appliqué :
- le trigger `mio.enforce_benchmark_aggregate_cohort()` recalcule `cohort_size` à partir des observations `verified`, des participants `active/completed`, du consentement de participation `accepted` et de `consent_to_aggregate = true` ; le comptage porte sur les `subject_id` distincts et filtre métrique, version de catalogue, version de définition, période, dimension et éventuelles dimensions de cohorte ;
- la valeur `cohort_size` soumise est remplacée par le nombre calculé ; une cohorte sous `max(10, study.minimum_cohort_size)` est rejetée ;
- la publication revalide les agrégats du run contre les observations et consentements actuels ; elle refuse les slices non publiées, les comptes divergents ou les cohortes devenues trop petites ;
- les triggers d'insertion/mise à jour verrouillent la ligne étude `FOR UPDATE` pour sérialiser les changements participants/observations et les calculs de cohorte ; les profils de sujets liés à une étude sont figés et la FK sujet passe en `ON DELETE RESTRICT` ;
- aucun helper SQL exposant le nombre de participants n'est créé : le comptage reste dans des fonctions trigger, non appelables comme une fonction de lecture ordinaire.

**Limites encore ouvertes :** le seuil d'échantillon spécifique à chaque métrique n'est pas stocké comme source DB vérifiable dans ce candidat ; le noyau méthodologique côté serveur doit toujours l'imposer à partir du catalogue approuvé. Les valeurs statistiques (moyenne/percentiles) restent calculées par le moteur de confiance et ne sont pas recalculées par ce trigger. Le retrait de consentement après publication nécessite une politique explicite de retrait/invalidation des agrégats et rapports déjà publiés ; cette politique n'est pas inventée ici. Les courses concurrentes, le comportement RLS et le SQL PL/pgSQL doivent être testés sur PostgreSQL jetable avant toute application réelle.


## Addendum — finalisation des garde-fous d'insertion et d'empreinte de cohorte, 2 janvier 2027

La machine à états B2 a également été renforcée sur les insertions : participants uniquement lorsque l'étude est `draft/collecting`, observations uniquement pendant `collecting` et pour un participant actif/terminé ayant accepté la participation, runs uniquement lorsque l'étude est `analyzing`, agrégats et rapports uniquement pour un run terminé avec fingerprint identique. Les publications initiales ne peuvent être créées que pour une étude en analyse. Le consentement à participer reste distinct du consentement à l'agrégation : un participant peut fournir une observation privée sans que celle-ci entre dans les cohortes publiques.

La protection B3 conserve maintenant une empreinte de composition `cohort_fingerprint` calculée à partir des identifiants de sujets triés (MD5 utilisé comme checksum interne de dérive, pas comme secret ni comme mécanisme d'authentification). À l'insertion, le trigger calcule le nombre et l'empreinte ; sur une mise à jour, toute modification de composition impose une nouvelle analyse au lieu de modifier simplement le nombre d'une statistique devenue obsolète. La publication recalcule à nouveau nombre et empreinte. L'adaptateur de persistance valide et expose cette empreinte.

Les tests statiques SQL ont été étendus pour reconnaître correctement les corps PL/pgSQL délimités par `$mio$`. Une tentative de modification de la colonne d'empreinte a révélé le comportement spécial de `$'` dans les chaînes de remplacement JavaScript ; le candidat a été réparé, la duplication retirée, les neuf tables et l'unique transaction vérifiées, puis les tests ont réussi. Cette correction est tracée dans le journal d'exécution.

CI sur HEAD `e8d4b94b969c51ac01bce9c96c8e949d47691294` : Push run `53301734057` et PR run `53301739523` terminés avec succès, incluant les tests complets et le build Production. Cela ne remplace pas une exécution PostgreSQL réelle.

Limites restantes inchangées : le seuil d'échantillon propre à chaque métrique doit encore être imposé par le moteur méthodologique de confiance ; les statistiques ne sont pas recalculées par les triggers ; le retrait de consentement après publication requiert une politique d'invalidation/retrait explicite ; les tests PostgreSQL, RLS multi-rôles et courses concurrentes restent à faire sur une base jetable.


## B4 — audit du consentement et des horodatages, 2 janvier 2027

### État observé

Le candidat sépare déjà `participation_consent_status` et `consent_to_aggregate`, ce qui est nécessaire : une personne peut participer et transmettre une preuve privée sans autoriser son inclusion dans une cohorte publique. Les observations ne sont éligibles à l'agrégation que si le participant est actif/terminé, avec consentement de participation accepté et consentement d'agrégation actif. L'insertion d'observation est maintenant bloquée après retrait.

Les invariants temporels et l'historique de consentement restent incomplets :
- `invited_at`, `accepted_at`, `withdrawn_at`, `invitation_expires_at` et `invitation_used_at` sont nullable et leurs relations temporelles ne sont pas imposées ;
- le statut accepté exige une version de consentement, mais pas un `accepted_at` non nul ; le statut withdrawn n'exige pas de `withdrawn_at` non nul ;
- l'état de consentement lui-même n'a pas encore sa machine à états : le contrôle actuel porte principalement sur `participation_status` ;
- le hash d'invitation est unique, mais l'expiration, l'utilisation unique et l'impossibilité de réinitialiser `invitation_used_at` ne sont pas garanties par une transition DB ;
- le booléen d'agrégation ne porte ni version propre, ni horodatage d'accord, ni horodatage de retrait ;
- la publication revalide la cohorte au moment de publier, mais un retrait postérieur à une publication ne déclenche pas encore de rétractation/invalidation.

### Proposition technique prudente

1. Rendre les événements de consentement horodatés et versionnés séparément : participation acceptée/declinée/retirée ; agrégation accordée/retirée.
2. Imposer les transitions : pending → accepted/declined/withdrawn ; accepted → withdrawn ; declined et withdrawn terminaux. Pour l'agrégation, false → true avec version/horodatage, true → false avec horodatage de retrait ; pas de réactivation silencieuse sans nouvel événement de consentement.
3. Imposer les contraintes de temps : acceptation après invitation et avant expiration ; token utilisé une seule fois ; retrait après acceptation/invitation ; dates et statuts cohérents ; aucune observation nouvelle après retrait.
4. Conserver les preuves de consentement comme événements auditables, sans exposer les tokens en clair.
5. Au retrait, invalider toute analyse non publiée qui contient le participant et recalculer avant toute nouvelle publication.

### Décision produit requise avant le schéma final

Le comportement des agrégats et rapports **déjà publiés** après retrait doit être explicite. Recommandation de confidentialité : rétracter/invalider les publications concernées, recalculer sans le participant, puis republier uniquement si le seuil de cohorte reste atteint ; sinon retirer les résultats. Cette règle a un impact produit, contractuel et potentiellement légal : elle n'est pas appliquée automatiquement dans le candidat sans validation de la politique par le propriétaire du produit.

Aucun changement de schéma n'a été fait pour ce lot B4 ; cette étape est une revue de décision. Elle évite d'encoder implicitement une règle de conservation ou de retrait qui n'a pas été validée.


## B5 — audit de l'autorisation des réviseurs, 2 janvier 2027

### État observé

Le noyau `evaluateBenchmarkObservationReview()` autorise actuellement le propriétaire de l'étude ou un acteur passé avec `isPlatformAdmin = true`. Cette fonction est un validateur pur : elle ne vérifie pas elle-même la session, l'appartenance à une étude, ni la provenance du booléen `isPlatformAdmin`. Ce booléen ne doit jamais provenir du corps HTTP ou de métadonnées modifiables par l'utilisateur.

Dans le candidat SQL, `reviewed_by` référence seulement `auth.users(id)`. Cela prouve que l'utilisateur existe, mais pas qu'il est propriétaire de l'étude, réviseur délégué, administrateur de plateforme autorisé ou distinct du contributeur. Il n'existe pas encore de table de réviseurs par étude ni d'endpoint de revue ; la seule route Benchmark actuelle est la lecture du catalogue.

### Architecture recommandée avant l'endpoint de revue

- L'acteur est dérivé côté serveur de la session Supabase vérifiée ; le client ne fournit jamais `reviewed_by` ni `isPlatformAdmin`.
- Par défaut, le propriétaire de l'étude peut réviser. Si une délégation est nécessaire, créer une relation `benchmark_study_reviewers` owner/study/user avec révocation explicite et historique ; une simple FK utilisateur ne suffit pas.
- Le rôle `platform_admin` doit provenir d'une source de rôles de confiance vérifiée côté serveur (ou d'un registre dédié), jamais de `user_metadata`, d'un champ du body ou d'un booléen du navigateur.
- La mutation de revue doit verrouiller l'observation et l'étude, vérifier que l'état précédent est `unverified`, vérifier l'acteur et écrire statut, note, acteur, date et événement dans une même transaction.
- Si l'application utilise un client service-role pour écrire, l'identité de l'acteur doit être authentifiée séparément et transmise à une procédure contrôlée ; ne jamais considérer le service-role comme l'identité humaine.

### Tests requis

Propriétaire autorisé ; utilisateur non lié refusé ; réviseur délégué actif autorisé ; réviseur révoqué refusé ; rôle platform_admin vérifié autorisé ; booléen/role forgé dans le body ignoré ; acteur manquant refusé ; seconde revue d'une observation déjà vérifiée/refusée refusée ; preuve d'audit atomique.

Aucun rôle ni table de délégation n'a été inventé dans ce lot. Il faut confirmer si les études seront strictement owner-only ou si les propriétaires pourront déléguer des réviseurs ; ce choix détermine le schéma et la politique RLS. En attendant, aucune route de mutation de revue n'est créée.


## B6 — audit et première contrainte des artefacts d'analyse/rapport, 2 janvier 2027

### État observé

Le candidat lie maintenant rapport et run exact par FK composite ; la finalisation du rapport exige un run completed avec le même `input_fingerprint`, et la publication vérifie à nouveau cette correspondance. Le run fige `run_id`, `study_id`, `input_fingerprint` et `methodology_versions` après insertion. Le rapport completed exige un `storage_path` et un checksum SHA-256 de forme hexadécimale ; les rapports completed sont immuables.

Nouvelle protection candidate : `storage_path` doit être exactement sous `owner_id/study_id/analysis_run_id/filename`, avec un nom de fichier limité à un jeu de caractères sûr ; checksum doit être null ou SHA-256 hexadécimal ; les états `not_started/failed` ne peuvent conserver un artefact partiel. L'adaptateur vérifie également le périmètre du chemin.

### Limites restantes

- Le fingerprint du run est seulement vérifié sur sa forme et son immutabilité après insertion ; le serveur doit calculer ce fingerprint depuis un snapshot canonique des observations, du catalogue et des versions méthodologiques approuvées. Un hash fourni par le client ne constitue pas une preuve.
- `methodology_versions` reste un objet JSON sans schéma canonique ni relation FK vers le catalogue versionné ; l'approbation méthodologique reste une décision du moteur de confiance.
- La contrainte SQL ne vérifie pas que l'objet existe réellement dans Storage, ni que le checksum correspond aux octets stockés. Il faut une orchestration de type saga : objet temporaire privé, upload, relecture/recalcul checksum, finalisation transactionnelle du rapport, puis nettoyage/réconciliation des artefacts orphelins.
- Aucun endpoint de génération/lecture de rapport ni test Storage E2E n'est ajouté ici. Les tests restent statiques ; la politique d'accès au bucket et la taille maximale des rapports doivent être confirmées dans la conception de l'API.


## B7 — audit du périmètre projet/établissement, 2 janvier 2027

### État observé

Le candidat lie `benchmark_studies(project_id, owner_id)` à `mio.projects(id, owner_id)` par FK composite. Le mapper `mapBenchmarkStudyRow` exige un `projectId` attendu explicite et refuse une ligne dont le `project_id` diffère. Les enfants sont ensuite liés à l'étude par FK composite owner/study, ce qui empêche le mélange d'owners.

Cela ne prouve pas qu'un projet est actif, ni que l'ID vient de la sélection active côté serveur. `project_id` reste nullable dans le candidat ; aucune route de création/lecture d'étude Benchmark n'existe encore. La route catalogue ne lit pas de projet. Il n'existe donc pas encore de vérification d'un projet actif avant la création d'une étude ou d'une mutation.

La source de vérité du projet doit aussi être clarifiée avant une contrainte SQL supplémentaire : dans les migrations versionnées sous `supabase/mio/migrations`, `0001_genesis_core.sql` crée `public.gc_projects`, tandis que `0003_mio_durable_conversations.sql` référence `mio.projects`. Le chemin de migration canonique de la table `mio.projects` et de son éventuel statut actif n'est pas établi par ces fichiers. Cela concorde avec l'audit antérieur de réconciliation des migrations ; aucune table ou colonne de statut n'est inventée pour contourner cette incohérence.

### Contrat requis pour la future API

- Dériver l'owner de la session Supabase vérifiée ; ne jamais accepter `owner_id` du client.
- Résoudre le projet actif depuis le contexte Mio serveur ou vérifier l'ID explicitement choisi par une requête owner-scoped contre la table canonique ; ne jamais déduire le projet d'un paramètre non vérifié.
- Refuser la création si aucun projet actif n'existe lorsque la politique produit exige un projet ; retourner un code d'erreur explicite.
- Figer `project_id` sur l'étude après sa création ; tous les endpoints utilisent l'étude et son projet comme périmètre, sans fallback vers un autre projet ou vers des données account-level.
- Tester owner différent, projet inexistant, projet archivé/inactif, projet absent, étude d'un autre projet, changement de projet en cours de run et accès aux enfants hors étude.

Aucune migration ni route n'est ajoutée tant que la table canonique `mio.projects` et sa règle d'activation ne sont pas réconciliées. Le mapper actuel reste une protection de lecture, pas une autorisation d'écriture.
