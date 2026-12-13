# Directives de Design — Ailes de la Liberté (Attack on Titan 2D)

## 1. Rendu Hi-Bit 64-bit HD (800×450)
- Maintenir la résolution native `800×450` (16:9) avec rendu pixel net (`imageSmoothingEnabled = false`) et zoom caméra dynamique (`0.78×`–`1.0×`).
- Ne jamais dessiner les Titans, personnages ou bâtiments comme de simples rectangles plats : utiliser des silhouettes organiques anatomiques, ombrages multi-tons, éclairages rasants et détails architecturaux médiévaux-gothiques.
- Ne jamais utiliser `ctx.fillText()` : passer systématiquement par `drawPixelText` (`src/art/pixelFont.ts`) avec support complet des accents français en pleine hauteur.

## 2. Espace Ouvert & Traversée des Bâtiments
- Les façades de bâtiments (`kind: 'building'`) et troncs d'arbres (`kind: 'tree'`) doivent rester traversables (`passThrough: true`) tout en servant de surfaces d'ancrage ODM (`anchorable: true`).
- Seuls les toits, balcons, branches (`oneWay: true`), le sol et les remparts de couverture défensifs bloquent ou portent le joueur.
- Conserver des cartes vastes (largeur ≥ 3200 px, hauteur ≥ 960 px en campagne) et une échelle réaliste où les Titans dominent nettement les maisons et les soldats.

## 3. Équipement Tridimensionnel au Centre & Danger Mortel au Sol
- Privilégier la fluidité et le plaisir de vol ODM : grappin longue portée avec aimantation généreuse, arc ascendant fluide, et Dash-Coupe aérien magnétique permettant d'enchaîner les Titans sans toucher le sol.
- Le sol face aux Titans doit rester mortel : un soldat qui reste en bas s'expose à une prise suivie d'une dévoration fatale (courte fenêtre de contre-coupe des doigts si des lames sont disponibles).
- Assumer le gore viscéral fidèle à l'anime (jets artériels, chair arrachée, taches de sang persistantes plafonnées pour les performances, squelettes fumants) avec bascule `EXTRÊME / MODÉRÉ` en Pause.

## 4. Direction Musicale
- Préserver et enrichir la direction musicale orchestrale-chiptune procédurale de `src/audio/soundEngine.ts` sans la simplifier ni la retirer.
