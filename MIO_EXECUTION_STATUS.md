# Mio — état d'exécution durable

Dernière mise à jour : 31 décembre 2026  
Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`  
Branche : `mio-core`  
HEAD lot 1 : `e3e69c8928787e8544406a15009e22c9fad518e6`  
PR : #15, ouverte en brouillon, non fusionnée.

## Garde-fous actifs
- Ne pas modifier `main), ne pas fusionner PR #15 sans autorisation.
- Mio doit utiliser une base Supabase physiquement dédiée.
- Le projet précédemment configuré `thrgplygafnwuntqyqoq` est partagé avec Benchmark et EnterOS : interdit pour Mio.
- Ne pas modifier ce projet partagé, ses migrations, tables, fonctions, données ou secrets.
- Aucun service payant, appel IA payant, souscription, dépense ou déploiement Production sans autorisation.
- Ne jamais utiliser les variables Supabase génériques Benchmark comme fallback Mio.

## État prouvé
- Dépôt et branche de travail vérifiés.
- Deux workflows CI du HEAD initial terminés avec succès.
- Application Next.js / React / TypeScript présente.
- Espace Mio, espace connaissances, dossiers, mémoires, sources, documents et conversations durables présents dans le code.
- API assistant présente mais dépendante de `OPENAI_API_KEY`.
- Migrations de conversations et index d'idempotence présents dans le dépôt et listés dans l'historique distant partagé.
- Inventaire Supabase démontre que l'ancien projet est partagé ; il n'est donc pas conforme à l'isolation demandée.
- Aucun parcours authentifié E2E ni restauration réelle après redémarrage n'est prouvé.

## Lot 1 — fermeture fail-closed de la connexion partagée
Commit : `e3e69c8928787e8544406a15009e22c9fad518e6`.
- Client navigateur Mio séparé du client de compatibilité Benchmark.
- Client serveur Mio séparé ; aucun fallback vers les variables génériques.
- Validation URL HTTPS, project ref et concordance hôte/ref.
- Refus explicite du project ref partagé connu.
- Health et connection endpoints reflètent l'état de blocage.
- Six assertions de configuration d'isolation ajoutées.
- CI enrichie pour exécuter ce test.

Un correctif complémentaire conserve les références directes `process.env.NEXT_PUBLIC_*` requises pour l'inlining des variables publiques par Next.js. Le workflow du commit correctif doit être vérifié avant de déclarer les tests réussis.

## Travaux restants — ordre strict
1. **Bloquant :** disposer d'un projet Supabase exclusivement Mio, coût nul ou approuvé. Ne pas créer de projet ni engager de coût sans validation requise.
2. Reconstituer et versionner les migrations exactes de fondation Mio manquantes ; comparer au schéma attendu avant application.
3. Configurer les trois variables `NEXT_PUBLIC_MIO_SUPABASE_*` dans Preview uniquement après validation de l'isolation.
4. Ajouter des tests d'intégration RLS avec deux comptes de test dédiés.
5. Tester upload, téléchargement signé, suppression et reprise des objets Storage orphelins.
6. Tester conversations : interruption fournisseur, doublon request_id, replay, reprise après redémarrage.
7. Configurer un fournisseur IA uniquement après autorisation explicite ; ne jamais déposer la clé dans GitHub ou dans le chat.
8. Construire des tests NLP, raisonnement, planification et mémoire sur un corpus synthétique reproductible.
9. Ajouter un véritable ordonnanceur et un registre d'actions à approbation atomique avant toute autonomie élargie.
10. Ajouter ML et Computer Vision après les tests mémoire/raisonnement ; robotique en simulation seulement.
11. Ajouter E2E authentifié, sécurité, charge, restauration et procédure de sauvegarde.
12. Revue finale, Preview testée, puis demander l'autorisation avant fusion ou production.

## Prochaine action exacte
Vérifier le résultat du workflow GitHub Actions du correctif de configuration d'environnement. En cas d'échec, corriger sur `mio-core), sans toucher à `main) ni au projet Supabase partagé. En cas de succès, poursuivre l'audit statique des routes de mémoire et du cycle de vie documentaire ; le provisionnement Supabase reste bloqué par la condition d'isolation/coût.
