# Gladys Neptune Apex

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-neptune-apex?sort=semver)](https://github.com/William-De71/gladys-neptune-apex/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-neptune-apex/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-neptune-apex/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Neptune Apex pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) pour le contrôleur d’aquarium **Neptune Systems Apex** : ses sondes, la chimie récifale d’un Trident, ses sorties et ses cycles de nourrissage dans Gladys, sur votre réseau local, avec des scènes qui vous préviennent d’une alarme ou d’une coupure de courant et des widgets pour le bac.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à Neptune Systems. Écrite d’après le comportement de l’interface web de l’Apex, tel que le documentent les clients open source [itchannel/apex-ha](https://github.com/itchannel/apex-ha), [roblandry/apex-fusion-home-assistant](https://github.com/roblandry/apex-fusion-home-assistant) et [denov/home-assistant-apex-neptune](https://github.com/denov/home-assistant-apex-neptune) (aucun code copié), et testée contre un faux Apex servi en HTTP ; pas encore contre un vrai Apex.

## Fonctionnalités

- **Local, sans cloud** : Gladys lit `/cgi-bin/status.json` sur l’Apex, comme sa page web ; Apex Fusion n’est pas utilisé.
- **L’Apex comme appareil Gladys** : chaque sonde et capteur qu’il remonte (température, pH, salinité, ORP, Trident, consommation EB832, contacts) et le cycle de nourrissage (lancer A à D, arrêter).
- **Un appareil par sortie** : alimentée ou non, et son mode (Auto, Forcée allumée, Forcée éteinte).
- **Commandes désactivées par défaut** : un aquarium est vivant ; sorties et nourrissages demandent un interrupteur et le mot de passe.
- **4 déclencheurs**, **3 actions de scène** et **2 widgets** (ci-dessous), un bouton **Tester la connexion**.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : le conteneur de l’intégration lit l’Apex en HTTP sur le réseau local et le pilote par son API REST (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[conteneur gladys-neptune-apex]
  I -- "appareils, états modifiés, événements de scène, widgets" --> G
  I -- "GET /cgi-bin/status.json (toutes les 30 s)" --> A[Neptune Apex]
  I -- "POST /rest/login, GET /rest/config, PUT /rest/status/outputs|feed" --> A
  S[(/data/state.json)] -- "dernière coupure annoncée" --> I
```

D’une lecture à une commande :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant A as Apex
  I->>A: GET /cgi-bin/status.json
  A-->>I: entrées, sorties, nourrissage, courant
  I->>G: appareils découverts (Apex + sorties)
  U->>G: Découvrir, ajout de l’Apex et de ses sorties
  I->>G: états modifiés toutes les 30 s
  A-->>I: SndAlm_I6 AOF → AON
  I->>G: événement alarm_changed (on)
  G->>I: action de scène start_feed B
  I->>A: POST /rest/login, PUT /rest/status/feed/2
  I->>A: GET /cgi-bin/status.json
  I->>G: Cycle de nourrissage = B
```

### Transport

Local uniquement : HTTP simple vers l’Apex sur votre réseau (`status.json`, puis l’API REST pour les commandes, ou le formulaire d’état d’un Apex Classic). Aucune donnée ne quitte votre réseau.

## Appareils et fonctionnalités

| Appareil | Fonctionnalité              | Catégorie / type                                | Unité           |
| -------- | --------------------------- | ----------------------------------------------- | --------------- |
| Apex     | Cycle de nourrissage        | `text` / `select`                               | —               |
| Apex     | Temp                        | `temperature-sensor` / décimal                  | °C ou °F        |
| Apex     | pH                          | `ph-sensor` / décimal                           | pH              |
| Apex     | ORP                         | `orp-sensor` / décimal                          | mV              |
| Apex     | Cond, Alk, Ca, Mg, NO3, PO4 | `counter-sensor` / décimal                      | — (dans le nom) |
| Apex     | Amps, pwr, volts (EB832)    | `energy-sensor` / intensité, puissance, tension | A, W, V         |
| Apex     | Contacts                    | `opening-sensor` / binaire                      | —               |
| Sortie   | Alimentation                | `switch` / binaire                              | —               |
| Sortie   | Mode                        | `text` / `select`                               | —               |

Gladys n’accepte aucune unité sur un compteur : l’unité de la chimie récifale (dKH, ppm) est dans le nom.

## Déclencheurs, actions de scène et widgets

![Illustration générée des deux widgets : l’aquarium avec ses tuiles de sondes, le nourrissage, les alarmes et le bouton de nourrissage, et les sorties de l’Apex — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                  | Usage                                                      |
| ----------- | -------------------- | ---------------------------------------------------------- |
| Déclencheur | `feed_changed`       | Un cycle de nourrissage commence ou se termine (A à D)     |
| Déclencheur | `alarm_changed`      | Une sortie d’alerte (SndAlm, SndWrn…) s’allume ou s’éteint |
| Déclencheur | `power_restored`     | Une coupure de courant est finie : début, fin, minutes     |
| Déclencheur | `connection_changed` | Silencieux 90 s (perdu) ou de retour                       |
| Action      | `start_feed`         | Lancer Feed A à D (commandes autorisées)                   |
| Action      | `cancel_feed`        | Arrêter le nourrissage en cours                            |
| Action      | `set_output_mode`    | Auto, Forcée allumée, Forcée éteinte                       |
| Widget      | `aquarium`           | Tuiles de sondes, nourrissage, alarmes, Feed ou Arrêter    |
| Widget      | `outputs`            | Sorties allumées ou éteintes, auto ou forcées (filtre)     |

Exemples : quand le bac dépasse 27 °C → envoyer un message ; quand l’Apex lève une alarme → faire clignoter une lampe et dire `{{triggerEvent.data.output}}` ; quand vous partez pour la journée → lancer Feed B.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- Un Neptune Apex sur le même réseau que Gladys, avec une adresse IP fixe.

## Installation

- **Depuis le store** : Intégrations → Neptune Apex → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-neptune-apex`.
- **Mode développeur** : lancez `npm start` avec les variables données par Gladys (voir Développement).

## Configuration

| Champ ou bouton         | Défaut      | Rôle                                                          |
| ----------------------- | ----------- | ------------------------------------------------------------- |
| Adresse de l’Apex       | —           | `192.168.1.30` (ajoutez `:port` s’il a changé)                |
| Identifiant             | admin       | Identifiant de la page web de l’Apex                          |
| Mot de passe            | —           | Nécessaire pour les commandes et l’unité de température       |
| Autoriser les commandes | non         | Sorties et nourrissages depuis Gladys                         |
| Intervalle de lecture   | 30 s        | 15 à 300 secondes                                             |
| Unité de température    | automatique | Suit l’Apex, ou forcée                                        |
| Langue des textes       | automatique | Noms des fonctionnalités et de leurs options                  |
| Tester la connexion     | —           | Lit l’Apex, essaie la connexion, indique l’état des commandes |

## Utilisation

1. Saisissez l’adresse de l’Apex (et son mot de passe pour les commandes), puis appuyez sur **Tester la connexion**.
2. **Découvrir**, puis ajoutez l’Apex et les sorties qui vous intéressent.
3. Ajoutez les widgets **Aquarium** et **Sorties de l’Apex** à un tableau de bord.
4. Écrivez vos scènes : une alerte au-delà d’une température, les alarmes de l’Apex, une coupure de courant, un nourrissage.

## Développement

```bash
npm install
npm test                       # node --test, un faux Apex sur 127.0.0.1 seulement
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (donnés par Gladys en mode développeur), et l’intégration lit `TZ` (première hypothèse de langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le client HTTP contre un faux Apex servi sur 127.0.0.1 (status.json avec et sans authentification Basic, la session REST par cookie ou dans le corps, une session expirée, un 429, un Apex Classic, les erreurs), le modèle (les deux formes de statut, les sorties, les unités de température), les appareils (champs exigés par la découverte, couples catégorie / type, unités, états), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK (états, déclencheurs, commandes et leur interrupteur, pas d’écho, un Apex perdu, un redémarrage). `test/structure.test.js` fige chaque clé stockée par les utilisateurs.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets exigent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le paquet `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys et de l’intégration, le firmware de l’Apex, le résultat de « Tester la connexion » et les journaux de l’intégration.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et ne changez aucun identifiant externe ni aucune clé stockée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les failles en privé. Le serveur web de l’Apex est en HTTP simple : son mot de passe traverse votre réseau en clair, comme avec sa propre page web. Gardez l’Apex sur votre réseau local et n’ouvrez jamais son port vers Internet. Les commandes depuis Gladys sont désactivées par défaut.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (adresse, mot de passe, l’interrupteur des commandes et « Tester la connexion »), `discovery.png` (l’Apex et ses sorties trouvés), `device.png` (les sondes de l’Apex), `scene.png` (une alerte sur la température).

## Licence

[Apache License 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Neptune Systems et Apex sont des marques de leur propriétaire, citées ici seulement pour dire avec quel contrôleur l’intégration fonctionne. Merci à la documentation et au SDK de Gladys.
