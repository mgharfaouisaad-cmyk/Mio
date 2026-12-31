# Mio — état d'exécution durable

Dernière mise à jour : 31 décembre 2026  
Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`  
Branche : `mio-core`  
HEAD actuel : `1b537e7d382088193d6fbed63628669951f3ccb6`  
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


## Lot 6 — cohérence des liens entre projets
- Audit de l'espace connaissances : les listes de sélection pouvaient afficher des dossiers/sources d'autres projets lorsque la vue « Tous les projets » était active ; les formulaires acceptaient alors des références croisées incohérentes avec le périmètre du nouvel enregistrement.
- Correction côté interface et validation avant écriture : un dossier ne peut être lié qu'à un enregistrement du projet explicitement sélectionné ; une mémoire non rattachée à un projet ne peut référencer qu'une source non rattachée ; une mémoire de projet peut référencer une source de ce même projet ou une source de compte non rattachée.
- Changement de projet : les anciennes sélections de dossier et de source sont réinitialisées afin d'éviter la réutilisation accidentelle d'un identifiant d'un autre périmètre.
- Ajout de fonctions pures de contrôle et de trois groupes de tests couvrant les liens valides, les liens inter-projets refusés et les enregistrements non rattachés.
- Ces contrôles applicatifs améliorent la cohérence UX mais ne remplacent pas des clés étrangères composites et des politiques RLS côté PostgreSQL ; ces dernières restent à vérifier sur le futur projet dédié.
- CI du commit `25acc25918c8ae6e9af2d871bf1699a7769d478f` : les trois workflows précédents ont terminé avec succès (typecheck, isolation, documents, retrieval, scope, build).
- Correctif complémentaire : la fonction d'import documentaire vérifie désormais aussi le dossier lié avant d'envoyer le fichier au Storage. Cette vérification réutilise la garde testée `isMioDossierLinkAllowed` et évite qu'un document soit rangé dans le mauvais périmètre via l'import direct.
- CI du commit courant `1b537e7d382088193d6fbed63628669951f3ccb6` : workflow push `53022488301` démarré ; installation des dépendances en cours au dernier contrôle. Les validations du correctif d'import ne sont donc pas encore déclarées réussies.

## Lot 7 — contrôle du périmètre lors de l'import documentaire
- La création d'une source vérifiait déjà le dossier sélectionné, mais l'import de document pouvait encore transmettre directement un `dossier_id` sans revalider son appartenance au projet actif.
- Ajout de la même validation stricte au début de `uploadDocument`, avant tout transfert Storage. Un dossier absent du cache local ou appartenant à un autre projet bloque maintenant l'import.
- Le correctif est poussé sur `mio-core` dans le commit `1b537e7d382088193d6fbed63628669951f3ccb6`.
- Workflow GENESIS CORE push `53022488301` en cours ; typecheck, tests et build à attendre avant validation.

## Lot 8 — verrouillage du fournisseur IA et des coûts
- Audit de la route `/api/mio/assist` : elle utilisait la variable générique `OPENAI_API_KEY`. Cette convention ne garantissait pas l'isolation des secrets et ne matérialisait pas une autorisation explicite des appels potentiellement payants.
- Correction : Mio accepte désormais uniquement `MIO_OPENAI_API_KEY` et exige en plus `MIO_AI_PROVIDER_ENABLED=true`. Une clé générique `OPENAI_API_KEY` est ignorée, même si elle est présente. Le fournisseur est désactivé par défaut.
- Ajout d'un module de configuration pur, d'une déclaration TypeScript et de cinq tests : désactivation par défaut, refus de clé générique, refus sans clé dédiée, refus sans opt-in, activation seulement avec les deux conditions.
- Mise à jour de `.env.example`, README et guide Supabase ; ajout du test au workflow de validation de la branche Mio et au workflow CI PR.
- Aucune clé n'a été créée, copiée ou enregistrée ; aucune requête OpenAI n'a été lancée. L'activation reste subordonnée à l'autorisation explicite et à une clé dédiée.
- Le correctif d'import documentaire `1b537e7d` a passé intégralement le workflow push `53022488301` (typecheck, isolation, documents, retrieval, scope, build).
- Le workflow courant du commit `3a17861866fab8d688c9e60f5aa6c95ec6c0d5ef`, run `53022807015`, est en cours ; il inclut le nouveau test fournisseur. Ne pas le déclarer vert avant son achèvement.

## Prochaine action exacte
Continuer l'audit code-only des frontières projet, du cycle de vie documentaire et de la reprise conversationnelle. Pour le schéma et la synchronisation atomique, retrouver les migrations de fondation Mio validées depuis une source exclusivement Mio ou obtenir une exportation de schéma autorisée ; l'historique Git inspecté ne les contient pas. Ne pas consulter ni utiliser la base Supabase partagée pour contourner ce blocage. Comparer ensuite les migrations au contrat `docs/MIO-SCHEMA-CONTRACT-DRAFT.md`, puis concevoir l'écriture atomique anti-écrasement et ses tests d'intégration sur une base dédiée.
