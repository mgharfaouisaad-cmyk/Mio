# Mio — état d'exécution durable

Dernière mise à jour : 31 décembre 2026  
Dépôt : `mgharfaouisaad-cmyk/genesis-benchmark`  
Branche : `mio-core`  
HEAD précédent : `773c5aa5201dd5d059c95c87ffb9c9f28e09c128`  
PR : #15, ouverte en brouillon, non fusionnée.

## Garde-fous actifs
- Ne pas modifier `main), ne pas fusionner PR #15 sans autorisation.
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
Vérifier le workflow GitHub Actions du commit courant. En cas d'échec, corriger sur `mio-core), sans toucher à `main) ni au projet Supabase partagé. En cas de succès, poursuivre l'audit statique du cycle de vie documentaire et des conflits multi-appareils ; le provisionnement reste bloqué jusqu'à vérification d'un projet dédié.

## Lot 2 — cycle de vie des documents (31 décembre 2026)
- Audit du flux d'import : Storage upload → source → document → journal → extraction.
- Défaut confirmé : une erreur après insertion de la fiche document pouvait déclencher le nettoyage de l'objet Storage, puis laisser la fiche DB orpheline ; le chemin de récupération ne connaissait pas l'ID déjà créé et pouvait tenter une seconde insertion.
- Correctif sur `mio-core` : conserver l'ID du document dès sa création ; si Storage cleanup échoue, préserver la fiche existante comme point de reprise ; si Storage cleanup réussit mais la suppression DB échoue, conserver et marquer la fiche de nettoyage ; ne supprimer la source qu'une fois le document réellement nettoyé ; recharger l'état si une fiche de reprise subsiste.
- Aucun appel Supabase distant, aucune migration et aucun déploiement n'ont été effectués pendant ce correctif.
- Vérification à venir : typecheck, tests d'isolation, smoke test documentaire et build de production via CI.
