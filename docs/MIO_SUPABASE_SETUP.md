# Direction produit validée — application interne privée

Depuis le 1er janvier 2027, Mio est exclusivement un espace de travail interne privé, utilisé par son propriétaire. Il ne s'agit pas d'un SaaS multi-utilisateurs et aucune diffusion publique n'est prévue.

Décision produit stable :
- pas d'inscription publique ;
- pas de création de compte utilisateur Mio ;
- pas de connexion par mot de passe, confirmation e-mail ou récupération de mot de passe dans l'expérience cible ;
- accès direct à l'espace de travail via la protection privée du déploiement Vercel (SSO / protection de déploiement) ;
- les API, données et documents restent privés et protégés côté serveur ;
- aucune suppression de données, mémoire ou conversation pendant cette transition.

**État technique de transition :** le code actuel du workspace, du dépôt et des routes API dépend encore de Supabase Auth (auth.uid() / owner_id) pour accéder au cloud. La page d'inscription et la page de récupération de mot de passe redirigent maintenant vers /mio, mais la suppression complète de l'authentification Supabase n'est pas terminée. Ne pas retirer le formulaire de connexion ni changer les politiques RLS tant que le remplacement serveur n'est pas implémenté et testé.

Architecture cible : toutes les opérations cloud passent par des routes serveur privées, utilisant une identité technique unique et des droits strictement limités au schéma mio. Aucune clé privilégiée ne doit apparaître dans le bundle navigateur. La protection Vercel doit couvrir également les routes API. Les accès directs navigateur à Supabase seront supprimés après migration et tests. Ne jamais réutiliser les privilèges ou secrets Benchmark / EnterOS.

# Configuration Supabase — GENESIS CORE / Mio

## Architecture validée — 1 janvier 2027

**Option B — isolation logique sur le projet Supabase existant.** L'utilisateur a autorisé Mio à utiliser le projet existant `thrgplygafnwuntqyqoq`, sans créer de nouveau projet payant.

Le projet Supabase reste partagé avec d'autres produits. L'isolation de Mio repose sur un schéma PostgreSQL dédié (`mio`), un client Supabase configuré explicitement sur ce schéma, des variables d'environnement Mio séparées, des privilèges minimaux et des politiques RLS par propriétaire. Cette architecture n'est pas une isolation physique : les administrateurs du projet Supabase et les rôles privilégiés du projet restent communs.

## Contrôles vérifiés en lecture seule

- Projet Supabase actif et sain, PostgreSQL 17.11, forfait Free.
- Schéma `mio` présent et exposé dans `pgrst.db_schemas` avec `public` et `graphql_public`.
- `anon` n'a pas le privilège `USAGE` sur le schéma `mio`.
- `authenticated` et `service_role` ont `USAGE` sur `mio`.
- Les 10 tables Mio ont RLS activé et des politiques limitées au rôle `authenticated`, avec contrôle de `owner_id = auth.uid()`.
- `authenticated` possède les droits CRUD sur les tables Mio nécessaires à l'application.
- `service_role` possède des droits CRUD et contourne RLS par conception Supabase : sa clé ne doit jamais être utilisée dans le navigateur ni dans le client Mio.
- Les 10 tables Mio sont actuellement vides. Aucun contenu utilisateur n'a été supprimé ou déplacé pendant l'audit.

Les contrôles ci-dessus ne démontrent pas encore les parcours Auth/API complets ni les refus entre deux vrais comptes. Les tests RLS négatifs et les tests HTTP restent à exécuter.

## Configuration de l'application

Les variables suivantes sont les seules consommées par les modules Mio :
- `NEXT_PUBLIC_MIO_SUPABASE_URL`
- `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`
- `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`

Le module `src/lib/supabase/mio-config.ts` n'autorise que le project ref audité. Il vérifie la présence des variables, l'URL HTTPS, la concordance exacte entre l'hôte et le project ref, et rejette tout projet non inscrit dans l'allowlist explicite.

