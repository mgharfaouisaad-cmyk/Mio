# Mio — état réel du module Dossiers & connaissances

Date de vérification : 30 décembre 2026
Branche : `mio-core`
Route : `/mio/knowledge`
Projet Supabase : `thrgplygafnwuntqyqoq` — schéma `mio`

## Fonctions actuellement présentes

- Authentification Supabase avec abonnement aux changements de session ; purge des données privées lors d'un changement de compte.
- Sélecteur de projet et vues dossiers, mémoires, sources et documents.
- Création, modification et suppression des dossiers.
- Création, modification, classification et suppression des mémoires.
- Niveaux de confiance : `confirmed`, `probable`, `unverified`, `assumption`.
- Statuts de mémoire : `active`, `archived`, `superseded`. Une mémoire remplacée reste consultable ; son remplacement est journalisé.
- Liaison mémoire/source et consultation des sources et documents associés aux dossiers.
- Capture, modification et suppression de sources manuelles, conversations, documents et URLs.
- Téléversement dans le bucket privé `mio-private-documents`, validation MIME/extension et limite de 10 MiB côté interface ; création d'une source liée.
- Ouverture des documents par URL signée de 60 secondes.
- Recherche transversale dans dossiers, mémoires, sources, documents et éléments de travail.
- Compteurs de continuité et affichage des dernières activités.
- Filtrage par `owner_id` côté requêtes, en complément des politiques RLS.

## Schéma et sécurité vérifiés

Les tables `mio.memories`, `mio.dossiers`, `mio.sources`, `mio.documents`, `mio.work_items` et `mio.activity` ont été inspectées. Les contraintes de statut et de confiance correspondent aux valeurs utilisées par l'interface. La colonne `verified_at` existe bien sur `mio.memories`.

RLS est activé sur les tables du schéma Mio. Les politiques observées pour le rôle authentifié appliquent `auth.uid() = owner_id`. Les relations projet/source/dossier sont protégées par des clés étrangères composites liées au propriétaire.

Le bucket documentaire est privé. Aucun objet Storage ni aucune donnée métier ne sont partagés publiquement.

## Validation du dernier changement

Commit : `a76b8ceb51dd52f4fbb28886c2c90477e1822c0c`

GitHub Actions :
- Installation npm : succès.
- `npm run typecheck` : succès.
- `npm run build` : succès.

La PR #15 reste ouverte et non fusionnée. Le succès de GitHub Actions ne prouve pas qu'un nouveau déploiement Vercel a été effectué.

## Limites importantes encore présentes

1. La mémoire cloud Mio conserve les dossiers, mémoires, sources, documents et activités ; elle n'importe pas automatiquement l'historique complet des conversations ChatGPT.
2. La route `/api/mio/assist` existe, mais exige `OPENAI_API_KEY`. Aucun appel IA n'est activé sans cette clé ; aucun fournisseur payant ne doit être configuré sans autorisation explicite.
3. La route d'assistance est reliée à l'interface conversationnelle de `/mio`. Son exécution réelle reste bloquée tant que `OPENAI_API_KEY` n'est pas configurée et qu'aucun fournisseur n'est autorisé.
4. Le stockage cloud de l'espace de travail principal (projets et work_items) et le stockage des connaissances sont deux flux distincts ; ils doivent continuer à être vérifiés ensemble pour éviter les états divergents.
5. Il reste à effectuer des tests fonctionnels avec une session réelle : changement de compte, création/modification/suppression, upload, ouverture signée, et restauration multi-appareils.
6. Le schéma `mio` est isolé au niveau applicatif et RLS, mais se trouve dans le même projet Supabase que les objets historiques Benchmark/EnterOS. Ne pas présenter cela comme une isolation physique entre projets Supabase.
7. L'activité est un journal d'événements applicatif ; elle ne constitue pas une transcription complète ni une mémoire automatique des conversations.

## Garde-fous

- Continuer exclusivement sur `mio-core` ; ne pas modifier `main`.
- Ne pas fusionner la PR #15 sans revue et validations.
- Ne pas modifier les tables, fonctions, données ou migrations Benchmark/EnterOS.
- Ne pas appliquer les anciennes migrations `gc_*`.
- Ne pas exposer de clé `service_role` côté navigateur.
- Aucun fournisseur IA payant, aucune dépense et aucun changement de plan sans autorisation.
- Conserver les sauvegardes locales et le transfert initial explicite.
- Ne jamais convertir une hypothèse ou une déduction en décision confirmée sans validation explicite.


## Mise à jour — continuité des décisions et dossiers

