# PRD — Défi Fou

> Version 0.1 — 12/12/2026 — Statut : brouillon issu de l'interview

## 1. Vision

**Défi Fou** aide les enfants et ados (8–14 ans) atteints de TDAH à installer des routines du quotidien grâce à des petits défis concrets (« Je range ma chambre en 10 min », « Je me lève et je m'habille dès que papa ou maman vient me réveiller »).

Chaque défi réussi et validé par un parent fait progresser l'enfant de **cercle en cercle**, jusqu'au **cercle 1000**, objectif atteignable en environ **un an** d'efforts réguliers.

L'app est **open source** et auto-hébergeable.

## 2. Principes de conception (spécifiques TDAH)

1. **Récompense immédiate** : la réussite est célébrée tout de suite (animation, gain visible).
2. **Pas de découragement** : on perd beaucoup plus lentement qu'on ne gagne, avec une période de grâce avant toute baisse. Une série interrompue ne fait rien perdre.
3. **Charge limitée** : 3 à 5 défis actifs conseillés par enfant.
4. **Sobriété visuelle** : interface fun et colorée mais épurée. Les effets sont réservés aux moments de réussite pour éviter la surstimulation.
5. **Concret et temporel** : un minuteur visuel est proposé pour les défis chronométrés.
6. **Pas de comparaison** entre frères et sœurs : chacun suit son propre chemin.

## 3. Utilisateurs et rôles

| Rôle                         | Description                                                                                 | Appareil               |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ---------------------- |
| **Parent** (1 à n par foyer) | Crée le foyer, gère les enfants et les défis, valide, fixe les récompenses                  | Smartphone             |
| **Enfant** (1 à n par foyer) | Voit ses défis du jour, les déclare réussis, propose des défis improvisés, suit ses cercles | Smartphone ou tablette |

- **Compte foyer** : un parent crée le foyer (e-mail ou mot de passe, ou lien magique), puis invite l'autre parent.
- **Appairage enfant** : l'appareil de l'enfant est relié à son profil en scannant un **QR code** affiché chez le parent. L'enfant n'a ni e-mail ni mot de passe.
- Un appareil peut être révoqué par un parent.

## 4. Concepts clés

### 4.1 Défi Fou

- Intitulé court, icône ou emoji, difficulté : **facile / moyen / difficile**.
- Récurrence : **quotidien**, **certains jours** (ex. lun–ven), **hebdomadaire** (X fois par semaine) ou **ponctuel** (date unique).
- Durée de minuteur facultative (ex. 10 min).
- Statuts d'une occurrence : `à faire` → `déclaré` (par l'enfant) → `validé` ou `refusé` (par le parent).
- **Rattrapage J-1** : l'enfant peut déclarer un défi oublié **la veille**, jusqu'à la fin du jour suivant (bouton « Hier »). Le défi est rattaché à la veille et reste soumis à la validation parent. Au-delà de J-1, ce n'est plus possible.
- **Affichage des défis hebdomadaires** : ils restent visibles chaque jour dans « Mes défis du jour » avec un compteur (« 1/3 cette semaine »), puis sont masqués une fois l'objectif de la semaine atteint. La semaine va du lundi au dimanche.

### 4.2 Sources des défis

- **Bibliothèque** : catalogue de défis types classés par thème (matin, soir, chambre, devoirs, hygiène, autonomie…), à ajouter en un tap.
- **Défis personnalisés** créés par le parent.
- **Défi improvisé** : l'enfant déclare une action positive hors catalogue (« J'ai aidé à mettre la table sans qu'on me le demande »). Le parent fixe sa difficulté au moment de la validation.

### 4.3 Cercles (niveaux)

- Le niveau de l'enfant est un nombre de **cercles de 0 à 1000** (plafond).
- **Points internes** : **1 cercle = 10 points**. L'enfant voit son cercle et une jauge qui se remplit vers le suivant.
- Gains par défi validé (valeurs par défaut, **réglables par foyer**) :
  - facile : **+5 points** (½ cercle)
  - moyen : **+8 points**
  - difficile : **+12 points**
