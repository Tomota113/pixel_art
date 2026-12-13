#!/usr/bin/env node
/**
 * Standalone Android APK build pipeline for Ailes de la Liberté.
 * Pure Node ESM + built-in zlib + Android SDK build-tools (no Gradle / no new npm deps).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ANDROID_DIR = path.join(ROOT, 'android');
const RES_DIR = path.join(ANDROID_DIR, 'res');
const MANIFEST_PATH = path.join(ANDROID_DIR, 'AndroidManifest.xml');
const JAVA_SRC_DIR = path.join(ANDROID_DIR, 'src');

const BUILD_DIR = path.join(ANDROID_DIR, 'build');
const ASSETS_DIR = path.join(BUILD_DIR, 'assets');
const ASSETS_WEB_DIR = path.join(ASSETS_DIR, 'web');
const CLASSES_DIR = path.join(BUILD_DIR, 'classes');
const DEX_DIR = path.join(BUILD_DIR, 'dex');
const RES_ZIP = path.join(BUILD_DIR, 'res.zip');
const UNALIGNED_APK = path.join(BUILD_DIR, 'unaligned.apk');
const ALIGNED_APK = path.join(BUILD_DIR, 'aligned.apk');

const DIST_DIR = path.join(ROOT, 'dist');
const FINAL_APK = path.join(DIST_DIR, 'ailes-de-la-liberte.apk');

const SDK_ROOT =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  path.join(os.homedir(), 'Android', 'Sdk');
const ANDROID_JAR = path.join(SDK_ROOT, 'platforms', 'android-34', 'android.jar');
const BUILD_TOOLS_DIR = path.join(SDK_ROOT, 'build-tools', '34.0.0');

const AAPT2 = path.join(BUILD_TOOLS_DIR, 'aapt2');
const D8 = path.join(BUILD_TOOLS_DIR, 'd8');
const ZIPALIGN = path.join(BUILD_TOOLS_DIR, 'zipalign');
const APKSIGNER = path.join(BUILD_TOOLS_DIR, 'apksigner');

const DEBUG_KEYSTORE = path.join(os.homedir(), '.android', 'debug.keystore');

// Exact 24x17 Survey Corps Wings of Freedom grid from src/art/sprites.ts
const WINGS_GRID = [
  '.....KK..........KK.....',
  '....KWWK........KWWK....',
  '...KWWWWK......KWWWWK...',
  '..KWWWWWWK....KWWWWWWK..',
  '.KWWWBBWWWK..KWWWBBWWWK.',
  '.KWWBBBBWWK..KWWBBBBWWK.',
  '.KWWBBBBBWWKKWWBBBBBWWK.',
  '..KWWWBBBBWWWWBBBBWWWK..',
  '..KWWWWBBBBBBBBBBWWWWK..',
  '...KWWWWWWBBBBWWWWWWK...',
  '...KWWWWWWWBBWWWWWWWK...',
  '....KWWWWWWWWWWWWWWK....',
  '....KWWWWKWWWWKWWWWK....',
  '.....KWWWKWWWWKWWWK.....',
  '.....KWWWK.KK.KWWWK.....',
  '......KWWK....KWWK......',
  '.......KK......KK.......',
];

const ICON_COLORS = {
  T: [0, 0, 0, 0], // Transparent corner
  K: [11, 13, 18, 255], // #0b0d12 deep ink outline
  L: [148, 163, 184, 255], // #94a3b8 steel highlight bevel
  S: [71, 85, 105, 255], // #475569 steel shadow bevel
  A: [26, 36, 56, 255], // #1a2438 left shield slate
  D: [19, 27, 43, 255], // #131b2b right shield slate
  G: [217, 119, 6, 255], // #d97706 Survey Corps bronze-gold accent
  W: [248, 250, 252, 255], // #f8fafc wing white
  B: [37, 99, 235, 255], // #2563eb wing blue
  C: [96, 165, 250, 255], // #60a5fa bright azure inner highlight
};

function makeCrc32Table() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrc32Table();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // PNG filter type 0 (None)
    rgba.copy(raw, rowOut + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace none

  const idat = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Builds a 24x24 master pixel-art icon grid combining the heraldic shield badge
 * and the Wings of Freedom crest so 72/96/144 icons scale by exact integers (3x/4x/6x).
 */