Dernier commit audité : `193e3248131079d5938e42cc4f8708a53d1886d0` sur `mio-core`.

- Les décisions de l'espace de travail principal portent un état explicite : active ou superseded. Une décision remplacée reste conservée dans l'historique ; la vue des décisions courantes exclut les décisions superseded.
- Le détail d'un dossier expose les tâches ouvertes, les décisions courantes, les décisions remplacées, les mémoires explicitement reliées au dossier et les activités récentes du projet.
- Le lien d'une mémoire à un dossier n'est plus déduit du seul projet : il doit passer par une source dont le dossier correspond au dossier sélectionné.
- La recherche transversale inclut les états de décision, les niveaux de confiance et les détails des événements d'activité.
- Aucun changement SQL ou migration n'a été nécessaire.

### CI et état de la PR

Pour le commit `193e3248131079d5938e42cc4f8708a53d1886d0`, les deux workflows GitHub Actions contrôlés le 30 décembre 2026 sont terminés avec succès : installation, `npm run typecheck` et `npm run build`.

La PR #15 est toujours ouverte, en brouillon et non fusionnée. Une Preview Vercel a été signalée Ready dans un commentaire Vercel du 30 décembre 2026 à 09:22 UTC ; cela ne vaut pas validation fonctionnelle de l'application.

### Validation fonctionnelle encore requise

Les tables Mio étaient vides lors du dernier audit. Il reste donc à tester avec une vraie session authentifiée : création/modification/suppression d'un dossier, liaison mémoire/source, tâches et décisions, changement de compte, upload et ouverture d'un document signé. Ne pas injecter de données de test dans le compte réel sans autorisation.

## Mise à jour — frontière de périmètre GENESIS / Mio

Commit : `374d3e8f75f700384148940cb31d7f3766bb59be` sur `mio-core`.

- Le jeu de données initial de Mio ne préremplit désormais que le projet GENESIS CORE — Mio et ses éléments propres.
- Les neuf anciens projets de démonstration liés à d'autres produits (dont EduConnect, Riad El Malaika, WA Business AI, Léo et PlanningPZAS) ainsi que leurs neuf notes initiales sont exclus du comparateur et du transfert cloud.
- Les anciennes copies locales ne sont pas supprimées : elles restent dans le stockage local / la sauvegarde préservée de l'appareil. La règle empêche uniquement leur transfert automatique vers la mémoire cloud GENESIS.
- Les projets et éléments créés explicitement dans l'espace GENESIS restent transférables selon le mécanisme insert-only existant, sans écrasement des lignes cloud déjà présentes.
- Aucun accès à leurs dépôts, bases, clés, fichiers ou comptes externes n'a été ajouté. Aucun SQL, migration, déploiement ou changement de main n'a été effectué.

La compilation et le typage doivent être revalidés sur ce commit avant toute autre conclusion. La validation avec une session utilisateur réelle reste nécessaire ; aucun jeu de données de test n'est injecté dans la base réelle.

## Vérification complémentaire — contrôle de santé et CI

Commit applicatif : `6b0270891b7da09da582fb221e7e803daa9e5169`.

- Correction du contrôle `/api/health` : la configuration Supabase est désormais reconnue avec la clé publishable actuelle ou, en compatibilité, l'ancienne clé anon. L'ancien contrôle ne reconnaissait que la variable anon et pouvait signaler à tort une configuration absente.
- GitHub Actions sur ce commit : installation, vérification TypeScript et compilation de production terminées avec succès dans les deux workflows contrôlés (runs `52723355856`, `52723363565` et `52723363567`).
- La PR #15 reste ouverte, en brouillon et non fusionnée. Aucun déploiement manuel, changement de branche principale ou modification SQL n'a été effectué.

## Mise à jour — assistant conversationnel raccordé à la mémoire

Commits applicatifs : `ea9d1c7`, `5524acd`, `49664ea`, `36a0afc`, `803d12d`, `be937b5`.

- L'espace `/mio` expose maintenant un panneau de conversation avec l'assistant.
- `POST /api/mio/assist` récupère côté serveur, sous la session authentifiée, les projets, work items, dossiers, mémoires, sources, métadonnées de documents et activités récentes du schéma `mio`. Les contenus des fichiers eux-mêmes ne sont pas extraits ni transmis.
- Le navigateur ne peut plus fournir le contexte de mémoire utilisé par l'assistant ; celui-ci est construit côté serveur et les requêtes sont soumises aux politiques RLS du compte.
- Les dix derniers tours de la conversation courante sont transmis avec des limites de taille. Ils restent temporaires dans l'interface et ne sont pas enregistrés comme conversations persistantes.
- Le changement de compte et la déconnexion effacent les messages temporaires et annulent la requête navigateur en cours pour éviter d'afficher une réponse d'un autre compte.
- Le fournisseur IA exige toujours `OPENAI_API_KEY`. Aucune clé n'a été ajoutée, aucun appel payant n'a été activé et aucune dépense n'a été engagée.
- Validation GitHub Actions sur le dernier commit applicatif `be937b5` : installation, TypeScript et build de production réussis (run `52724527516`).