- Calibrage : un enfant assidu (4 défis moyens par jour, 6 jours sur 7) atteint le cercle 1000 en **environ un an**. Un rythme plus modeste progresse nettement, sans atteindre 1000.
  - _Décision du 12/12/2026 :_ les gains initiaux de 1, 2 ou 3 cercles menaient au cercle 1000 en 4,5 mois.
- **Rangs nommés** tous les 100 cercles, pour donner des objectifs intermédiaires. Les noms sont provisoires :

| Cercles | Rang            |
| ------- | --------------- |
| 0–99    | Apprenti Fou    |
| 100–199 | Explorateur     |
| 200–299 | Aventurier      |
| 300–399 | Débrouillard    |
| 400–499 | Acrobate        |
| 500–599 | Champion        |
| 600–699 | As du Défi      |
| 700–799 | Héros           |
| 800–899 | Super-Héros     |
| 900–999 | Maître Fou      |
| 1000    | **Légende Fou** |

### 4.4 Bonus de régularité (séries)

- Une **série** compte les jours consécutifs avec au moins un défi validé.
- Bonus par défaut (réglables) : **+10 points (1 cercle) à 3 jours**, **+30 points à 7 jours**, **+100 points à 30 jours**, puis +100 tous les 30 jours.
- Une série cassée retombe à 0 **sans aucune pénalité** sur les cercles.

### 4.5 Décroissance douce

- **Période de grâce** : 2 jours consécutifs sans défi validé n'entraînent aucune perte.
- À partir du 3e jour sans défi validé : **−10 points (1 cercle) par jour** (réglable).
- **Plancher de palier** : une fois atteint, un cercle auquel le parent a associé une récompense devient un plancher. L'enfant ne redescend jamais en dessous (ex. après avoir atteint 50, il reste à 50 ou plus). Sans palier atteint, le plancher est 0.
- La décroissance s'arrête dès qu'un défi est validé.
- Calcul à la volée à partir de l'historique (pas de tâche planifiée), sur le fuseau du foyer.
- **Coup de pouce du parent** : le parent peut ajouter des cercles à la main (+1 à +100, avec un motif facultatif), et annuler un ajout. Ces points comptent pour le niveau, les rangs et les paliers, mais ni pour la série ni pour arrêter la décroissance. L'enfant voit le coup de pouce et son motif.
- Un défi est rattaché au **jour où l'enfant l'a déclaré**, pas au jour de sa validation. Un parent qui valide en retard ne pénalise donc pas l'enfant.

### 4.6 Récompenses

- **Temps d'écran du jour** : chaque défi validé rapporte X minutes selon sa difficulté (par défaut 10, 15 ou 20 min), avec un **plafond journalier** fixé par le parent.
  - Le temps n'est **pas cumulable** : il repart à 0 chaque jour.
  - Seuls les défis **validés** comptent ; un défi en attente ne rapporte encore rien.
  - L'enfant **consomme** son temps dans l'app : il choisit une durée (au plus son solde du jour) et un compte à rebours plein écran démarre. S'il arrête avant la fin, seules les minutes utilisées (arrondies à la minute supérieure) sont décomptées. Une seule session à la fois.
  - Le parent voit, par enfant, le temps gagné, utilisé et restant du jour.
  - C'est **sur l'honneur** : l'app ne bloque pas l'appareil. Aucune intégration avec Temps d'écran ou Family Link.
- **Récompenses de palier** : le parent associe librement une récompense à certains cercles (ex. cercle 50 : choisir le dessert ; cercle 100 : sortie cinéma). Elles se débloquent quand le cercle est atteint pour la première fois, et le parent les marque comme « remises ».

### 4.7 Temps forts (décembre 2026)

