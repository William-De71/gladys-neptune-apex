# Neptune Apex

## Présentation

Cette intégration ajoute votre contrôleur d’aquarium **Neptune Systems Apex** à Gladys. Elle lit l’Apex comme le fait sa propre page web : les sondes (température, pH, salinité, ORP), la chimie récifale d’un Trident (KH, calcium, magnésium, nitrates, phosphates), la consommation mesurée par un EB832, les contacts (flotteur, fuite), les sorties (prises, pompes, éclairages, alarmes) et les cycles de nourrissage.

Usages typiques : être prévenu quand le bac chauffe trop, quand l’Apex lève une alarme ou après une coupure de courant ; lancer un nourrissage depuis une scène ; allumer l’éclairage pour montrer le bac ; garder l’historique des sondes dans Gladys.

Tout reste sur votre réseau : Gladys dialogue directement avec l’Apex. Apex Fusion, le cloud de Neptune Systems, n’est pas utilisé.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un Apex (Apex, Apex EL, Apex Jr, A3 ou Apex Classic) sur le même réseau que Gladys, avec une adresse IP fixe dans votre box.
- Son mot de passe (celui de sa page web, `1234` tant que vous ne l’avez pas changé) pour envoyer des commandes. La plupart des Apex donnent leurs mesures sans lui.

## Configuration

1. **Adresse de l’Apex** : l’adresse IP ou le nom de l’Apex, comme dans votre navigateur, par exemple `192.168.1.30` (ajoutez `:port` si vous avez changé son port web).
2. **Identifiant** et **Mot de passe** : ceux de la page web de l’Apex (`admin` par défaut). Sans mot de passe, Gladys lit l’Apex sans pouvoir le piloter, et devine l’unité de température d’après les valeurs.
3. **Autoriser les commandes** : désactivé par défaut. Un Apex maintient des êtres vivants en vie : tant que ce réglage est désactivé, Gladys se contente de le lire. Ensuite, sorties et cycles de nourrissage se pilotent depuis les appareils, les scènes et les widgets.
4. **Intervalle de lecture** : la fréquence de lecture de l’Apex, 30 secondes par défaut (15 à 300).
5. **Unité de température** : automatique suit l’Apex ; forcez Celsius ou Fahrenheit au besoin.
6. Appuyez sur **Tester la connexion** : elle lit l’Apex, essaie la connexion et indique si les commandes sont autorisées.

## Utilisation

### Appareils

Ouvrez **Découvrir** :

- l’**Apex** lui-même : une fonctionnalité par sonde ou capteur qu’il remonte, nommée comme sur l’Apex, et le **Cycle de nourrissage** (choisissez Feed A à D pour le lancer, « Aucun » pour l’arrêter) ;
- un appareil par **sortie**, nommé comme sur l’Apex : **Alimentation** (l’allumer ou l’éteindre la force à la main) et **Mode** (Auto : son programme la pilote ; Forcée allumée ; Forcée éteinte).

| Mesure de l’Apex                  | Fonctionnalité Gladys                      |
| --------------------------------- | ------------------------------------------ |
| Temp                              | Température, °C ou °F selon l’Apex         |
| pH                                | pH                                         |
| ORP                               | Redox, mV                                  |
| Cond (salinité)                   | Valeur, dans l’unité de l’Apex (ppt ou µS) |
| Alk, Ca, Mg, NO3, PO4 (Trident)   | Valeur, l’unité dans le nom (dKH, ppm)     |
| Amps, pwr, volts (EB832)          | Intensité, puissance, tension              |
| Contacts (flotteur, fuite, porte) | Capteur d’ouverture : fermé ou ouvert      |
| Autres                            | Valeur                                     |

Une sortie forcée allumée ou éteinte le reste jusqu’à son retour en **Auto**, sur l’Apex ou dans Gladys.

### Widgets du tableau de bord

![Illustration générée des deux widgets : l’aquarium avec ses tuiles de sondes, le nourrissage, les alarmes et le bouton de nourrissage, et les sorties de l’Apex — pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-neptune-apex/main/docs/assets/widgets.fr.png)

- **Aquarium** : jusqu’à six tuiles de sondes (température, pH, salinité, ORP, puis le Trident), le cycle de nourrissage en cours et son temps restant, les alarmes levées par l’Apex et la dernière lecture ; avec les commandes autorisées, un bouton **Feed** (le cycle du réglage du widget) ou **Arrêter le nourrissage** pendant un cycle.
- **Sorties de l’Apex** : jusqu’à dix sorties, allumées ou éteintes, en auto ou forcées à la main ; le réglage les affiche toutes, seulement celles forcées à la main ou celles qui sont allumées.

### Scènes

Déclencheurs :

- **Cycle de nourrissage lancé ou terminé** : depuis l’écran de l’Apex, son appli ou ses programmes (pas pour un cycle lancé par Gladys).
- **Alarme levée ou terminée** : une sortie d’alerte de l’Apex (SndAlm, SndWrn, EmailAlm…) s’allume ou s’éteint.
- **Retour du courant après une coupure** : l’Apex signale une nouvelle coupure, avec son début, sa fin et sa durée en minutes.
- **Connexion perdue ou rétablie** : l’Apex ne répond plus depuis au moins 90 secondes, ou répond de nouveau.

Actions (commandes autorisées) : **Lancer un cycle de nourrissage** (A à D), **Arrêter le nourrissage**, **Régler le mode d’une sortie** (Auto, Forcée allumée, Forcée éteinte).

Une mesure de sonde est une valeur d’appareil : utilisez la condition habituelle « Valeur d’un appareil » pour la comparer.

Exemples :

- Quand la température du bac dépasse 27 °C → envoyer un message sur votre téléphone.
- Quand l’Apex lève une alarme → faire clignoter une lampe et dire `{{triggerEvent.data.output}}` dans le salon.
- Quand vous partez pour la journée → lancer Feed B (pompes en pause le temps que la nourriture descende).

### Transport

Local uniquement : l’intégration lit `/cgi-bin/status.json` sur l’Apex, en HTTP simple sur votre réseau, comme la page web de l’Apex. Les commandes passent par son API REST (`/rest`, une session ouverte avec le mot de passe), ou par son formulaire d’état sur un Apex Classic. Aucune donnée ne quitte votre réseau.

## Dépannage

- **« ne répond pas »** : vérifiez l’adresse dans un navigateur sur le même réseau ; donnez à l’Apex une adresse IP fixe dans votre box.
- **« a refusé l’identifiant ou le mot de passe »** : utilisez ceux de la page web de l’Apex (pas votre compte Apex Fusion).
- **« Les commandes sont désactivées »** : activez « Autoriser les commandes » dans la configuration et renseignez le mot de passe.
- **« a demandé d’attendre »** : l’Apex limite les connexions ; Gladys attend le délai demandé puis réessaie.
- **Mauvaise unité de température** : renseignez le mot de passe (l’unité est lue sur l’Apex) ou forcez-la dans « Unité de température », puis mettez à jour l’appareil dans Découvrir.
- Pour signaler un problème : les versions de Gladys et de l’intégration, le résultat de « Tester la connexion » et les journaux de l’intégration (Intégrations → Neptune Apex).