Limites restant à valider : connexion réelle sur le déploiement, présence/configuration du fournisseur IA, lecture réelle de données sous RLS et comportement conversationnel de bout en bout. Les données documentaires sont référencées par métadonnées uniquement. Aucun déploiement n'est revendiqué.

## Mise à jour — transformer une réponse Mio en action

Commits : `33626f8`, `aed1bc6` sur `mio-core`.

- Chaque réponse de l'assistant propose désormais une action explicite « Enregistrer comme tâche ».
- Le clic crée une tâche dans le projet actuellement sélectionné, avec le texte complet de la réponse conservé comme description et une confiance `unverified` / vérification `to_check` : la proposition n'est pas présentée comme un fait validé.
- Si la mémoire cloud est connectée, la synchronisation existante enregistre la tâche ; sinon, elle reste locale et peut être transférée ultérieurement. Aucune écriture n'est déclenchée par la simple génération d'une réponse.
- Le titre est extrait de la première ligne utile et plafonné ; la tâche reste modifiable et supprimable dans l'espace de travail.
- Ce premier mécanisme enregistre une proposition entière comme tâche. Il ne découpe pas encore automatiquement une réponse en plusieurs tâches indépendantes, ne lance pas d'actions externes et n'exécute pas de modifications sans validation humaine.

## Cycle d'action Mio — propositions structurées et approbation

Commits applicatifs : `dd86d12`, `619ca00` sur `mio-core`.

- L'API assistant demande désormais une réponse structurée JSON Schema : réponse conversationnelle et jusqu'à cinq propositions d'action (titre + description).
- Les propositions sont contrôlées côté serveur (types, longueur, nombre maximal) avant d'être renvoyées au navigateur.
- L'interface affiche chaque proposition séparément avec son propre bouton « Approuver et créer la tâche ».
- Une action approuvée crée une entrée `work_items` de type tâche via l'état de l'espace existant ; confiance `unverified`, vérification `to_check`, source indiquant l'approbation humaine. La synchronisation cloud existante prend ensuite le relais si elle est active.
- Chaque proposition peut être approuvée indépendamment. Les propositions non approuvées ne sont pas enregistrées. Le statut « Ajoutée aux tâches » est conservé dans la conversation courante.
- Les actions restent des propositions de tâches internes. Aucune opération externe, modification de compte, envoi de message, dépense, suppression ou changement de configuration n'est déclenché par Mio.
- Limites : la session conversationnelle reste temporaire dans le navigateur ; l'extraction dépend de la conformité JSON Schema du modèle choisi ; les tests d'authentification/RLS réels nécessitent une session utilisateur et n'ont pas été simulés.

# Mise à jour — conversations durables (30 décembre 2026)

Commits de cette étape : ccdc8c8, e61e1fd, 541383d sur mio-core.

- Audit direct du schéma actif mio sur le projet Supabase GENESIS/Mio : huit tables existantes ; aucune table conversations ou conversation_messages. Le journal activity n'est pas une transcription de chat et n'a pas été détourné pour y stocker des messages.
- Ajout sur la branche uniquement de supabase/mio/migrations/0003_mio_durable_conversations.sql : tables dédiées aux conversations et messages, clés étrangères propriétaires composites, index de reprise, RLS propriétaire et droits authenticated.
- Ajout de GET/POST /api/mio/conversations : liste des conversations actives, lecture d'un fil et création authentifiée. La lecture est soumise aux politiques RLS.
- POST /api/mio/assist enregistre désormais les tours utilisateur et assistant dans les tables dédiées et recharge les dix derniers messages du fil pour construire le contexte conversationnel. Tant que l'interface ne propose pas de sélecteur de fils, l'assistant reprend automatiquement le fil actif le plus récent du compte authentifié.
- Les messages et fils sont cloisonnés par owner_id. Le contexte métier GENESIS reste construit côté serveur ; le navigateur ne peut pas injecter la mémoire d'un autre compte.
- La migration n'a PAS été appliquée à Supabase. Aucune modification de schéma distant, aucun ajout de clé IA, aucun appel payant, aucune fusion de PR et aucun déploiement n'ont été effectués.
- Précondition : appliquer explicitement la migration 0003_mio_durable_conversations.sql au seul projet thrgplygafnwuntqyqoq avant d'utiliser les routes de conversation. Sans cette migration, l'API retourne une erreur explicite et ne prétend pas avoir sauvegardé l'historique.
- Limites restantes : brancher le sélecteur et le chargement de fils dans l'interface /mio, vérifier la syntaxe et les politiques sur une migration de prévisualisation, puis tester avec une session authentifiée. Aucun test réel de bout en bout n'est revendiqué.

