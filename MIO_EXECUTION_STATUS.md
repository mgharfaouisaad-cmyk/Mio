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


## Lot 6 — cohérence des liens entre projets
- Audit de l'espace connaissances : les listes de sélection pouvaient afficher des dossiers/sources d'autres projets lorsque la vue « Tous les projets » était active ; les formulaires acceptaient alors des références croisées incohérentes avec le périmètre du nouvel enregistrement.
- Correction côté interface et validation avant écriture : un dossier ne peut être lié qu'à un enregistrement du projet explicitement sélectionné ; une mémoire non rattachée à un projet ne peut référencer qu'une source non rattachée ; une mémoire de projet peut référencer une source de ce même projet ou une source de compte non rattachée.
- Changement de projet : les anciennes sélections de dossier et de source sont réinitialisées afin d'éviter la réutilisation accidentelle d'un identifiant d'un autre périmètre.
- Ajout de fonctions pures de contrôle et de trois groupes de tests couvrant les liens valides, les liens inter-projets refusés et les enregistrements non rattachés.
- Ces contrôles applicatifs améliorent la cohérence UX mais ne remplacent pas des clés étrangères composites et des politiques RLS côté PostgreSQL ; ces dernières restent à vérifier sur le futur projet dédié.
- Tests CI du nouveau lot en attente à la date de cette mise à jour.

## Prochaine action exacte
Retrouver les migrations de fondation Mio validées depuis une source exclusivement Mio ou obtenir une exportation de schéma autorisée ; l'historique Git du dépôt et de la branche d'isolation ne contient pas ces migrations. Ne pas consulter ni utiliser la base Supabase partagée pour contourner ce blocage. Ensuite, comparer les migrations au document docs/MIO-SCHEMA-CONTRACT-DRAFT.md, puis concevoir l'écriture atomique anti-écrasement et ses tests d'intégration sur une base dédiée.
