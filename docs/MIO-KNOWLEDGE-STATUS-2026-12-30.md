# Mio — état réel du module Dossiers & connaissances

Date de vérification : 30 décembre 2026  
Branche : `mio-core`  
Route : `/mio/knowledge`  
Projet Supabase : `thrgplygafnwuntqyqoq` — schéma `mio`

## Correction du premier audit

La première version du rapport `MIO-AUDIT-2026-12-30.md` indiquait que les interfaces de dossiers, mémoires, sources et documents n'étaient pas implémentées. Cette conclusion était inexacte : l'inspection complète de `src/app/mio/knowledge/page.tsx` a confirmé qu'une première interface existe déjà. Le présent document corrige ce point et remplace cette conclusion.

## Fonctions déjà présentes dans le code

- Authentification de la session Supabase et lecture des données du schéma `mio`.
- Sélecteur de projet et quatre vues : dossiers, mémoires, sources et documents.
- Création et suppression de dossiers.
- Création et suppression de mémoires, avec catégories et niveaux de confiance.
- Capture et suppression de sources manuelles, conversations, documents et URLs.
- Téléversement de documents dans le bucket privé `mio-private-documents`.
- Ouverture des documents par URL signée de 60 secondes.
- Association des sources et documents à un dossier.
- Consultation du contenu de dossier, des éléments de travail, sources et documents associés.
- Écriture d'événements dans `mio.activity`.

## Écarts observés dans le code

1. Les dossiers, mémoires et sources sont créables et supprimables, mais ne disposent pas d'un parcours d'édition.
2. Les mémoires ne peuvent pas encore être reliées à une source depuis le formulaire.
3. Les documents sont liés à un projet et éventuellement à un dossier, mais pas à une source créée automatiquement à partir du document.
4. Le détail d'un dossier affiche ses sources et documents, mais les lignes correspondantes ne proposent pas d'action d'ouverture directe depuis ce détail.
5. Le gestionnaire de connaissances lit la session au montage, sans abonnement explicite à `onAuthStateChange` dans cette page ; un changement de session dans un autre onglet peut donc laisser une vue périmée jusqu'au rechargement.
6. La suppression d'un document supprime d'abord l'objet Storage, puis la ligne de métadonnées. Si la suppression SQL échoue après le retrait Storage, une ligne peut rester sans fichier.
7. La limite de 10 MiB est vérifiée côté client. Le bucket applique aussi une limite serveur ; conserver cette défense en profondeur.
8. La page n'a pas encore de tests automatisés dédiés ; le dépôt n'expose que `dev`, `build`, `start` et `typecheck` dans ses scripts npm.

## Schéma vérifié

- `dossiers` : titre, description, statut, contenu JSONB, projet.
- `memories` : titre, contenu, catégorie, confiance, statut, source et projet.
- `sources` : type, titre, URI, référence externe, extrait, dossier et projet.
- `documents` : chemin Storage, nom, MIME, taille, checksum, dossier, source et projet.
- `activity` : type d'entité, action, détails JSONB et date.

Contraintes vérifiées :
- Statuts de dossier : `open`, `in_progress`, `blocked`, `completed`, `archived`.
- Confiance mémoire : `confirmed`, `probable`, `unverified`, `assumption`.
- Types de source : `chatgpt_conversation`, `uploaded_document`, `url`, `manual`, `other`.
- Le chemin de chaque document doit commencer par l'UUID du propriétaire suivi de `/`.
- Les relations projet/dossier/source sont protégées par des clés étrangères composites liées au propriétaire.

## Prochaine séquence technique

1. Ajouter les mises à jour sécurisées (édition) des dossiers, mémoires et sources, avec validation des valeurs contre les contraintes SQL existantes.
2. Ajouter la relation mémoire-source au formulaire et à l'affichage.
3. Ajouter une écoute des changements d'authentification pour vider immédiatement les données à la déconnexion et recharger celles du compte actif.
4. Rendre la suppression Storage/SQL récupérable : ne pas laisser une suppression partielle silencieuse ; afficher clairement le statut et prévoir une compensation si l'une des deux opérations échoue.
5. Relier l'ouverture des sources et documents depuis le détail d'un dossier.
6. Ajouter des tests de validation et d'isolation propriétaire avant toute nouvelle migration.

## Garde-fous

- Aucun changement de schéma tant que les fonctions existantes peuvent être implémentées avec les colonnes et contraintes actuelles.
- Aucun changement sur `main`, Benchmark, EnterOS ou d'autres projets.
- Pas de clé `service_role` côté client.
- Pas de service IA payant, de dépense ou de changement de plan sans autorisation.
- Ne pas déclarer une fonction terminée sans tests et vérification du résultat.


## Livraison complémentaire — commit 7d0534d

La page `/mio/knowledge` a été restructurée autour de `src/components/mio/knowledge-workspace.tsx`.

Fonctions ajoutées ou renforcées :
- Abonnement à `onAuthStateChange` et purge de l'état privé lors d'un changement de compte ou d'une déconnexion.
- Filtres explicites `owner_id` sur les lectures et suppressions, en complément de RLS.
- Modification des dossiers (titre, description, statut), mémoires (titre, contenu) et sources (titre, URL, extrait).
- Liaison d'une mémoire à une source existante.
- Import documentaire : validation MIME/extension et taille, chemin Storage préfixé par le propriétaire, création d'une source liée et métadonnées documentaires.
- Ouverture des sources et documents depuis le détail d'un dossier.
- Suppression des métadonnées avant le nettoyage Storage, afin d'éviter qu'une ligne de document pointe vers un objet déjà supprimé.

Validation GitHub Actions, run 156 :
- `npm install --no-audit --no-fund` : succès.
- `npm run typecheck` : succès.
- `npm run build` : succès.

La prévisualisation Vercel reste soumise à la limite quotidienne de déploiements du compte. Le succès du build GitHub ne doit pas être présenté comme la confirmation d'un nouveau déploiement Vercel.
