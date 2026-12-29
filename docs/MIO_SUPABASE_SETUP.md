# Raccordement Supabase — GENESIS CORE / Mio

## Périmètre et sécurité

Ce guide concerne exclusivement le nouveau projet Supabase **GENESIS CORE**. Ne pas utiliser les projets Supabase d'EduConnect, de Riad El Malaika, ni une base du Benchmark historique. Ne jamais copier leurs URL, clés, identifiants ou données.

Les migrations Mio sont isolées dans `supabase/mio/migrations/`. Ne pas lancer `supabase db push` depuis la racine de ce dépôt : le dossier `supabase/migrations/` contient l'historique SQL du Benchmark et ne fait pas partie du raccordement Mio.

## Étape 1 — Créer le projet dédié

1. Dans Supabase, créer un nouveau projet nommé **GENESIS CORE** dans l'organisation choisie.
2. Choisir une région adaptée à la résidence des données et à la latence des utilisateurs.
3. Conserver les identifiants du projet dans le gestionnaire sécurisé approprié. Ne jamais les committer dans Git.
4. Activer l'authentification par e-mail. Configurer les URL de redirection pour les domaines de preview et de production réellement utilisés.

Aucune création de projet ni aucun coût d'hébergement n'est déclenché par ce dépôt.

## Étape 2 — Appliquer les migrations, dans l'ordre

Dans le SQL Editor du nouveau projet uniquement, exécuter :

1. `supabase/mio/migrations/0001_genesis_core.sql`
2. `supabase/mio/migrations/0002_mio_provenance_and_activity.sql`

Ne pas appliquer les anciennes migrations du Benchmark. Vérifier ensuite la présence des tables `gc_projects`, `gc_dossiers`, `gc_work_items`, `gc_memories`, `gc_documents` et `gc_activity`, ainsi que du bucket privé `genesis-core-private`.

## Étape 3 — Configurer Vercel

Dans le projet Vercel correspondant à GENESIS CORE, définir uniquement les variables publiques suivantes avec les valeurs du nouveau projet :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

La clé anon/publishable est destinée au client ; les règles RLS sont obligatoires. Ne jamais mettre de clé service-role dans une variable `NEXT_PUBLIC_*` ou dans le navigateur.

Ne pas configurer `OPENAI_API_KEY` pour ce raccordement. Le fournisseur IA est indépendant et reste désactivé tant qu'aucune autorisation explicite n'est donnée.

## Étape 4 — Contrôle de connexion

Après déploiement et configuration des variables, ouvrir `/api/mio/connection`.

États attendus :
- `not_configured` : variables absentes.
- `authentication_required` : Supabase répond, mais aucune session utilisateur n'est ouverte.
- `migration_required` : connexion authentifiée, mais la table de base Mio est absente.
- `schema_unavailable` : autre problème de schéma ou de droits.
- `ready` : session valide et table `gc_projects` accessible.

Cette route ne renvoie aucune URL, clé, donnée métier ni identifiant utilisateur.

## Étape 5 — Synchronisation contrôlée

Le module `src/lib/mio/repository.ts` prépare les fonctions de lecture et d'enregistrement :
- lecture soumise aux politiques RLS ;
- enregistrement lié à l'utilisateur connecté ;
- mise à jour par identifiants stables ;
- aucune suppression distante automatique.

La synchronisation doit être déclenchée explicitement depuis l'interface, après connexion et après comparaison/sauvegarde locale. Ne pas automatiser un écrasement global. Les suppressions, dossiers, documents et souvenirs détaillés nécessitent encore leurs flux UI spécifiques.

## Contrôles avant mise en service

- [ ] Le projet Supabase est bien le projet dédié GENESIS CORE.
- [ ] Les deux migrations Mio seulement ont été appliquées dans l'ordre.
- [ ] RLS est activé sur toutes les tables `gc_*`.
- [ ] Un utilisateur test ne voit que ses propres projets.
- [ ] Les fichiers du bucket sont privés et isolés par dossier utilisateur.
- [ ] Les variables Vercel correspondent au projet dédié.
- [ ] `/api/mio/connection` retourne `ready` après authentification.
- [ ] Une sauvegarde JSON locale a été exportée avant le premier transfert.
- [ ] Un test de synchronisation a été effectué avec des données de test avant les données réelles.

## Limites actuelles

Le dépôt contient les migrations et l'adaptateur de données, mais aucun projet Supabase dédié n'a été confirmé ni raccordé. La page Mio utilise encore localStorage et n'appelle pas encore l'adaptateur. L'authentification UI, le bouton de synchronisation, la résolution des conflits, la migration des documents et l'import complet des sauvegardes restent à implémenter.
