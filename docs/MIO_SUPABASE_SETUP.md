# Configuration Supabase — GENESIS CORE / Mio

## État de sécurité vérifié — 31 décembre 2026

**Raccordement bloqué.** Le projet Supabase précédemment référencé par Mio (`thrgplygafnwuntqyqoq`) n'est pas isolé physiquement : l'inventaire du projet contient le schéma applicatif `mio`, mais également des objets `public` Benchmark et EnterOS. L'historique des migrations du même projet comprend des migrations Benchmark, EnterOS et Mio.

Les politiques RLS du schéma `mio` ne remplacent pas l'isolation physique exigée. Ce projet partagé ne doit plus être utilisé par Mio. Aucun changement distant n'a été effectué après ce constat.

## Configuration requise pour un futur projet exclusivement Mio

Les variables suivantes sont les seules consommées par les modules Mio :
- `NEXT_PUBLIC_MIO_SUPABASE_URL`
- `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`
- `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`

Le module `src/lib/supabase/mio-config.ts` vérifie :
- présence des trois variables ;
- URL HTTPS Supabase ;
- concordance exacte entre l'hôte et le project ref ;
- rejet explicite du projet partagé connu ;
- présence du project ref dans une allowlist de projets Mio dont l'isolation physique a été vérifiée.

**L'allowlist est actuellement vide.** Aucun project ref ne peut donc ouvrir une connexion Mio, même si des variables sont renseignées. Une future entrée ne doit être ajoutée qu'après vérification administrative du projet, de son inventaire de schémas, de ses tables, fonctions, migrations et stockage.

Les anciennes variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` ne sont pas des solutions de repli pour Mio. Elles restent réservées aux anciennes pages Benchmark.

## Provisionnement

Aucun nouveau projet n'a été créé. Aucun coût n'a été autorisé. Avant de provisionner une ressource, vérifier le coût réel et ne continuer que si le coût est nul ou après autorisation explicite de l'utilisateur. Le projet doit être réservé exclusivement à GENESIS CORE / Mio, sans tables, fonctions, clés ni données d'autres applications.

## Migrations et reproductibilité

L'historique distant de l'ancien projet contient les migrations de fondation Mio, de droits propriétaire, d'exposition PostgREST, de stockage privé, de conversations durables et d'idempotence. Les sources de toutes les migrations de fondation ne sont pas présentes dans le dépôt actuel.

Les fichiers locaux `supabase/mio/migrations/0001_genesis_core.sql` et `0002_mio_provenance_and_activity.sql` créent une ancienne architecture `public.gc_*` et un bucket différent : ils sont incompatibles avec le schéma `mio` actuel et ne doivent pas être appliqués.

Avant toute installation sur un nouveau projet :
1. récupérer/reconstituer les sources exactes des migrations Mio réellement validées ;
2. les comparer au modèle et au code applicatif ;
3. faire une revue des privilèges, RLS, clés étrangères et politiques Storage ;
4. appliquer uniquement sur le projet exclusivement Mio ;
5. vérifier les tables, contraintes, index, fonctions, politiques et bucket ;
6. tester avec deux comptes dédiés et des données non sensibles de test.

## IA

La route d'assistance est désactivée par défaut. Elle n'accepte que `MIO_AI_PROVIDER_ENABLED=true` et `MIO_OPENAI_API_KEY` dédiés à Mio. La variable générique `OPENAI_API_KEY` est ignorée et ne peut pas servir de repli. Ne pas transmettre une clé dans le chat ou GitHub. L'activation explicite peut entraîner des coûts et ne doit intervenir qu'après autorisation.

## État fonctionnel

Le code comprend l'espace de connaissances, les conversations persistantes, une route d'assistance, l'extraction documentaire et un mécanisme d'idempotence. Leur fonctionnement réel sur une infrastructure isolée n'est pas validé. Le raccordement reste volontairement fermé tant qu'un projet dédié n'a pas été créé, inspecté, puis ajouté à l'allowlist.
