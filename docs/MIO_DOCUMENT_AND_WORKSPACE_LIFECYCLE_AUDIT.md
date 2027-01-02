# Mio — audit du cycle documentaire et de synchronisation du workspace

Date : 2 janvier 2027  
Branche : `mio-logical-isolation`  
Statut : audit statique du code + inspection SQL Supabase strictement en lecture seule. Aucun test HTTP/Auth/Storage multi-utilisateur n'a été exécuté.

## 1. Suppression documentaire

Route examinée : `src/app/api/mio/documents/file/route.ts`.

Le parcours DELETE :
1. authentifie l'utilisateur avec `auth.getUser()` ;
2. charge le document avec `id` et `owner_id` ;
3. valide le chemin Storage par rapport au propriétaire et au projet ;
4. supprime l'objet du bucket privé ;
5. supprime ensuite la ligne `mio.documents` ;
6. journalise l'activité après la suppression.

Les erreurs Storage et DB sont distinguées. Si Storage échoue, la fiche est conservée. Si la suppression DB échoue après la suppression Storage, l'API retourne 503 et signale que le nettoyage de la fiche reste à terminer. Ce comportement évite de prétendre que la suppression est complète, mais laisse un état partiel à réconcilier.

### Relation document/source vérifiée

Inspection read-only de `pg_constraint` sur le projet Supabase partagé :
- `mio.documents(source_id, owner_id)` référence `mio.sources(id, owner_id)` avec `ON DELETE SET NULL (source_id)`.
- `mio.memories` et `mio.work_items` référencent également `mio.sources`, avec le même comportement de détachement du `source_id`.

Conséquence : supprimer systématiquement la ligne source lors de la suppression d'un document serait dangereux. Une source peut être réutilisée par une mémoire ou un élément de travail. Le parcours actuel supprime la ligne document et laisse la source ; cela peut produire une source documentaire orpheline si aucun autre objet ne la référence, mais cette situation ne peut pas être corrigée sûrement sans vérifier les références et définir une transaction/règle de rétention explicite.

### Abort/finalize

L'action `abort` vérifie qu'aucune ligne document ne référence déjà le chemin avant de retirer l'objet Storage. `finalize` est idempotent pour un document déjà enregistré avec les mêmes métadonnées. Toutefois, ces vérifications et opérations sont des appels distincts : une course entre abort et finalize n'est pas éliminée par une transaction ou un verrou partagé. Ne pas présenter ce parcours comme atomique.

## 2. Synchronisation du workspace

Route examinée : `src/app/api/mio/workspace/route.ts`.

- La session est vérifiée côté serveur ; le propriétaire provient de `user.id`.
- Les lots sont bornés (200 projets, 1 000 éléments, corps JSON limité).
- Les références projet sont vérifiées contre les projets du propriétaire.
- Les mises à jour utilisent une comparaison de `updated_at` puis un update conditionnel (compare-and-set) ; un conflit retourne 409.
- Les versions persistées sont relues après écriture et renvoyées au client.
- Les insertions/mises à jour sont exécutées en séquence, par projet puis par élément, sans transaction englobant le lot entier.

Conséquence : un conflit ou une erreur au milieu du lot peut survenir après la sauvegarde d'une partie des lignes. Le serveur peut donc laisser un lot partiellement appliqué. Le compare-and-set protège chaque ligne contre l'écrasement concurrent, mais ne rend pas la synchronisation globale atomique.

## 3. Décisions sûres

- Ne pas supprimer automatiquement une source après suppression de document sans vérifier ses références dans `documents`, `memories` et `work_items`.
- Ne pas déplacer la suppression Storage après la suppression DB sans concevoir une stratégie de reprise : chaque ordre présente un risque de divergence en cas d'échec.
- Pour garantir abort/finalize et les opérations document+source+activité, concevoir une opération transactionnelle idempotente avec état de cycle et réconciliation Storage ; ne pas ajouter une RPC privilégiée sans audit séparé.
- Pour la synchronisation, choisir explicitement entre transaction SQL atomique pour le lot, ou contrat partiel documenté avec résultat par ligne et reprise idempotente. Le contrat actuel ne doit pas laisser croire à une atomicité de lot.
- Ajouter des tests de non-régression des transitions et conflits ; les tests unitaires existants ne remplacent pas les tests HTTP/Auth/Storage réels.

## 4. Limites de preuve

Cet audit est fondé sur les fichiers versionnés et la définition des contraintes PostgreSQL lue en lecture seule. Aucun DML, DDL, changement de privilège, opération Storage, appel métier Benchmark, migration, déploiement ou fusion n'a été effectué. Le schéma Mio était vide lors du dernier inventaire antérieur ; aucune donnée réelle n'a été inspectée ici.

## 5. Prochaine étape

Auditer les parcours d'écriture Benchmark déjà introduits dans la branche : vérifier les adaptateurs de lecture, les gates de méthode/privacy et les limites exactes entre contrat de persistance et vraie API transactionnelle. Ensuite, traiter les opérations documentaires/workspace par un contrat transactionnel ou une reprise explicite, sans modification distante.
