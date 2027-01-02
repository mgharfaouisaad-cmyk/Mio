# Mio — génération de rapport et publication Benchmark

Date : 2 janvier 2027  
Statut : contrat pur de readiness et retry ; aucune orchestration persistante activée.

## Invariant central

Une étude ne passe à `published` qu'après :
1. analyse terminée avec `runId` et `inputFingerprint` immuables ;
2. rapport terminé pour exactement le même `runId` et le même `inputFingerprint` ;
3. artefact rapport présent avec checksum ;
4. garde méthodologique et confidentialité satisfaite pour une étude agrégée ;
5. agrégat publiable présent (agrégé) ou rapport privé prêt (privé) ;
6. clé d'idempotence de publication disponible.

## Retry après échec de rapport

- Si l'analyse est terminée mais le rapport est `failed`, l'étude reste `analyzing` et le rapport peut être relancé pour la même analyse.
- Un rapport `running` ne peut pas être démarré une seconde fois.
- Un rapport `completed` pour un autre run ou un autre fingerprint est refusé.
- Un rapport partiel avec artefact ou checksum doit être réconcilié/nettoyé avant retry.
- Un échec de génération du rapport ne publie jamais l'étude.
- Une publication déjà réalisée ne peut pas être répétée ; une requête identique (clé + fingerprint) est reconnue comme replay idempotent.

## Contrat d'implémentation

- `src/lib/mio/benchmark-publication.mjs`
- `src/lib/mio/benchmark-publication.d.mts`
- `scripts/test-mio-benchmark-publication.mjs`

Ce module ne crée aucun artefact et ne lance aucun calcul. Il retourne seulement les actions permises et les bloqueurs. L'orchestrateur futur devra persister les tentatives, exécuter les écritures transactionnelles, réconcilier les artefacts partiels et conserver les checksums.