function buildMasterWingsIconGrid() {
  const grid = Array.from({ length: 24 }, () => Array(24).fill('T'));

  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      // Rounded 2px corner chamfer for clean launcher silhouette
      const inCorner =
        (x < 2 && y < 2 && x + y < 2) ||
        (x > 21 && y < 2 && 23 - x + y < 2) ||
        (x < 2 && y > 21 && x + (23 - y) < 2) ||
        (x > 21 && y > 21 && 23 - x + (23 - y) < 2);
      if (inCorner) continue;

      const isOuterBorder =
        x === 0 ||
        x === 23 ||
        y === 0 ||
        y === 23 ||
        (x === 1 && y === 1) ||
        (x === 22 && y === 1) ||
        (x === 1 && y === 22) ||
        (x === 22 && y === 22);
      if (isOuterBorder) {
        grid[y][x] = 'K';
        continue;
      }

      const isBevelTopLeft = x === 1 || y === 1;
      const isBevelBottomRight = x === 22 || y === 22;
      if (isBevelTopLeft) {
        grid[y][x] = 'L';
      } else if (isBevelBottomRight) {
        grid[y][x] = 'S';
      } else if (y === 2 || y === 21) {
        grid[y][x] = x >= 4 && x <= 19 ? 'G' : x < 12 ? 'A' : 'D';
      } else {
        grid[y][x] = x < 12 ? 'A' : 'D';
      }
    }
  }

  // Metallic corner rivets
  grid[3][3] = 'L';
  grid[3][20] = 'L';
  grid[20][3] = 'L';
  grid[20][20] = 'L';

  // Composite 24x17 Wings of Freedom crest vertically centered (rows 4..20)
  const yOffset = 4;
  for (let wy = 0; wy < WINGS_GRID.length; wy++) {
    const row = WINGS_GRID[wy];
    for (let wx = 0; wx < row.length; wx++) {
      const ch = row[wx];
      if (ch === '.') continue;
      if (ch === 'B' && wy >= 5 && wy <= 7 && (wx === 5 || wx === 18)) {
        grid[yOffset + wy][wx] = 'C';
      } else {
        grid[yOffset + wy][wx] = ch;
      }
    }
  }

  return grid;
}

function renderScaledIconPng(masterGrid, targetSize) {
  const scale = targetSize / 24;
  if (!Number.isInteger(scale) || scale < 1) {
    throw new Error(`Icon target size ${targetSize} must be an integer multiple of 24`);
  }
  const rgba = Buffer.alloc(targetSize * targetSize * 4);
  for (let y = 0; y < targetSize; y++) {
    const sy = Math.floor(y / scale);
    for (let x = 0; x < targetSize; x++) {
      const sx = Math.floor(x / scale);
      const key = masterGrid[sy][sx];
      const color = ICON_COLORS[key] ?? ICON_COLORS.T;
      const idx = (y * targetSize + x) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
      rgba[idx + 3] = color[3];
    }
  }
  return encodeRgbaPng(targetSize, targetSize, rgba);
}

function generateLauncherIcons() {
  const masterGrid = buildMasterWingsIconGrid();
  const targets = [
    { dir: 'mipmap-xxhdpi', size: 144 },
    { dir: 'mipmap-xhdpi', size: 96 },
    { dir: 'mipmap-hdpi', size: 72 },
  ];

  for (const { dir, size } of targets) {
    const outDir = path.join(RES_DIR, dir);
    fs.mkdirSync(outDir, { recursive: true });
    const png = renderScaledIconPng(masterGrid, size);
    fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), png);
  }
}

function collectFiles(dir, predicate) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, predicate));
    } else if (predicate(full, entry.name)) {
      out.push(full);
    }
  }
  return out.sort();
}

