# Raccordement Supabase — GENESIS CORE / Mio

## Décision de référence

Mio doit utiliser le projet Supabase existant que l'utilisateur a identifié comme « Riad El Malaika » ; ce nom d'affichage n'a pas encore été renommé. **Ne pas créer un second projet Supabase et ne pas repartir sur un projet vierge.** Cette consigne remplace les anciennes instructions de création d'un nouveau projet.

La base doit être traitée comme la base de Mio selon la décision actuelle de l'utilisateur. Préserver les tables, fichiers, données, fonctions et historiques déjà présents. Ne supprimer, vider, renommer ou migrer aucune ressource existante sans audit et validation.

## État observé par l'accès Supabase connecté le 29-12-2026

- Organisation accessible : `1SAZ` (plan Free).
- Un seul projet est retourné par l'accès MCP actuel : référence `thrgplygafnwuntqyqoq`, région `eu-central-1`, état `ACTIVE_HEALTHY`.
- Le nom renvoyé par l'API est `mgharfaouisaad@gmail.com's Project`, et non « Riad El Malaika ». Il faut donc faire correspondre cette référence au projet que l'utilisateur voit dans son tableau de bord avant toute migration.
- La base contient déjà des tables `enteros_*` (dont `enteros_projects`, `enteros_memory`, `enteros_missions`, `enteros_sources`, `enteros_activity_logs`) avec RLS activé.
- Un bucket privé `mio-private-documents` existe déjà.
- Six lignes existent dans `enteros_activity_logs`. Ne pas les supprimer.
- Les tables `gc_*` attendues par l'adaptateur actuel (`gc_projects`, `gc_work_items`, etc.) ne sont pas présentes dans le schéma public observé.
- Le bucket `genesis-core-private` prévu dans les migrations du dépôt n'existe pas ; le bucket existant est `mio-private-documents`.

## Incompatibilité à résoudre avant connexion applicative

Le dépôt contient une première architecture Mio sous `supabase/mio/migrations/0001_genesis_core.sql` et `0002_mio_provenance_and_activity.sql`, qui créent des tables `gc_*` et un bucket `genesis-core-private`. L'adaptateur `src/lib/mio/repository.ts` et la route `/api/mio/connection` interrogent ces tables.

La base existante utilise actuellement une architecture `enteros_*` et un bucket `mio-private-documents`. **Ne pas appliquer les migrations `gc_*` telles quelles** : cela créerait un second modèle parallèle sans résoudre la continuité avec les données Mio déjà présentes.

Étape de conception requise : établir une correspondance explicite entre les fonctions Mio et les tables existantes, puis choisir soit une extension non destructive du modèle existant, soit un schéma Mio séparé dans ce même projet. Préserver intégralement les tables Benchmark historiques et les données EnterOS déjà présentes.

## Configuration applicative déjà préparée

Le dépôt attend actuellement :
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

La clé publique/anon peut être utilisée côté navigateur avec RLS. Aucune clé `service_role` ne doit être exposée au client ou placée dans une variable `NEXT_PUBLIC_*`.

Le client navigateur et le client serveur Supabase existent déjà dans `src/lib/supabase/`. La route `/api/mio/connection` vérifie l'authentification puis l'accès à `gc_projects` ; elle devra être adaptée à l'architecture retenue avant de pouvoir indiquer `ready`.

Ne pas configurer `OPENAI_API_KEY` pour le raccordement mémoire. Le fournisseur IA est indépendant et reste désactivé sans autorisation explicite.

## Ordre de raccordement

1. Confirmer que la référence Supabase utilisée correspond bien au projet que l'utilisateur appelle « Riad El Malaika » et qui est destiné à Mio.
2. Cartographier toutes les tables, politiques RLS, fonctions et objets Storage existants ; sauvegarder les définitions avant toute modification.
3. Définir et documenter le modèle cible sans supprimer ni renommer les tables existantes.
4. Préparer une migration additive et réversible, puis la relire.
5. Vérifier RLS sur chaque table et l'isolation par utilisateur.
6. Configurer les variables Vercel avec l'URL et la clé publique du projet cible.
7. Ajouter l'authentification UI, puis adapter le dépôt de données et la route de diagnostic.
8. Exporter une sauvegarde JSON locale avant le premier transfert ; tester avec des données de test.
9. N'activer la synchronisation qu'après un choix explicite de l'utilisateur. Les upserts ne doivent jamais provoquer de suppression distante automatique.

## Limites actuelles

La page Mio utilise encore `localStorage`. Le dépôt de données Supabase existe, mais il vise `gc_*` et n'est pas encore branché à l'interface. L'authentification UI, le flux de synchronisation, la résolution des conflits, la migration des documents et le transfert contrôlé des sauvegardes restent à implémenter.

Aucun schéma de base n'a été modifié pendant cet audit.
