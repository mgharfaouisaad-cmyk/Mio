# Mio — état d'exécution durable

Dernière mise à jour : 2 janvier 2027  
Dépôt : `mgharfaouisaad-cmyk/Mio`  
Branche de travail : `mio-logical-isolation`  
HEAD PR courant : `8c25e6c47223c0817ddd314cdd49d9f73c0b3b73` (documentation, PR #16)
Dernier commit applicatif Benchmark validé par les deux workflows : `663c4cdb3a7389b66cc974abfe08b917313c7781`  
PR #16 : ouverte en brouillon, non fusionnée.

## Garde-fous actifs — état courant
- Ne pas modifier `main`, ne pas fusionner PR #16 et ne pas déployer en Production sans autorisation explicite.
- Le backend Mio utilise le schéma logique `mio` dans le projet Supabase partagé `thrgplygafnwuntqyqoq`, avec tables, politiques RLS et migrations propres à Mio. Cette décision remplace les anciennes notes qui exigeaient un projet Supabase physiquement séparé.
- Ne jamais modifier les objets Benchmark ou EnterOS, ni réutiliser leurs secrets, clés, fonctions, dépôts ou données. Les requêtes Mio restent dans `mio` et filtrées par propriétaire.
- Aucun service payant, appel IA payant, souscription, nouvelle branche Supabase facturée ou dépense sans autorisation.
- Le fournisseur IA Mio reste désactivé par défaut ; aucun appel fournisseur ne doit être activé.
- Continuer audit-first, corrections systémiques, tests de non-régression et vérification des effets de bord.
- Enchaîner automatiquement les étapes ordinaires, réversibles et non payantes sans demander une validation conversationnelle. Les garde-fous Production, données destructives, dépenses et secrets restent inchangés.

> Les sections historiques ci-dessous décrivent l'état antérieur au basculement vers le dépôt `Mio`, la branche `mio-logical-isolation` et le backend logique partagé. En cas de contradiction, le présent bloc et l'addendum du 2 janvier 2027 font foi.

## Lot 1 — barrière de sécurité (état actuel)
- Client navigateur et client serveur Mio séparés du client de compatibilité Benchmark ; aucun fallback vers le client historique.
- Les trois variables `NEXT_PUBLIC_MIO_SUPABASE_URL`, `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY` et `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF` sont validées, avec URL HTTPS et concordance host/ref.
- L'allowlist contient uniquement le projet audité `thrgplygafnwuntqyqoq`, explicitement autorisé pour l'isolation logique dans le schéma PostgreSQL `mio`.
- Ce n'est pas une isolation physique : le projet Supabase est partagé, mais Mio utilise `db.schema = "mio"`, RLS owner-scoped et aucune lecture/écriture des objets Benchmark/EnterOS.
- Le schéma `mio` n'est pas accessible à `anon` (pas de USAGE) ; les utilisateurs authentifiés utilisent une session et une clé publishable, sans clé service-role dans le navigateur.
- Les endpoints health/connection signalent les blocages sans révéler de secret ; les tests d'isolation et de configuration sont inclus dans CI.

## État prouvé
- Dépôt et branche de travail vérifiés.
- Application Next.js / React / TypeScript présente.
- Espace Mio, espace connaissances, dossiers, mémoires, sources, documents et conversations durables présents dans le code.
- API assistant présente ; fournisseur désactivé par défaut, activation possible uniquement avec `MIO_AI_PROVIDER_ENABLED=true` et `MIO_OPENAI_API_KEY` dédiées.
- Migrations de conversations et index d'idempotence présents dans le dépôt et listés dans l'historique distant partagé.
- Inventaire Supabase démontre que l'ancien projet est partagé ; aucun nouveau projet dédié n'a été créé.
- Aucun parcours authentifié E2E ni restauration réelle après redémarrage n'est prouvé.

## Travaux restants — ordre strict
1. **Terminé — Option B :** utiliser le projet Supabase partagé audité avec le schéma logique dédié mio. Ne pas créer de projet physique séparé sans décision explicite.
2. **Terminé — vérification du backend :** le projet partagé et son project ref sont vérifiés ; l'allowlist Mio n'autorise que ce ref et les clients fixent le schéma mio.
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


## Lot 9 — autosauvegarde avec détection optimiste des conflits
- L'audit de src/lib/mio/repository.ts a confirmé que l'autosauvegarde utilisait des upsert par identifiant : un appareil avec un état ancien pouvait remplacer les modifications d'un autre appareil.
- Remplacement des upserts d'autosauvegarde par des écritures distinctes : INSERT pour une nouvelle ligne ; UPDATE conditionnel sur id, owner_id et la valeur updated_at précédemment lue pour une ligne existante.
- Chaque mise à jour écrit une valeur updated_at strictement supérieure à la version connue. Si la comparaison ne trouve plus la ligne, l'enregistrement s'arrête avec un conflit explicite au lieu d'écraser la version distante.
- Ajout de fingerprints de contenu pour ne modifier que les lignes réellement changées ; une modification locale d'une tâche n'incrémente plus artificiellement la version de toutes les autres lignes.
- Ajout d'une file d'attente des autosauvegardes dans le même onglet, de caches de versions/fingerprints par propriétaire, de leur rafraîchissement au chargement et de leur invalidation à la suppression.
- Ajout de filtres explicites owner_id aux lectures de l'espace cloud et à la comparaison de transfert, en complément de RLS.
- Ajout de tests unitaires sur l'horodatage strictement croissant et les fingerprints de contenu.
- Limite importante : il s'agit d'un contrôle optimiste par enregistrement, pas d'une transaction atomique sur tout le workspace. Une sauvegarde peut enregistrer des lignes avant de rencontrer un conflit sur une autre. La validation de updated_at, des règles RLS et des scénarios réels à deux appareils reste obligatoire sur une base exclusivement Mio.
- Le premier contrôle CI du code de synchronisation a révélé une erreur TypeScript (user non destructuré dans l'aperçu de transfert). Elle a été corrigée immédiatement dans le commit 77825cb0. Le commit de code 7cf48505 a ensuite passé les trois workflows push/PR avec succès (typecheck, isolation, extraction documentaire, retrieval, scope, provider, versions et build). Le commit documentaire 6cdc3137 a également passé les workflows push et GENESIS CORE PR ; la validation applicative PR s'est terminée avec succès sur le code identique.


- Dernier ajustement après revue : les lectures de synchronisation incluent maintenant aussi les champs persistés status et priority dans les fingerprints, afin de comparer les valeurs réelles et d'éviter un faux état inchangé.
- HEAD courant d5996266 : trois validations GitHub Actions sont en file d'attente (push, GENESIS CORE PR et validation applicative PR). Le résultat de ces runs doit être vérifié avant de déclarer le dernier ajustement validé.


## Lot 10 — discipline de vérité de la mémoire
- Renforcement du prompt système de Mio : les mémoires active sont le contexte courant ; superseded et archived restent historiques et ne doivent pas être présentées comme des faits ou décisions en vigueur.
- En cas de contradiction entre deux mémoires actives, Mio doit exposer le conflit au lieu de choisir arbitrairement.
- Quand une mémoire pointe vers une source, Mio ne peut citer que le titre et l'extrait réellement fournis dans son contexte.
- Cette règle complète les champs confidence/status/verified_at et la récupération contextuelle ; elle ne constitue pas encore un test de raisonnement sémantique ni une validation runtime du fournisseur.
- Dernier code de synchronisation d5996266 : workflow push 53023961465 et validation applicative PR 53023967886 réussis ; le workflow GENESIS CORE PR 53023967814 est encore en cours au dernier contrôle.
- HEAD courant 49164cd a ajouté cette politique mémoire ; ses trois workflows push/PR ont terminé avec succès. Le commit suivant 8325c4b a également passé ses trois workflows (push, GENESIS CORE PR, validation applicative PR).


## Lot 11 — continuité de l'historique conversationnel
- La route GET des conversations récupérait les 200 premiers messages en ordre croissant ; les fils dépassant cette limite pouvaient donc masquer les échanges les plus récents.
- Correction : charger les 200 messages les plus récents en ordre décroissant, avec un second tri déterministe par id, puis inverser le résultat pour l'affichage chronologique.
- Le rapprochement de l'état delivery_status avec la réponse assistant liée est conservé.
- CI du commit mémoire 49164cd : push et PR GENESIS CORE réussis ; validation applicative PR réussie. Le commit conversation 1a576199 est en validation push au dernier contrôle, avec installation/typecheck/tests passés et build en cours.


## Lot 12 — isolation de l'idempotence conversationnelle
- Un audit complémentaire a identifié qu'un request_id déjà enregistré pouvait être retrouvé avant de vérifier le périmètre de sa conversation.
- Ajout d'une vérification du propriétaire, de la conversation existante, du projet demandé et, lorsqu'il est fourni, de l'identifiant du fil demandé avant de rejouer une réponse précédente.
- Ajout d'un garde-fou pur et de tests couvrant même fil, reprise sans conversationId dans le même projet, fil différent et projet différent.
- Les commits complémentaires de garde-fou et de tests ont été intégrés sur mio-core ; aucun autre projet n'a été touché.
- Sur HEAD 2d2543b5, le workflow Validate application PR 53024309937 a terminé avec succès (typecheck, isolation, extraction, retrieval, scope, provider, sync-version et build). Le workflow push GENESIS CORE 53024302420 a réussi toutes les étapes jusqu'au build, encore en cours au dernier contrôle.


## Lot 11 — isolation du rejeu idempotent des conversations
- L'audit de /api/mio/assist a révélé qu'un request_id déjà utilisé par le même propriétaire pouvait être rejoué sans vérifier que le message d'origine appartenait au même projet ou au même fil de conversation. Un identifiant réutilisé par erreur entre deux projets pouvait donc renvoyer la réponse de l'autre fil au même compte.
- Correction : avant de renvoyer une réponse précédente, Mio relit la conversation d'origine et vérifie le propriétaire, le projet demandé et, si un conversationId est fourni, l'identifiant exact du fil. En cas de divergence, la route renvoie HTTP 409 sans exposer l'ancienne réponse.
- Ajout d'une garde pure et de tests couvrant même fil, même projet, conversation implicite, changement de projet et changement de fil.
- Une validation intermédiaire sur le commit de route seul a échoué car la déclaration de la nouvelle garde n'était pas encore présente dans ce commit intermédiaire. Les commits suivants ont ajouté le module et sa déclaration ; sur le HEAD courant 2d2543b5, la validation applicative PR 53024309937 et le workflow push 53024302420 ont réussi, tout comme le workflow push du commit final de tests 53024297322. Le workflow GENESIS CORE PR 53024310011 reste en cours au dernier contrôle.
- Les validations précédentes du contrôle optimiste sur d5996266 sont toutes réussies : push 53023961465, GENESIS CORE PR 53023967814 et validation applicative PR 53023967886.

## Prochaine action exacte
Attendre la fin du workflow GENESIS CORE PR 53024310011 pour le HEAD 2d2543b5 et vérifier qu'il est vert. Continuer ensuite l'audit de la cohérence du cycle de vie des conversations et des documents. Les tests runtime de persistance, RLS, stockage privé, reprise après redémarrage et synchronisation réelle entre deux appareils restent bloqués jusqu'à l'obtention des migrations validées et d'une base Supabase physiquement dédiée à Mio. Ne jamais utiliser le projet partagé, ne pas fusionner PR #15 et ne pas déployer sans accord explicite.


## Lot 13 — orientation stratégique : Mio devient le noyau prioritaire de GENESIS
Décision produit confirmée le 31 décembre 2026 :
- Mio est le produit central et le chantier prioritaire. Il doit absorber les capacités fonctionnelles utiles de GENESIS Benchmark et d'EnterOS, les coordonner et les exposer depuis une expérience Mio cohérente.
- L'objectif n'est pas de conserver trois assistants concurrents : Mio devient l'interface principale de compréhension, d'analyse, de décision, de planification, d'orchestration et de suivi.
- Cette unification porte sur les capacités, contrats d'API, méthodes et flux de travail. Elle ne donne pas l'autorisation de fusionner les dépôts, bases, schémas, utilisateurs, secrets, données ou environnements.
- Les capacités existantes doivent d'abord être inventoriées et évaluées. Réutiliser les fonctions fiables ; adapter celles qui sont spécialisées ; reconstruire uniquement ce qui manque. Ne pas recopier aveuglément les anciens systèmes.
- Conserver la provenance : chaque résultat issu de Benchmark ou EnterOS doit pouvoir indiquer sa source, son niveau de confiance, son statut (réel/simulé), ses limites et les validations humaines requises.

### Capacités à intégrer depuis Benchmark
1. Catalogue sectoriel, taxonomie d'industries et relations secteur-indicateur.
2. Méthodologie des métriques : définition, unité, dénominateur, normalisation, dimensions, taille d'échantillon et règles de comparabilité.
3. Audit de qualité des données et des méthodologies ; blocage explicite des comparaisons non approuvées.
4. Collecte et registre de sources, provenance, fraîcheur, confiance et corroboration multi-sources.
5. Moteur d'analyse comparative et de détection d'opportunités, uniquement lorsque les preuves sont suffisantes.
6. Rapports explicables, avec données observées, hypothèses, lacunes et recommandations séparées.

### Capacités à intégrer depuis EnterOS
1. Décomposition d'une mission en étapes traçables.
2. Planification et affectation des tâches aux agents/outils disponibles.
3. File d'exécution, états, reprises, idempotence et journal d'activité.
4. Contrôle des permissions, approbation humaine, annulation et audit des actions.
5. Contrôle des coûts et des budgets avant toute opération payante.
6. Exécution MOCK clairement étiquetée comme simulation ; LIVE interdit par défaut et soumis à approbation explicite.

### Architecture cible
- CORE / Mio orchestre les capacités via des interfaces et adaptateurs explicites, pas par accès direct non contrôlé aux bases des anciens projets.
- Séparer les couches : mémoire et contexte Mio ; raisonnement et planification ; outils/adaptateurs Benchmark ; moteur d'exécution inspiré d'EnterOS ; registre de preuves ; contrôle de sécurité et d'approbation.
- Démarrer par des contrats typés et des adaptateurs en lecture seule. Toute écriture vers un système externe doit être explicitement autorisée, limitée au projet cible et journalisée.
- Les données Benchmark/EnterOS ne sont pas automatiquement copiées dans la mémoire Mio. Mio peut les consulter via des interfaces autorisées et enregistrer uniquement les éléments nécessaires avec provenance.
- Maintenir l'isolation Supabase déjà imposée pour Mio. Le projet partagé `thrgplygafnwuntqyqoq` reste interdit pour les connexions et écritures Mio.

### Ordre de réalisation
1. Terminer l'audit fonctionnel et technique des capacités Benchmark et EnterOS, à partir du code, des migrations, des Edge Functions, des tests et des PR existantes.
2. Produire une matrice « capacité / source actuelle / maturité / risques / adaptateur cible Mio / tests d'acceptation ».
3. Stabiliser le noyau Mio : persistance, mémoire, conversations, authentification, synchronisation, documents et sécurité.
4. Intégrer d'abord les fonctions Benchmark en lecture seule et les résultats explicables.
5. Intégrer ensuite la planification et l'orchestration EnterOS en mode MOCK, avec approbation humaine obligatoire.
6. Ajouter des tests contractuels et des tests de non-régression pour chaque adaptateur.
7. Valider l'intégration de bout en bout sur des environnements dédiés, puis seulement envisager les écritures contrôlées.
8. Une fois Mio fiable et utilisable, l'utiliser comme copilote pour auditer, planifier, programmer et tester les autres projets, sans mélanger leurs ressources.

### Critères de sortie avant de passer à d'autres projets
- Un seul espace de travail Mio permet de retrouver le contexte, les décisions, les preuves, les tâches et l'historique.
- Mio peut exécuter un audit Benchmark en lecture seule et produire un rapport traçable, sans inventer de données.
- Mio peut transformer une mission en plan EnterOS, la simuler, suivre chaque étape et demander l'approbation avant toute action réelle.
- Les erreurs, conflits, reprises et résultats simulés/réels sont visibles et testés.
- Les tests d'isolation, de sécurité, de persistance, de synchronisation et de reprise sont passés sur un backend exclusivement Mio.
- La documentation, les tests et l'état d'exécution correspondent au code réellement livré.

### Garde-fous maintenus
- Pas de fusion automatique de PR #13, #14 ou #15 ; pas de réutilisation automatique de leurs migrations ou de leurs ressources distantes.
- Pas de fusion de bases, secrets, comptes, dépôts ou environnements.
- Pas de fournisseur IA payant, mode LIVE, migration distante, dépense, merge ou déploiement Production sans accord explicite.
- Ne jamais présenter les sorties MOCK d'EnterOS comme une intelligence réelle, ni les métriques Benchmark non approuvées comme comparables.


## Lot 12 — fiabilité et testabilité de l'historique conversationnel
- Extraction de la réconciliation de l'historique dans `src/lib/mio/conversation-history.mjs`, fonction pure sans dépendance Supabase.
- La route GET des conversations délègue maintenant à ce module après lecture des 200 messages les plus récents, triés de façon déterministe en ordre descendant.
- La fonction restaure l'ordre chronologique, reconnaît les réponses assistant durables via `in_reply_to_message_id`, et réconcilie `delivery_status` sans écraser les autres métadonnées.
- Les entrées mal formées (metadata non objet) ne sont pas interprétées comme des liens de réponse.
- Ajout de tests unitaires pour l'ordre, la réconciliation, la conservation des métadonnées, l'absence de mutation des entrées et les métadonnées mal formées.
- Fichiers modifiés : `src/app/api/mio/conversations/route.ts`, `src/lib/mio/conversation-history.mjs`, `scripts/test-mio-sync-version.mjs`.
- Les workflows GitHub Actions du commit `ce642a068896c6d45d3f8ceac607c7fde714afbf` sont terminés avec succès : typecheck, isolation, extraction documentaire, retrieval, périmètre, fournisseur IA, synchronisation/version, tests de conversations et build.
- Aucun backend, secret, service payant ni paramètre de configuration Preview/Production n'a été modifié. Le commit a déclenché un déploiement Preview automatique.

- Le premier passage des nouveaux tests a révélé deux erreurs dans les fixtures/assertions de test (ordre attendu et index de l'entrée vérifiée), pas dans la fonction de production ; elles ont été corrigées, puis les workflows push et PR ont passé les tests et le build. La validation confirme le code sur CI, pas un test E2E connecté à Supabase.
- Le déploiement Vercel Preview du commit `ce642a068896c6d45d3f8ceac607c7fde714afbf` est `READY`, cible Preview (`target: null`), URL `https://genesis-benchmark-qcbqfqvks-mgharfaouisaad-1213.vercel.app`. Il n'est pas en Production et n'est pas considéré comme validation backend : les variables Supabase dédiées Mio restent absentes.
- Le build Vercel a signalé deux vulnérabilités de dépendances (une modérée, une élevée) ainsi qu'un avertissement de script d'installation non autorisé pour `tesseract.js@7.0.0`. Audit détaillé et correction à planifier sans mise à niveau forcée.


## Lot 14 — audit SQL, dépendances et capacités Benchmark / EnterOS
- Audit documentaire versionné dans `docs/MIO-PLATFORM-INTEGRATION-AUDIT-2026-12-31.md`.
- Migrations Mio : 0001/0002 créent l'ancien modèle `public.gc_*`, tandis que 0003/0004 ciblent `mio.*`. 0003 suppose une fondation `mio.projects(id, owner_id)` absente des sources retrouvées ; le bootstrap du schéma, les tables métier et les policies Storage Mio ne sont donc pas reproductibles à partir des migrations disponibles.
- 0001/0002 contiennent des fonctions `SECURITY DEFINER` publiques sans révocation EXECUTE explicite ; elles ne doivent pas être réutilisées telles quelles. Aucun SQL distant n'a été exécuté.
- Dépendances : package.json utilise des plages semver et aucun lockfile npm/pnpm/yarn/bun n'a été trouvé à la racine de mio-core. Les deux alertes Vercel et l'avertissement d'installation tesseract.js ne peuvent pas être attribués à des versions exactes sans arbre verrouillé. Aucune dépendance n'a été modifiée.
- Benchmark inventorié : catalogue métrique, règles de comparabilité, audit de méthodologie et garde de publication. « ready_for_human_review » reste distinct de « approved ».
- EnterOS inventorié : registre de sources, planification en cinq étapes, file de tâches, worker MOCK, approbations et ledger budgétaire. Le worker observé est MOCK ; le ledger ne prouve pas un chemin LIVE complet.
- Risques identifiés : reprise des tâches bloquées en état running après crash, journal d'activité non bloquant dans le worker, séparation demandeur/approbateur non démontrée, plancher d'échantillon retiré de l'audit de méthodologie par la correction PR #14.
- Matrice et architecture d'adaptateurs Mio en lecture seule documentées. Aucune fusion de dépôts, base, données ou secrets ; aucun merge PR, aucun déploiement Production.
- Commit de documentation : `f9f5db20925ea5f46c081e12bc3d4be99104ea4b`.


## Addendum — continuité, isolation locale et conversations (2 janvier 2027)

### Référentiel actif
- Dépôt `mgharfaouisaad-cmyk/Mio`, branche `mio-logical-isolation`, PR #16 ouverte en brouillon et non fusionnée.
- HEAD `9beb29c5b800aab3b50d8b0186f4f5e65d0066cb`.
- GitHub Actions run `53225034029` : succès complet, incluant typecheck, tests d'isolation, frontières API, extraction documentaire, retrieval, périmètre projet, garde-fou fournisseur, synchronisation et build de production.
- Preview Vercel `dpl_8jBCq9C2LtWkci93qTKMhxxQGsbs` : READY, URL `https://genesis-benchmark-90mh0f6uk-mgharfaouisaad-1213.vercel.app`. La protection Vercel reste active ; aucune tentative de contournement.
- Aucun merge, aucun déploiement Production et aucun appel IA payant.

### Isolation locale des comptes
- Le rendu de l'espace attend le signal initial de session Supabase avant de révéler le workspace.
- Le stockage partagé `genesis-core-mio-v1` est réservé à l'espace anonyme ; les comptes connectés ne l'utilisent plus pour sauvegarder leur espace privé.
- À la connexion, les anciennes données locales sans propriétaire identifiable sont mises en quarantaine au lieu d'être attribuées automatiquement au compte.
- La déconnexion remet l'interface à un espace anonyme de base et ne relit jamais la sauvegarde privée du compte déconnecté.
- Les archives anonymes successives sont conservées dans un registre local borné à dix snapshots, avec déduplication. Les archives déjà réclamées sont masquées.
- Une récupération exige une prévisualisation explicite, puis la confirmation d'ajout sans écrasement. L'archive n'est marquée comme réclamée qu'après la vérification du transfert cloud.
- Les archives historiques illisibles ne sont pas écrasées par le mécanisme de quarantaine.

### Fiabilité conversationnelle
- Les lectures de fils vérifient le propriétaire et l'égalité exacte du périmètre projet ; les messages sont filtrés à la fois par conversation et propriétaire.
- Les requêtes assistant vérifient la propriété du fil, le projet demandé et filtrent toutes les collections de mémoire par propriétaire et projet.
- L'index unique `(owner_id, metadata->>'request_id')` est présent dans la base et empêche la création de deux tours utilisateur avec le même identifiant.
- Les réponses assistant sont liées au tour utilisateur par `in_reply_to_message_id`. Les retries récupèrent la réponse durable existante au lieu de relancer le fournisseur.
- Un tour `awaiting_assistant` vieux de plus de 120 secondes, sans réponse durable liée, est présenté comme interrompu lors de la lecture de l'historique. Ce diagnostic est en lecture seule : aucun retry fournisseur automatique n'est déclenché.
- Le mécanisme n'affirme pas encore une reprise transactionnelle complète après crash entre appel fournisseur et persistance de la réponse.

### Vérification Supabase en lecture seule
- Projet `thrgplygafnwuntqyqoq` confirmé `ACTIVE_HEALTHY`.
- Les migrations `mio_durable_conversations` et `mio_request_idempotency` sont présentes dans l'historique distant.
- Les dix tables Mio (`activity`, `conversation_messages`, `conversations`, `documents`, `dossiers`, `memories`, `profiles`, `projects`, `sources`, `work_items`) sont à zéro ligne au contrôle.
- RLS activé sur les deux tables ; politiques `owner_id = auth.uid()` en lecture/écriture.
- Clé étrangère composite message → conversation sur `(conversation_id, owner_id)`, et clé étrangère composite conversation → projet sur `(project_id, owner_id)`.
- Index unique d'idempotence confirmé.
- Trigger de mise à jour de conversation présent ; fonction invoker, avec `search_path=mio`, non SECURITY DEFINER.
- Un EXPLAIN exécuté sous le rôle `authenticated` avec un claim JWT synthétique montre le filtre RLS `owner_id = auth.uid()` sur les deux tables.
- Ces contrôles de catalogue et plans SQL ne remplacent pas un test multi-comptes avec vraies sessions HTTP.

### Configuration Vercel — contrôle sans déchiffrement
- Pour la branche Preview `mio-logical-isolation`, les trois variables Mio requises sont configurées : URL, project ref et clé publishable, toutes limitées à cette branche.
- Aucun secret de service Mio n'est configuré pour cette Preview ; l'application ne lit pas les variables Supabase génériques de Benchmark comme fallback.
- Les variables génériques historiques observées sur l'environnement Production ne sont pas utilisées par `getMioSupabaseConfigFromEnvironment()`, qui lit exclusivement les trois variables `NEXT_PUBLIC_MIO_*`.
- Valeurs de variables et secrets non déchiffrés ni reproduits dans cet audit.

### Vérification Storage en lecture seule
- Bucket `mio-private-documents` confirmé privé, limite 10 MiB et allowlist MIME contrôlée (PDF, images, texte et formats Office autorisés).
- Quatre politiques Storage dédiées couvrent SELECT, INSERT, UPDATE et DELETE pour le rôle `authenticated`, avec préfixe de chemin égal à `auth.uid()` ; SELECT/UPDATE/DELETE vérifient aussi le propriétaire Storage.
- Zéro objet dans le bucket au moment du contrôle.
- Les contrôles SQL confirment la configuration, pas encore le cycle HTTP réel de ticket signé, upload, finalisation, téléchargement et suppression. RLS n'est pas FORCE sur les tables Mio ; l'application ne doit donc jamais introduire de client privilégié pour les parcours utilisateurs.

### Contrôle RLS élargi et HTTP local
- Catalogue PostgreSQL relu sur les dix tables Mio : RLS activé sur `activity`, `conversation_messages`, `conversations`, `documents`, `dossiers`, `memories`, `profiles`, `projects`, `sources` et `work_items`.
- Les dix tables disposent de politiques adaptées au propriétaire ; le rôle `anon` n'a ni USAGE sur le schéma `mio`, ni privilège SELECT sur ces tables. `authenticated` dispose de SELECT sous RLS.
- `anon` et `authenticated` ont `rolbypassrls=false`. `service_role` a `rolbypassrls=true` et ne doit jamais être utilisé dans les parcours utilisateurs Mio. RLS n'est pas FORCE ; le client serveur courant utilise uniquement la clé publishable et la session utilisateur.
- Nouveau test HTTP exécuté sur un serveur Next local : endpoint conversations fail-closed sans configuration (503) et mutation cross-origin refusée (403). Ce test ne simule pas une session authentifiée.
- CI du commit `15f331a8d76e53000b11a908397f726205d5f213`, run `53225766873` : succès complet, y compris les 14 tests de conversation/récupération, le test HTTP et le build Production.

### Dernière validation et état de déploiement — 2 janvier 2027
- HEAD courant : `c243175e45ebfb5b7e11d06084a6e7a279089462` (documentation), PR #16 toujours `OPEN`, `DRAFT`, `merged=false`.
- Dernier commit applicatif `16ee0051559490760a71964689b9fe63d0e9f4ad` : runs `53226682670` et `53226673557`, succès. Le HEAD documentaire `c243175e45ebfb5b7e11d06084a6e7a279089462` : run `53226936394`, succès. Les contrôles incluent typecheck, tous les tests Mio, le test HTTP local (503 fail-closed / 403 cross-origin) et le build de production.
- Les deux interfaces client Mio (workspace et knowledge) utilisent désormais `INITIAL_SESSION` comme seule autorité d'initialisation ; aucun appel client `getUser()` concurrent ne peut écraser la session initiale.
- Une session initiale signée-out ne doit pas effacer les brouillons anonymes : seul un véritable changement d'identité réinitialise l'espace visible. Les tests de non-régression couvrent ce comportement.
- L'archive locale n'est réclamée par un compte qu'après transfert cloud sans conflits ni éléments orphelins. En cas de conflit, elle reste disponible et non attribuée.
- Dernière Preview Vercel READY : `dpl_64QZ2oLmbttRRzqrwPoBRDavMaQX`, commit `e8e96905b0fc41e39d03239d6552cd0cfea445d6`, URL `https://genesis-benchmark-cd0ybv2n7-mgharfaouisaad-1213.vercel.app`. Cette Preview est antérieure au HEAD courant et ne doit pas être présentée comme la version la plus récente.
- La création d'une nouvelle Preview pour le HEAD courant a été refusée par Vercel avec `402 payment_required` : quota gratuit de plus de 100 déploiements API atteint, nouvelle tentative possible après 24 h. Aucun déploiement supplémentaire n'a été créé ; aucun contournement ni changement de plan n'est engagé.

### Limites et suite
1. Terminer les tests de récupération locale sur plusieurs comptes et navigateurs sans exposer de données entre comptes.
2. Construire une suite d'intégration authentifiée avec comptes de test isolés ; ne pas utiliser de comptes métier ni créer de données persistantes dans la base partagée.
3. Vérifier les scénarios concurrents d'idempotence et de reprise après crash, sans réactiver le fournisseur payant.
4. Tester Storage réel (upload signé, lecture signée, suppression, nettoyage d'orphelins) en environnement de test.
5. Ensuite seulement, intégrer les capacités Benchmark, puis EnterOS, sans fusion des infrastructures ou secrets.
6. Réaliser les tests E2E finaux ; maintenir PR #16 ouverte en brouillon et ne pas déployer Production.


## Addendum — reprise du 2 janvier 2027 (état actualisé)
Cet addendum prévaut sur les anciens états CI et les sections historiques ci-dessus.

### Changements applicatifs et tests
- `3470ed12`: la route assistant vérifie désormais le résultat de persistance du statut de livraison ; elle ne déclare plus un tour terminé si l'état durable n'a pas été enregistré.
- `13167f0`: tests de non-régression des échecs de persistance du statut.
- `9a970c1`: premiers tests de migration d'idempotence et de réconciliation de l'historique ; une assertion trop stricte a été corrigée au commit `7f163b3`.
- `29a6292`: tests d'archives locales — non-duplication, authentification avant récupération, non-réattribution, rejet des archives malformées. Les deux workflows CI de ce commit sont réussis.
- `0b1b9d1`: extraction documentaire durcie ; validation du chemin complet propriétaire/projet/objet et concordance de taille/MIME avec le fichier réel.
- `2330a61`: tests associés. Les deux workflows CI sont réussis, y compris la compilation de production.
- `994a6b0`: ajout dans le dépôt d'une migration candidate d'optimisation des deux politiques RLS conversation Mio, en remplaçant `auth.uid()` direct par `(select auth.uid())`.
- `daf0bed`: tests statiques confirmant que cette migration ne touche que les deux politiques Mio. Les deux workflows CI sont réussis.
- `5b25efb`: l'extraction retourne explicitement l'échec de journalisation d'activité et vérifie que l'état d'échec a réellement été sauvegardé avant de l'annoncer.
- `8c17f22`: tests de non-régression correspondants. Au dernier contrôle, le workflow PR est réussi ; le workflow push termine encore sa compilation de production.

### Supabase — vérifications en lecture seule
- Le projet partagé `thrgplygafnwuntqyqoq` reste `ACTIVE_HEALTHY`.
- Les dix tables Mio sont présentes avec RLS activé ; aucune ligne métier n'était présente au relevé précédent.
- Les migrations distantes Mio enregistrées vont jusqu'à `mio_request_idempotency` (`0004`). La migration candidate `0005_mio_rls_initplan_optimization.sql` n'a PAS été appliquée à Supabase.
- Lecture de `pg_policies` : les deux politiques des conversations utilisent encore `owner_id = auth.uid()` directement. L'avertissement de performance Supabase concerne exactement ces deux politiques ; la migration candidate conserve le même périmètre d'accès et optimise uniquement l'évaluation par requête.
- Bucket `mio-private-documents` confirmé privé, limite 10 MiB et MIME autorisés. Les quatre politiques Storage Mio restent limitées au rôle authentifié et au préfixe utilisateur.
- Les avertissements SECURITY DEFINER de Benchmark/EnterOS et l'avertissement global de protection des mots de passe compromis ne sont pas dans le périmètre de correction Mio et n'ont pas été modifiés.
- Aucun DDL, migration, compte de test, fichier ou ligne métier n'a été créé/modifié dans Supabase durant cette reprise.

### État de branche / garde-fous
- HEAD actuel de la branche `mio-logical-isolation` : `8c17f22d537bbb374a75a8be0c8b69b0a7b47b34`.
- PR #16 reste `OPEN`, `DRAFT`, non fusionnée.
- Aucune Preview Vercel nouvelle, aucun déploiement Production, aucun achat, aucune activation de fournisseur IA.
- Le test HTTP/Auth réel avec deux sessions distinctes et le cycle Storage réel ne sont toujours pas démontrés ; les tests CI actuels sont des tests statiques, de régression et smoke HTTP local sans session authentifiée.


### Addendum de continuité — 2 janvier 2027, après mise à jour documentaire
- HEAD branche : cc4be138c545fe09d62fac6fe6663d529984e28b au moment de la mise à jour ; les documents d'exécution et de configuration reflètent maintenant l'Option B (isolation logique sur le projet partagé) et les derniers contrôles Storage/RLS.
- .env.example ne prétend plus que Mio exige un projet Supabase dédié physiquement ; il indique le projet partagé audité et les variables séparées de Mio.
- docs/MIO_SUPABASE_SETUP.md contient le dernier relevé bucket, politiques Storage, avertissements RLS et statut non-appliqué de la migration candidate 0005.
- CI des deux workflows sur le code 8c17f22 : succès. CI des commits documentaires cc4be138 et a2889998 encore en cours au dernier contrôle ; le run du commit 0ca68a31058e07b113af359b84f950bce75bf431 est en file d'attente.
- PR #16 demeure ouverte, brouillon et non fusionnée. Aucun déploiement ni changement distant de schéma n'a été effectué.


### Addendum technique — 2 janvier 2027, contrôles complémentaires
- Commit 70b3349 : la finalisation documentaire signale désormais explicitement si la suppression compensatoire de la source associée a échoué après un échec d'insertion du document ; elle indique également qu'un fichier temporaire reste à nettoyer.
- Commit b5ab988 : test de non-régression du nettoyage compensatoire de source.
- Migration candidate 0005 : deux politiques recréées avec le rôle `authenticated` conservé explicitement, prédicats owner_id = (select auth.uid()), et transaction BEGIN/COMMIT. La migration reste non appliquée à Supabase.
- Commit 025b005 : le test d'atomicité contenait un échappement regex incorrect et a échoué dans les deux workflows. Le défaut était limité au test ; le SQL conservait son atomicité.
- Commit 212fa17 : regex corrigée. Les deux workflows CI de ce commit sont réussis (typecheck, tests Mio, smoke HTTP local et build Production).
- Commit 1ab309b : alignement de la feuille de route avec l'Option B et correction de l'exemple .env ; deux workflows CI encore en cours au dernier contrôle, compilation de production en cours.
- Le test authentifié réel avec deux sessions et le cycle Storage réel restent non exécutés. Aucun compte de test, fichier, enregistrement, DDL ou politique distante n'a été créé/modifié.
- Aucun déploiement Production, aucune fusion, aucun appel IA payant. PR #16 toujours ouverte en brouillon.


### Addendum — continuité automatique, 2 janvier 2027
- Audit du parcours Mémoire/Dossier/Source : toutes les lectures et mutations passent par `/api/mio/knowledge`; le navigateur ne réalise pas de CRUD direct sur les tables. L'API vérifie l'origine, l'identité de session, les limites JSON, les propriétaires et les projets avant mutation.
- Défaut corrigé : l'API acceptait une mémoire créée avec un contenu vide ou composé d'espaces, car le validateur commun autorisait les champs facultatifs vides. La création d'une mémoire exige désormais un contenu non vide côté serveur.
- Tests ajoutés : contenu mémoire obligatoire, source liée appartenant au compte, respect du périmètre projet, mises à jour/suppressions filtrées par propriétaire.
- Commits `aac57cf` et `7bf3749` : les deux workflows CI sont réussis sur les deux commits ; le build de production passe également.
- HEAD actuel après vérification CI : `7bf3749fe377ed13ba6834cdfc7fb85288027707`. PR #16 toujours ouverte, brouillon et non fusionnée.
- Les tests d'intégration avec deux sessions authentifiées distinctes ne peuvent pas être déclarés exécutés : aucun compte de test autorisé n'est disponible dans l'environnement courant. Aucun identifiant, mot de passe ou secret n'a été demandé ni ajouté.
- Les migrations `0005` et le reste du schéma restent non appliqués à distance ; aucune modification des données ou Storage Supabase.


### Addendum — récupération locale sécurisée, 2 janvier 2027
- Audit confirmé : l'interface de récupération des archives locales non attribuées est bien présente dans `src/app/mio/page.tsx`, avec sélection, prévisualisation, confirmation explicite et transfert sans écrasement.
- Commit `d19cbca` : si une archive historique est déjà entièrement réconciliée avec le cloud et qu'aucune ligne nouvelle n'est à créer, l'utilisateur peut tout de même confirmer la clôture locale de l'archive ; aucun enregistrement cloud supplémentaire n'est écrit.
- Commit `fd8ce48` : test statique garantissant cette confirmation sans écriture.
- Commit `7934091` : le parseur rejette désormais une archive entière si un seul projet ou élément est malformé ; il ne filtre plus silencieusement des lignes qui pourraient sinon être écartées lors de la récupération.
- Commit `8ef5c71` : test de non-régression pour les archives partiellement malformées.
- CI vérifiée : les deux workflows des commits `d19cbca`, `fd8ce48`, `7934091` et `8ef5c71` sont réussis, compilation de production comprise.
- HEAD code vérifié : `8ef5c710e8ba17be8428b8d5db67b5d27d882bda`. PR #16 toujours ouverte, brouillon et non fusionnée.
- Le test d'intégration avec deux sessions Auth réelles et le test réel upload/download/delete Storage restent à réaliser dans un environnement de test autorisé. Aucune donnée distante, archive locale de l'utilisateur ou configuration Supabase n'a été modifiée.


### Addendum — audit des capacités GENESIS Benchmark, 2 janvier 2027
- Contrôle CI du commit documentaire précédent `ce3e7b5cd683d54fe7fa2ecbebe848729101d445` : les deux workflows `53285976165` et `53285971710` sont terminés avec succès.
- PR #16 contrôlée : toujours `OPEN`, `DRAFT`, non fusionnée ; HEAD avant ce nouvel addendum : `ce3e7b5cd683d54fe7fa2ecbebe848729101d445`.
- L'audit GitHub a identifié le code Benchmark sur la branche `main` du dépôt actuellement nommé `Mio`; la branche `mio-logical-isolation` conserve aussi des pages Benchmark, migrations publiques et une fonction Edge de publication. Cette présence legacy ne vaut pas autorisation de couplage.
- Capacités identifiées dans le code : taxonomie ISIC Rev.4, catalogue de métriques et mappings, profils de comparabilité, programmes pilotes/invitations/consentements, portail participant à jeton, vérification des observations, matching hiérarchique, agrégation, scoring et rapports.
- Les éléments consultés confirment un seuil pilote de 10 à 100 entreprises dans le SQL de programme ; les rapports exposent percentiles, scores, médiane, écarts et agrégats P25/P50/P75/P90.
- Limite majeure : les migrations présentes ne contiennent pas toutes les définitions de base du moteur (calcul, scoring, readiness, génération de rapport). Certaines extensions patchent des fonctions existantes via `pg_get_functiondef` et remplacement de texte ; impossible de porter fidèlement les algorithmes à partir des seules pages et migrations visibles.
- Audit documenté dans `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `0bcbf2c7694fc6247a627f73516481a04ede7184`.
- Aucun accès aux données métier, aucune exécution de RPC Benchmark, aucune modification de Supabase, aucune modification de Benchmark/EnterOS, aucun déploiement et aucune fusion.
- Prochaine étape : récupérer en lecture seule les définitions SQL complètes et les versions de méthodologie du moteur Benchmark, puis inventorier chaque métrique et ses invariants avant tout portage. Les tests Auth/Storage Mio restent séparés et ne bloquent pas cette phase d'audit.


### Addendum — inspection SQL du moteur Benchmark, 2 janvier 2027
- Lecture seule des définitions SQL dans le projet partagé `thrgplygafnwuntqyqoq` : `benchmark_calculate_study`, `benchmark_score_study`, `benchmark_generate_report`, `benchmark_study_readiness`, `benchmark_subject_profile_readiness`, `benchmark_industry_scope_matches`, `benchmark_advance_study`, `benchmark_review_observation`, `benchmark_record_observation`, `benchmark_import_observations`, `benchmark_metric_methodology_audit` et triggers associés.
- Comptage des référentiels : 21 secteurs, 55 sous-secteurs, 31 activités, 62 métriques globales actives réparties en 8 catégories.
- État méthodologique relevé : 62 règles actives en `pending_review`, 0 approuvée ; 119 profils activité/métrique en `pending_review`, 0 approuvé. Aucun changement effectué.
- Constat 1 : le matching hiérarchique est utilisé par calcul, scoring et éligibilité, mais `benchmark_study_readiness` conserve l'égalité stricte des identifiants d'industrie. Incohérence de gate confirmée par les définitions.
- Constat 2 : readiness ne filtre pas sur l'approbation des règles ; le trigger `benchmark_aggregate_publication_guard` exige une règle active approuvée. Dans l'état relevé, la publication d'agrégats est bloquée par la gouvernance méthodologique.
- Constat 3 : la fonction Edge publie les agrégats avant de créer le rapport ; si la génération du rapport échoue après le passage de l'étude à `published`, le chemin Edge actuel rejette une nouvelle tentative comme déjà publiée. La reprise doit être conçue.
- Vérification de l'unicité des observations : contrainte unique (participant, métrique, période, dimension), utile à l'interprétation du seuil de pairs dans le scoring.
- Détails ajoutés à `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `2063228bc2380ed6620f24949b55952dd6d9b41f`.
- Aucun appel de RPC métier, aucune lecture de lignes d'entreprise/observations, aucune modification de table, de fonction, de règle, de migration ou de données. Aucun changement Edge, aucun déploiement.
- Prochaine étape : inventorier le catalogue métrique et les règles de normalisation/formules, puis concevoir le noyau comparatif pur de Mio avec tests de référence, sans dépendance au schéma Benchmark `public`.


### Addendum — audit du catalogue de métriques Benchmark, 2 janvier 2027
- Lecture agrégée et lecture des définitions des métriques globales actives : 62 KPI répartis en 8 catégories (clients 10, finance 15, opérations 19, personnes 1, productivité 5, qualité 6, risque 1, durabilité 5).
- Le catalogue contient des KPI spécialisés (éducation, hôtellerie, agriculture, santé, industrie, logistique, énergie, etc.) ; il ne se limite pas aux dix métriques génériques visibles dans certains rapports.
- Appel en lecture seule du RPC d'audit méthodologique : 62 métriques totales, 0 approuvée, 62 bloquées, 0 prête pour revue humaine ; bloqueurs relevés : dénominateur absent (62), méthodologie non approuvée (62), normalisation non définie/non justifiée (62).
- Les règles actives ont `normalization_method='none'` et `denominator IS NULL` au relevé. Aucun changement des règles ni du catalogue.
- 119 profils activité/métrique restent en attente de revue.
- Détails ajoutés à `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `0d4ceb49a1df9bf05693469e4b539133b32ab8e2`.
- Aucun appel de calcul/scoring/publication, aucune donnée individuelle consultée, aucune modification Supabase.
- Prochaine étape : inventorier la structure et la couverture des mappings activité ↔ métrique, puis définir les tests de référence et la conception du moteur comparatif pur de Mio.


### Addendum — couverture des mappings Benchmark, 2 janvier 2027
- Contrôle agrégé du mapping : 59 mappings actifs sur 34 nœuds, tous des sous-secteurs ; 52/62 métriques actives ont un mapping, 10 n'en ont aucun.
- Profils méthodologiques : 119 profils sur 59 nœuds (34 sous-secteurs et 25 activités). Sur 31 activités actives, 25 ont au moins un profil ; 6 n'en ont pas.
- Les 119 profils se rattachent à un nœud de taxonomie existant ; aucun identifiant orphelin dans ce contrôle.
- Détails ajoutés à `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `51d1cfba144b4f1da6ae789dbbe2967dcdcc77c0`.
- Aucun enregistrement métier consulté ou modifié ; aucun DDL, appel de calcul, scoring ou publication.
- Prochaine étape : définir les invariants métier et un moteur comparatif pur dans Mio, en commençant par le modèle typé de métrique, les unités, les dénominateurs, la normalisation et la couverture sectorielle ; ne pas activer de comparaison tant que les méthodes restent non approuvées.


### Addendum — premier noyau Benchmark isolé dans Mio, 2 janvier 2027
- Nouveau module pur `src/lib/mio/benchmark-core.mjs` et contrat TypeScript `benchmark-core.d.mts` : matching hiérarchique, seuil privacy minimum 10, comptage de sujets distincts, validation stricte de la méthodologie et éligibilité d'observation.
- Tests `scripts/test-mio-benchmark-core.mjs` ajoutés au script npm et aux workflows CI. Cas couverts : arbre sectoriel, cycles/nœuds inactifs, seuils, déduplication, statut d'approbation, dénominateur/normalisation, consentement, vérification, dates, pays et périmètre activité.
- Deux premiers runs ont échoué sur des problèmes de test/validation (profil activité absent des fixtures, expression régulière ISO trop échappée) ; corrections effectuées avant validation finale.
- CI sur le HEAD code `166bccb36c34593ec535e5ec518c7115b9027bc7` : runs `53288860139` et `53288863978` tous deux réussis, typecheck, tests Mio existants, nouveau test Benchmark et build Production inclus.
- Commit d'audit documentaire : `26838fc7bff9832fef1810344cfb46523983fb2e`.
- Le noyau n'est pas encore connecté à l'interface, à une base, à une taxonomie persistante ou à un moteur de scoring ; aucune comparaison réelle ni publication n'est activée. Aucun appel de fonction Benchmark métier et aucune modification Supabase.
- Les tests contrôlés Auth/Storage Mio restent un chantier distinct et ne bloquent pas le développement de cette capacité pure.
- Prochaine étape : ajouter un modèle de données interne versionné pour taxonomie, métrique et profil méthodologique, puis tests de cohérence de mapping ; ne pas activer le scoring tant que les règles Benchmark ne sont pas approuvées.


### Addendum — instantané local du catalogue Benchmark, 2 janvier 2027
- Export en lecture seule du référentiel de référence vers `src/lib/mio/benchmark/catalog-v1.json` : 107 nœuds, 62 métriques, 62 règles, 59 mappings, 119 profils activité/métrique.
- Aucun profil d'entreprise, participant, observation, rapport, jeton, secret ou donnée personnelle n'a été inclus.
- Ajout de `src/lib/mio/benchmark-catalog.mjs` et de ses types : validation des références, parenté/cycles, couverture des règles, résumé de catalogue, héritage des métriques depuis les sous-secteurs et lecture des profils.
- Tests `scripts/test-mio-benchmark-catalog.mjs` intégrés au script npm et aux workflows CI.
- CI sur le HEAD code `830e37e1896da311cb1b5da23cd11ce56161f66c` : runs `53289287101` et `53289291996` réussis, typecheck, tests Mio, noyau Benchmark, intégrité du catalogue et build Production.
- Documentation détaillée dans `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `46d27e33aaeb0160597cc71eb4759cb8202ace6c`.
- Le catalogue est un snapshot daté, pas une synchronisation distante. Les statuts de revue sont conservés ; aucune métrique n'est approuvée ou activée pour scoring.
- Aucun DDL, aucune mutation de données Supabase, aucun appel de calcul/scoring/publication, aucune modification Benchmark/EnterOS et aucun déploiement.
- Prochaine étape : brancher ce référentiel local au contexte de Mio via une API interne propriétaire, puis concevoir le diagnostic de comparabilité sans exposer les données du schéma Benchmark `public`.


### Addendum — API et explorateur Benchmark dans Mio, 2 janvier 2027
- API authentifiée `GET /api/mio/benchmark/catalog` ajoutée : session Mio obligatoire, cache privé désactivé, snapshot local uniquement ; aucune lecture des tables Benchmark `public`, aucun RPC, aucune clé service-role.
- Réponse sans paramètre : résumé et arbre taxonomique (codes, libellés, type de nœud, parent, nombre de KPI hérités). Avec `?industry=<code>` : indicateurs du périmètre et de ses ancêtres, formule, unité, direction, mapping, statut méthodologique, bloqueurs et seuil privacy.
- Page `/mio/benchmark` ajoutée, accessible depuis la barre latérale Mio : sélection secteur/sous-secteur/activité, recherche, fiches métriques et indication explicite que le scoring n'est pas calculé.
- Tests `scripts/test-mio-benchmark-api.mjs` ajoutés : session requise, aucun service-role ni accès au schéma Benchmark public, snapshot local uniquement, validation des codes, navigation et absence de scoring.
- CI sur HEAD `82b05289f9f728b8548a3bb5e0b595eaaa0e6fda` : runs `53289695146` et `53289699769` réussis, typecheck, tous les tests Mio/Benchmark et build Production.
- Documentation : `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `275e134f15287ab69bbf6c80d69b5929302f55eb`.
- Pas de test navigateur réel authentifié ; pas de score, rapport, étude, observation, agrégat ou donnée métier créée. Pas de modification Supabase, Benchmark ou EnterOS.
- Prochaine étape : intégrer le catalogue et les règles de comparabilité au contexte métier de Mio, puis construire le diagnostic de comparabilité explicable ; les calculs de score restent bloqués jusqu'à validation méthodologique.


### Addendum — contexte Benchmark dans l'assistant Mio, 2 janvier 2027
- `getBenchmarkCatalogContext` ajouté au module catalogue : sélection lexicale bornée de métriques et secteurs, formule/unité/direction, statuts, profils, seuils de confidentialité et limites explicites.
- Le contexte est absent pour une requête sans rapport ; les demandes explicites Benchmark reçoivent un résumé court. Les méthodes non approuvées restent non comparables et Mio ne calcule aucun score.
- `src/app/api/mio/assist/route.ts` injecte le référentiel local dans `benchmark_reference` et encadre son usage dans le system prompt. Aucun accès au schéma Benchmark public ni aux RPC.
- Tests étendus : contexte pertinent pour l'indicateur de présence des élèves, absence de contexte hors sujet, limites de taille, scoring désactivé, intégration dans l'assistant et absence d'appels Benchmark.
- CI sur HEAD `116a30d31ed5636fe57cae556ec8e8e5f08e071e` : runs `53290047834` et `53290054861` réussis, typecheck, tous tests Mio/Benchmark et build Production.
- Commit documentaire : `34d5e77be25bf6c4833c708790f4827bd570958f`.
- Fournisseur IA toujours désactivé ; aucun appel IA payant, aucun test E2E authentifié, aucune modification de données Supabase, aucune publication.
- Prochaine étape : enrichir le diagnostic métier de comparabilité (métriques applicables, données nécessaires, manques et recommandations) sans calculer de score, puis ajouter tests fonctionnels et UI.


### Addendum — diagnostic explicable des préconditions Benchmark, 2 janvier 2027
- Module `src/lib/mio/benchmark-diagnostics.mjs` ajouté : métriques héritées, dimensions requises/manquantes, état de revue, dénominateur, normalisation, seuil de confidentialité et actions recommandées.
- API `/api/mio/benchmark/catalog?industry=<code>&dimensions=<liste>` étendue ; dimensions bornées/validées. UI affiche les préconditions et bloqueurs.
- Sémantique corrigée : `definitionReady` signifie uniquement que les définitions et dimensions sont complètes ; ce n'est pas une preuve de cohorte ou de comparabilité réelle. `cohortVerified=false`, aucun score calculé.
- Tests réels du catalogue : règles en attente restent bloquées même avec dimensions renseignées. Test synthétique contrôlé : méthode et dimensions approuvées passent uniquement la porte de définition ; aucun score n'est produit.
- CI sur HEAD `3fe85b9f68ccd2bcf510600f4c4e067916f379c8` : runs `53290587285` et `53290593245` réussis, typecheck, tous tests Mio/Benchmark et build Production.
- Documentation : `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `3675a906a3b4f2b77e9fa6ed61d5e6b3467232dc`.
- Aucun accès aux données d'entreprises/observations, aucune mutation Supabase, aucun appel de calcul/scoring/publication, aucun déploiement.
- Prochaine étape : compléter l'audit des règles métier et des invariants de matching, puis concevoir les structures de données d'étude/cohorte dans Mio sans réutiliser les tables/RPC publiques Benchmark.


### Addendum — audit du workflow de consentement et des mappings Benchmark, 2 janvier 2027
- Lecture seule des fonctions et triggers : invitation à usage unique avec hash SHA-256/expiration/révocation ; consentement participation distinct de l'agrégation ; trigger `pilot_capture_invitation_consent` conserve la version de consentement ; jeton portail haché et expirant après 30 jours.
- Portail : invitation acceptée, participant actif/terminé, étude en collecte ; observations numériques avec période et source HTTP(S), créées en `unverified` ; vérification requiert décision et note d'au moins 12 caractères.
- Constat majeur : les fonctions historiques de calcul, scoring, readiness et eligibility ne consultent ni `benchmark_industry_metric_map` ni `benchmark_activity_metric_profile`. Le portail participant retourne tous les KPI numériques actifs et la soumission ne vérifie pas le mapping secteur/métrique. La garde publication ne vérifie que la règle globale.
- Conséquence : le mapping et les profils du catalogue ne sont pas appliqués comme garde-fous dans le moteur historique. Mio appliquera ses propres gates strictes : métrique mappée, règle globale approuvée et profil activité/métrique approuvé.
- Aucun correctif historique, aucune modification Supabase, aucun appel de RPC métier et aucune donnée individuelle consultée. Détails consignés dans `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `d4b574925cf8fa6fccf679170ddb21f1675e066d`.
- Prochaine étape : formaliser le workflow étude/cohorte/consentement de Mio comme machine à états pure et testée, puis définir les contrats de données avant toute persistance.


### Addendum — cycle de vie d'étude/cohorte Benchmark dans Mio, 2 janvier 2027
- Module pur `src/lib/mio/benchmark-study-lifecycle.mjs` et contrat de types ajoutés ; aucun I/O, aucune mutation, aucune dépendance au schéma public Benchmark.
- Transitions contrôlées : draft → collecting → analyzing → published, archivage terminal.
- Invariants : consentement participation accepté, consentement agrégation séparé, observations vérifiées, mapping secteur/métrique, règle globale et profil activité/métrique approuvés, période/pays/scope cohérents, cohorte distincte par organisation, seuil minimum 10, rapport prêt avant publication.
- Étude privée : observations vérifiées et consentement participation, sans obligation d'agrégation. Étude agrégée : consentement agrégation, méthode approuvée, mapping et seuil privacy requis.
- Tests `scripts/test-mio-benchmark-study-lifecycle.mjs` intégrés aux deux workflows CI ; cas couvrant les transitions, consentements, observations en attente/rejetées, doublons, méthode, mapping, privacy, rapport privé/agrégé et archivage.
- CI sur HEAD `160c0812bb1b874058cdb28eea3ac4287cb78b54` : runs `53291124527` et `53291130880` réussis, typecheck, tous tests Mio/Benchmark et build Production.
- Contrat documenté dans `docs/MIO_BENCHMARK_STUDY_LIFECYCLE.md` et `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `92f56309051ab609f90b23c60c9319f463dfff92`.
- Aucun endpoint de mutation, aucune table, aucune observation, aucune étude, aucun rapport, aucun agrégat créé ; aucune mutation Supabase.
- Prochaine étape : concevoir les contrats de cohorte et de revue d'observation persistables, puis tests API isolés avant toute migration.


### Addendum — soumission et revue d'observations Benchmark, 2 janvier 2027
- Module pur `src/lib/mio/benchmark-observations.mjs` et types ajoutés : validation de soumission, source, URL HTTP(S) sans credentials, période, dimensions, participant, consentement, mapping et scope ; revue humaine avec autorisation, note et preuve.
- Une collecte pilote peut être acceptée avec une méthode encore en revue, mais elle est marquée `methodologyPending` et reste exclue des cohortes agrégées jusqu'à approbation globale et activité/métrique.
- Tests `scripts/test-mio-benchmark-observations.mjs` ajoutés à CI ; cas consentements distincts, méthode, mapping, scope, source, période, dimensions, reviewer, décision et note.
- CI sur HEAD code `0071d1a05f8120646af15b3f524bf538c6c61df1` : runs `53291509077` et `53291514529` réussis, typecheck, tests Mio/Benchmark et build Production.
- Contrat documenté dans `docs/MIO_BENCHMARK_OBSERVATION_CONTRACT.md`, audit détaillé dans `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `79bd26467925a4348a0673ff101608fd07d6cd5c`.
- Aucun endpoint de mutation, aucune écriture Supabase, aucun participant/observation/revue réelle, aucun appel au moteur Benchmark historique.
- Prochaine étape : vérifier les contrats de rapport/publication et concevoir les API de lecture/écriture sous autorisation explicite, sans migration distante.


### Addendum — contrat de soumission/revue d'observations, 2 janvier 2027
- Validation pure de soumission et revue dans `src/lib/mio/benchmark-observations.mjs` : participant actif et consentement de participation accepté, métrique active/numérique/mappée, règle et profil présents, scope/pays/période, source HTTP(S) sans credentials, dimensions requises et valeurs scalaires.
- La collecte pilote peut continuer si la méthode est pending, avec `methodologyPending=true` ; aucune agrégation possible avant approbation globale + profil activité/métrique. Consentement d'agrégation reste distinct.
- Revue : owner ou platform_admin, observation unverified, décision verified/rejected, note 12–2000 caractères ; verified exige preuve, valeur numérique et période valide.
- Tests `scripts/test-mio-benchmark-observations.mjs` ajoutés et exécutés dans les deux workflows.
- CI sur HEAD code `0071d1a05f8120646af15b3f524bf538c6c61df1` : runs `53291509077` et `53291514529` réussis, typecheck, tous tests Mio/Benchmark et build Production.
- Documentation : `docs/MIO_BENCHMARK_OBSERVATION_CONTRACT.md` et `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `3b71f280e9f822c5f440fd186a0439bd8694c2d1`.
- Aucune route de mutation, aucune persistance, aucune donnée d'entreprise/participant/observation créée ; aucune mutation Supabase.
- Prochaine étape : concevoir les API authentifiées et les transactions de persistance seulement après audit des relations et invariants, sans appliquer de migration distante.


### Addendum — premier noyau de calcul Benchmark dans Mio, 2 janvier 2027
- À la demande de poursuivre sans attendre les tests contrôlés réels, le travail a avancé sur un module de calcul pur ; aucun test Auth/Storage réel n'a été simulé ni présenté comme exécuté.
- Ajout de `src/lib/mio/benchmark-core.mjs` et `src/lib/mio/benchmark-core.d.mts` : hiérarchie sectorielle, seuil privacy distinct, validation de méthodologie, admissibilité des observations, agrégation 1.3 et scoring 1.2.
- Ajout de `scripts/test-mio-benchmark-core.mjs` et du script `npm run test:mio-benchmark`, exécuté dans les deux workflows CI.
- Les tests couvrent notamment les cycles/branches sectorielles, consentement/vérification/périodes, approbation méthodologique, cohortes distinctes, agrégats sous/sur seuil, percentiles, ex æquo, directions et target range.
- Les premières exécutions CI ont révélé des défauts de test/période dans le noyau ; correction de la validation ISO et ajustement des attentes de médiane, puis ajout de nouveaux cas. Les runs antérieurs en échec ne sont pas comptés comme validation.
- Le module a été documenté dans `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `0bc7c0e7303bed6fcfa9d72256f46f08874b0c8a`.
- Audit SQL Benchmark maintenu en lecture seule ; aucune RPC de calcul/scoring/publication appelée, aucune donnée individuelle consultée, aucune modification Supabase.
- Aucun branchement à l'API/UI, aucun déploiement, aucune fusion ; PR #16 reste OPEN/DRAFT.
- Prochaine étape : terminer la CI sur le noyau et les tests publication, corriger toute défaillance, puis concevoir l'adaptateur de données côté Mio avec contrats typés et contrôles owner/project avant toute connexion réelle.


### Addendum — retry du rapport et publication Benchmark, 2 janvier 2027
- Audit lecture seule de `genesis-benchmark-publish` v2 et `benchmark_calculate_study` : l'agrégation `p_publish=true` supprime/recrée les agrégats de la version méthodologique puis passe l'étude à published dès qu'une tranche existe ; l'Edge refuse ensuite toute relance si le statut est published.
- Défaut de reprise confirmé : si `benchmark_generate_report` échoue après l'agrégation, l'étude est déjà published et l'Edge répond `study_already_published`; aucun idempotency key ou fingerprint d'entrée n'est transmis.
- Contrat Mio `src/lib/mio/benchmark-publication.mjs` : analyse/rapport/publication séparés, rapport retryable en cas d'échec sans artefact partiel, même run + fingerprint, checksum obligatoire, publication idempotente après rapport complet et cohortes/méthodes validées.
- Tests `scripts/test-mio-benchmark-publication.mjs` couvrent retry, artefact partiel, run/fingerprint mismatch, gates de méthode/privacy, private report et replay idempotent.
- Documentation : `docs/MIO_BENCHMARK_PUBLICATION_CONTRACT.md` et section 20 de l'audit Benchmark, commit `4ce7eade6574a6bc87696bb92cfc75f66be53b5e`.
- Aucun appel de l'Edge/RPC, aucun recalcul ou effacement d'agrégat, aucune mutation Supabase.


### Addendum — rapport retryable et publication idempotente, 2 janvier 2027
- Module pur `src/lib/mio/benchmark-publication.mjs` et types ajoutés : rapport lié au même analysis run + input fingerprint, artefact/checksum obligatoires, retry après échec sans artefact partiel, verrou contre génération concurrente, publication après rapport complet et gates méthode/privacy.
- La publication déjà faite est reconnue comme replay uniquement si la clé d'idempotence et le fingerprint correspondent ; aucune seconde publication.
- Test core existant corrigé : le résultat de `benchmarkScorePeers` expose `observedValue`, pas `numericValue`. Le test target-range vérifie désormais le bon champ.
- Tests `scripts/test-mio-benchmark-publication.mjs` : retry, rapport partiel, mismatch run/fingerprint, méthode, cohorte/privacy, étude privée, replay idempotent.
- CI code HEAD `160ec4b60c51f9e2b069e37a2d90f359ab09190a` : runs `53292109178` et `53292112054` réussis, incluant le nouveau test publication, typecheck, autres tests Mio/Benchmark et build Production.
- Audit du pipeline historique : Edge `genesis-benchmark-publish` v2 peut laisser l'étude publiée si la génération du rapport échoue ; la relance est alors refusée. Détails dans section 20 de l'audit.
- Aucun appel Edge/RPC, aucun calcul, rapport ou publication, aucune modification Supabase.
- Prochaine étape : définir les contrats de persistance et API authentifiées de l'étude, du rapport et de l'idempotence, sans appliquer de migration distante.


### Addendum — hardening du noyau/catalogue et modèle de persistance, 2 janvier 2027
- CI des commits `160ec4b60c51f9e2b069e37a2d90f359ab09190a` (runs `53292109178`, `53292112054`) et `0ab0085caab23ee9ef69967b48e3d507a0c6a1b3` (runs `53292361010`, `53292356491`) : les deux workflows ont réussi, typecheck/tests/build inclus.
- Le test observation du commit intermédiaire `f1d3bf80` a échoué car l'attente utilisait l'ancien encodage de dimension ; le contrat a été passé à une clé JSON canonique et le test a été mis à jour. Le run antérieur en échec n'est pas considéré comme validation.
- Durcissement du matching sectoriel : refus des identifiants de nœuds dupliqués et des cycles dans toute la chaîne d'ascendance, même au-dessus du nœud cible ; identifiants de sujets normalisés pour le seuil de cohorte.
- Les clés de dimensions/cohortes sont désormais encodées en JSON déterministe afin d'éviter les collisions par séparateurs `|` ou `=`.
- Validation du snapshot durcie contre les entrées non-objet et les profils activité/métrique dupliqués ; tests dédiés ajoutés.
- Audit du schéma `mio` en lecture seule : 10 tables, toutes avec `owner_id`, 8 avec `project_id`, RLS activé sur les 10 ; aucune table Benchmark existante ; relations projet par FK composite owner/project.
- Proposition documentaire `docs/MIO_BENCHMARK_DATA_MODEL.md` : études, sujets, participants/consentements, observations, analyses immuables, agrégats, scores privés, rapports et publications idempotentes ; aucune migration SQL n'a été appliquée ou créée dans Supabase.
- Détails ajoutés à `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`, commit `019d83438d3f0b2344c88e1c90be8c37f5a19534`.
- Les validations CI pour les commits de durcissement après `0ab0085` sont encore en cours au moment de cette note ; aucun succès n'est anticipé.
- Aucun appel RPC métier Benchmark, aucune lecture de données individuelles, aucune mutation Supabase, aucun stockage d'observation, aucune migration distante, aucun déploiement et aucune fusion.
- Prochaine étape : terminer les runs CI du HEAD courant, puis préparer une migration locale candidate strictement dans le schéma `mio`, assortie de tests FK/RLS et de contrôles de cohérence, sans application distante.


### Addendum — proposition de modèle de données Benchmark isolé, 2 janvier 2027
- La branche contient maintenant `docs/MIO_BENCHMARK_DATA_MODEL.md` (commit `5942b40a84139152411f3960ad3dc557d3613f3f`) : proposition de tables dédiées dans `mio` pour études, sujets, consentements, observations, runs d'analyse, slices agrégées, scores privés, rapports et publications idempotentes.
- Relecture : le modèle est cohérent avec les contrats purs ajoutés (consentements séparés, fingerprint de run, seuil distinct, rapport retryable, publication atomique, RLS owner-scoped). Les choix invitation sans compte, reviewer admin, rétention et collaboration restent ouverts.
- Aucun SQL de migration n'a été créé/appliqué et aucun objet Supabase n'a été ajouté.
- Le premier CI de ce document a révélé `nonEmpty is not defined` dans le validateur de catalogue ; le helper a été ajouté dans le commit `c30bfd866bcfc8ef341cea32263f4db299b09279`.
- CI sur HEAD `c30bfd866bcfc8ef341cea32263f4db299b09279` : runs `53292558925` et `53292564702` réussis, tous tests Benchmark/Mio, typecheck, smoke tests et build Production.
- Prochaine étape : relire les décisions ouvertes du modèle, produire une migration locale candidate et des tests statiques FK/RLS ; aucune application distante sans autorisation explicite.


### Addendum — durcissement du catalogue Benchmark et réconciliation migrations, 2 janvier 2027
- Durcissement de validateBenchmarkCatalogSnapshot : identité/versions/type/direction des métriques, état et seuil des règles, statut/échantillon des profils, pertinence/flags des mappings, doublons de couples industrie-métrique et auto-parentage.
- Ajout de tests pour mapping dupliqué et définitions invalides.
- CI des commits de code incluant ces contrôles : runs `53292558925` et `53292564702` terminés avec succès ; typecheck, tests Mio/Benchmark (catalogue, API, diagnostic, cycle de vie, observations, publication) et build Production réussis.
- Audit en lecture seule de l'historique distant Supabase : migrations Mio enregistrées sous les versions `20261229213026` à `20261230205345`. Le dossier local `supabase/mio/migrations/0001` et `0002` vise encore `public.gc_*` et ne correspond pas au schéma distant `mio.*`; les fichiers locaux 0003/0004 sont conceptuellement correspondants mais leurs noms/versions diffèrent ; 0005 n'est pas dans l'historique distant observé.
- Création de `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md`, commit `f1fa433972c8bbf9e94df4cc3ee7188feab69e12`. Cette divergence bloque la création/application d'une migration Benchmark tant que le baseline canonique n'est pas reconstruit.
- Le schéma distant Mio reste en lecture seule : aucune table/policy/bucket/extension/migration créée ou appliquée ; aucune donnée Benchmark ou EnterOS touchée.
- Aucun test Auth/Storage à deux comptes réels n'a été exécuté ; aucun secret demandé ou utilisé.
- Prochaine étape : reconstruire le baseline de migrations Mio depuis l'historique distant et le schéma réellement vérifié, puis créer une candidate Benchmark isolée et des tests statiques RLS/FK avant tout branchement de persistance.


### Addendum — CI verte et historique Supabase confirmé, 2 janvier 2027
- Les runs `53292558925` et `53292564702` sur le commit code `c30bfd866bcfc8ef341cea32263f4db299b09279` sont terminés avec succès, y compris le build Production.
- Confirmation par l'outil de liste des migrations Supabase de la séquence distante : la fondation Mio enregistrée est `20261229213026 create_mio_workspace_foundation`, suivie des migrations owner-scope, exposition du schéma, bucket privé, conversations durables et idempotence.
- Le relevé de migrations distantes confirme l'écart avec les fichiers locaux 0001/0002 historiques. Aucun accès au SQL source historique n'est fourni par le relevé ; reconstruction à partir de l'état réel et des fichiers versionnés nécessaire.
- Documentation de réconciliation ajoutée dans `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md`, commit `f1fa433972c8bbf9e94df4cc3ee7188feab69e12`.
- Aucune migration ou DDL exécuté ; la candidate Benchmark reste non créée, en attente du baseline canonique.


### Addendum — candidate SQL Benchmark et contrats d'API, 2 janvier 2027
- La candidate `supabase/mio/candidates/0006_mio_benchmark_foundation.sql` a été réduite à un seul bloc transactionnel cohérent (9 tables, 9 politiques RLS SELECT owner-scoped, 9 activations RLS) ; le suffixe dupliqué a été supprimé.
- Correction de contraintes SQL mal formées repérées par inspection, ajout du lien consentement participation/agrégation, statut retrait, version de consentement, checksum SHA-256 des rapports terminés, et FK reviewer en RESTRICT.
- Vérification des ACL par défaut distants : le schéma `mio` attribue par défaut `arwd` à authenticated sur les nouvelles tables. La candidate révoque INSERT/UPDATE/DELETE et n'accorde que SELECT ; les politiques restent SELECT-only. Cela bloque les écritures directes jusqu'à l'existence de routes transactionnelles contrôlées.
- La candidate réutilise `mio.set_updated_at()`, fonction existante vérifiée en lecture seule ; aucun bucket ou objet de stockage n'est créé.
- Ajout de contrôles statiques sur les chaînes/parenthèses, les blocs transactionnels, le nombre de tables/RLS/policies, les FKs, les droits et les contraintes.
- Runs `53293143568` et `53293140356` terminés avec succès : typecheck, tous les tests Mio/Benchmark, test de candidate SQL et build Production.
- Contrat API documenté dans `docs/MIO_BENCHMARK_API_CONTRACT.md` : seul GET catalogue existe ; les routes de mutation restent absentes, les exigences owner/project, same-origin, idempotence et transactions sont définies.
- Le modèle et les limites de la candidate sont documentés dans `docs/MIO_BENCHMARK_DATA_MODEL.md` et `docs/GENESIS_BENCHMARK_CAPABILITY_AUDIT.md`.
- La candidate 0006 reste non appliquée ; l'historique de migrations local/distant reste à réconcilier avant toute application. Aucun objet ou donnée Benchmark/EnterOS modifié dans Supabase.


### Addendum — fondation de persistance Benchmark en lecture seule, 2 janvier 2027
- Migration candidate locale `supabase/mio/candidates/0006_mio_benchmark_foundation.sql` ajoutée : 9 tables owner-scoped (études, sujets, participants/consentements, observations, runs, agrégats, scores privés, rapports, publications).
- FKs composites owner/project et owner/étude/sujet/run, RLS SELECT owner-scoped, contrainte cohortes >=10, SHA-256 hex pour fingerprints/checksums/jetons hachés, consentements distincts, revue des preuves, publication idempotente.
- Audit de `pg_default_acl` : les nouvelles tables `mio` héritent de `authenticated=arwd`. Le candidat révoque explicitement INSERT/UPDATE/DELETE et accorde SELECT seulement. Aucun droit `anon`.
- Réutilisation des triggers `mio.set_updated_at()` existants sur six tables mutables ; fonction vérifiée en lecture seule, SECURITY INVOKER et search_path vide.
- Le candidat n'est pas production-ready : aucun chemin d'écriture transactionnel ni garde-fou DB complet pour les transitions/revues/publications. Il est marqué CANDIDATE ONLY et ne doit pas être appliqué.
- Tests statiques `scripts/test-mio-benchmark-schema-candidate.mjs` ajoutés aux deux workflows CI. Les commits `7cf922d9e2fb1f5650f141229ad7586f80ed9eb5` (runs `53293355647`, `53293351592`) ont réussi les tests Benchmark et le build Production.
- Le run suivant sur le HEAD documentaire `6b58917e5ae71c378bd1a9f0b553b6474271fbda` est encore en cours ; aucune validation n'est revendiquée pour ce HEAD.
- Contrats API futurs documentés dans `docs/MIO_BENCHMARK_API_CONTRACT.md` : seule la route GET du catalogue est active ; toutes les mutations restent absentes.
- Aucun objet de migration appliqué, aucune table créée, aucun DML, aucun bucket, aucune route mutation, aucun RPC Benchmark historique, aucun déploiement et aucune fusion.
- Prochaine étape : terminer CI du HEAD courant, puis auditer et concevoir les mécanismes transactionnels d'écriture sans élargir les privilèges directs ; maintenir les gates méthodologiques en mode fail-closed.


### Addendum — candidate Benchmark mise en quarantaine, 2 janvier 2027
- Déplacement du SQL non appliqué hors de `supabase/mio/migrations` vers `supabase/mio/candidates/0006_mio_benchmark_foundation.sql` pour éviter qu'il soit confondu avec une migration prête à pousser.
- Le test statique a été redirigé vers ce chemin ; le fichier numéroté 0006 a été supprimé du répertoire migrations. Vérification de l'arborescence : migrations 0001–0005 seulement ; candidate isolée présente.
- Les commits de déplacement et de documentation sont dans l'historique de la branche ; PR #16 reste OPEN/DRAFT.
- Les workflows sur les versions précédentes ont validé les tests candidate après correction des échappements regex ; les runs du dernier commit sont à recontrôler avant toute affirmation de succès final.
- Aucun DDL distant ni aucune donnée Benchmark/EnterOS modifiée.


### Addendum — validations du modèle de persistance et API Benchmark, 2 janvier 2027
- Le commit `e630e36990fa7d971cdce99dc4299560bcbbbc95` a réussi les deux workflows CI `53293396719` et `53293393415`, tests Benchmark inclus et build Production réussi.
- Le commit documentaire `6b58917e5ae71c378bd1a9f0b553b6474271fbda` a réussi les deux workflows CI `53293477337` et `53293470521`.
- L'inventaire SQL de `mio` confirme seulement deux fonctions trigger existantes, `mio.set_updated_at()` et `mio.touch_conversation_updated_at()`, toutes deux invoker ; aucune RPC métier de mutation n'existe.
- La fonction `mio.set_updated_at()` est réutilisée par le candidat sur six tables mutables ; le candidat ne crée pas de fonction privilégiée.
- Le contrat API `docs/MIO_BENCHMARK_API_CONTRACT.md` définit les contrôles owner/project, same-origin, idempotence, codes d'erreur et routes futures ; seule la route catalogue GET reste implémentée.
- Les tests de migration candidate ont été corrigés après des erreurs de regex/attentes sur des commits intermédiaires ; le run `7cf922d9` a validé les tests Benchmark et le build sur les deux workflows.
- Le HEAD courant au moment de cette note est `ac7ac74c79cb2bd9b520eb4904666f68f26c4a75` ; ses workflows sont encore en cours, aucun résultat n'est anticipé.
- Aucun DDL appliqué, aucun DML, aucune route de mutation, aucune RPC, aucun bucket, aucun déploiement, aucune fusion. PR #16 toujours OPEN/DRAFT.


### Addendum — diagnostic global et réconciliation de l'identité du dépôt, 2 janvier 2027
- Diagnostic global effectué en lecture GitHub : dépôt `mgharfaouisaad-cmyk/Mio`, branche de travail `mio-logical-isolation`, base `mio-core`, PR #16 ouverte en brouillon et non fusionnée.
- La visibilité du dépôt est publique (propriété GitHub `private=false`). Aucun changement de visibilité n'a été tenté : cette opération requiert une décision et des droits d'administration GitHub, et peut affecter les usages du dépôt.
- Le README contenait des références obsolètes au dépôt `genesis-benchmark`, à la branche `mio-core` et à PR #15. Mise à jour du README pour refléter le dépôt Mio, la branche active, la PR #16, la visibilité publique constatée et les garde-fous opérationnels. Commit `7367853e9f3b841923b49a089a855b1788402165`.
- Le document de réconciliation des migrations confirme que les migrations locales 0001/0002 ne correspondent pas au schéma distant `mio.*`, que les migrations distantes ne sont pas toutes reproductibles depuis les sources versionnées et que la candidate Benchmark est désormais isolée dans `supabase/mio/candidates/`, hors du répertoire des migrations applicables.
- La candidate Benchmark reste non appliquée. Aucun DDL/DML Supabase, aucune modification de visibilité, aucun merge, aucun déploiement Production et aucune modification de ressources Benchmark/EnterOS.
- Les workflows du HEAD observé après les derniers commits restent à vérifier avant de déclarer la CI verte. Les tests réels Auth/Storage multi-utilisateur restent non exécutés.
- Prochaine étape : auditer les références historiques et dépendances des migrations Mio, reconstituer un baseline canonique reproductible sans toucher au distant, puis poursuivre l'audit systémique des API et des opérations documentaires.


### Addendum — audit Supabase en lecture seule, 2 janvier 2027
- Nouvel appel de lecture seule à Supabase : historique distant de 50 migrations, dont les six migrations Mio déjà documentées ; inventaire détaillé des dix tables du schéma `mio`, toutes RLS activées et zéro ligne au moment du relevé.
- Les deux politiques RLS des conversations/messages déclenchent encore l'advisor `auth_rls_initplan`. La candidate locale 0005 propose le remplacement par `(select auth.uid())`, mais son application distante n'est pas confirmée. Aucune migration appliquée.
- Les advisors Supabase signalent quatre fonctions SECURITY DEFINER accessibles à anon, sept accessibles à authenticated et la protection des mots de passe compromis désactivée. Les fonctions identifiées appartiennent à l'espace public partagé Benchmark/EnterOS ; aucun changement de privilège ou de configuration Auth n'a été effectué pour préserver les frontières inter-projets.
- Les alertes nécessitent une revue individuelle des définitions, grants, search_path, contrôles de jetons et usages avant toute remédiation ; elles ne sont pas considérées comme preuve d'exploitation.
- Documentation complémentaire ajoutée à `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md`, commit `c02bf43ba70c790855a9c1f6f188fbcada620cd6`.
- La reconstruction du baseline canonique reste bloquée par l'absence des sources exactes de toutes les migrations distantes. Le schéma actuel ne suffit pas à reconstituer leur ordre et leur contenu.
- Aucun DDL, DML, changement de privilège, changement Auth, changement de bucket, déploiement, merge ou modification des données Benchmark/EnterOS.
- Prochaine étape : auditer les sources et dépendances des migrations Mio locales, puis construire un baseline reproductible testé sur une base isolée ; ne pas appliquer 0001–0005 au projet partagé.


### Addendum — baseline Mio documenté et validation candidate, 2 janvier 2027
- Création de `docs/MIO_SCHEMA_BASELINE_SNAPSHOT.md` à partir des relevés read-only : 10 tables, colonnes/types, contraintes, index, politiques RLS, grants, default ACL, fonctions et triggers.
- Le document confirme RLS activé sans FORCE RLS sur les 10 tables, owner postgres, authenticated USAGE sur mio et anon sans USAGE ; il distingue les privilèges observés de ce qui n'a pas été relevé.
- Référence ajoutée à `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md`, commit `43305baee65eacee007bdcbb2ba041292b3c834c`.
- Candidate Benchmark hors migrations : les workflows `53293613285` et `53293617787` ont terminé avec succès, tests candidate et build Production inclus. Les runs `53293601990` et `53293606551` sur le commit précédent ont également réussi.
- PR #16 demeure OPEN/DRAFT/non fusionnée. Aucun déploiement, DDL distant, mutation Supabase, ou opération Benchmark/EnterOS.
- Prochaine étape sûre : achever la réconciliation du baseline local/distant et l'audit du chemin d'écriture transactionnel ; pas de DML direct ni de migration appliquée tant que ces contrôles ne sont pas terminés.


### Addendum — adaptateurs de persistance Benchmark stricts, 2 janvier 2027
- Ajout de `src/lib/mio/benchmark-persistence-adapter.mjs` et de ses types : mapping strict des études, sujets, participants, observations, runs, agrégats, rapports, publications et scores individuels.
- Contrôles : owner exact, project scope explicite, étude exacte, UUID, dates ISO, valeurs numériques finies, consentements, preuve HTTP(S) sans credentials, revue complète, hash SHA-256, chemin Storage `owner/study/run/file`, seuil de cohorte, méthode approuvée et autorisation explicite pour score individuel.
- Les agrégats, scores et publications échouent fermés si la méthode n'est pas approuvée ; les scores individuels échouent aussi sans autorisation privée explicite.
- Tests ajoutés dans `scripts/test-mio-benchmark-persistence-adapter.mjs` et inclus dans les deux workflows CI.
- CI sur commit `52e9759ee23654aeb9ee4092fa4a2cb62b0722ff` : runs `53293909101` et `53293904157` réussis, tous les tests Benchmark et build Production inclus.
- Durcissement supplémentaire du chemin Storage et exigence explicite de contexte projet : commits ultérieurs `408692022b81fcd1fa253a43ccfc1aa2c93f20b8`, `fcf67f9d2a447cfe7cea2960a03fd4124e74bae7`, `e4748010845828e61ccb8b2cd30158ff61da0d27`, tests CI encore en cours.
- Contrat documenté dans `docs/MIO_BENCHMARK_API_CONTRACT.md`. Les adaptateurs ne sont pas encore utilisés par une route ; la migration reste SELECT-only.
- Aucun accès aux lignes Benchmark réelles, aucune écriture Supabase, aucune migration appliquée, aucun endpoint de mutation, aucun déploiement, aucune fusion.



### Addendum — audit des suppressions documentaires et de la synchronisation workspace, 2 janvier 2027
- Relecture des routes `src/app/api/mio/documents/file/route.ts` et `src/app/api/mio/workspace/route.ts`, ainsi que des utilitaires de workspace local et de version.
- Inspection PostgreSQL strictement read-only de `pg_constraint` sur le projet Supabase Mio : la FK `documents(source_id, owner_id)` vers `sources(id, owner_id)` utilise `ON DELETE SET NULL (source_id)`. Les tables `memories` et `work_items` ont également des références vers `sources`. Une suppression automatique de la source à la suppression d'un document pourrait donc casser des références métier ; aucune suppression de source n'a été ajoutée.
- Le parcours DELETE Storage puis ligne document puis activité peut laisser un état partiel si la suppression DB ou la journalisation échoue ; le code retourne des erreurs distinctes mais n'offre pas de transaction commune Storage/DB.
- Les actions abort/finalize sont idempotentes sur les cas ordinaires mais leurs lectures et écritures séparées ne garantissent pas l'absence de course concurrente.
- Le workspace utilise un compare-and-set par ligne via `updated_at`, mais sauvegarde les projets et éléments séquentiellement sans transaction englobant le lot. Un conflit au milieu peut donc laisser des écritures partielles. Le compare-and-set évite l'écrasement concurrent par ligne, pas l'atomicité globale.
- Rapport détaillé : `docs/MIO_DOCUMENT_AND_WORKSPACE_LIFECYCLE_AUDIT.md`, commit `d4a112428bdc9b9e6ee9ddf909fc65e925c90ef1`.
- CI du HEAD précédent `52e9759ee23654aeb9ee4092fa4a2cb62b0722ff` : runs push `53293904157` et PR `53293909101` terminés avec succès, tests Benchmark/persistance, typecheck et build Production inclus.
- Après ajout du présent audit, le HEAD est `d4a112428bdc9b9e6ee9ddf909fc65e925c90ef1`; ses runs `53294140534` (push) et `53294145723` (PR) sont respectivement en cours et en attente au moment de cette note. Aucun succès n'est anticipé.
- PR #16 vérifiée OPEN/DRAFT/non fusionnée. Aucun DDL/DML, aucune opération Storage, aucun changement de privilège, aucune migration appliquée, aucun déploiement ni merge.
- Prochaine étape : terminer les runs CI du HEAD documentaire, puis auditer les changements récents des adaptateurs Benchmark et les nouveaux garde-fous de méthode/privacy avant de concevoir toute API transactionnelle.


### Addendum — durcissement final des adaptateurs Benchmark, 2 janvier 2027
- Les deux workflows CI sur le commit `f23cf9e155ad8bde1e446b549346f7e86096e913` ont réussi : runs `53294173369` et `53294168258`, tests Benchmark et build Production compris.
- Les adaptateurs imposent maintenant une portée projet explicite pour les études, un chemin Storage strict `owner/study/run/file`, une approbation méthodologique avant agrégats/scores/publications, et un seuil privacy configurable aussi pour les scores individuels.
- Tests supplémentaires : étude hors propriétaire/hors projet, observation hors étude, report Storage cross-owner, publication sans méthode approuvée, score sous le seuil métrique.
- Le commit documentaire précédent `8f4515bd4a38799de04dbe3ca0d9183c92f58077` a également passé les deux workflows.
- Les commits plus récents de tests/RLS/UI sont encore en cours de validation au moment de cette note ; aucun résultat n'est anticipé.
- Aucun accès DB réel, aucune écriture, aucun déploiement, aucune migration distante, aucune fusion. PR #16 reste OPEN/DRAFT.


### Addendum — quarantaine de la candidate SQL et baseline migrations, 2 janvier 2027
- L'audit `docs/MIO_MIGRATION_HISTORY_RECONCILIATION.md` a identifié une divergence entre les fichiers locaux `supabase/mio/migrations/0001` à `0005` et l'historique distant `supabase_migrations.schema_migrations`. Les noms/versions locales ne représentent pas le journal distant ; 0001/0002 concernent notamment l'ancien modèle `public.gc_*`.
- La candidate Benchmark 0006 a été déplacée hors du répertoire des migrations vers `supabase/mio/candidates/0006_mio_benchmark_foundation.sql`, pour éviter qu'elle soit prise pour une migration à appliquer.
- Aucun fichier 0001–0005 n'a été appliqué ou réordonné ; aucune candidate 0006 n'a été appliquée, même en Preview. Le baseline canonique doit être reconstruit depuis les migrations distantes exactes et l'état actuel avant toute application.
- Le candidat reste SELECT-only, sans mutation, sans bucket, sans SECURITY DEFINER ; tests statiques seulement, pas de validation PostgreSQL réelle.
- Aucune donnée métier lue/modifiée, aucun DDL/DML, aucun changement Auth/grants distant, aucun déploiement, aucune fusion.


### Addendum — matrice complète des capacités Benchmark et CI, 2 janvier 2027
- Création de `docs/GENESIS_BENCHMARK_MIO_CAPABILITY_MATRIX.md` : capacité, source Benchmark, maturité, risque, adaptateur Mio et tests d'acceptation pour taxonomie, KPI, mappings, profils, méthodologie, observations, consentement, cycle de vie, privacy, agrégation, scoring, readiness, rapports, publication, assistant et UI.
- L'interface `/mio/benchmark` affiche désormais aussi le nombre de profils activité/métrique en attente (119), en plus des règles en revue (62).
- Ajout de `request_id` aux observations du candidat SELECT-only avec index unique partiel par owner ; l'adaptateur restitue cet identifiant pour le futur replay idempotent.
- Les deux workflows du commit matrice `b7e93d374057a1530e269b4afb4466d8321e7634` ont réussi, runs `53294680574` et `53294677255`, tests Benchmark complets et build Production compris.
- Le HEAD documentaire `84ca170cfc7369763e8504e9ec7cd9e75d804168` est encore en CI au dernier contrôle ; aucune validation n'est anticipée.
- La candidate SQL reste sous `supabase/mio/candidates/`, hors migrations applicables ; baseline local/distant non réconcilié ; aucun DDL/DML distant.
- Aucun test Auth/Storage réel, aucun endpoint de mutation, aucune publication, aucun merge ni déploiement.


### Addendum — confirmation finale de la frontière Supabase Benchmark, 2 janvier 2027
- Contrôle SQL read-only après préparation du candidat : aucune table `mio.benchmark_%` et aucune policy `mio.benchmark_%` dans le backend distant.
- Le candidat 0006 demeure uniquement dans `supabase/mio/candidates/` ; aucune migration distante ou Preview n'a été appliquée.
- Les données Benchmark existantes dans le schéma public partagé ne sont ni lues individuellement ni modifiées par Mio.
- La séparation logique reste donc effective : catalogue statique local + modules purs + contrats/adaptateurs ; aucune persistance Benchmark distante active.


### Addendum — durcissement de l'idempotence des observations Benchmark, 2 janvier 2027
- Revue des changements depuis le HEAD 3dfdf33f0287de96a0d2f8c046a729b05de3559c : matrice de capacités Benchmark, affichage des profils en revue, ajout de request_id UUID aux observations candidates et adaptateur de lecture correspondant.
- Clarification du contrat : le request_id est unique à l'échelle du propriétaire, non réutilisable entre études ; un replay ne peut être confirmé qu'après comparaison du contenu normalisé, l'index unique seul ne prouvant pas l'équivalence de contenu. Les lignes historiques/importées peuvent conserver request_id NULL.
- Tests de l'adaptateur ajoutés pour le cas request_id nul et le rejet d'un identifiant mal formé ; test SQL statique renforcé pour exiger l'index unique partiel avec WHERE request_id IS NOT NULL.
- Modifications : scripts/test-mio-benchmark-persistence-adapter.mjs, scripts/test-mio-benchmark-schema-candidate.mjs, docs/MIO_BENCHMARK_API_CONTRACT.md. Commits 919afd7040573176ca541da3d42c4027a1f30391, 67bfa82faaf435b771eabf1b6ea24f83de599df4, e882c7ec8ef1c4bfd9ea892433a48f0fca87a0ba.
- Les workflows du HEAD précédent 9511a1d178a7e388286f2d9d5dc49fff0c9f747a ont tous deux réussi : push 53294944782, PR 53294949119.
- Le HEAD courant après les nouveaux tests et la documentation est à recontrôler ; aucun succès CI n'est anticipé.
- Aucun accès aux données Benchmark historiques, aucune migration appliquée, aucun DDL/DML distant, aucune route de mutation, aucun déploiement ni merge. PR #16 reste OPEN/DRAFT.
- Prochaine étape : vérifier les deux workflows du HEAD actuel, puis poursuivre l'audit transactionnel des opérations Benchmark avant tout branchement de persistance.


### Addendum — correction du test d'index idempotent, 2 janvier 2027
- Le workflow sur le commit 67bfa82faa a échoué uniquement dans le test statique du schéma candidat (étape 18/23), après succès du typecheck, des tests d'isolation, API, Benchmark, observations et publication. L'assertion regex du nouvel index partiel avait un échappement incorrect (`[\\s\\S]` dans une regex littérale) et ne reconnaissait pas le texte SQL ; le test n'indiquait pas une erreur de syntaxe SQL ou de migration.
- Correction de l'assertion vers une classe regex correcte couvrant tout caractère (`[\s\S]`) dans `scripts/test-mio-benchmark-schema-candidate.mjs`, commit `5f66f92f10c8fc61d7771ee4a15405af09d058f2`.
- Le workflow push du nouveau HEAD est en cours au moment de cette note ; le résultat n'est pas anticipé. La correction sera considérée validée seulement après les workflows Push et Pull Request.
- Aucun code SQL candidat modifié, aucune migration appliquée, aucune donnée distante modifiée, aucun déploiement ni merge. PR #16 reste OPEN/DRAFT.


### Addendum — CI finalisée après correction du test d'index, 2 janvier 2027
- Le commit correctif `5f66f92f10c8fc61d7771ee4a15405af09d058f2` a réussi sur les deux événements : push `53296971136` et pull request `53296975043`.
- Le commit documentaire `373a77dc032fc1ec00efa4ec4bc8e8df35754541` a également réussi sur les deux événements : push `53297004577` et pull request `53297009538`. Le job `build` est terminé avec succès, y compris l'ensemble des tests Mio/Benchmark, les smoke tests HTTP/origin et le build Production.
- La correction regex a donc été validée par les deux workflows sur le code et par les deux workflows sur le HEAD documentaire. Aucun échec résiduel sur ces HEADs.
- Aucun DDL/DML distant, aucune migration candidate appliquée, aucune opération Storage, aucun accès aux observations Benchmark réelles, aucun déploiement ni merge. PR #16 toujours OPEN/DRAFT.
- Prochaine étape : poursuivre la conception transactionnelle du cycle de vie Benchmark, avec priorité aux invariants d'écriture et à l'idempotence réelle avant d'ajouter une route.


### Addendum — audit transactionnel du cycle de vie Benchmark, 2 janvier 2027
- Contrôle des workflows sur HEAD `de0ac0de9f81813f45c90e60795bfdbdbdd0fef1` : Push run `53297179846` et PR run `53297183228` terminés avec conclusion `success`.
- Vérification indépendante des références GitHub : branche `mio-logical-isolation` et PR #16 pointent toutes deux sur `de0ac0de9f81813f45c90e60795bfdbdbdd0fef1`; PR `open`, `draft=true`, `merged=false`, base `mio-core`.
- Revue statique du candidat `supabase/mio/candidates/0006_mio_benchmark_foundation.sql`, du contrat API, de la route catalogue et des tests d'adaptateur : les neuf tables restent owner-scoped, RLS activée, SELECT-only pour authenticated et sans mutation distante.
- Nouveaux blocages identifiés avant toute persistance : FK publication/rapport ne garantit pas le même analysis_run_id ; statuts sans machine à états ; seuils de cohorte non prouvés par des participants consentants/observations vérifiées ; règles temporelles de consentement/retrait incomplètes ; reviewer non autorisé non exclu par la FK seule ; immutabilité des runs et cohérence fingerprint/artefacts non garanties au niveau DB.
- Rapport créé : `docs/MIO_BENCHMARK_TRANSACTIONAL_LIFECYCLE_AUDIT.md`, détaillant les invariants manquants, les transactions atomiques et les tests PostgreSQL requis.
- Aucun endpoint de mutation ajouté, aucun SQL candidat modifié, aucune migration appliquée, aucun DDL/DML distant, aucune lecture de données Benchmark réelles, aucun changement de grants, aucun Storage, aucun déploiement et aucune fusion.
- Prochaine étape : transformer les blocages B1–B7 en corrections du candidat SQL et tests statiques, puis mettre en place une validation PostgreSQL jetable/isolée avant de concevoir la première route transactionnelle. Ne pas utiliser le projet Supabase partagé pour les tests.


### Addendum — correction de cohérence publication/rapport Benchmark, 2 janvier 2027
- Correction ciblée du candidat SQL non appliqué : ajout de la clé unique `(id, analysis_run_id, study_id, owner_id)` sur les rapports et extension de la FK publication/rapport pour inclure `analysis_run_id`. Cela interdit de publier un rapport attaché à un autre run de la même étude.
- Ajout du test statique `publication report must belong to the exact analysis run` dans `scripts/test-mio-benchmark-schema-candidate.mjs`.
- Commits code : `7e08138f78df7923342f06f8aeea414f79c5d48c` (candidat SQL) et `ecb927e064f6ce4d1a7a9eb28214989e75e1c138` (test). Rapport d'audit mis à jour par commit `85e7c6e67cd447d86f478fb3777827043488d4fd`.
- La correction est uniquement statique à ce stade ; aucune exécution PostgreSQL ni preuve d'application de la contrainte. Les workflows CI du HEAD après ces commits doivent être vérifiés avant de déclarer la correction validée.
- B2–B7 restent des blocages de conception avant toute route de mutation. Aucun DDL/DML distant, aucune migration appliquée, aucune donnée Benchmark/EnterOS, aucun changement de grants, aucun déploiement et aucune fusion.


### Addendum — machine à états Benchmark, 2 janvier 2027
- CI du lot précédent (HEAD `ef11fa5c1f5d589a60ae94e07cdd160f12752f88`) : Push `53298841340` et PR `53298846324` réussis.
- Priorité B2 traitée dans le candidat non appliqué : états initiaux imposés à l'INSERT, transitions autorisées limitées par table, états terminaux figés, snapshots/fingerprints immuables et préconditions inter-tables pour run, rapport, agrégat, publication et étude publiée.
- Fonctions invoker sans SECURITY DEFINER : `mio.enforce_benchmark_lifecycle_initial_state()` et `mio.enforce_benchmark_lifecycle_transition()`. Triggers ajoutés aux sept tables lifecycle concernées. Tests statiques ajoutés dans `scripts/test-mio-benchmark-schema-candidate.mjs`.
- Commits du lot : `f9c4953408625ad2a8b5967a6f62027088a5cc48` (transitions), `c3c3ce825389be10bb4f72eb8d800159dab09092` (mapping des colonnes statut), `72068ef3408b2be22ccfe639438d1c4a0a764a10` (tests), `f93f81bd0ebeb8a058e8374882b3d2eda1486d06` (préconditions), `8833e80ca2442739fac958fde56b84321492dc7a` (états initiaux/étude publiée), `d398e4c77c35c4e69255e40c36a145fc21f40d5f` (assertions tests). Rapport d'audit : `5a50b236c59857351316e959088dc7aecd3a12f9`.
- Vérification de portée : seul le candidat SQL Mio, son test statique, le rapport d'audit et le journal d'exécution sont modifiés. Aucun endpoint de mutation, aucun DDL/DML distant, aucune migration appliquée, aucune donnée Benchmark/EnterOS, aucun grant modifié, aucun déploiement ni fusion.
- Limite importante : les tests restent statiques. Les lectures de précondition des triggers ne remplacent pas les verrous `FOR UPDATE` et les transactions atomiques contre les courses concurrentes. B3–B7 restent ouverts. La validation PostgreSQL sur base jetable est obligatoire avant de considérer ce candidat exécutable.
- HEAD de code/test à contrôler : `d398e4c77c35c4e69255e40c36a145fc21f40d5f`; les workflows Push/PR sont en cours au moment de cette entrée.


### Addendum — calcul et revalidation des cohortes Benchmark, 2 janvier 2027
- B2 : les workflows Push `53299860166` et PR `53299865114` ont réussi sur le HEAD `b0716c0eb6404f440844a71a640613e81d053d77`, avec les tests complets et le build Production.
- B3 partiellement traité dans le candidat non appliqué : le trigger calcule le nombre d'organisations distinctes à partir d'observations vérifiées et de participants actifs/terminés avec consentement accepté et agrégation autorisée ; le champ `cohort_size` client est remplacé par le décompte réel ; seuil DB = `max(10, minimum_cohort_size étude)`.
- Avant publication, les slices du run sont revalidées contre les observations et consentements actuels. Les mutations de participants/observations et les calculs de cohorte verrouillent la ligne étude `FOR UPDATE`. Le profil d'un sujet déjà lié à une étude est figé ; suppression du sujet référencé restreinte.
- Le comptage est contenu dans des fonctions trigger, sans fonction de comptage appelable directement et sans SECURITY DEFINER.
- Commits B3 : `9c60d6b319597378de83e291b9af41cc98f56ab0` (garde de cohorte initiale), `c672e34ad6067cc7fce7b073aa0ac3af36faa2dd` (comptage inline dans triggers), `56373805d05460e6eef50530db8adfe2e7f520e6` (verrou sujet et FK restrict), `e21280209309f3921f1092215e0765d934f6efba` (tests statiques). Rapport : `7785403a8e323243b79e9d5953fb1a44d2d5480a`.
- Limites : seuil minimum propre à chaque métrique encore contrôlé par le moteur méthodologique côté serveur, car aucune source DB canonique ne le porte ; statistiques elles-mêmes non recalculées dans SQL ; retrait post-publication à traiter selon politique explicite. Tests PostgreSQL/concurrence/RLS non exécutés.
- Aucun endpoint de mutation, aucun DDL/DML distant, aucune migration appliquée, aucune donnée Benchmark/EnterOS, aucun grant modifié, aucun déploiement ni fusion. HEAD B3 avant journalisation : `e21280209309f3921f1092215e0765d934f6efba`; workflows de ce HEAD à vérifier après les commits documentaires.


### Addendum — clôture du lot B2/B3 et contrôle des CI, 2 janvier 2027
- B2 : états initiaux et préconditions d'insertion renforcés. Participants : étude draft/collecting ; observations : étude collecting et participation acceptée (sans imposer le consentement d'agrégation pour la collecte privée) ; runs : étude analyzing ; agrégats/rapports : run completed avec fingerprint identique ; publications : étude analyzing.
- B3 : agrégats basés sur les sujets distincts, observations vérifiées, consentement de participation accepté et consentement d'agrégation actif. Le trigger calcule lui-même `cohort_size` et `cohort_fingerprint`; l'empreinte détecte les changements de composition même à taille constante et impose une nouvelle analyse. Publication : recomptage et comparaison de l'empreinte avant publication. L'adaptateur valide `cohort_fingerprint`.
- Revue et correction de la tentative d'ajout de l'empreinte : la séquence de remplacement JavaScript a interprété `$'` comme une substitution et dupliqué une partie du SQL. L'anomalie a été détectée par comptage des tables/transactions ; le candidat a été réparé dans `23ed15a6a70fef0629a8401abced5f9ab9207a86`. Le test de structure SQL a été corrigé pour analyser les blocs dollar-quoted `$mio$` dans `e8d4b94b969c51ac01bce9c96c8e949d47691294`.
- Deux échecs CI statiques ont été diagnostiqués et corrigés : runs `53300670116`/`53300672865` (compteur de délimiteurs attendait 2 au lieu de 4) ; runs `53301381614`/`53301387267` (duplication/colonne tronquée révélée par les tests). Aucun échec de build applicatif n'a été constaté dans ces lots.
- CI final sur HEAD `e8d4b94b969c51ac01bce9c96c8e949d47691294` : Push `53301734057` success ; PR `53301739523` success. Les suites complètes, tests schéma/adaptateur, smoke tests HTTP/origin et build Production ont réussi.
- Rapport d'audit complété : `600786982d6a67505aba3a9a46ddfe3655f16c16`.
- Limites : seuil minimum spécifique à chaque métrique reste contrôlé par le moteur méthodologique serveur ; les valeurs statistiques ne sont pas recalculées par SQL ; retrait de consentement après publication à définir ; validation PostgreSQL/RLS/concurrence toujours non exécutée.
- Aucun endpoint de mutation, aucun DDL/DML distant, aucune migration appliquée, aucune donnée Benchmark/EnterOS, aucun changement de grants, aucun déploiement et aucune fusion.


### Addendum — audit B4 du consentement, 2 janvier 2027
- Revue statique des colonnes et contraintes de `benchmark_study_subjects`, des transitions participant, du mapper `mapBenchmarkStudySubjectRow` et des contrôles d'éligibilité/agrégation.
- Constats : séparation participation/agrégation existante ; mais timestamps acceptation/retrait et invitation restent optionnels sans cohérence temporelle ; consentement lui-même sans machine à états ; token one-use/expiration non garantis par transitions ; booléen agrégation sans version ni timestamps distincts ; retrait après publication sans invalidation/retrait automatique.
- Recommandation documentée : événements versionnés séparément pour participation et agrégation, transitions pending→accepted/declined/withdrawn et accepted→withdrawn, timestamps obligatoires, invitation one-use/expiration et invalidation des analyses non publiées au retrait.
- Décision produit nécessaire : règle pour les rapports/agrégats déjà publiés après retrait. Recommandation prudente : rétracter, recalculer sans le participant, republier seulement si le seuil reste atteint ; sinon retirer les résultats. Aucune règle n'a été encodée sans validation produit.
- Aucun changement SQL ou applicatif pour B4 ; aucun DDL/DML distant, aucune migration, aucune donnée réelle, aucun changement de grants, aucun déploiement ni fusion.
- Rapport B4 : `910042b4491d5a13c420d5a1d4e11046b3e8d287`.


### Addendum — audit B5 des réviseurs, 2 janvier 2027
- Revue de `evaluateBenchmarkObservationReview()`, du champ SQL `reviewed_by`, des routes Mio et des fonctions de contrôle de session.
- Le validateur core autorise le propriétaire ou un `isPlatformAdmin` booléen fourni en argument ; il ne prouve pas la provenance de ce booléen. La FK `reviewed_by → auth.users` ne prouve aucun rôle ni lien à l'étude. Aucune table de réviseurs délégués ni route de revue n'existe encore ; seule la route catalogue est exposée.
- Recommandation : dériver l'acteur de la session Supabase vérifiée, ne jamais accepter reviewerId/role depuis le client, propriétaire par défaut ; délégation via table dédiée si autorisée ; platform_admin vérifié depuis un registre/claim de confiance ; mutation revue atomique avec verrou observation/étude et événement d'audit.
- Décision produit requise : revues strictement réservées au propriétaire ou réviseurs délégués autorisés ? Aucun schéma de rôle inventé ni endpoint de mutation ajouté avant cette décision.
- Rapport B5 : `072e9f620901ffd28e158149efd2bdc54b95f845`. Aucun DDL/DML distant, aucune migration, aucune donnée Benchmark/EnterOS, aucun grant, aucun déploiement ni fusion.


### Addendum — B6 intégrité des rapports et artefacts, 2 janvier 2027
- Audit du run, du rapport, de la publication, de l'adaptateur et des chemins Storage. Les correspondances run/fingerprint sont déjà contrôlées à la finalisation et à la publication ; run snapshot immuable ; rapport completed immuable.
- Ajout au candidat non appliqué : chemin Storage strictement lié à owner/study/run + filename sûr, checksum null ou SHA-256, aucun artefact partiel conservé en état not_started/failed. Tests statiques SQL associés. Commit SQL : `072692b80cc0f340272967df94fa39a44ccf458a`, tests : `34295b897144134e395980bfe83a51c74681a980` ; réparation d'une duplication de contenu causée par la substitution spéciale `$'` : `72c363e3023bff6bf116b9aa25d24c5c36d87406`.
- Limites : fingerprint doit être recalculé côté serveur depuis snapshot canonique ; methodology_versions JSON à normaliser ; aucun test d'existence/checksum Storage ni endpoint rapport ; saga upload/checksum/finalisation/nettoyage à concevoir.
- Rapport B6 : `5cf75e745cfc06a8de25f6eb1cd299687aafdf8e`. Aucun endpoint de mutation, aucune opération Storage, aucun DDL/DML distant, aucune migration, aucun grant, aucun déploiement ni fusion.


### Addendum — audit B7 du périmètre projet, 2 janvier 2027
- Le candidat a une FK composite study(project_id, owner_id) vers `mio.projects`; `mapBenchmarkStudyRow` exige le projectId attendu et refuse un mismatch. Cela ne vérifie pas le statut actif et aucune route Benchmark d'étude n'existe.
- Réconciliation documentaire : migration Mio 0001 crée `public.gc_projects`, alors que migration 0003 référence `mio.projects`. La source canonique de `mio.projects` et son éventuel statut actif ne sont pas établis par les migrations versionnées examinées. Ne pas inventer un statut ni ajouter un trigger à l'aveugle.
- Contrat API recommandé : owner dérivé de session vérifiée, projet actif résolu/validé côté serveur, project_id figé sur l'étude, aucune fallback cross-project, tests projet inactif/absent/autre owner/changement de scope.
- Rapport B7 : `57045a7e351a2dbb94c28bf4cd7b1a105a735a08`. Aucun schéma/route modifié pour B7 ; aucun DDL/DML distant, aucune migration, aucun grant, aucun déploiement ni fusion.
