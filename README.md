# Ailes de la Liberté (`pixel_art`)

Jeu d'action 2D Hi-Bit pixel art (résolution native `800×450`, 16:9) développé en **TypeScript**, **HTML5 Canvas** et **Vite**, centré sur le vol en Équipement Tridimensionnel (grappin ODM, dash-coupe aérien) face aux Titans. Jouable sur navigateur (PC & mobile tactile) et compilable en APK Android autonome sans Gradle.

## Chapitres et modes

1. **Chapitre 1 — La Chute de Shiganshina** : *Brèche du Mur Maria*
2. **Chapitre 2 — La Forêt des Arbres Géants** : *57e Expédition Extra-Muros*
3. **Chapitre 3 — Assaut sur le Mur Maria** : *Double Affrontement*
4. **Mode Survie — Shiganshina** : *Défense Infinie du District*

## Points forts techniques

- **Rendu pixel art procédural net** : `800×450` (`imageSmoothingEnabled = false`) avec zoom caméra dynamique (`0.78×`–`1.0×`), décors multicouches traversables servant d'ancrage ODM, et silhouettes organiques détaillées.
- **Police pixel personnalisée** : moteur de rendu texte (`src/art/pixelFont.ts`) avec support complet des accents français.
- **Audio procédural** : bande-son orchestrale-chiptune et bruitages générés en Web Audio (`src/audio/soundEngine.ts`).
- **Options en jeu** : bascule du niveau de gore (`EXTRÊME / MODÉRÉ`) depuis le menu Pause.
- **Build APK Android sans Gradle** : script Node ESM autonome (`scripts/build-apk.mjs`) utilisant directement les *build-tools* Android SDK.

## Commandes

| Plateforme / Action | Contrôle |
|---|---|
| Déplacement | `ZQSD` / `WASD` ou Flèches directionnelles |
| Saut / Boost ODM | `Espace` |
| Grappin ODM (visée à la souris) | `Clic gauche` |
| Coup de lames / Dash-Coupe | `Clic droit` ou `E` |
| Recharger les lames | `R` |
| Focus / Ralenti | `Maj` (`Shift`) |
| Attaque spéciale | `F` |
| Pause | `Échap` ou `P` |
| Tactile (mobile) | Joystick virtuel à gauche + boutons ODM, Slash, Boost, Focus, Spécial et Reload à droite |

## Installation et scripts

```bash
# Installer les dépendances
npm install

# Lancer le serveur de développement Vite
npm run dev

# Vérifier les types TypeScript
npm run typecheck

# Compiler le build de production (dist/)
npm run build

# Exécuter les tests Vitest
npm test

# Générer dist/ailes-de-la-liberte.apk (Android SDK platform 34 & build-tools 34.0.0 requis)
npm run build:apk
```

## Structure du projet

```text
.
├── index.html              # Point d'entrée web
├── package.json            # Scripts npm et dépendances (Vite, TypeScript, Vitest)
├── src/
│   ├── art/                # Arrière-plans, sprites, VFX et police pixel
│   ├── audio/              # Moteur audio procédural (Web Audio)
│   ├── engine/             # Caméra, entrées clavier/souris/tactile, physique et joueur
│   ├── levels/             # Campagne et mode Survie
│   ├── titans/             # Comportements et rendu des Titans
│   ├── ui/                 # HUD, écrans et sauvegarde locale
│   └── __tests__/          # Tests unitaires Vitest
├── android/                # Manifeste, ressources et activité Java Android
└── scripts/build-apk.mjs   # Pipeline de packaging APK en pur Node.js
```

## Licence

Ce projet est distribué sous licence [MIT](LICENSE).