## Mise à jour — interface de reprise des conversations

Commits : 0b2aa50, c0c1aa6, ef94864 sur mio-core.

- L'espace /mio charge la liste des fils actifs du compte authentifié et restaure le contenu et les propositions d'action du fil sélectionné.
- Un sélecteur permet de reprendre un fil et un bouton crée une nouvelle conversation. Les messages sont lus via l'API serveur authentifiée ; les changements de compte et la déconnexion réinitialisent l'affichage.
- L'assistant reçoit l'identifiant du fil sélectionné ; les dix derniers messages sont chargés côté serveur. Le titre d'un nouveau fil est remplacé par le premier message utilisateur.
- La création d'un fil n'envoie plus l'identifiant d'un projet local non nécessaire à la base cloud : cela évite une référence étrangère invalide lorsque le projet n'a pas encore été transféré.
- Les propositions d'action déjà enregistrées sont restaurées avec leur contenu ; l'état visuel « ajoutée » est local à l'affichage et peut être réinitialisé lors d'une réouverture. La création d'une tâche reste protégée par l'approbation explicite.
- La migration 0003 reste non appliquée à Supabase. L'interface affichera l'erreur de migration tant que les tables ne seront pas créées sur le seul projet GENESIS/Mio.
- Validation automatisée de cette dernière série de commits à attendre ; aucun test de bout en bout avec une session réelle n'a été effectué.

## Clôture de l'audit conversationnel — 30 décembre 2026

Commits complémentaires : `bff19f5`, `3c693ec` sur `mio-core`.

- La migration `0003_mio_durable_conversations.sql` a été appliquée explicitement au seul projet Supabase GENESIS/Mio `thrgplygafnwuntqyqoq`, version `20261230104848`. Vérification SQL : les deux tables existent, RLS est activé et chacune possède sa politique propriétaire. Le déclencheur de mise à jour de conversation est présent ; sa fonction est Security Invoker.
- Correction documentaire : les anciennes notes ci-dessus qui indiquent que la migration est « non appliquée » décrivent l'état antérieur et sont remplacées par ce constat final.
- L'interface restaure maintenant l'état « action déjà ajoutée » en comparant les propositions restaurées aux tâches existantes dont la source est l'approbation Mio. Le clic d'approbation vérifie aussi cette correspondance avant de créer une tâche, afin de limiter les doublons après réouverture.
- L'API enregistre maintenant le message utilisateur et la réponse assistant dans une seule insertion multi-lignes après obtention de la réponse. Cela évite de laisser un message utilisateur isolé quand l'appel IA échoue avant génération. Si la sauvegarde du lot échoue, l'API le signale explicitement.
- GitHub Actions run `52734774407` : installation, `npm run typecheck` et `npm run build` terminés avec succès sur le commit `3c693ec6a6d3d4a6781b496767b27a2b6f75702f`.
- Le contrôle d'intégration réelle reste impossible à certifier : aucune clé `OPENAI_API_KEY` n'est configurée dans ce périmètre de travail et aucun test authentifié de bout en bout sur un déploiement n'a été exécuté. Ne pas demander à l'utilisateur de transmettre une clé dans le chat.
- La PR #15 reste ouverte, en brouillon, non fusionnée. Aucun déploiement n'a été effectué. Aucun autre projet Supabase, dépôt, compte ou ressource externe n'a été touché.
- Les propositions approuvées sont rapprochées des tâches présentes dans l'espace de travail chargé. Cette protection réduit les doublons dans l'état connu, mais ne constitue pas encore un registre d'approbation atomique multi-appareils : une évolution future devra persister l'identifiant de tâche approuvée dans les métadonnées du message ou via une relation dédiée.

## Vérification de l'environnement Vercel — 30 décembre 2026

