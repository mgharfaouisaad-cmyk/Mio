# Mio — contrat des API Benchmark

Date : 2 janvier 2027  
Statut : contrat de conception ; seule l'API GET du catalogue est implémentée. Aucune API de mutation n'est activée.

## 1. API actuellement disponible

### `GET /api/mio/benchmark/catalog`
- session Supabase Mio obligatoire ;
- snapshot JSON local versionné uniquement ;
- catalogue et diagnostics filtrés par code d'industrie et dimensions bornées ;
- réponses `Cache-Control: private, no-store` ;
- aucune requête au schéma `public.benchmark_*`, aucune donnée d'entreprise/participant/observation ;
- aucune opération de calcul, score, publication ou écriture.

## 2. Routes futures proposées — non implémentées

| Route | Méthode | Rôle |
|---|---|---|
| `/api/mio/benchmark/studies` | GET | lister les études du propriétaire et du projet courant |
| `/api/mio/benchmark/studies` | POST | créer une étude brouillon |
| `/api/mio/benchmark/studies/[studyId]` | GET | lire une étude et son état |
| `/api/mio/benchmark/studies/[studyId]` | PATCH | modifier les champs autorisés et demander une transition contrôlée |
| `/api/mio/benchmark/studies/[studyId]/subjects` | GET/POST | lister/ajouter les organisations participantes |
| `/api/mio/benchmark/studies/[studyId]/observations` | GET/POST | lister/soumettre les observations |
| `/api/mio/benchmark/observations/[observationId]/review` | POST | revue humaine verified/rejected |
| `/api/mio/benchmark/studies/[studyId]/analysis` | POST | créer un run immuable |
| `/api/mio/benchmark/studies/[studyId]/analysis/[runId]` | GET | consulter le diagnostic et les résultats du run |
| `/api/mio/benchmark/studies/[studyId]/reports` | POST | générer ou reprendre le rapport du même run |
| `/api/mio/benchmark/studies/[studyId]/publish` | POST | finaliser une publication idempotente |
| `/api/mio/benchmark/studies/[studyId]/reports/[reportId]` | GET | métadonnées et URL signée courte d'un rapport privé |

Aucune route d'invitation publique n'est proposée dans cette première tranche. Le choix portail externe sans compte vs compte participant reste ouvert.

## 3. Contrôles communs

Pour chaque route :
1. obtenir la session avec `getSupabaseServerClient()` puis `auth.getUser()` ;
2. dériver `owner_id` exclusivement de `user.id`, ignorer toute valeur `owner_id` envoyée par le client ;
3. si `projectId` est fourni, vérifier `mio.projects(id, owner_id)` ;
4. charger chaque étude/ressource avec les deux filtres `id` et `owner_id` ; vérifier le même `project_id` que le contexte actif ;
5. imposer same-origin pour POST/PATCH/DELETE, limites JSON, UUID stricts et champs autorisés ;
6. réponses privées `Cache-Control: private, no-store`, pas d'énumération inter-propriétaire ;
7. ne jamais utiliser de clé service-role ou de connexion privilégiée dans le navigateur.

Les politiques RLS restent une deuxième frontière, jamais remplacée par les filtres applicatifs.

## 4. Idempotence et concurrence

- Les POST de soumission acceptent un `request_id` UUID aléatoire, unique à l'échelle du propriétaire (et non réutilisable entre ses études) ; même clé + même contenu normalisé = replay ; même clé + contenu différent = 409. La contrainte SQL est partielle (`request_id IS NOT NULL`) pour préserver la compatibilité des observations historiques/importées sans clé. Le serveur doit comparer le contenu normalisé de l'observation existante avant de confirmer un replay ; l'index unique seul ne prouve pas l'équivalence du contenu.
- La contrainte unique d'observation protège le doublon participant/métrique/période/dimension.
- Les transitions d'étude et la revue verrouillent la ligne courante et vérifient le statut attendu avant mutation.
- Analyse : fingerprint SHA-256 hexadécimal calculé sur les observations éligibles, consentements, catalogue et méthodes ; un run terminé est immuable.
- Rapport : même run + fingerprint, checksum SHA-256 hexadécimal ; retry après échec seulement après réconciliation d'un artefact partiel.
- Publication : clé d'idempotence hachée en SHA-256, run/fingerprint identiques, rapport completed et agrégats validés ; même clé et même fingerprint = replay, sinon conflit.
- Les opérations multi-tables nécessitent une transaction PostgreSQL atomique. Les séquences de requêtes HTTP séparées ne sont pas suffisantes.

## 5. Autorisation des écritures

Le candidat de migration `0006_mio_benchmark_foundation.sql` est SELECT-only. L'audit a relevé des privilèges par défaut `authenticated=arwd` dans `mio`; le candidat les révoque explicitement.

Avant toute route de mutation, il faut choisir et auditer une stratégie :
- triggers et contraintes qui rendent les transitions et invariants impossibles à contourner ; ou
- RPC transactionnelles strictement owner-scoped, avec `search_path` vide, vérification explicite de `auth.uid()`, droits minimaux et tests d'autorisation ; ou
- autre mécanisme PostgreSQL transactionnel démontré équivalent.

Ne pas accorder globalement INSERT/UPDATE/DELETE aux neuf tables simplement pour débloquer l'API. Ne pas ajouter de SECURITY DEFINER sans audit de sécurité séparé. Aucune de ces stratégies n'est encore appliquée.

## 6. Codes d'erreur contractuels

- `401` session absente/invalide ;
- `403` origine non autorisée ou action non permise ;
- `404` ressource inexistante ou hors propriétaire (ne pas révéler l'existence d'un autre propriétaire) ;
- `409` conflit de version, clé idempotente réutilisée avec autre contenu, état de cycle incompatible ;
- `422` validation métier, consentement, méthode, période ou dimensions invalides ;
- `503` backend ou transaction non disponible ; jamais transformer un échec de persistance en succès apparent.

## 7. État

Seule la route catalogue GET est implémentée et testée statiquement. Toutes les routes de mutation ci-dessus restent absentes. Aucun objet Benchmark n'a été créé dans Supabase et aucune migration n'a été appliquée.


## 8. Adaptateur de persistance strict

Le module `src/lib/mio/benchmark-persistence-adapter.mjs` prépare la conversion des lignes PostgreSQL vers des objets domaine sans faire de requête :
- scope propriétaire et projet exacts obligatoires ;
- validation des UUID, dates ISO, nombres finis, états et consentements ;
- preuve HTTP(S) sans credentials, revue complète pour les observations finales ;
- seuil distinct de confidentialité pour agrégats et scores ;
- approbation méthodologique obligatoire pour exposer agrégats, scores et publications ;
- rapport limité au chemin `owner/study/run/file` et checksum SHA-256 ;
- score individuel interdit sans autorisation explicite de vue privée.

Les adaptateurs sont testés isolément. Ils ne sont pas encore branchés à une route, car le schéma candidate reste SELECT-only et aucune transaction d'écriture n'est autorisée.