Les clients navigateur et serveur Mio fixent également `db.schema = "mio"`. Les anciennes variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` restent réservées aux écrans historiques Benchmark et ne peuvent pas configurer Mio.

## Limite importante du schéma partagé

Le projet expose également les schémas `public` et `graphql_public`, car Benchmark et EnterOS les utilisent. Les contrôles Supabase ont détecté des fonctions `SECURITY DEFINER` Benchmark appelables par `anon` ou `authenticated`, ainsi que deux fonctions EnterOS appelables par `authenticated`. Ces fonctions n'ont pas été modifiées : elles appartiennent aux applications existantes et leurs contrats doivent être préservés.

Le client Mio est configuré par défaut sur le schéma `mio`, et le code Mio ne doit jamais appeler les RPC des schémas Benchmark ou EnterOS. Toutefois, un schéma partagé n'est pas une barrière absolue contre un utilisateur qui appellerait volontairement les RPC exposées de `public` avec les mêmes identifiants de projet. Avant d'ouvrir l'inscription Mio à des utilisateurs non administrateurs, les fonctions publiques Benchmark/EnterOS et leurs contrôles de jeton doivent être audités. L'option B assure une séparation logique des données et du code Mio, mais ne remplace pas une isolation physique entre populations d'utilisateurs.

Les alertes de sécurité portant sur ces fonctions publiques, ainsi que les paramètres Auth du projet, restent à traiter dans un audit dédié Benchmark/EnterOS. Ne pas révoquer leurs privilèges sans vérifier les parcours existants.

## Frontières fonctionnelles

- Mio ne lit et n'écrit que dans le schéma `mio`.
- Benchmark conserve ses tables, fonctions, migrations et données existantes.
- EnterOS conserve ses tables, fonctions, files et données existantes.
- Aucune migration historique `public.gc_*` n'est applicable à l'architecture actuelle.
- Les capacités de Benchmark et EnterOS seront reprises par des adaptateurs explicites dans le code Mio, pas par un accès direct aux tables ou secrets de ces projets.

## IA et coûts

La route d'assistance reste désactivée par défaut. Elle n'accepte que `MIO_AI_PROVIDER_ENABLED=true` et `MIO_OPENAI_API_KEY` dédiés à Mio. La variable générique `OPENAI_API_KEY` est ignorée et ne sert jamais de repli. Aucun appel IA payant n'est activé par ce changement.

## Stockage documentaire

Le bucket `mio-private-documents` est privé et vide lors de l'audit. Ses politiques doivent être revérifiées avant l'activation de l'upload réel. Les objets et politiques Storage sont distincts des tables PostgreSQL et ne sont pas couverts uniquement par RLS du schéma `mio`.

## Tests et limites restantes

À valider avant de déclarer Mio opérationnel :
1. Authentification réelle et persistance de session dans l'application.
2. Tests RLS négatifs entre deux identités authentifiées distinctes.
3. Lecture/écriture REST du schéma `mio` avec le client configuré sur `mio`.
4. Upload, lecture signée et suppression de fichiers privés avec deux comptes.
5. Vérification des fonctions et triggers Mio, y compris leurs privilèges d'exécution.
6. Tests de concurrence et de synchronisation multi-appareils.

Les migrations historiques locales `supabase/mio/migrations/0001_genesis_core.sql` et `0002_mio_provenance_and_activity.sql` créent une ancienne architecture `public.gc_*` : elles sont incompatibles et ne doivent pas être appliquées.

## État de publication

La branche `mio-logical-isolation` porte les adaptations de code. Ne pas publier en production automatiquement. Le déploiement Vercel doit attendre la vérification des variables Mio dans l'environnement existant, les tests complets et une autorisation de publication.


## Addendum de vérification — 2 janvier 2027
- L'architecture reste l'Option B : projet Supabase partagé, schéma Mio logique dédié. Les variables NEXT_PUBLIC_MIO_SUPABASE_* pointent vers le projet audité et ne doivent pas être confondues avec les variables historiques Benchmark/EnterOS.
- Le bucket mio-private-documents a été relu dans le catalogue : public=false, limite 10 485 760 octets et liste MIME limitée aux formats attendus.
- Les quatre politiques Storage (mio_storage_owner_select, insert, update, delete) ont été relues ; elles limitent l'accès à authenticated et au préfixe auth.uid(). SELECT/UPDATE/DELETE contrôlent également le propriétaire Storage.
- Deux avertissements Supabase de performance ciblent les politiques mio_conversations_owner_all et mio_conversation_messages_owner_all, dont le prédicat appelle directement auth.uid(). La migration candidate 0005_mio_rls_initplan_optimization.sql remplace seulement ces appels par (select auth.uid()), conformément au guide Supabase sur l'advisor 0003_auth_rls_initplan.
- Cette migration candidate est versionnée dans la branche mais n'a pas été appliquée au projet distant. La liste des migrations distantes reste arrêtée à mio_request_idempotency.
- Le code d'extraction documentaire vérifie maintenant le chemin complet propriétaire/projet/objet, la taille réelle et le MIME Storage lorsqu'il est fourni. Il indique explicitement si l'événement d'audit ou l'état d'échec n'a pas pu être persisté.
- Les CI des commits applicatifs 0b1b9d1, 2330a61, 5b25efb, 8c17f22, daf0bed sont réussies sur les workflows contrôlés. La compilation est passée pour les deux workflows du commit 8c17f22.
- Ces contrôles ne remplacent toujours pas les tests HTTP authentifiés à deux comptes ni le cycle Storage réel.