function copyDirExcludingApks(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirExcludingApks(srcPath, dstPath);
    } else if (!entry.name.toLowerCase().endsWith('.apk')) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function run(cmd, args, label) {
  console.log(`\n[build:apk] ${label}`);
  execFileSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

function assertToolExists(filePath, hint) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required Android build file: ${filePath}\n${hint}`);
  }
}

function ensureDebugKeystore() {
  if (fs.existsSync(DEBUG_KEYSTORE)) {
    return;
  }
  fs.mkdirSync(path.dirname(DEBUG_KEYSTORE), { recursive: true });
  run(
    'keytool',
    [
      '-genkeypair',
      '-v',
      '-keystore',
      DEBUG_KEYSTORE,
      '-storepass',
      'android',
      '-alias',
      'androiddebugkey',
      '-keypass',
      'android',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-dname',
      'CN=Android Debug,O=Android,C=US',
    ],
    'Generating ~/.android/debug.keystore'
  );
}

function parseArgs(argv) {
  let skipVite = false;
  let outPath = FINAL_APK;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--skip-vite') {
      skipVite = true;
    } else if (argv[i] === '--out' && argv[i + 1]) {
      outPath = path.resolve(ROOT, argv[++i]);
    }
  }
  return { skipVite, outPath };
}

function main() {
  const { skipVite, outPath } = parseArgs(process.argv.slice(2));
  assertToolExists(
    ANDROID_JAR,
    'Install with: android sdk install platforms/android-34 build-tools/34.0.0'
  );
  for (const tool of [AAPT2, D8, ZIPALIGN, APKSIGNER]) {
    assertToolExists(
      tool,
      'Install with: android sdk install platforms/android-34 build-tools/34.0.0'
    );
  }
  assertToolExists(MANIFEST_PATH, 'Missing android/AndroidManifest.xml');

  console.log('[build:apk] Generating pixel-art Wings of Freedom launcher icons...');
  generateLauncherIcons();

  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_WEB_DIR, { recursive: true });
  fs.mkdirSync(CLASSES_DIR, { recursive: true });
  fs.mkdirSync(DEX_DIR, { recursive: true });

  if (!skipVite) {
    const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    run(npxCmd, ['vite', 'build', '--base=./'], 'Building Vite web bundle (dist/)');
  } else {
    console.log('\n[build:apk] Skipping Vite build (--skip-vite), staging existing dist/');
  }

  console.log('[build:apk] Staging dist/ into android/build/assets/web/...');
  copyDirExcludingApks(DIST_DIR, ASSETS_WEB_DIR);

  run(
    AAPT2,
    ['compile', '--dir', RES_DIR, '-o', RES_ZIP],
    'Compiling Android resources (aapt2 compile)'
  );

  run(
    AAPT2,
    [
      'link',
      '-o',
      UNALIGNED_APK,
      '-I',
      ANDROID_JAR,
      '--manifest',
      MANIFEST_PATH,
      '-R',
      RES_ZIP,
      '-A',
      ASSETS_DIR,
      '--auto-add-overlay',
    ],
    'Linking Android resources & assets (aapt2 link)'
  );

  const javaFiles = collectFiles(JAVA_SRC_DIR, (_full, name) => name.endsWith('.java'));
  if (javaFiles.length === 0) {
    throw new Error(`No Java source files found under ${JAVA_SRC_DIR}`);
  }
  run(
    'javac',
    ['--release', '11', '-classpath', ANDROID_JAR, '-d', CLASSES_DIR, ...javaFiles],
    `Compiling ${javaFiles.length} Java source file(s)`
  );

  const classFiles = collectFiles(CLASSES_DIR, (_full, name) => name.endsWith('.class'));
  if (classFiles.length === 0) {
    throw new Error(`No compiled .class files found under ${CLASSES_DIR}`);
  }
  run(
    D8,
    ['--min-api', '26', '--lib', ANDROID_JAR, '--output', DEX_DIR, ...classFiles],
    `Dexing ${classFiles.length} class file(s) with d8`
  );

  const dexFiles = collectFiles(DEX_DIR, (_full, name) => name.endsWith('.dex'));
  if (!dexFiles.some((f) => path.basename(f) === 'classes.dex')) {
    throw new Error(`d8 did not emit classes.dex in ${DEX_DIR}`);
  }

  run(
    'zip',
    ['-j', UNALIGNED_APK, ...dexFiles],
    'Packaging classes.dex into unaligned APK'
  );

  run(
    'python3',
    [
      '-c',
      [
        'import sys, zipfile',
        'with zipfile.ZipFile(sys.argv[1], "r") as zf:',
        '    names = zf.namelist()',
        '    assert "classes.dex" in names, f"classes.dex missing: {names}"',
        '    assert "assets/web/index.html" in names, f"assets/web/index.html missing: {names}"',
      ].join('\n'),
      UNALIGNED_APK,
    ],
    'Verifying APK root classes.dex & assets/web/index.html entries'
  );

  run(
    ZIPALIGN,
    ['-f', '-p', '4', UNALIGNED_APK, ALIGNED_APK],
    'Aligning APK (zipalign -f -p 4)'
  );

  ensureDebugKeystore();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  run(
    APKSIGNER,
    [
      'sign',
      '--ks',
      DEBUG_KEYSTORE,
      '--ks-key-alias',
      'androiddebugkey',
      '--ks-pass',
      'pass:android',
      '--key-pass',
      'pass:android',
      '--out',
      outPath,
      ALIGNED_APK,
    ],
    'Signing APK with debug keystore (apksigner sign)'
  );

  run(
    APKSIGNER,
    ['verify', '--verbose', outPath],
    'Verifying APK signature (apksigner verify --verbose)'
  );

  const stat = fs.statSync(outPath);
  console.log(
    `\n[build:apk] SUCCESS: ${path.relative(ROOT, outPath)} (${(stat.size / 1024).toFixed(1)} KB)`
  );
}

main();
