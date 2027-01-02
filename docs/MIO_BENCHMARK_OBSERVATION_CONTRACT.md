# Mio — soumission et revue des observations Benchmark

Date : 2 janvier 2027  
Statut : contrat métier pur et tests ; aucune route de mutation ni persistance activée.

## Soumission d'une observation

La soumission est acceptée uniquement si :
- l'étude est en collecte ;
- le participant est actif et a explicitement accepté la participation ;
- l'entreprise est dans le pays et le périmètre hiérarchique de l'étude ;
- la métrique est active, numérique et mappée au périmètre ;
- un profil activité/métrique et une règle globale existent ;
- la valeur est un nombre fini et les dates ISO sont dans la période d'étude ;
- un titre de source est fourni et l'URL est HTTP(S), sans identifiants intégrés ;
- les dimensions requises sont présentes, non vides et sans clés inattendues.

Les méthodes encore en attente de validation peuvent recevoir des observations pilotes. La réponse marque alors `methodologyPending=true` ; cela ne rend jamais l'observation éligible à une cohorte agrégée.

Le consentement à l'agrégation reste indépendant du consentement à participer. Un participant peut soumettre une observation pour une étude privée sans autoriser son utilisation dans une cohorte agrégée.

## Revue humaine

Une revue exige :
- observation actuellement `unverified` ;
- reviewer authentifié correspondant au propriétaire de l'étude ou administrateur plateforme ;
- décision `verified` ou `rejected` ;
- note de revue de 12 à 2 000 caractères.

La décision `verified` exige en plus un titre de source, une URL HTTP(S), une valeur numérique finie et une période ISO valide. Le module retourne un patch proposé ; l'appelant devra enregistrer la décision et l'horodatage dans une transaction contrôlée.

## Implémentation

- `src/lib/mio/benchmark-observations.mjs`
- `src/lib/mio/benchmark-observations.d.mts`
- `scripts/test-mio-benchmark-observations.mjs`

Le module ne contacte aucun service, ne lit aucune table et n'écrit aucune donnée. Il ne remplace pas l'authentification, l'autorisation serveur, les contraintes SQL ni la journalisation transactionnelle à mettre en place avant une future API.