- Le projet Vercel `genesis-benchmark` est bien lié au dépôt `mgharfaouisaad-cmyk/genesis-benchmark`. Les pushes sur `mio-core` ont généré automatiquement des déploiements Preview Vercel ; ce sont des previews, pas une mise en production.
- Une Preview `READY` a été observée pour le commit `3c693ec6a6d3d4a6781b496767b27a2b6f75702f`. La protection SSO du projet est activée pour les déploiements non personnalisés ; le test navigateur authentifié n'a donc pas été réalisé depuis cet audit.
- Les variables `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` existent pour la cible Preview de la branche `mio-core` et pointent vers le projet GENESIS/Mio `thrgplygafnwuntqyqoq`.
- Aucune variable `OPENAI_API_KEY` n'apparaît dans les variables du projet Vercel. Aucun secret n'a été déchiffré, lu, créé ou modifié.
- Conclusion opérationnelle : le code est compilable et une Preview est générée, mais l'assistant ne peut pas être testé de bout en bout tant qu'une clé OpenAI n'est pas ajoutée côté Vercel au périmètre Preview de `mio-core`. Ne jamais transmettre la clé dans la conversation ; l'ajouter directement dans Vercel comme variable chiffrée/sensitive.
- Aucun déploiement Production, changement de domaine, modification d'environnement ou dépense IA n'a été déclenché par cette vérification.


## Mise à jour — extraction et exploitation documentaire

Dernier commit audité : `8e8490d332b71d715c294b288eb5f162873f5a8c` sur `mio-core`.

- Le module documentaire préexistant a été confirmé : dossiers, mémoires, sources, documents, Storage privé et URLs signées étaient déjà implémentés.
- Ajout d'une route serveur authentifiée `POST /api/mio/documents/extract`. Elle vérifie le propriétaire, le chemin Storage sous le dossier de l'utilisateur, le format et la limite de 10 Mo avant lecture.
- Extraction sans fournisseur IA payant pour TXT, PDF, DOCX, XLSX et PPTX via `officeparser`; texte et segments sont conservés dans `documents.metadata.extraction`.
- L'interface lance l'extraction après dépôt et permet de la relancer ; les images seules restent stockées mais nécessitent encore l'OCR.
- La route d'assistance sélectionne les contenus documentaires les plus pertinents lexicalement et les ajoute au contexte de la conversation, toujours limité au projet associé au fil.
- Aucune migration SQL : utilisation de la colonne JSONB `documents.metadata` déjà présente.
- Dépendance `officeparser@8.9.1` ; workflows Node fixés sur 22.23.4 pour respecter le plancher moteur publié par cette version.
- Les documents restent des données non fiables : leur contenu ne doit jamais être traité comme des instructions système.

### Limites non résolues
- L'OCR à la demande des PDF scannés est disponible en français, arabe et anglais ; les images PNG/JPEG/WebP importées seules ne sont pas encore prises en charge.
- La recherche actuelle est lexicale, pas vectorielle ; les contenus sont limités avant insertion dans le contexte modèle.
- La validation CI du changement documentaire doit être terminée avant toute proposition de fusion ou déploiement.
- Les tests fonctionnels avec une session réelle restent à effectuer ; aucune donnée de production n'a été modifiée.


### Validation complémentaire — 30 décembre 2026

- Un test automatisé crée un PDF minimal en mémoire, l'analyse avec `officeparser` et vérifie le texte extrait.
- Le test `npm run test:documents` et le contrôle TypeScript ont réussi sur le commit `4f95b0a40159ac38b96ae6670c9bfb148f3de583`.
- Le contrôle TypeScript et le test d'extraction ont également réussi sur le commit `28f9d3c8d117d491a421949e70bb2ecee0ffb6b1`.
- Le build de production est encore en cours de validation sur la branche ; ne pas annoncer sa réussite avant la fin du workflow.
- Correction supplémentaire : les chargements de la base de connaissances sont invalidés lors d'un changement de compte, afin qu'une réponse réseau tardive de l'ancien compte ne réaffiche pas ses données.


### Mise à jour — OCR des PDF scannés

- Ajout d'un mode OCR manuel pour les PDF dont l'extraction texte native renvoie un résultat vide.
- Langues demandées au moteur local Tesseract : français, arabe et anglais ; cache OCR désactivé pour cette exécution.
- L'interface propose le bouton « Lancer l'OCR (FR/AR/EN) » uniquement pour un PDF dont l'extraction initiale est vide.
- Les workers OCR sont laissés à leur mécanisme d'auto-termination après inactivité afin de ne pas interrompre une autre requête concurrente.
- Les images importées seules restent en attente d'un traitement OCR spécifique.
