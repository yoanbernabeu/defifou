# Plan d'implémentation — Défi Fou

> Référence : [PRD.md](./PRD.md) — 12/12/2026

## Vue d'ensemble

| Phase                             | Objectif                                    | Livrable                           |
| --------------------------------- | ------------------------------------------- | ---------------------------------- |
| **0. Spike technique**            | Valider les briques à risque sur Cloudflare | Go/no-go sur la stack              |
| **1. Fondations**                 | Repo, outillage, schéma de base, CI         | Projet vide déployé en continu     |
| **2. Moteur de cercles**          | Logique métier pure, en TDD                 | Module `core/` testé à 100 %       |
| **3. Comptes et foyer**           | Parents, foyer, enfants, réglages           | Un parent gère son foyer           |
| **4. Appairage enfant**           | QR code et session d'appareil               | La tablette de l'enfant est reliée |
| **5. Défis**                      | CRUD, récurrences, bibliothèque             | Le parent configure les défis      |
| **6. Parcours enfant**            | Défis du jour, déclaration, minuteur        | L'enfant déclare ses défis         |
| **7. Validation et push**         | File de validation, notifications           | Boucle complète enfant → parent    |
| **8. Progression et récompenses** | Cercles, rangs, paliers, célébrations       | L'enfant voit ses progrès          |
| **9. Finitions et release**       | A11y, RGPD, Docker, documentation           | v1.0 open source                   |

La **phase 2** (moteur pur) peut avancer **en parallèle** des phases 1 et 3.

---

## Phase 0 — Spike technique ✅ VALIDÉE (12/12/2026)

Le spike a été mené dans un Worker jetable, retiré depuis.

- [x] TanStack Start 1.170 (Vite 8, React 19) déployé nativement sur Workers.
- [x] D1 et Drizzle : migrations générées par `drizzle-kit`, appliquées par `wrangler d1 migrations apply` en local et en distant.
- [x] Better Auth 1.7 : inscription et connexion par email, session lue côté serveur (plugin `tanstackStartCookies`).
- [x] PWA installée sur **iOS** : manifest et service worker écrits à la main.
- [x] Web Push avec **PushForge** depuis le Worker : notification reçue sur iOS.
- [x] Paraglide JS 3 : message traduit, compilé dans `src/paraglide`.
- [x] Taille du Worker : **619 Ko compressés** avec auth, ORM et Zod (environ 20 % de la limite de 3 Mo).

**Enseignements :**

- Server functions : utiliser `createServerFn().validator(schema)`. L'API s'appelle `.validator`, pas `.inputValidator`.
- Bindings : `import { env } from 'cloudflare:workers'`, avec l'instance Better Auth créée paresseusement.
- vite-plugin-pwa est retiré, inutile pour une app en ligne.
- Secrets Worker : `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `VAPID_PRIVATE_JWK`. La clé publique VAPID va dans `vars`.

## Phase 1 — Fondations ✅

- [x] Initialiser le dépôt git, la licence AGPL-3.0, un README minimal et un `CLAUDE.md` (conventions).
- [x] Mettre en place l'outillage : pnpm, TypeScript strict, Biome, Vitest.
- [x] Ajouter la CI GitHub Actions : lint, typecheck, tests, build, avec un déploiement automatique sur `main` (Wrangler).
- [x] Créer les environnements `local` (D1 local, `.dev.vars`) et `prod` (Worker `defifou`, D1 `defifou`), avec les secrets VAPID, Better Auth et `SIGNUP_ALLOWED_EMAILS`.
- [x] Fermer l'inscription par défaut : liste autorisée (secret `SIGNUP_ALLOWED_EMAILS`) ou invitation de co-parent en cours.
- [x] Installer Tailwind v4 et shadcn/ui, et poser les tokens de design (couleurs vives mais sobres, grandes zones tactiles).
- [x] Mettre en place le layout PWA : reprendre le manifest et `sw.js` du spike, les icônes, et un écran hors ligne qui indique « Connexion requise ».
- [x] Ajouter la configuration i18n Paraglide, en français.

### Structure du projet

```
src/
  core/            # logique métier pure (aucun import framework / DB)
    circles/       # moteur de cercles
    schedule/      # récurrences → défis du jour
    settings.ts    # valeurs par défaut du calibrage
  db/
    schema.ts      # schéma Drizzle
    migrations/
  server/          # server functions (auth, foyer, défis, validations, push)
    guards.ts      # contrôles d'accès (parent du foyer / appareil de l'enfant)
  routes/
    parent/        # espace parent
    enfant/        # espace enfant (appareil appairé)
  components/
  lib/push/        # PushForge + abonnements
  library/         # bibliothèque de défis (JSON versionné)