- **Défi éclair** ⚡ : un parent lance un défi pour **tous les enfants** du foyer (« Ranger le linge »), à prendre dans les 15 min à 2 h. En deux temps : le **premier enfant qui dit « Je m'en occupe ! »** le réserve (il disparaît chez les autres), puis il dit **« C'est fini ! »** au plus tard le jour même, et le défi passe en validation. Tant qu'il n'a pas fini, il peut **le laisser tomber** : le défi redevient disponible s'il reste du temps. Un refus du parent le laisse réservé, à refaire. Sans preneur à temps, il disparaît sans conséquence.
- **Mode fusée** 🚀 et **Mode tortue** 🐢 : lancés pour **un ou plusieurs enfants à la fois** (dispute entre frères et sœurs, récompense collective), depuis le tableau de bord ou la page d'un enfant. Pendant une durée choisie (24 h au plus), les **points des défis** sont doublés ou divisés par deux (arrondi au supérieur, au moins 1 point). Ni le temps d'écran, ni les séries, ni les coups de pouce ne changent. Le multiplicateur est celui en vigueur **à la déclaration**. **Un seul mode à la fois par enfant** : pour passer de l'un à l'autre, il faut arrêter celui en cours ; si un des enfants choisis est dans l'autre mode, rien n'est lancé. Le Mode tortue exige une raison, que l'enfant voit avec un compte à rebours et un message rassurant.
- **Saisie par un parent** : le parent déclare un défi à la place de l'enfant (défi prévu ou action libre) ; il est **validé d'office** et l'enfant voit « Saisi par … ».
- **Défi improvisé avec recherche** : en tapant, l'enfant voit d'abord les défis qui ressemblent (les siens à faire aujourd'hui, puis la bibliothèque), sans les points. Un défi à lui choisi dans la liste est déclaré tel quel.
- **En un coup d'œil** : sur le tableau de bord et la page de l'enfant, le parent voit son mode en cours (avec le compte à rebours) et le défi éclair dont il s'occupe.
- **Prochaines récompenses** : l'enfant voit les deux prochains paliers récompensés, avec les cercles restants.

## 5. Parcours principaux

### 5.1 Parent — mise en place

1. Créer un compte et un foyer.
2. Ajouter un enfant (prénom, avatar, date de naissance facultative).
3. Choisir 3 à 5 défis dans la bibliothèque ou en créer, puis régler difficulté, récurrence et minuteur.
4. Régler le temps d'écran (minutes par difficulté, plafond) et les récompenses de palier.
5. Appairer l'appareil de l'enfant par QR code.
6. Facultatif : inviter le second parent.

### 5.2 Enfant — au quotidien

1. Ouvre l'app : écran **« Mes défis du jour »** (liste courte avec de grosses cartes).
2. Facultatif : lance le **minuteur visuel** d'un défi.
3. Appuie sur **« Je l'ai fait ! »** : le défi passe en « en attente de validation », avec une petite animation d'encouragement.
4. Peut ajouter un **défi improvisé** (texte court et emoji).
5. Voit son **cercle actuel**, la progression vers le suivant, sa série et son **temps d'écran gagné aujourd'hui**.

### 5.3 Parent — validation

1. Reçoit une **notification push** : « Léo a réussi : Ranger sa chambre en 10 min ».
2. **Valide ou refuse en un tap** depuis la notification ou l'app, avec un petit mot d'encouragement facultatif.
3. Pour un défi improvisé : choisit la difficulté en validant.
4. Un refus n'entraîne aucune pénalité : l'enfant peut redéclarer le défi.

### 5.4 Célébration

- À la validation suivante, l'enfant voit à l'ouverture de l'app une animation de gain (+N cercles, coup de pouce, bonus de série, palier franchi, récompense débloquée), puis le **nouveau rang** en plein écran pour finir.
- La date de la dernière célébration vue est enregistrée (`child.last_celebrated_at`) et affichée au parent.
- **Rattrapage** : un enfant qui n'a jamais vu de célébration voit une fois tous les rangs et paliers déjà franchis.

## 6. Exigences fonctionnelles (MVP)

| #   | Exigence                                                              | Priorité |
| --- | --------------------------------------------------------------------- | -------- |
| F1  | Création de compte parent, foyer et invitation d'un co-parent         | Must     |
| F2  | Profils enfants multiples par foyer                                   | Must     |
| F3  | Appairage d'un appareil enfant par QR code, et révocation             | Must     |
| F4  | CRUD des défis : difficulté, récurrence (4 types), minuteur           | Must     |
| F5  | Bibliothèque de défis types (~40 défis, en FR)                        | Must     |
| F6  | Avertissement au-delà de 5 défis actifs (limite souple)               | Should   |
| F7  | Écran enfant « Mes défis du jour » et déclaration                     | Must     |
| F8  | Défi improvisé par l'enfant                                           | Must     |
| F9  | Validation ou refus par le parent, mot facultatif                     | Must     |
| F10 | Notifications push au parent (nouvelle déclaration)                   | Must     |
| F11 | Moteur de cercles : gains, bonus de série, décroissance, plafond 1000 | Must     |
| F12 | Paramètres de calibrage par foyer                                     | Should   |
| F13 | Temps d'écran journalier (minutes par difficulté et plafond)          | Must     |
| F14 | Récompenses de palier définies par le parent                          | Must     |
| F15 | Minuteur visuel                                                       | Should   |
| F16 | Historique par enfant (calendrier des défis, courbe des cercles)      | Should   |
| F17 | Animations de célébration                                             | Must     |
| F18 | Consommation du temps d'écran par l'enfant (compte à rebours)         | Must     |
| F19 | Coup de pouce : le parent ajoute des cercles à la main                | Should   |

## 7. Exigences non fonctionnelles

- **Plateformes** : smartphone et tablette (iOS et Android). Le web desktop n'est pas une cible.
- **Connexion** : en ligne requise (pas de mode hors ligne en v1).
- **Accessibilité** : grandes zones tactiles, texte lisible, contraste AA, animations désactivables (préférence « réduire les animations »).
- **Vie privée / RGPD (mineurs)** : pas d'e-mail ni de donnée identifiante pour l'enfant (prénom ou pseudo seulement), pas de tracking tiers ni de publicité, export et suppression des données du foyer.
- **Open source** : licence **AGPL-3.0**, déploiement simple (Docker Compose), configuration par variables d'environnement.
- **Localisation** : français en v1, i18n prévue dès le départ.
- **Fuseau horaire** : par foyer, pour le calcul des jours.

## 8. Stack technique

| Couche                    | Choix                                                            | Pourquoi                                                                                                                            |
| ------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Framework                 | **TanStack Start 1.x** (React 19, Vite)                          | Full-stack (SSR et server functions), 1.0 stable, partenaire d'hébergement officiel de Cloudflare et déployé nativement sur Workers |
| Routeur                   | **TanStack Router** (inclus)                                     | Routes et paramètres de recherche typés de bout en bout                                                                             |
| Données client            | **TanStack Query**                                               | Cache, invalidation et rafraîchissement (file de validation du parent)                                                              |
| Formulaires et validation | **TanStack Form** et **Zod 4**                                   | Schémas partagés entre le client et les server functions                                                                            |
| PWA                       | **Manifest + service worker écrits à la main** (`public/sw.js`)  | App en ligne : pas de mise en cache. Le service worker gère `push` et `notificationclick` (vite-plugin-pwa était superflu)          |
| Hébergement               | **Cloudflare Workers** (Vite plugin et Wrangler)                 | Gratuit pour un usage familial, HTTPS inclus                                                                                        |
| Base de données           | **Cloudflare D1** (SQLite)                                       | SQLite managé et gratuit (5 Go)                                                                                                     |
| ORM                       | **Drizzle** (avec Drizzle Kit pour les migrations)               | Compatible D1 et SQLite local, ce qui garde un auto-hébergement Docker possible                                                     |
| Auth                      | **Better Auth** (adaptateur Drizzle, intégration TanStack Start) | Comptes parents, invitations, sessions d'appareil enfant après l'appairage QR                                                       |
| Notifications             | **Web Push (VAPID)** avec **PushForge** (`@pushforge/builder`)   | Basé sur WebCrypto, compatible Workers (`web-push` ne l'est pas). Fonctionne sur Android et iOS 16.4+ (PWA installée)               |
| UI                        | **Tailwind CSS v4** et **shadcn/ui**                             | Composants dans le code, sobres et personnalisables                                                                                 |
| Animations                | **Motion**, réduites si `prefers-reduced-motion`                 | Célébrations ciblées                                                                                                                |
| i18n                      | **Paraglide JS**                                                 | Traductions compilées, poids quasi nul (limite de 3 Mo)                                                                             |
| Tests                     | **Vitest**                                                       | Moteur de cercles et server functions                                                                                               |
| Qualité du code           | **Biome**                                                        | Lint et formatage en un seul outil                                                                                                  |

**Choix d'architecture :**

- **Pas de backend séparé** : toute la logique serveur vit dans les server functions de TanStack Start.
- **Pourquoi pas Next.js** : sur Cloudflare, Next passe par un adaptateur (OpenNext) ou par vinext, encore expérimental. TanStack Start y tourne nativement, avec une app plus légère.
- **Cercles calculés à la volée** : le niveau d'un enfant est **dérivé** de l'historique des validations (gains, bonus de série, décroissance), de façon déterministe et testable. Aucun cron n'est nécessaire. Un cache du niveau pourra être ajouté si besoin.
- **Moteur de cercles = module pur en TypeScript**, sans dépendance, couvert par des tests unitaires (cas : période de grâce, plafond 1000, plancher de palier, séries, rattrapage J-1, rangs).
- **Alternative auto-hébergée** : image Docker (serveur Node de TanStack Start + fichier SQLite) et Cloudflare Tunnel pour le HTTPS.
- **Contrainte** : le Worker gratuit est limité à 3 Mo compressés. Il faut surveiller la taille du bundle et éviter les dépendances lourdes.

## 9. Hors périmètre (v1)

- Notifications à l'enfant (rappels, retours de validation).
- Application technique du temps d'écran (Temps d'écran ou Family Link).
- Mode hors ligne.
- Classements ou comparaison entre enfants.
- Thèmes par tranche d'âge, avatars évolutifs, monde à explorer.
- Version web desktop.

## 10. Indicateurs de succès

- L'enfant déclare au moins un défi **5 jours sur 7** après un mois.
- Délai médian de validation par le parent **inférieur à 2 h**.
- Progression vers environ **80 cercles par mois** en moyenne.
- Rétention : enfant encore actif **après 3 mois**.

## 11. Décisions tranchées

| Sujet               | Décision                                                                         | Réf. |
| ------------------- | -------------------------------------------------------------------------------- | ---- |
| Plancher de palier  | Un cercle de récompense atteint devient un plancher contre la décroissance       | §4.5 |
| Déclaration oubliée | Rattrapage possible jusqu'à J-1, avec validation parent                          | §4.1 |
| Défi hebdomadaire   | Toujours visible avec un compteur « x/X cette semaine », masqué une fois atteint | §4.1 |
| Noms des cercles    | 11 rangs nommés, tous les 100 cercles (noms provisoires)                         | §4.3 |
| Licence             | AGPL-3.0                                                                         | §7   |
| Framework           | TanStack Start plutôt que Next.js (natif sur Cloudflare, sans Vercel)            | §8   |
| Temps d'écran       | Consommé dans l'app par l'enfant, sur l'honneur, solde remis à zéro chaque jour | §4.6 |
| Coup de pouce       | Le parent peut ajouter des cercles à la main, sans effet sur la série            | §4.5 |
| Modes fusée/tortue  | ×2 ou ×½ sur les points des défis seulement, selon l'instant de la déclaration   | §4.7 |
| Défi éclair         | Réservé par le premier enfant, puis « C'est fini ! » le jour même               | §4.7 |
| Saisie par parent   | Validée d'office, l'enfant voit « Saisi par … »                                  | §4.7 |

## 12. Questions ouvertes

_Aucune pour l'instant._
