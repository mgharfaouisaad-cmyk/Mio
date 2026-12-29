# GENESIS CORE — Mio

GENESIS CORE devient l'espace de travail central de Mio : continuité des projets, dossiers, tâches, notes et décisions, avec cloisonnement explicite par projet.

## État actuel

- Interface Next.js 15 / React 19 / TypeScript.
- Espace Mio accessible sur `/mio` et racine redirigée vers cet espace.
- Création et suppression d'espaces projets.
- Ajout de notes, tâches et décisions dans le projet actif.
- Recherche limitée au projet actif.
- Persistance de prototype dans le stockage local du navigateur.

## Limites connues — à ne pas confondre avec des fonctions livrées

- Aucun modèle IA n'est encore connecté : Mio ne prétend pas raisonner ou agir automatiquement.
- Aucun accès automatique aux conversations ChatGPT, aux comptes externes ou aux fichiers privés.
- Le stockage est local au navigateur, non synchronisé et non adapté à plusieurs utilisateurs.
- Le schéma de données et l'authentification du futur backend dédié doivent être installés dans un nouveau projet Supabase GENESIS CORE. Les identifiants et tables du Benchmark ne doivent pas être réutilisés.

## Développement

1. Installer Node.js 20+.
2. Exécuter `npm install`.
3. Exécuter `npm run dev`.
4. Ouvrir `/mio`.

## Architecture cible

- Authentification dédiée GENESIS CORE.
- Base séparée avec isolation stricte par utilisateur et par projet (RLS).
- Bibliothèque documentaire avec extraction de texte et références de source.
- Mémoire explicite avec provenance, date, niveau de confiance et statut de vérification.
- Assistant Mio connecté à un fournisseur IA configuré explicitement, avec citations des enregistrements internes.
- Journal d'activité et tests d'isolation inter-projets.

## Séparation des projets

Le code et les données de GENESIS CORE doivent rester indépendants d'EduConnect, Riad El Malaika, WA Business AI, Léo, PlanningPZAS et des autres produits. L'ancien Benchmark est conservé sur la branche `archive/benchmark-2026-12-29`.