```

### Modèle de données (Drizzle / D1)

| Table                                        | Champs clés                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`, `session`, `account`, `verification` | Gérées par Better Auth (parents uniquement)                                                                                                                                                                                                                                    |
| `household`                                  | `id`, `name`, `timezone`, `settings` (JSON : gains, bonus, grâce, décroissance, minutes d'écran, plafond)                                                                                                                                                                      |
| `household_member`                           | `household_id`, `user_id`, `role` (`parent`)                                                                                                                                                                                                                                   |
| `invitation`                                 | `household_id`, `email`, `token_hash`, `expires_at`, `accepted_at`                                                                                                                                                                                                             |
| `child`                                      | `id`, `household_id`, `name`, `avatar`, `last_celebrated_at`, `archived_at`                                                                                                                                                                                                    |
| `pairing_code`                               | `code_hash`, `child_id`, `expires_at` (10 min), `used_at`                                                                                                                                                                                                                      |
| `child_device`                               | `id`, `child_id`, `token_hash`, `label`, `last_seen_at`, `revoked_at`                                                                                                                                                                                                          |
| `challenge`                                  | `id`, `child_id`, `title`, `emoji`, `difficulty` (1/2/3), `recurrence` (`daily`, `weekdays`, `weekly`, `once`), `days_mask`, `times_per_week`, `date`, `timer_min`, `library_key`, `active`                                                                                    |
| `completion`                                 | `id`, `child_id`, `challenge_id` (null si improvisé), `improvised_title`, `improvised_emoji`, `day` (YYYY-MM-DD, jour local), `declared_at`, `status` (`pending`, `validated`, `refused`), `difficulty` (figée à la validation), `validated_by`, `validated_at`, `parent_note` |
| `milestone_reward`                           | `id`, `child_id`, `circle`, `label`, `delivered_at`                                                                                                                                                                                                                            |
| `push_subscription`                          | `id`, `user_id`, `endpoint`, `p256dh`, `auth`, `created_at`                                                                                                                                                                                                                    |

Le **niveau n'est pas stocké** : il est dérivé des `completion` validées (cf. phase 2).

---

## Phase 2 — Moteur de cercles (TDD, `src/core/`) ✅

> Fait : `days.ts`, `ranks.ts`, `circles.ts` (points internes, 1 cercle = 10 points), `screen-time.ts`, `schedule.ts`. Simulation sur un an : un enfant assidu (4 défis moyens par jour, 6 jours sur 7) atteint le cercle 1000 au jour 346 ; un rythme modeste (2 défis faciles par jour, 5 jours sur 7) termine l'année au cercle 313.

Le code est **pur et déterministe**, sans I/O. Toutes les règles du PRD (§4) vivent ici.

### `computeProgress(input) → Progress`

**Entrée :** `settings`, `completions` validées (`day`, `difficulty`), `milestoneCircles[]`, `today` (jour local du foyer).

**Algorithme :** on parcourt chaque jour, du premier défi validé jusqu'à `today` :

1. **Jour avec au moins un défi validé :**
   - `level += Σ gains` (1/2/3 par défi) ;
   - `streak++` ; ajouter le bonus si `streak` vaut 3, 7, 30, puis chaque multiple de 30 ;
   - `idle = 0`.
2. **Jour sans défi validé** (hors `today`, qui n'est pas terminé) :
   - `streak = 0`, `idle++` ;
   - si `idle > grace` (2), alors `level -= decay` (1).
3. Après chaque jour :
   - `maxReached = max(maxReached, level)` ;
   - `floor` = plus grand palier ≤ `maxReached` (0 sinon) ;
   - `level = clamp(level, floor, 1000)`.

**Sortie :** `level`, `rank` (nom et intervalle), `progressToNextRank`, `streak`, `maxReached`, `unlockedMilestones[]`, `timeline[]` (pour la courbe), `events[]` depuis une date donnée (gains, bonus, rangs, paliers, pour les célébrations).

### `screenTimeToday(validatedToday, settings) → minutes`

- Somme des minutes par difficulté, plafonnée par le maximum journalier.

### `challengesForDay(challenges, completions, day) → DayItem[]`

- **Quotidien et jours choisis :** le défi est dû selon `days_mask`.
- **Hebdomadaire :** visible tant que `validés + en attente < times_per_week` sur la semaine lun–dim, avec un compteur `x/X`.
- **Ponctuel :** le défi est dû le jour de `date`.
- Chaque élément porte son statut du jour (`à faire`, `en attente`, `validé`, `refusé`).

### `canDeclare(day, today) → boolean`

- Vrai pour `today` ou `today - 1` (rattrapage J-1).

### Tests obligatoires

- Période de grâce : 2 jours sans perte, puis −1 cercle le 3e jour.
- Plafond à 1000 ; plancher à 0.
- Le plancher de palier empêche de redescendre sous un palier atteint.
- Bonus de série à 3, 7, 30 et 60 jours ; une série cassée n'entraîne aucune pénalité.
- Une validation tardive est rattachée au jour de la déclaration (recalcul rétroactif).
- Rattrapage J-1 autorisé, J-2 refusé.
- Changements de fuseau et d'heure d'été (jours locaux).
- Changement de rang à 100, 200… et 1000 (« Légende Fou »).
- Simulation sur un an avec 3 à 5 défis par jour : on arrive à environ 1000.

---

## Phase 3 — Comptes et foyer ✅ (sauf tests automatisés d'isolation)

- [x] Inscription et connexion parent (Better Auth, email et mot de passe ; lien magique en option, non fait).
- [x] Onboarding : création du foyer (nom, fuseau détecté automatiquement).
- [x] Invitation du co-parent : lien à usage unique (jeton aléatoire, hash SHA-256 stocké), valable 7 jours.
- [x] CRUD des enfants : prénom, avatar parmi un set d'emojis ou d'illustrations, archivage.
- [x] Réglages du foyer : calibrage, avec bouton « valeurs par défaut ».
- [ ] `guards.ts` : chaque server function vérifie l'appartenance au foyer. Des tests d'autorisation garantissent qu'un foyer ne voit jamais un autre foyer. *(Guards faits et isolation vérifiée de bout en bout ; tests automatisés sur base D1 encore à écrire.)*

---

## Phase 4 — Appairage de l'appareil enfant

- [x] Côté parent : « Relier un appareil » génère un QR code (code à usage unique, 10 min, stocké sous forme de hash).
- [x] Côté enfant : `/appairer` scanne le QR code ou permet de saisir le code à 6 caractères.
- [x] Session d'appareil : jeton long (cookie `httpOnly`, `Secure`, `SameSite=Lax`) stocké sous forme de hash dans `child_device`.
  - Cette session est **séparée de Better Auth**, car l'enfant n'a pas de compte.
- [x] Côté parent : liste des appareils de l'enfant et bouton « révoquer », qui invalide le jeton immédiatement.
- [x] Guard « appareil » : un appareil ne lit et n'écrit que les données de **son** enfant.

---

## Phase 5 — Défis

- [x] Bibliothèque `library/challenges.fr.json` (43 défis, 8 thèmes) : thème, emoji, difficulté et minuteur suggérés.
- [x] Ajout en un tap depuis la bibliothèque, avec personnalisation (titre, difficulté, récurrence, minuteur).
- [x] Création libre par le parent.
- [x] Formulaire de récurrence (TanStack Form et Zod) avec ses quatre types.
- [x] Avertissement souple au-delà de 5 défis actifs.
- [x] Activation, désactivation et suppression ; l'historique des `completion` est conservé.

---

## Phase 6 — Parcours enfant

- [x] Écran « **Mes défis du jour** » : grosses cartes, emoji, statut, compteur hebdomadaire.
- [x] Bouton « **Je l'ai fait !** » : crée une `completion` en attente, avec une micro-animation d'encouragement.
- [x] Onglet « **Hier** » pour le rattrapage J-1.
- [x] **Défi improvisé** : titre court et emoji.
- [x] **Minuteur visuel** : disque qui se vide, plein écran, son de fin facultatif, maintien de l'écran allumé (Wake Lock API).
- [x] En-tête permanent : cercle actuel, rang, progression vers le rang suivant, série, **temps d'écran gagné aujourd'hui**.
- [x] Rafraîchissement via TanStack Query (au retour au premier plan et toutes les 60 s), sans temps réel en v1.

---

## Phase 7 — Validation parent et notifications

- [x] Abonnement push côté parent, demandé après l'installation de la PWA (iOS l'exige) ; le service worker gère `push` et `notificationclick`.
- [x] Déclaration par l'enfant : envoi d'un push à **tous les parents du foyer** via PushForge. Les abonnements expirés (404 ou 410) sont supprimés.
- [x] **File de validation** : liste des défis en attente, toutes catégories d'enfants confondues.
  - Boutons « Valider » et « Refuser » en un tap, mot facultatif.
  - Pour un défi improvisé : choix de la difficulté en validant.
- [x] Actions directement depuis la notification (à confirmer sur un vrai iPhone en production) :
  - **Android** : boutons d'action non faits (facultatifs) ; un tap ouvre l'écran de validation.
  - **iOS** : la notification web ne prend pas en charge les boutons d'action. Un tap ouvre directement l'écran de validation de ce défi, puis un tap valide.
- [x] Refus sans pénalité : le défi redevient « à faire ».
- [x] Idempotence : deux parents qui valident en même temps ne produisent qu'une seule validation.

---

## Phase 8 — Progression, récompenses et célébrations

- [x] Récompenses de palier : CRUD par le parent (cercle et libellé), statut débloqué ou remis, bouton « Marquer comme remise ».
- [x] Célébrations côté enfant à l'ouverture de l'app :
  - événements depuis `last_celebrated_at`, joués en séquence (+N cercles, bonus de série, nouveau rang, palier débloqué) ;
  - Motion, avec une version sobre si `prefers-reduced-motion` ;
  - rattrapage unique des rangs et paliers déjà franchis, date de la dernière célébration vue affichée au parent.
- [x] Tableau de bord parent par enfant : niveau, rang, série, temps d'écran du jour, récompenses à remettre.
- [ ] Historique : calendrier mensuel (jours réussis), courbe des cercles (`timeline`).

---

## Phase 8 bis — Demandes après les premiers essais

- [x] L'enfant consomme son temps d'écran (sessions, compte à rebours, solde du jour).
- [x] Coup de pouce : le parent ajoute des cercles à la main, et peut les annuler.
- [x] Bouton « Défis » sur la carte de chaque enfant du tableau de bord.
- [x] Carte enfant avec ses points ; la carte ouvre la page de l'enfant (chiffres, dernières activités, courbe, coup de pouce, récompenses) avec un accès direct à ses défis.
- [x] Réglages de l'enfant (prénom, avatar, appareils, archivage) derrière un engrenage ; l'ancienne page « Progression » redirige vers la page de l'enfant.

## Phase 8 ter — Temps forts (décembre 2026)

- [x] Défi éclair : lancé par un parent pour tous les enfants, réservé par le premier (« Je m'en occupe ! »), puis « C'est fini ! » ou « Je laisse tomber ».
- [x] Tableau de bord : mode en cours et défi éclair visibles sur la carte de chaque enfant.
- [x] Page d'un enfant côté parent : barre d'actions et fenêtres (saisie, coup de pouce, modes).
- [x] Mode fusée (×2) et Mode tortue (×½, avec raison), pour un ou plusieurs enfants à la fois : points des défis seulement, compte à rebours côté enfant, arrêt anticipé.
- [x] Saisie d'un défi par un parent à la place de l'enfant, validée d'office, « Saisi par … » côté enfant.
- [x] Défi improvisé : recherche dans les défis de l'enfant et la bibliothèque avant la saisie libre.
- [x] Prochaines récompenses de palier visibles par l'enfant.
- [x] Célébration en plein écran du passage de rang.

---

## Phase 9 — Finitions et release v1.0

- [ ] Accessibilité : contraste AA, focus visibles, zones tactiles ≥ 48 px, audit Lighthouse.
- [ ] RGPD :
  - export JSON du foyer ;
  - suppression complète du foyer ;
  - aucune donnée analytique tierce ;
  - page « Confidentialité ».
- [ ] Auto-hébergement : `Dockerfile` (serveur Node de TanStack Start et SQLite fichier via Drizzle), `docker-compose.yml`, guide Cloudflare Tunnel.
- [x] Documentation :
  - README (captures, installation sur Cloudflare) et guide `docs/auto-hebergement.md` ;
  - CONTRIBUTING (« issue first », PR réservées aux collaborateurs dans les réglages GitHub), code de
    conduite, politique de sécurité, modèles d'issues.
- [x] Releases : première version publique v0.1.0, version affichée en bas des réglages du foyer, guide
  d'auto-hébergement basé sur les releases.
- [ ] Tests de bout en bout (Playwright) sur trois parcours :
  - mise en place du foyer ;
  - déclaration puis validation ;
  - célébration de palier.
- [ ] Test terrain : **2 semaines d'usage réel en famille** avant d'annoncer la v1.0.

---

## Risques et parades

| Risque                                                                | Parade                                                                                               |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Notifications iOS peu fiables (PWA non installée, permission refusée) | Onboarding guidé « Ajouter à l'écran d'accueil » ; badge de la file de validation visible dans l'app |
| Worker au-delà de 3 Mo                                                | Mesure en CI (échec si plus de 2,5 Mo) ; dépendances légères                                         |
| Recalcul du niveau trop coûteux                                       | En pratique, environ 1500 lignes par enfant et par an, donc négligeable ; cache possible plus tard   |
| Intégration Better Auth et TanStack Start mouvante                    | Validée en phase 0 ; version épinglée                                                                |
| Bugs de jour local (fuseau, heure d'été)                              | Jours calculés côté serveur avec le fuseau du foyer ; tests dédiés en phase 2                        |
