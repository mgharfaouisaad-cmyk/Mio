# Mio — état d'exécution durable

Dernière mise à jour : 31 décembre 2026  
Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`  
Branche : `mio-core`  
HEAD actuel : `1831e7857421a4c7d4bdd9bc570debc821ab5427`  
PR : #15, ouverte en brouillon, non fusionnée.

## Garde-fous actifs
- Ne pas modifier `main`, ne pas fusionner PR #15 sans autorisation.
- Mio doit utiliser une base Supabase physiquement dédiée.
- Le projet précédemment configuré `thrgplygafnwuntqyqoq` est partagé avec Benchmark et EnterOS : interdit pour Mio.
- Ne pas modifier ce projet partagé, ses migrations, tables, fonctions, données ou secrets.
- Aucun service payant, appel IA payant, souscription, dépense ou déploiement Production sans autorisation.
- Ne jamais utiliser les variables Supabase génériques Benchmark comme fallback Mio.

## Lot 1 — barrière de sécurité
- Client navigateur et client serveur Mio distincts du client de compatibilité Benchmark.
- Validation des trois variables Mio, de l'URL HTTPS et de la concordance host/ref.
- Refus explicite du projet partagé connu.
- Allowlist de projets physiquement vérifiés volontairement vide : aucun project ref ne peut se connecter avant une inspection dédiée et un ajout explicite au code.
- Health et connection endpoints signalent le blocage sans révéler de secret.
- Test local sans réseau couvrant sept assertions ; CI du commit précédent a réussi typecheck, test d'isolation, smoke test documentaire et build.

## État prouvé
- Dépôt et branche de travail vérifiés.
- Application Next.js / React / TypeScript présente.
- Espace Mio, espace connaissances, dossiers, mémoires, sources, documents et conversations durables présents dans le code.
- API assistant présente mais dépendante de `OPENAI_API_KEY`.
- Migrations de conversations et index d'idempotence présents dans le dépôt et listés dans l'historique distant partagé.
- Inventaire Supabase démontre que l'ancien projet est partagé ; aucun nouveau projet dédié n'a été créé.
- Aucun parcours authentifié E2E ni restauration réelle après redémarrage n'est prouvé.

## Travaux restants — ordre strict
1. **Bloquant :** disposer d'un projet Supabase exclusivement Mio, coût nul ou approuvé. Ne pas créer de projet ni engager de coût sans validation requise.
2. Vérifier physiquement ce projet et ajouter son ref à l'allowlist uniquement après preuve d'exclusivité.
3. Reconstituer et versionner les migrations exactes de fondation Mio manquantes ; comparer au schéma attendu avant application.
4. Configurer les trois variables `NEXT_PUBLIC_MIO_SUPABASE_*` dans Preview.
5. Ajouter des tests d'intégration RLS avec deux comptes de test dédiés.
6. Tester upload, téléchargement signé, suppression et reprise des objets Storage orphelins.
7. Tester conversations : interruption fournisseur, doublon request_id, replay, reprise après redémarrage.
8. Configurer un fournisseur IA uniquement après autorisation explicite ; ne jamais déposer la clé dans GitHub ou dans le chat.
9. Construire des tests NLP, raisonnement, planification et mémoire sur un corpus synthétique reproductible.
10. Ajouter un véritable ordonnanceur et un registre d'actions à approbation atomique avant toute autonomie élargie.
11. Ajouter ML et Computer Vision après les tests mémoire/raisonnement ; robotique en simulation seulement.
12. Ajouter E2E authentifié, sécurité, charge, restauration et procédure de sauvegarde.
13. Revue finale, Preview testée, puis demander l'autorisation avant fusion ou production.

## Prochaine action exacte
Cette étape est remplacée par les addenda de vérification ci-dessous ; conserver les conclusions et la prochaine action finale à jour.

## Lot 2 — cycle de vie des documents (31 décembre 2026)
- Audit du flux d'import : Storage upload → source → document → journal → extraction.
- Défaut confirmé : une erreur après insertion de la fiche document pouvait déclencher le nettoyage de l'objet Storage, puis laisser la fiche DB orpheline ; le chemin de récupération ne connaissait pas l'ID déjà créé et pouvait tenter une seconde insertion.
- Correctif sur `mio-core` : conserver l'ID du document dès sa création ; si Storage cleanup échoue, préserver la fiche existante comme point de reprise ; si Storage cleanup réussit mais la suppression DB échoue, conserver et marquer la fiche de nettoyage ; ne supprimer la source qu'une fois le document réellement nettoyé ; recharger l'état si une fiche de reprise subsiste.
- Aucun appel Supabase distant, aucune migration et aucun déploiement n'ont été effectués pendant ce correctif.
- Vérification à venir : typecheck, tests d'isolation, smoke test documentaire et build de production via CI.

## Lot 2 — cycle de vie des documents : vérifié par CI
- Commit : `ecf44fa55ea67e50f549828de6980487fd5be868`.
- Correction du chemin d'échec partiel d'import : l'ID de la fiche est conservé ; la fiche existante sert de point de reprise si le nettoyage Storage échoue ; une suppression DB échouée après nettoyage Storage laisse une fiche explicitement marquée ; la source liée n'est supprimée qu'après nettoyage confirmé.
- Workflow GitHub Actions `53019450040` terminé avec succès sur ce commit : installation, typecheck, test d'isolation, test documentaire et build de production.
- Limite de preuve : il s'agit d'une validation CI/build. Le parcours Storage réel reste non testé tant que l'infrastructure dédiée Mio n'est pas disponible.

## Risque confirmé — synchronisation multi-appareils
- `saveMioWorkspaceToCloud` utilise actuellement des upserts sur l'ensemble des projets et éléments locaux.
- Deux appareils ayant chargé une même version peuvent donc s'écraser mutuellement si l'un modifie une ligne pendant que l'autre conserve une copie plus ancienne.
- Le code de lecture expose `updated_at`, mais les migrations de fondation actuellement versionnées ne décrivent pas le schéma `mio.projects/work_items` réellement utilisé ; les anciennes migrations `public.gc_*` sont incompatibles.
- Ne pas ajouter de contrôle optimiste ou de migration sur une hypothèse de schéma. Reconstituer d'abord les migrations exactes et vérifier les triggers/colonnes sur une future base exclusivement Mio.

## Vérification CI du HEAD courant
- HEAD : `3be23844e2a0c7ac4002e45f58002142f65100e5`.
- Workflows `53019683033` (Validate application), `53019683036` et `53019675194` (GENESIS CORE validation) : tous terminés avec succès.
- Étapes réussies : installation, typecheck, sept assertions d'isolation, smoke test documentaire et build de production.
- Ces résultats ne remplacent pas les tests authentifiés, Storage réel, RLS croisé ou restauration après redémarrage.

## Prochaine action exacte
Reconstituer le schéma de fondation Mio à partir de sources fiables et auditer le cycle de synchronisation pour concevoir une écriture atomique anti-écrasement multi-appareils. Ensuite, ajouter les tests de mémoire persistante, sauvegarde/restauration et reprise après redémarrage. Le provisionnement reste bloqué jusqu'à preuve d'une base dédiée et validation du coût ; aucun merge ni déploiement Production.


## Lot 3 — rappel contextuel des mémoires
- Ajout d'un moteur lexical déterministe et testable pour classer mémoires, tâches, dossiers et sources selon la demande, avec normalisation des accents français.
- Les éléments pertinents passent avant les éléments récents sans correspondance ; un petit fallback récent préserve la continuité lorsque la requête ne correspond à rien.
- Les niveaux de confiance, les sources et les frontières de projet restent inchangés ; les filtres d'appartenance sont appliqués avant le classement.
- Tests Node intégrés à la CI : normalisation des accents, stop words, pertinence d'une mémoire ancienne, fallback récent borné et collection vide ; tous réussis.
- Cette recherche reste lexicale : elle ne constitue pas encore une recherche sémantique vectorielle ni une preuve de rappel en production.

## Prochaine action exacte
Après validation CI du moteur de rappel, reconstituer les migrations exactes du schéma Mio et concevoir l'écriture atomique anti-écrasement multi-appareils. L'inventaire Supabase accessible ne contient qu'un projet partagé interdit à Mio. Aucune migration, dépense, fusion ni publication Production.

## Vérification CI — rappel contextuel et isolation source
- HEAD testé : `70ca12688bb57dec29577de302106a59c36358d5`.
- Workflows push et pull request : runs `53020396818`, `53020403041` et `53020403112`, tous terminés avec succès.
- Installation, TypeScript, tests d'isolation Supabase, tests documentaires, tests de rappel contextuel et build de production : succès.
- Le test d'isolation inclut désormais un contrôle statique des dossiers Mio pour interdire les clients et variables Supabase génériques de compatibilité Benchmark.
- Aucun test d'intégration Supabase, RLS multi-comptes, Storage réel ou restauration après redémarrage n'a été exécuté : le backend dédié est toujours absent.


## Lot 4 — précision du rappel lexical
- Le score lexical compare désormais les tokens normalisés complets au lieu de rechercher une sous-chaîne ; cela évite par exemple qu'une recherche `art` corresponde au mot `partage`.
- Un test unitaire couvre explicitement ce faux positif.
- Les workflows push et pull request sur le commit `609123b31d99bd917c553d86e3e2b79e20d677c0` ont tous réussi : runs `53020819369`, `53020819470` et `53020813436`.
- Installation, TypeScript, test d'isolation, smoke test documentaire, tests de rappel et build de production : succès.
- Limite : rappel lexical sur un ensemble candidat borné ; aucune recherche sémantique ni exhaustivité du corpus n'est démontrée.

## Lot 5 — inventaire du contrat de schéma applicatif
- Ajout de `docs/MIO-SCHEMA-CONTRACT-DRAFT.md`, document explicitement non exécutable qui inventorie les tables/colonnes demandées par le code et les contraintes de sécurité/relations à vérifier.
- Vérification des quatre migrations versionnées : `0001`/`0002` décrivent l'ancienne structure `public.gc_*`; `0003` suppose que `mio.projects(id, owner_id)` existe déjà; `0004` ajoute uniquement l'index d'idempotence des messages.
- Le dépôt ne contient donc toujours pas les migrations de fondation exactes de `mio.projects`, `work_items`, `dossiers`, `memories`, `sources`, `documents` et `activity`. Le contrat dérivé du code ne remplace pas une source SQL validée.
- Aucune migration n'a été générée ou appliquée ; aucune base distante n'a été consultée ni modifiée pour ce lot.

## Prochaine action exacte
Récupérer les migrations SQL exactes validées ou une exportation de schéma depuis une infrastructure exclusivement Mio, puis comparer chaque objet au contrat `docs/MIO-SCHEMA-CONTRACT-DRAFT.md`. Tant que cette preuve n'existe pas, ne pas appliquer SQL et ne pas coder de verrouillage optimiste multi-appareils sur des colonnes/triggers supposés. Continuer ensuite avec une écriture atomique anti-écrasement et des tests de persistance, sauvegarde/restauration et reprise après redémarrage. Ne pas utiliser le projet Supabase partagé, ne pas engager de dépense, ne pas fusionner et ne pas publier en Production.
