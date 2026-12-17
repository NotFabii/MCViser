import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SoundEngine } from '/web/sound.js';
import { loadResourcePackZip } from '/web/zip_pack.js';

// Combat flag bitmasks (matches mcsim/constants.hpp)
const FLAG_SWUNG           = 1 << 0;
const FLAG_LANDED_HIT      = 1 << 1;
const FLAG_WAS_CRIT        = 1 << 2;
const FLAG_WAS_SPRINT_KB   = 1 << 3;
const FLAG_BLOCKED_IFRAMES = 1 << 4;
const FLAG_KILLED_OPPONENT = 1 << 5;
const FLAG_DIED            = 1 << 6;
const FLAG_SPECIAL_EVENT   = 1 << 7;

const DEFAULT_TEXTURES = {
  'blocks/stone_bricks.png':       '/assets/textures/blocks/stone_bricks.png',
  'blocks/chiseled_stone.png':     '/assets/textures/blocks/chiseled_stone.png',
  'blocks/polished_stone.png':     '/assets/textures/blocks/polished_stone.png',
  'blocks/deepslate_tiles.png':    '/assets/textures/blocks/deepslate_tiles.png',
  'blocks/polished_deepslate.png': '/assets/textures/blocks/polished_deepslate.png',
  'blocks/quartz_tile.png':        '/assets/textures/blocks/quartz_tile.png',
  'blocks/quartz_pillar.png':      '/assets/textures/blocks/quartz_pillar.png',
  'blocks/wood_planks.png':        '/assets/textures/blocks/wood_planks.png',
  'blocks/meadow_turf.png':        '/assets/textures/blocks/meadow_turf.png',
  'blocks/arena_glass.png':        '/assets/textures/blocks/arena_glass.png',
  'blocks/sea_lantern.png':        null,
  'blocks/glowstone.png':          null,
  'blocks/spruce_log.png':         null,
  'blocks/gold_block.png':         null,
  'blocks/obsidian.png':           null,
  'blocks/dark_prismarine.png':    null,
  'blocks/blackstone.png':         null,
  'blocks/oak_leaves.png':         null,
  'skins/fighter_cobalt.png':      '/assets/textures/skins/fighter_cobalt.png',
  'skins/fighter_crimson.png':     '/assets/textures/skins/fighter_crimson.png',
  'skins/fighter_classic.png':     '/assets/textures/skins/fighter_classic.png',
  'items/crystal_sword.png':       '/assets/textures/items/crystal_sword.png',
  'items/crystal_axe.png':         '/assets/textures/items/crystal_axe.png',
  'items/netherite_sword.png':     null,
  'items/netherite_axe.png':       null,
  'items/mace.png':                null,
  'items/wind_charge.png':         null,
  'items/ender_pearl.png':         null,
  'items/golden_apple.png':        null,
  'items/totem.png':               null,
  'items/elytra_item.png':         null,
  'items/netherite_chestplate.png':null,
  'items/wooden_bow.png':          '/assets/textures/items/wooden_bow.png',
  'items/crossbow.png':            '/assets/textures/items/crossbow.png',
  'items/splash_potion.png':       '/assets/textures/items/splash_potion.png',
  'items/golden_carrot.png':       '/assets/textures/items/golden_carrot.png',
  'items/shield_front.png':        '/assets/textures/items/shield_front.png',
  'entity/elytra.png':             null,
  'armor/crystal_armor.png':       '/assets/textures/armor/crystal_armor.png',
  'armor/crystal_leggings.png':    null,
  'armor/netherite_armor.png':     null,
  'armor/netherite_leggings.png':  null,
  'hud/heart_full.png':            '/assets/textures/hud/heart_full.png',
  'hud/heart_half.png':            '/assets/textures/hud/heart_half.png',
  'hud/heart_empty.png':           '/assets/textures/hud/heart_empty.png',
  'particles/crit_star.png':       '/assets/textures/particles/crit_star.png',
};

const ARENA_THEMES = {
  stone: {
    floor: 'blocks/polished_stone.png',
    inlay: 'blocks/chiseled_stone.png',
    border: 'blocks/stone_bricks.png',
    wall: 'blocks/stone_bricks.png',
    pillar: 'blocks/chiseled_stone.png',
    trim: 'blocks/polished_deepslate.png',
    lamp: 'blocks/sea_lantern.png',
    lampColor: 0xbae6fd,
    bannerA: 0x2563eb,
    bannerB: 0xdc2626,
    accentHex: 0x38bdf8,
    hasTrees: true,
    defaultTime: 'day',
  },
  deepslate: {
    floor: 'blocks/polished_deepslate.png',
    inlay: 'blocks/blackstone.png',
    border: 'blocks/deepslate_tiles.png',
    wall: 'blocks/blackstone.png',
    pillar: 'blocks/obsidian.png',
    trim: 'blocks/gold_block.png',
    lamp: 'blocks/sea_lantern.png',
    lampColor: 0x7dd3fc,
    bannerA: 0x6366f1,
    bannerB: 0xf43f5e,
    accentHex: 0xa855f7,
    hasTrees: false,
    defaultTime: 'sunset',
  },
  quartz: {
    floor: 'blocks/quartz_tile.png',
    inlay: 'blocks/dark_prismarine.png',
    border: 'blocks/quartz_pillar.png',
    wall: 'blocks/quartz_pillar.png',
    pillar: 'blocks/dark_prismarine.png',
    trim: 'blocks/gold_block.png',
    lamp: 'blocks/sea_lantern.png',
    lampColor: 0x99f6e4,
    bannerA: 0x0284c7,
    bannerB: 0xe11d48,
    accentHex: 0x2dd4bf,
    hasTrees: true,
    defaultTime: 'day',
  },
  meadow: {
    floor: 'blocks/wood_planks.png',
    inlay: 'blocks/chiseled_stone.png',
    border: 'blocks/spruce_log.png',
    wall: 'blocks/stone_bricks.png',
    pillar: 'blocks/spruce_log.png',
    trim: 'blocks/wood_planks.png',
    lamp: 'blocks/glowstone.png',
    lampColor: 0xfde68a,
    bannerA: 0x0ea5e9,
    bannerB: 0xea580c,
    accentHex: 0xf59e0b,
    hasTrees: true,
    defaultTime: 'day',
  },
};

const KIT_DEFAULT_THEME = {
  sword: 'stone',
  axe: 'meadow',
  diapot: 'quartz',
  mace: 'deepslate',
  stun_showcase: 'deepslate',
};

const LIGHTING_PRESETS = {
  day: {
    bg: 0x7cb8ff, skyTop: 0x2563eb, skyMid: 0x74b9ff, skyHorizon: 0xdbeafe,
    fog: 0xbcdcfb, sun: 0xfff8e7, sunInt: 1.55, hemiSky: 0xb8dcff, hemiGnd: 0x475569, hemiInt: 0.82,
    sunPos: [0.55, 0.72, 0.42], sunColor: 0xfffbeb, cloudColor: 0xffffff, cloudOpacity: 0.88,
  },
  sunset: {
    bg: 0x3b234d, skyTop: 0x262063, skyMid: 0x8b46c4, skyHorizon: 0xfb923c,
    fog: 0x7c4564, sun: 0xffba75, sunInt: 1.85, hemiSky: 0xfed7aa, hemiGnd: 0x332b4d, hemiInt: 0.96,
    sunPos: [-0.68, 0.34, -0.64], sunColor: 0xffedd5, cloudColor: 0xfed7aa, cloudOpacity: 0.84,
  },
  night: {
    bg: 0x070d1f, skyTop: 0x020617, skyMid: 0x0f172a, skyHorizon: 0x1e293b,
    fog: 0x0d1528, sun: 0x93c5fd, sunInt: 0.95, hemiSky: 0x3b5284, hemiGnd: 0x0f172a, hemiInt: 0.65,
    sunPos: [0.48, 0.68, -0.55], sunColor: 0xe0f2fe, cloudColor: 0x334155, cloudOpacity: 0.65,
  },
};

// Active texture URL table (updated live when a user uploads a .zip pack or .png skin)
const activeTexUrls = { ...DEFAULT_TEXTURES };
const texLoader = new THREE.TextureLoader();
const sound = new SoundEngine();

function makeProceduralBlockTexture(key, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  const rng = (i) => ((Math.sin(i * 127.1 + key.length * 31.7) * 43758.5453) % 1 + 1) % 1;

  if (key === 'blocks/sea_lantern.png') {
    ctx.fillStyle = '#a5d8dd';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#e0fbfc';
    ctx.fillRect(2, 2, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(4, 4, 8, 8);
    ctx.strokeStyle = '#5c9ead';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 15, 15);
  } else if (key === 'blocks/glowstone.png') {
    ctx.fillStyle = '#b4742a';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 2) {
      for (let x = 0; x < 16; x += 2) {
        const v = rng(x + y * 16);
        ctx.fillStyle = v > 0.62 ? '#fff4b8' : (v > 0.32 ? '#f5b942' : '#8a5219');
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else if (key === 'blocks/spruce_log.png') {
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const v = rng(x * 7 + Math.floor(y / 3));
        ctx.fillStyle = v > 0.65 ? '#4a321e' : (v > 0.3 ? '#3b2615' : '#2c1c0f');
        ctx.fillRect(x, y, 1, 1);
      }
    }
  } else if (key === 'blocks/gold_block.png') {
    ctx.fillStyle = '#f5c518';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(2, 2, 5, 5);
    ctx.strokeStyle = '#b45309';
    ctx.strokeRect(0.5, 0.5, 15, 15);
  } else if (key === 'blocks/obsidian.png') {
    ctx.fillStyle = '#120c1f';
    ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 42; i++) {
      const x = Math.floor(rng(i * 3) * 15);
      const y = Math.floor(rng(i * 5 + 1) * 15);
      ctx.fillStyle = i % 3 === 0 ? '#3b1f5e' : '#1f1333';
      ctx.fillRect(x, y, 2, 2);
    }
  } else if (key === 'blocks/dark_prismarine.png') {
    ctx.fillStyle = '#264d47';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 2) {
      for (let x = 0; x < 16; x += 2) {
        ctx.fillStyle = ((x + y) % 4 === 0) ? '#346960' : '#1c3b36';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else if (key === 'blocks/blackstone.png') {
    ctx.fillStyle = '#25222b';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#18151d';
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 8, 16, 1);
    ctx.fillRect(7, 0, 1, 8);
    ctx.fillRect(15, 8, 1, 8);
    ctx.fillStyle = '#332f3d';
    ctx.fillRect(1, 1, 5, 2);
    ctx.fillRect(9, 9, 5, 2);
  } else if (key === 'blocks/oak_leaves.png') {
    ctx.fillStyle = '#2e6b27';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 2) {
      for (let x = 0; x < 16; x += 2) {
        const v = rng(x * 13 + y * 5);
        ctx.fillStyle = v > 0.65 ? '#4ea33b' : (v > 0.3 ? '#3b822d' : '#1f4d1a');
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function loadPixelTexture(url, repeatX = 1, repeatY = 1, cropSquareFrame = false) {
  const applyRepeat = (t) => {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
    }
    return t;
  };
  if (cropSquareFrame) {
    // Auto-crop animated vertical Minecraft spritesheets (e.g. 16x80 sea_lantern.png) to frame 0 (16x16)
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tex = applyRepeat(new THREE.CanvasTexture(canvas));
    loadImageEl(url).then((img) => {
      const sz = Math.min(img.width, img.height);
      canvas.width = sz;
      canvas.height = sz;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, sz, sz);
      ctx.drawImage(img, 0, 0, sz, sz, 0, 0, sz, sz);
      tex.needsUpdate = true;
    }).catch(() => {});
    return tex;
  }
  const tex = texLoader.load(url);
  return applyRepeat(tex);
}

function loadBlockTexture(key, repeatX = 1, repeatY = 1) {
  const url = activeTexUrls[key];
  if (url) return loadPixelTexture(url, repeatX, repeatY, true);
  return makeProceduralBlockTexture(key, repeatX, repeatY);
}

/**
 * Load an armor texture and automatically composite standard 64x32 Minecraft armor
 * (humanoid layer 1 + optional leggings layer 2) onto an in-memory 64x64 CanvasTexture
 * so all 4 armor pieces (helmet, chestplate, both arms, leggings, both boots) map cleanly.
 */
function loadImageEl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function loadArmorTexture(layer1Url, layer2Url = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  Promise.all([
    loadImageEl(layer1Url),
    layer2Url ? loadImageEl(layer2Url).catch(() => null) : Promise.resolve(null),
  ]).then(([img1, img2]) => {
    ctx.clearRect(0, 0, 64, 64);
    if (img1.width === img1.height) {
      // Built-in 64x64 unified armor atlas
      ctx.drawImage(img1, 0, 0, 64, 64);
    } else {
      // Standard 64x32 Minecraft armor atlas (layer 1: helmet/chest/arms/boots, layer 2: belt/leggings)
      const sw = img1.width / 64;
      const sh = img1.height / 32;
      if (img2) {
        const lsw = img2.width / 64;
        const lsh = img2.height / 32;
        // Leggings torso belt -> torso (16,16,24,16)
        ctx.drawImage(img2, 16 * lsw, 16 * lsh, 24 * lsw, 16 * lsh, 16, 16, 24, 16);
        // Leggings legs -> R-Leg (0,16,16,16) and L-Leg (16,48,16,16)
        ctx.drawImage(img2, 0, 16 * lsh, 16 * lsw, 16 * lsh, 0, 16, 16, 16);
        ctx.drawImage(img2, 0, 16 * lsh, 16 * lsw, 16 * lsh, 16, 48, 16, 16);
      }
      // Layer 1 top half directly: Helmet (0,0), Chest (16,16), R-Arm (40,16), R-Boot (0,16)
      ctx.drawImage(img1, 0, 0, img1.width, img1.height, 0, 0, 64, 32);
      // Mirror R-Arm (40,16,16,16) -> L-Arm (32,48,16,16) & R-Boot (0,16,16,16) -> L-Boot (16,48,16,16)
      ctx.drawImage(img1, 40 * sw, 16 * sh, 16 * sw, 16 * sh, 32, 48, 16, 16);
      ctx.drawImage(img1, 0, 16 * sh, 16 * sw, 16 * sh, 16, 48, 16, 16);
    }
    tex.needsUpdate = true;
  }).catch(() => {});

  return tex;
}

/**
 * Load Shield texture: auto-crops the 12x22 front plank+iron face from a standard 64x64
 * Minecraft shield_base_nopattern.png atlas, or uses built-in non-square shield textures directly.
 */
function loadShieldTexture(url) {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 44;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  loadImageEl(url).then((img) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (img.width === img.height && img.width >= 64) {
      const s = img.width / 64;
      ctx.drawImage(img, 1 * s, 1 * s, 12 * s, 22 * s, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, canvas.width, canvas.height);
    }
    tex.needsUpdate = true;
  }).catch(() => {});
  return tex;
}

/**
 * Load Elytra wing texture: crops the iconic 12x20 wing silhouette at (34, 2) from a standard
 * 64x32 Minecraft wings/elytra.png atlas, optionally mirrored for the opposite wing.
 */
function loadElytraWingTexture(url, flipX = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 40;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  loadImageEl(url).then((img) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    if (flipX) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    const sx = img.width / 64;
    const sy = img.height / 32;
    ctx.drawImage(img, 34 * sx, 2 * sy, 12 * sx, 20 * sy, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    tex.needsUpdate = true;
  }).catch(() => {});
  return tex;
}

/**
 * Create a BoxGeometry with exact 64x64 humanoid voxel UV mapping.
 * Unit scale: 1 pixel = (1 / 16) * 0.9375 blocks.
 */
const PX = (1.0 / 16.0) * 0.9375;

function makeHumanoidBox(pw, ph, pd, u, v, inflate = 0.0) {
  const geom = new THREE.BoxGeometry(pw * PX + inflate * 2, ph * PX + inflate * 2, pd * PX + inflate * 2);
  const uv = geom.attributes.uv;

  const setFace = (faceIdx, px, py, w, h) => {
    const u0 = px / 64.0;
    const u1 = (px + w) / 64.0;
    const v1 = 1.0 - py / 64.0;
    const v0 = 1.0 - (py + h) / 64.0;
    const o = faceIdx * 4;
    uv.setXY(o + 0, u0, v1);
    uv.setXY(o + 1, u1, v1);
    uv.setXY(o + 2, u0, v0);
    uv.setXY(o + 3, u1, v0);
  };

  // Three.js BoxGeometry face order: +X (char left), -X (char right), +Y (top), -Y (bot), +Z (front), -Z (back)
  setFace(0, u + pd + pw,      v + pd, pd, ph);
  setFace(1, u,                v + pd, pd, ph);
  setFace(2, u + pd,           v,      pw, pd);
  setFace(3, u + pd + pw,      v,      pw, pd);
  setFace(4, u + pd,           v + pd, pw, ph);
  setFace(5, u + pd + pw + pd, v + pd, pw, ph);
  uv.needsUpdate = true;
  return geom;
}

/**
 * Build a complete articulated 3D voxel fighter (head, torso, limbs, armor shell, crystal sword,
 * team ring, F3+B hitbox, 3.0-block reach ray, velocity arrow).
 */
function createFighterRig(skinUrl, armorUrl, swordUrl, teamColorHex) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshLambertMaterial({
    map: loadPixelTexture(skinUrl),
    alphaTest: 0.1,
  });
  const armorMat = new THREE.MeshLambertMaterial({
    map: loadArmorTexture(armorUrl, activeTexUrls['armor/crystal_leggings.png']),
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });

  // Hierarchical rig:
  //   root (world x, y, z)
  //    └─ yawRoot (body heading yaw)
  //        └─ bodyRoot (centered at hip/mid-body y = CENTER_Y so Elytra pitch/roll pivots cleanly!)
  const CENTER_Y = 0.85;
  const yawRoot = new THREE.Group();
  root.add(yawRoot);

  const bodyRoot = new THREE.Group();
  bodyRoot.rotation.order = 'YXZ';
  bodyRoot.position.set(0, CENTER_Y, 0);
  yawRoot.add(bodyRoot);

  const addLimb = (pw, ph, pd, u, v, pivotPos, meshOffset, hasArmor = true) => {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    const basePos = [pivotPos[0], pivotPos[1] - CENTER_Y, pivotPos[2]];
    pivot.position.set(...basePos);
    const mesh = new THREE.Mesh(makeHumanoidBox(pw, ph, pd, u, v, 0), skinMat);
    mesh.position.set(...meshOffset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);
    let armorMesh = null;
    if (hasArmor) {
      armorMesh = new THREE.Mesh(makeHumanoidBox(pw, ph, pd, u, v, 0.024), armorMat);
      armorMesh.position.set(...meshOffset);
      armorMesh.castShadow = true;
      pivot.add(armorMesh);
    }
    bodyRoot.add(pivot);
    return { pivot, mesh, armorMesh, basePos };
  };

  // Legs: 4x12x4 px, hip at y = 12*PX
  const legH = 12 * PX;
  const bodyH = 12 * PX;
  const rLeg = addLimb(4, 12, 4, 0, 16,  [-2 * PX, legH, 0], [0, -legH / 2, 0]);
  const lLeg = addLimb(4, 12, 4, 16, 48, [ 2 * PX, legH, 0], [0, -legH / 2, 0]);
  // Torso: 8x12x4 px
  const torso = addLimb(8, 12, 4, 16, 16, [0, legH + bodyH / 2, 0], [0, 0, 0]);
  // Arms: 4x12x4 px (shoulder at y = 24*PX, x = ±6*PX)
  const rArm = addLimb(4, 12, 4, 40, 16, [-6 * PX, legH + bodyH - 2 * PX, 0], [0, -4 * PX, 0]);
  const lArm = addLimb(4, 12, 4, 32, 48, [ 6 * PX, legH + bodyH - 2 * PX, 0], [0, -4 * PX, 0]);
  // Head: 8x8x8 px (neck at y = 24*PX)
  const head = addLimb(8, 8, 8, 0, 0, [0, legH + bodyH, 0], [0, 4 * PX, 0]);

  // Dynamic Mainhand Item in Right Hand (swaps cleanly across Sword, Axe, Crossbow, Bow, Potion, Carrot)
  const itemTexCache = {
    sword:      loadPixelTexture(swordUrl),
    axe:        loadPixelTexture(activeTexUrls['items/crystal_axe.png']),
    neth_sword: null,
    neth_axe:   null,
    mace:       null,
    wind_charge:null,
    firework:   null,
    ender_pearl:null,
    gapple:     null,
    elytra_item:null,
    neth_chest: null,
    bow:        loadPixelTexture(activeTexUrls['items/wooden_bow.png']),
    crossbow:   loadPixelTexture(activeTexUrls['items/crossbow.png']),
    potion:     loadPixelTexture(activeTexUrls['items/splash_potion.png']),
    carrot:     loadPixelTexture(activeTexUrls['items/golden_carrot.png']),
  };
  const swordMat = new THREE.MeshBasicMaterial({
    map: itemTexCache.sword,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  const swordMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), swordMat);
  swordMesh.position.set(0.0, -0.38, 0.35);
  swordMesh.rotation.set(0, -Math.PI * 0.5, -0.26);
  rArm.pivot.add(swordMesh);

  // 3D Mace Mesh (Heavy Core + Breeze Rod handle, shown in ElyMace kit on slots 2 & 3)
  const maceGroup = new THREE.Group();
  const maceRod = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.62, 0.07),
    new THREE.MeshLambertMaterial({ color: 0x93c5fd })
  );
  maceRod.position.set(0, 0.16, 0);
  const maceHeadMat = new THREE.MeshLambertMaterial({ color: 0x334155, emissive: 0x1d4ed8, emissiveIntensity: 0.35 });
  const maceHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), maceHeadMat);
  maceHead.position.set(0, 0.52, 0);
  maceHead.castShadow = true;
  maceGroup.add(maceRod, maceHead);
  maceGroup.position.set(0.0, -0.36, 0.18);
  maceGroup.rotation.set(0.95, 0, 0);
  maceGroup.visible = false;
  rArm.pivot.add(maceGroup);

  // 3D Elytra Wings on Back of Torso (fold neatly when walking, spread into swept V-wing when gliding!)
  const elytraMatL = new THREE.MeshLambertMaterial({ color: 0x94a3b8, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const elytraMatR = new THREE.MeshLambertMaterial({ color: 0x94a3b8, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const elytraL = new THREE.Group();
  elytraL.rotation.order = 'ZYX';
  elytraL.position.set(0.06, 0.34, -0.14);
  const wingGeoL = new THREE.BoxGeometry(0.46, 0.94, 0.035);
  const wingMeshL = new THREE.Mesh(wingGeoL, elytraMatL);
  wingMeshL.position.set(0.18, -0.44, -0.02);
  wingMeshL.castShadow = true;
  elytraL.add(wingMeshL);

  const elytraR = new THREE.Group();
  elytraR.rotation.order = 'ZYX';
  elytraR.position.set(-0.06, 0.34, -0.14);
  const wingMeshR = new THREE.Mesh(wingGeoL, elytraMatR);
  wingMeshR.position.set(-0.18, -0.44, -0.02);
  wingMeshR.castShadow = true;
  elytraR.add(wingMeshR);

  const elytraGroup = new THREE.Group();
  elytraGroup.add(elytraL, elytraR);
  elytraGroup.visible = false;
  torso.pivot.add(elytraGroup);

  // 3D Offhand Shield on Left Arm (visible in Axe & Mace kits; raises across chest when blocking!)
  const shieldMat = new THREE.MeshLambertMaterial({
    map: loadShieldTexture(activeTexUrls['items/shield_front.png']),
    transparent: true,
    opacity: 1.0,
  });
  const shieldMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.74, 0.07), shieldMat);
  shieldMesh.position.set(0.16, -0.36, 0.16);
  shieldMesh.rotation.set(0, -Math.PI * 0.38, 0);
  shieldMesh.castShadow = true;
  shieldMesh.visible = false;
  lArm.pivot.add(shieldMesh);

  // Offhand Totem of Undying: real Minecraft Totem sprite when loaded, else 3D golden fallback box
  const totemGroup = new THREE.Group();
  const totemBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.34, 0.08),
    new THREE.MeshLambertMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.25 })
  );
  const totemEyes = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.06, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  totemEyes.position.set(0, 0.08, 0);
  totemGroup.add(totemBody, totemEyes);
  totemGroup.position.set(0.06, -0.36, 0.22);
  totemGroup.visible = false;
  lArm.pivot.add(totemGroup);

  const totemSpriteMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const totemSpriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), totemSpriteMat);
  totemSpriteMesh.position.set(0.04, -0.36, 0.28);
  totemSpriteMesh.rotation.set(0, Math.PI * 0.35, 0.12);
  totemSpriteMesh.visible = false;
  lArm.pivot.add(totemSpriteMesh);

  // Ground-pinned team ring + soft drop-shadow + vertical altitude tether (stays on floor y=0 when airborne!)
  const groundMarker = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.36, 0.44, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: teamColorHex, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const teamRing = new THREE.Mesh(ringGeo, ringMat);
  teamRing.position.y = 0.035;
  groundMarker.add(teamRing);

  const shadowGeo = new THREE.CircleGeometry(0.35, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
  groundShadow.position.y = 0.025;
  groundMarker.add(groundShadow);

  const altGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0, 1.0, 0),
  ]);
  const altLine = new THREE.Line(
    altGeo,
    new THREE.LineBasicMaterial({ color: teamColorHex, transparent: true, opacity: 0.45 })
  );
  altLine.visible = false;
  groundMarker.add(altLine);

  // F3+B Exact Hitbox Wireframe (0.6 x 1.8 x 0.6)
  const hbGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 1.8, 0.6));
  const hbMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  const hitbox = new THREE.LineSegments(hbGeo, hbMat);
  hitbox.position.y = 0.9;
  hitbox.visible = false;
  root.add(hitbox);

  // 3.0-block exact survival reach ray
  const reachGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 3.0),
  ]);
  const reachMat = new THREE.LineBasicMaterial({ color: teamColorHex, transparent: true, opacity: 0.55 });
  const reachRay = new THREE.Line(reachGeo, reachMat);
  reachRay.position.y = 1.62;
  root.add(reachRay);

  // Velocity / Knockback debug arrow
  const velArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1.0, 0), 1.0, 0xfbbf24);
  velArrow.visible = false;
  root.add(velArrow);

  const armorMeshes = [rLeg.armorMesh, lLeg.armorMesh, torso.armorMesh, rArm.armorMesh, lArm.armorMesh, head.armorMesh];

  return {
    root,
    yawRoot,
    bodyRoot,
    centerY: CENTER_Y,
    groundMarker,
    groundShadow,
    altLine,
    skinMat,
    armorMat,
    diamondArmorTex: armorMat.map,
    netheriteArmorTex: null,
    activeArmorKit: 'diamond',
    swordMat,
    swordMesh,
    maceGroup,
    maceHeadMat,
    elytraGroup,
    elytraMatL,
    elytraMatR,
    elytraL,
    elytraR,
    shieldMat,
    shieldMesh,
    totemGroup,
    totemSpriteMat,
    totemSpriteMesh,
    hasTotemTex: false,
    itemTexCache,
    activeItemKey: 'sword',
    armorMeshes,
    rLeg, lLeg, torso, rArm, lArm, head,
    hitbox,
    reachRay,
    velArrow,
    walkPhase: 0,
    swingTimer: 0,
    stepTimer: 0,
    bodyYaw: 0,
    bodyYawInit: false,
    glideBlend: 0,
    crouchBlend: 0,
    blockBlend: 0,
    wingOpen: 0,
    glidePitch: Math.PI * 0.5,
    glideRoll: 0,
    eatPhase: 0,
  };
}

// ============================================================================
// Scene, Lighting, Arena & Particle System
// ============================================================================
const viewport = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 800);
camera.position.set(0, 14.0, 26.0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 1.8, 0);

const hemiLight = new THREE.HemisphereLight(0xb8dcff, 0x475569, 0.82);
scene.add(hemiLight);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
rimLight.position.set(-45, 36, -40);
scene.add(rimLight);

const sunLight = new THREE.DirectionalLight(0xfff8e7, 1.55);
sunLight.position.set(45, 72, 35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 260;
const sc = 38;
sunLight.shadow.camera.left = -sc;
sunLight.shadow.camera.right = sc;
sunLight.shadow.camera.top = sc;
sunLight.shadow.camera.bottom = -sc;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);

// Gradient Minecraft Sky Dome + Voxel Sun/Moon
const skyUniforms = {
  uTopColor:     { value: new THREE.Color(0x2563eb) },
  uMidColor:     { value: new THREE.Color(0x74b9ff) },
  uHorizonColor: { value: new THREE.Color(0xdbeafe) },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(580, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, -0.1, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
        col = mix(col, uTopColor, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
scene.add(skyDome);

const sunMesh = new THREE.Mesh(
  new THREE.BoxGeometry(26, 26, 2),
  new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
);
scene.add(sunMesh);

// Drifting Minecraft Voxel Clouds (InstancedMesh)
const cloudGroup = new THREE.Group();
scene.add(cloudGroup);
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, fog: true });
const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
const cloudData = [];
let cloudMesh = null;
function rebuildClouds(cloudY = 66, spread = 240) {
  cloudGroup.clear();
  cloudData.length = 0;
  const count = 42;
  cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.37;
    const rad = spread * (0.22 + ((i * 37) % 100) / 115);
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    const cy = cloudY + ((i % 3) - 1) * 4.5;
    const sx = 12 + (i * 7) % 20;
    const sz = 8 + (i * 11) % 14;
    const sy = 2.6 + (i % 2) * 1.1;
    cloudData.push({ cx, cy, cz, sx, sy, sz, speed: 0.55 + (i % 4) * 0.18, spread });
    dummy.position.set(cx, cy, cz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cloudMesh.setMatrixAt(i, dummy.matrix);
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
  cloudGroup.add(cloudMesh);
}
rebuildClouds(66, 240);

let currentLighting = 'day';
let userLightingOverride = false;
let currentArenaHalf = 30;
let currentArenaHeight = 24;

function updateFogForArena() {
  const L = LIGHTING_PRESETS[currentLighting] || LIGHTING_PRESETS.day;
  const near = Math.max(85, currentArenaHalf * 2.6);
  const far  = Math.max(260, currentArenaHalf * 6.8);
  scene.fog = new THREE.Fog(L.fog, near, far);
}

function applyLighting(presetKey) {
  currentLighting = presetKey;
  const selTimeEl = document.getElementById('sel-time');
  if (selTimeEl && selTimeEl.value !== presetKey) selTimeEl.value = presetKey;
  const L = LIGHTING_PRESETS[presetKey] || LIGHTING_PRESETS.day;
  scene.background = new THREE.Color(L.bg);
  skyUniforms.uTopColor.value.setHex(L.skyTop);
  skyUniforms.uMidColor.value.setHex(L.skyMid);
  skyUniforms.uHorizonColor.value.setHex(L.skyHorizon);
  updateFogForArena();
  sunLight.color.setHex(L.sun);
  sunLight.intensity = L.sunInt;
  const sDist = Math.max(85, currentArenaHalf * 1.9);
  sunLight.position.set(L.sunPos[0] * sDist, Math.max(48, L.sunPos[1] * sDist), L.sunPos[2] * sDist);
  sunMesh.position.set(L.sunPos[0] * 420, Math.max(95, L.sunPos[1] * 420), L.sunPos[2] * 420);
  sunMesh.lookAt(0, 0, 0);
  sunMesh.material.color.setHex(L.sunColor);
  hemiLight.color.setHex(L.hemiSky);
  hemiLight.groundColor.setHex(L.hemiGnd);
  hemiLight.intensity = L.hemiInt;
  cloudMat.color.setHex(L.cloudColor);
  cloudMat.opacity = L.cloudOpacity;
}
applyLighting('day');

// ============================================================================
// Pure 1x1x1 Voxel Kit-Adaptive Minecraft Tournament Stadium Builder
// Zero overlapping faces (no Z-fighting), zero stretched textures (1:1 texels)
// ============================================================================
const arenaGroup = new THREE.Group();
scene.add(arenaGroup);

const arenaMats = {
  floor:   new THREE.MeshLambertMaterial(),
  inlay:   new THREE.MeshLambertMaterial(),
  border:  new THREE.MeshLambertMaterial(),
  wall:    new THREE.MeshLambertMaterial(),
  pillar:  new THREE.MeshLambertMaterial(),
  trim:    new THREE.MeshLambertMaterial(),
  lamp:    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  glass:   new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.24, depthWrite: false }),
  leaves:  new THREE.MeshLambertMaterial({ color: 0x86d672 }),
  log:     new THREE.MeshLambertMaterial(),
  apronNS: new THREE.MeshLambertMaterial(),
  apronEW: new THREE.MeshLambertMaterial(),
  bannerA: new THREE.MeshLambertMaterial({ color: 0x2563eb }),
  bannerB: new THREE.MeshLambertMaterial({ color: 0xdc2626 }),
};

const unitCubeGeo = new THREE.BoxGeometry(1, 1, 1);
const unitTileGeo = new THREE.PlaneGeometry(1, 1);
unitTileGeo.rotateX(-Math.PI / 2);

let currentKit = 'sword';
let currentThemeMode = 'auto'; // 'auto' | 'stone' | 'deepslate' | 'quartz' | 'meadow'
function resolveActiveTheme() {
  if (currentThemeMode !== 'auto' && ARENA_THEMES[currentThemeMode]) return currentThemeMode;
  return KIT_DEFAULT_THEME[currentKit] || 'stone';
}

function refreshArenaTextures() {
  const tKey = resolveActiveTheme();
  const th = ARENA_THEMES[tKey] || ARENA_THEMES.stone;
  const hx = Math.max(8, Math.round(currentArenaHalf));
  const isMaceScale = (hx >= 40 || currentArenaHeight >= 60);
  const outerSpan = (hx + 10) * 2;
  const pad = isMaceScale ? 60 : 40;
  const apronKey = isMaceScale ? th.inlay : 'blocks/meadow_turf.png';

  // Every voxel & floor tile material uses exact 1x1 repeat (1 block = 16x16 px)
  arenaMats.floor.map   = loadBlockTexture(th.floor, 1, 1);
  arenaMats.inlay.map   = loadBlockTexture(th.inlay, 1, 1);
  arenaMats.border.map  = loadBlockTexture(th.border, 1, 1);
  arenaMats.wall.map    = loadBlockTexture(th.wall, 1, 1);
  arenaMats.pillar.map  = loadBlockTexture(th.pillar, 1, 1);
  arenaMats.trim.map    = loadBlockTexture(th.trim, 1, 1);
  arenaMats.lamp.map    = loadBlockTexture(th.lamp, 1, 1);
  arenaMats.lamp.color.setHex(th.lampColor || 0xffffff);
  arenaMats.glass.map   = loadBlockTexture('blocks/arena_glass.png', 1, 1);
  arenaMats.leaves.map  = loadBlockTexture('blocks/oak_leaves.png', 1, 1);
  arenaMats.log.map     = loadBlockTexture('blocks/spruce_log.png', 1, 1);
  // Outer non-overlapping ground strips with exact 1:1 block tiling
  arenaMats.apronNS.map = loadBlockTexture(apronKey, outerSpan + pad * 2, pad);
  arenaMats.apronEW.map = loadBlockTexture(apronKey, pad, outerSpan);
  arenaMats.bannerA.color.setHex(th.bannerA || 0x2563eb);
  arenaMats.bannerB.color.setHex(th.bannerB || 0xdc2626);
  Object.values(arenaMats).forEach((m) => (m.needsUpdate = true));
}

function buildArena(halfX = 30, halfZ = 30, arenaHeight = 24) {
  const hx = Math.max(8, Math.round(halfX));
  const hz = Math.max(8, Math.round(halfZ));
  currentArenaHalf = hx;
  currentArenaHeight = arenaHeight;
  const tKey = resolveActiveTheme();
  const th = ARENA_THEMES[tKey] || ARENA_THEMES.stone;
  if (!userLightingOverride && th.defaultTime && currentLighting !== th.defaultTime) {
    applyLighting(th.defaultTime);
  } else {
    updateFogForArena();
  }

  // Fit shadow frustum cleanly to playable stadium
  const scDyn = Math.min(hx + 12, 72);
  sunLight.shadow.camera.left = -scDyn;
  sunLight.shadow.camera.right = scDyn;
  sunLight.shadow.camera.top = scDyn;
  sunLight.shadow.camera.bottom = -scDyn;
  sunLight.shadow.camera.far = Math.max(240, arenaHeight * 2.5);
  sunLight.shadow.camera.updateProjectionMatrix();

  arenaGroup.clear();
  const isMaceScale = (hx >= 40 || arenaHeight >= 60);

  // --------------------------------------------------------------------------
  // 1. PURE 1x1 VOXEL FLOOR GRID (exact y = 0.0, 1 tile per integer cell -> 0 Z-fighting!)
  // --------------------------------------------------------------------------
  const floorBuckets = new Map();
  const addFloorTile = (mat, ix, iz) => {
    let arr = floorBuckets.get(mat);
    if (!arr) { arr = []; floorBuckets.set(mat, arr); }
    arr.push(ix + 0.5, iz + 0.5);
  };

  const centerRad = isMaceScale ? 5 : 4;
  const spawnOff  = isMaceScale ? 14 : 8;
  const lampStep  = isMaceScale ? 12 : 10;

  for (let ix = -hx; ix < hx; ix++) {
    // Even-symmetric integer distance from exact arena center (0, 0): 1, 2, 3...
    const dx = ix < 0 ? -ix : ix + 1;
    const isEdgeX = (ix === -hx || ix === hx - 1);
    const isTrackX = (ix === -hx + 1 || ix === hx - 2);
    for (let iz = -hz; iz < hz; iz++) {
      const dz = iz < 0 ? -iz : iz + 1;
      const isEdgeZ = (iz === -hz || iz === hz - 1);
      const isTrackZ = (iz === -hz + 1 || iz === hz - 2);
      const manhattan = dx + dz; // 2 at the 2x2 center core

      let mat = arenaMats.floor;

      // Perimeter glowing lamps & crisp 2-block stadium border frame
      if (isEdgeX || isEdgeZ) {
        const onLampX = isEdgeZ && !isEdgeX && ((ix + hx) % lampStep === Math.floor(lampStep / 2));
        const onLampZ = isEdgeX && !isEdgeZ && ((iz + hz) % lampStep === Math.floor(lampStep / 2));
        mat = (onLampX || onLampZ) ? arenaMats.lamp : arenaMats.border;
      } else if (isTrackX || isTrackZ) {
        mat = arenaMats.inlay;
      } else if (dx === 1 && dz === 1) {
        // Clean 2x2 glowing Minecraft Sea Lantern / Glowstone center core
        mat = arenaMats.lamp;
      } else if (manhattan <= centerRad + 1) {
        // Pure 1x1 voxel diamond duel centerpiece (zero polygons, zero stretch!)
        mat = (manhattan === centerRad + 1) ? arenaMats.border : arenaMats.inlay;
      } else if (
        (Math.abs(ix + spawnOff) <= 1 || Math.abs(ix - (spawnOff - 1)) <= 1) &&
        (iz >= -2 && iz <= 1)
      ) {
        // Clean 3x4 flush voxel team spawn pads (-X Cobalt, +X Crimson)
        const isBlueSide = (ix < 0);
        const cxPad = isBlueSide ? -spawnOff : (spawnOff - 1);
        const isPadBorder = (Math.abs(ix - cxPad) === 1 || iz === -2 || iz === 1);
        mat = isPadBorder ? (isBlueSide ? arenaMats.bannerA : arenaMats.bannerB) : arenaMats.inlay;
      }

      addFloorTile(mat, ix, iz);
    }
  }

  const dummy = new THREE.Object3D();
  for (const [mat, coords] of floorBuckets.entries()) {
    const count = coords.length / 2;
    const im = new THREE.InstancedMesh(unitTileGeo, mat, count);
    im.receiveShadow = true;
    im.castShadow = false;
    for (let i = 0; i < count; i++) {
      dummy.position.set(coords[i * 2], 0.0, coords[i * 2 + 1]);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    arenaGroup.add(im);
  }

  // 4 non-overlapping outer ground strips strictly outside the stadium (y = 0.0, 1:1 tiling, zero Z-fighting!)
  const outerX = hx + 10;
  const outerZ = hz + 10;
  const pad = isMaceScale ? 60 : 40;
  const addApronStrip = (w, d, cx, cz, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, 0.0, cz);
    m.receiveShadow = true;
    arenaGroup.add(m);
  };
  addApronStrip((outerX + pad) * 2, pad, 0, -(outerZ + pad * 0.5), arenaMats.apronNS);
  addApronStrip((outerX + pad) * 2, pad, 0,  (outerZ + pad * 0.5), arenaMats.apronNS);
  addApronStrip(pad, outerZ * 2, -(outerX + pad * 0.5), 0, arenaMats.apronEW);
  addApronStrip(pad, outerZ * 2,  (outerX + pad * 0.5), 0, arenaMats.apronEW);

  // --------------------------------------------------------------------------
  // 2. STRICT INTEGER 3D VOXEL GRID (1x1x1 cubes ONLY -> 0 overlap, 0 stretch!)
  // --------------------------------------------------------------------------
  // Key encodes integer (x, y, z) into a unique JS number (supports -256..255 in X/Z, -16..239 in Y)
  const voxels = new Map();
  const keyOf = (x, y, z) => (x + 256) + (z + 256) * 512 + (y + 16) * 262144;
  const setV = (mat, x, y, z) => {
    voxels.set(keyOf(x, y, z), { mat, x, y, z });
  };
  const fillHollowBox = (mat, x0, x1, y0, y1, z0, z1) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          if (x === x0 || x === x1 || z === z0 || z === z1 || y === y0 || y === y1) {
            setV(mat, x, y, z);
          }
        }
      }
    }
  };

  // A) Outer Perimeter Walls (strictly outside [-hx, hx-1] x [-hz, hz-1])
  const wallH   = isMaceScale ? 4 : 3;
  const glassH  = isMaceScale ? 5 : 3;
  const pilStep = isMaceScale ? 12 : 8;

  const placeWallColumn = (x, z, isPilaster) => {
    for (let y = 0; y < wallH; y++) {
      let m = arenaMats.wall;
      if (y === 0) m = arenaMats.border;
      else if (y === wallH - 1) m = arenaMats.trim;
      if (isPilaster) {
        m = (y === wallH - 2) ? arenaMats.lamp : (y === wallH - 1 ? arenaMats.trim : arenaMats.pillar);
      }
      setV(m, x, y, z);
    }
    if (isPilaster) {
      setV(arenaMats.pillar, x, wallH, z);
      setV(arenaMats.trim,   x, wallH + 1, z);
      for (let y = wallH + 2; y < wallH + glassH; y++) setV(arenaMats.glass, x, y, z);
    } else {
      for (let y = wallH; y < wallH + glassH; y++) setV(arenaMats.glass, x, y, z);
    }
    setV(arenaMats.trim, x, wallH + glassH, z);
  };

  for (let ix = -hx - 1; ix <= hx; ix++) {
    const isPil = Math.abs(ix) >= 5 && (((ix + hx) % pilStep) === 0);
    placeWallColumn(ix, -hz - 1, isPil);
    placeWallColumn(ix,  hz,     isPil);
  }
  for (let iz = -hz; iz < hz; iz++) {
    const isPil = Math.abs(iz) >= 5 && (((iz + hz) % pilStep) === 0);
    placeWallColumn(-hx - 1, iz, isPil);
    placeWallColumn( hx,     iz, isPil);
  }

  // B) 3 Stepped Outer Colosseum Spectator Seating Tiers (shell voxels only, grounded at y = 0!)
  const tierDefs = [
    { d0: 2, d1: 4, topY: 1, riserMat: arenaMats.border, treadMat: arenaMats.inlay },
    { d0: 5, d1: 7, topY: 3, riserMat: arenaMats.wall,   treadMat: arenaMats.wall },
    { d0: 8, d1: 10, topY: 5, riserMat: arenaMats.border, treadMat: arenaMats.inlay },
  ];
  for (const tr of tierDefs) {
    const minX = -hx - tr.d1;
    const maxX =  hx + tr.d1 - 1;
    const minZ = -hz - tr.d1;
    const maxZ =  hz + tr.d1 - 1;
    const inMinX = -hx - tr.d0;
    const inMaxX =  hx + tr.d0 - 1;
    const inMinZ = -hz - tr.d0;
    const inMaxZ =  hz + tr.d0 - 1;

    // Top tread surface (1 block thick at y = tr.topY)
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (x > inMinX && x < inMaxX && z > inMinZ && z < inMaxZ) continue;
        setV(tr.treadMat, x, tr.topY, z);
      }
    }
    // Inner riser face visible from inside arena
    for (let y = Math.max(0, tr.topY - 2); y < tr.topY; y++) {
      for (let x = inMinX; x <= inMaxX; x++) {
        setV(tr.riserMat, x, y, inMinZ);
        setV(tr.riserMat, x, y, inMaxZ);
      }
      for (let z = inMinZ + 1; z < inMaxZ; z++) {
        setV(tr.riserMat, inMinX, y, z);
        setV(tr.riserMat, inMaxX, y, z);
      }
    }
    // Outer backing wall on Tier 3 (down to y = 0) + parapet rail
    if (tr.d1 === 10) {
      for (let x = minX; x <= maxX; x++) {
        setV(arenaMats.trim, x, tr.topY + 1, minZ);
        setV(arenaMats.trim, x, tr.topY + 1, maxZ);
        for (let y = 0; y < tr.topY; y++) {
          setV(arenaMats.wall, x, y, minZ);
          setV(arenaMats.wall, x, y, maxZ);
        }
      }
      for (let z = minZ + 1; z < maxZ; z++) {
        setV(arenaMats.trim, minX, tr.topY + 1, z);
        setV(arenaMats.trim, maxX, tr.topY + 1, z);
        for (let y = 0; y < tr.topY; y++) {
          setV(arenaMats.wall, minX, y, z);
          setV(arenaMats.wall, maxX, y, z);
        }
      }
    }
  }

  // C) 4 Grand Mid-Wall Entry Archways (pure 1x1x1 voxel columns, lintel & banners!)
  const archH = isMaceScale ? 12 : 9;
  const archHalf = isMaceScale ? 4 : 3;
  const buildArch = (axis, sign, banMat) => {
    const baseD = (axis === 'z' ? hz : hx);
    const wLine = sign < 0 ? -baseD - 2 : baseD + 1;
    const put = (u, y, dOff, mat) => {
      if (axis === 'z') setV(mat, u, y, wLine + sign * dOff);
      else setV(mat, wLine + sign * dOff, y, u);
    };
    // Twin 2x2 voxel gate pillars
    for (const s of [-1, 1]) {
      const p0 = s < 0 ? -archHalf - 1 : archHalf;
      for (let du = 0; du < 2; du++) {
        for (let dd = 0; dd < 2; dd++) {
          for (let y = 0; y < archH; y++) {
            put(p0 + du, y, dd, (y === 0) ? arenaMats.border : arenaMats.pillar);
          }
          put(p0 + du, archH, dd, arenaMats.trim);
        }
      }
      put(p0 + (s < 0 ? 1 : 0), archH + 1, 0, arenaMats.lamp);
    }
    // Overhead voxel lintel & stepped crown
    for (let u = -archHalf - 1; u <= archHalf + 1; u++) {
      for (let dd = 0; dd < 2; dd++) {
        put(u, archH - 1, dd, arenaMats.wall);
        put(u, archH,     dd, arenaMats.trim);
      }
    }
    // Glowing keystone & voxel team banner drop (2 blocks wide, 3 blocks tall)
    put(-1, archH - 1, 0, arenaMats.lamp);
    put( 0, archH - 1, 0, arenaMats.lamp);
    for (let y = archH - 4; y <= archH - 2; y++) {
      put(-1, y, 1, banMat);
      put( 0, y, 1, banMat);
    }
  };
  buildArch('z', -1, arenaMats.bannerA);
  buildArch('z',  1, arenaMats.bannerB);
  buildArch('x', -1, arenaMats.bannerA);
  buildArch('x',  1, arenaMats.bannerB);

  // D) 4 Corner Towers (Sword/Axe/DiaPot: 15-block castles; ElyMace: 112-block Sky Spires!)
  const towerH = isMaceScale ? Math.min(Math.round(arenaHeight) - 8, 112) : 15;
  const corners = [
    { cx: -hx - 3, cz: -hz - 3 },
    { cx:  hx + 2, cz: -hz - 3 },
    { cx: -hx - 3, cz:  hz + 2 },
    { cx:  hx + 2, cz:  hz + 2 },
  ];
  for (const c of corners) {
    // 5x5 stepped base plinth (y = 0..2)
    fillHollowBox(arenaMats.border, c.cx - 2, c.cx + 2, 0, 2, c.cz - 2, c.cz + 2);
    // 3x3 hollow voxel tower shaft (y = 3..towerH-1)
    fillHollowBox(arenaMats.pillar, c.cx - 1, c.cx + 1, 3, towerH - 1, c.cz - 1, c.cz + 1);

    // ElyMace Sky Spires: glowing 5x5 voxel altitude rings every 20 blocks up to Y=100!
    if (isMaceScale) {
      for (let alt = 20; alt < towerH - 4; alt += 20) {
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            if (Math.abs(dx) !== 2 && Math.abs(dz) !== 2) continue;
            const isMidFace = (dx === 0 || dz === 0);
            setV(isMidFace ? arenaMats.lamp : arenaMats.trim, c.cx + dx, alt, c.cz + dz);
          }
        }
      }
    }

    // Crenellated 5x5 crown + glowing beacon top
    fillHollowBox(arenaMats.trim, c.cx - 2, c.cx + 2, towerH, towerH, c.cz - 2, c.cz + 2);
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -2], [0, 2], [-2, 0], [2, 0]]) {
      setV(arenaMats.pillar, c.cx + dx, towerH + 1, c.cz + dz);
    }
    // Central glowing lantern beacon & finial
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const isCorner = (Math.abs(dx) === 1 && Math.abs(dz) === 1);
        setV(isCorner ? arenaMats.trim : arenaMats.lamp, c.cx + dx, towerH + 1, c.cz + dz);
        setV(isCorner ? arenaMats.trim : arenaMats.lamp, c.cx + dx, towerH + 2, c.cz + dz);
      }
    }
    setV(arenaMats.trim,   c.cx, towerH + 3, c.cz);
    setV(arenaMats.pillar, c.cx, towerH + 4, c.cz);
    setV(arenaMats.lamp,   c.cx, towerH + 5, c.cz);
  }

  // E) Authentic 1x1x1 Voxel Trees (or Obsidian Obelisks) cleanly rooted on Tier 3 (y = 6)!
  const placeVoxelTree = (tx, tz) => {
    for (let y = 6; y <= 9; y++) setV(arenaMats.log, tx, y, tz);
    for (let y = 10; y <= 11; y++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          if (dx === 0 && dz === 0 && y === 10) setV(arenaMats.log, tx, y, tz);
          else setV(arenaMats.leaves, tx + dx, y, tz + dz);
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
        setV(arenaMats.leaves, tx + dx, 12, tz + dz);
      }
    }
    setV(arenaMats.leaves, tx, 13, tz);
  };

  const placeVoxelObelisk = (tx, tz) => {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        setV(arenaMats.trim, tx + dx, 6, tz + dz);
      }
    }
    for (let y = 7; y <= 11; y++) setV(arenaMats.pillar, tx, y, tz);
    setV(arenaMats.lamp, tx, 12, tz);
  };

  const decoStep = isMaceScale ? 24 : 14;
  const decoDist = 9; // Centered cleanly on Tier 3 tread (d0=8..d1=10)
  for (let p = -hx + 10; p <= hx - 10; p += decoStep) {
    if (Math.abs(p) < archHalf + 4) continue;
    const spots = [
      [p, -hz - decoDist],
      [p,  hz + decoDist - 1],
      [-hx - decoDist, p],
      [ hx + decoDist - 1, p],
    ];
    for (const [tx, tz] of spots) {
      if (th.hasTrees) placeVoxelTree(tx, tz);
      else placeVoxelObelisk(tx, tz);
    }
  }

  // Flush deduplicated 1x1x1 voxels into one InstancedMesh per material
  const voxelBuckets = new Map();
  for (const v of voxels.values()) {
    let arr = voxelBuckets.get(v.mat);
    if (!arr) { arr = []; voxelBuckets.set(v.mat, arr); }
    arr.push(v);
  }
  for (const [mat, list] of voxelBuckets.entries()) {
    const im = new THREE.InstancedMesh(unitCubeGeo, mat, list.length);
    const isOpaque = (mat !== arenaMats.glass && mat !== arenaMats.lamp);
    im.castShadow = isOpaque;
    im.receiveShadow = (mat !== arenaMats.lamp);
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      dummy.position.set(v.x + 0.5, v.y + 0.5, v.z + 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    arenaGroup.add(im);
  }

  // Position cloud deck cleanly above arena ceiling
  rebuildClouds(isMaceScale ? Math.max(arenaHeight + 16, 136) : 56, isMaceScale ? 320 : 190);
  refreshArenaTextures();
}
buildArena(30, 30, 24);

// Create Player 1 (Cobalt) & Player 2 (Crimson)
const rigs = [
  createFighterRig(activeTexUrls['skins/fighter_cobalt.png'],  activeTexUrls['armor/crystal_armor.png'], activeTexUrls['items/crystal_sword.png'], 0x38bdf8),
  createFighterRig(activeTexUrls['skins/fighter_crimson.png'], activeTexUrls['armor/crystal_armor.png'], activeTexUrls['items/crystal_sword.png'], 0xf87171),
];
scene.add(rigs[0].root);
scene.add(rigs[1].root);
scene.add(rigs[0].groundMarker);
scene.add(rigs[1].groundMarker);

// Crit & Hit Particle Pool
let particlesEnabled = true;
const particles = [];
let critSpriteMat = new THREE.SpriteMaterial({
  map: loadPixelTexture(activeTexUrls['particles/crit_star.png']),
  transparent: true,
});

function spawnParticles(x, y, z, isCrit, isSprintKb) {
  if (!particlesEnabled) return;
  const count = isCrit ? 14 : (isSprintKb ? 10 : 6);
  for (let i = 0; i < count; i++) {
    const mat = isCrit
      ? critSpriteMat.clone()
      : new THREE.SpriteMaterial({ color: isSprintKb ? 0x38bdf8 : 0xf87171, transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.9 + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.5);
    const scale = isCrit ? 0.24 : 0.14;
    sp.scale.set(scale, scale, 1);
    scene.add(sp);
    particles.push({
      sp,
      vx: (Math.random() - 0.5) * 4.2,
      vy: 1.5 + Math.random() * 3.0,
      vz: (Math.random() - 0.5) * 4.2,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
    });
  }
}

// ============================================================================
// HUD & Overlay Controls
// ============================================================================
const elP0Name   = document.getElementById('p0-name');
const elP1Name   = document.getElementById('p1-name');
const elP0Hearts = document.getElementById('p0-hearts');
const elP1Hearts = document.getElementById('p1-hearts');
const elP0Hp     = document.getElementById('p0-hp-txt');
const elP1Hp     = document.getElementById('p1-hp-txt');
const elP0Cd     = document.getElementById('p0-cd');
const elP1Cd     = document.getElementById('p1-cd');
const elP0State  = document.getElementById('p0-state');
const elP1State  = document.getElementById('p1-state');
const elP0Kit    = document.getElementById('p0-kit');
const elP1Kit    = document.getElementById('p1-kit');
const elScore0   = document.getElementById('score-0');
const elScore1   = document.getElementById('score-1');
const elTickMeta = document.getElementById('tick-meta');
const elTrainInf = document.getElementById('train-info');
const elCross    = document.getElementById('crosshair');

function renderHearts(container, hp) {
  if (container.childElementCount !== 10) {
    container.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const img = document.createElement('img');
      container.appendChild(img);
    }
  }
  const emptyBg = activeTexUrls['hud/heart_empty.png'];
  const clamped = Math.max(0, Math.min(20, hp));
  for (let i = 0; i < 10; i++) {
    const img = container.children[i];
    const threshFull = (i + 1) * 2;
    const threshHalf = i * 2 + 1;
    const targetSrc = clamped >= threshFull
      ? activeTexUrls['hud/heart_full.png']
      : (clamped >= threshHalf ? activeTexUrls['hud/heart_half.png'] : emptyBg);
    if (img.dataset.bg !== emptyBg) {
      img.style.backgroundImage = `url("${emptyBg}")`;
      img.style.backgroundSize = 'contain';
      img.style.backgroundRepeat = 'no-repeat';
      img.dataset.bg = emptyBg;
    }
    if (img.dataset.src !== targetSrc) {
      img.src = targetSrc;
      img.dataset.src = targetSrc;
    }
  }
}

async function postControl(payload) {
  try {
    const res = await fetch('/api/control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (_) {
    return null;
  }
}

// Audio Controls (persisted across reloads via localStorage)
const btnMute = document.getElementById('btn-mute');
const chkMute = document.getElementById('chk-mute');
const rngVol  = document.getElementById('rng-volume');
const lblVol  = document.getElementById('lbl-volume');

function updateMuteUI(muted, save = true) {
  sound.setMuted(muted);
  chkMute.checked = muted;
  btnMute.textContent = muted ? '🔇 Muted' : '🔊 Sound On';
  btnMute.classList.toggle('muted', muted);
  if (save) {
    try { localStorage.setItem('mcviser_muted', muted ? '1' : '0'); } catch (_) {}
  }
}

function updateVolumeUI(volPct, save = true) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(volPct))));
  rngVol.value = String(clamped);
  lblVol.textContent = `${clamped}%`;
  sound.setVolume(clamped / 100);
  if (save) {
    try { localStorage.setItem('mcviser_volume', String(clamped)); } catch (_) {}
  }
}

// Restore persisted Mute & Volume immediately on startup
try {
  const savedMuted = localStorage.getItem('mcviser_muted');
  if (savedMuted !== null) updateMuteUI(savedMuted === '1', false);
  const savedVol = localStorage.getItem('mcviser_volume');
  if (savedVol !== null) updateVolumeUI(Number(savedVol), false);
} catch (_) {}

btnMute.addEventListener('click', () => updateMuteUI(!sound.muted));
chkMute.addEventListener('change', () => updateMuteUI(chkMute.checked));
rngVol.addEventListener('input', () => updateVolumeUI(rngVol.value));

// Unlock WebAudio on first pointer interaction
window.addEventListener('pointerdown', () => sound.ensureContext(), { once: true });

// Toggle Settings Panel
const settingsPanel = document.getElementById('settings-panel');
document.getElementById('btn-toggle-panel').addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
});

// Keyboard shortcuts (M = Mute, O = Overlay, Space = Pause)
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'm' || e.key === 'M') updateMuteUI(!sound.muted);
  if (e.key === 'o' || e.key === 'O') settingsPanel.classList.toggle('hidden');
  if (e.code === 'Space') {
    e.preventDefault();
    document.getElementById('btn-pause').click();
  }
});

// Resource Pack ZIP Hot-Swap & Individual Skin Uploads
const packDrop = document.getElementById('pack-dropzone');
const filePack = document.getElementById('file-pack');
const packStatus = document.getElementById('pack-status');

function refreshCharacterMaterials() {
  rigs[0].skinMat.map = loadPixelTexture(activeTexUrls['skins/fighter_cobalt.png']);
  rigs[1].skinMat.map = loadPixelTexture(activeTexUrls['skins/fighter_crimson.png']);
  const diaArmorTex = loadArmorTexture(activeTexUrls['armor/crystal_armor.png'], activeTexUrls['armor/crystal_leggings.png']);
  const nethArmorTex = activeTexUrls['armor/netherite_armor.png']
    ? loadArmorTexture(activeTexUrls['armor/netherite_armor.png'], activeTexUrls['armor/netherite_leggings.png'])
    : null;
  const optTex = (k) => (activeTexUrls[k] ? loadPixelTexture(activeTexUrls[k]) : null);
  const itemMaps = {
    sword:      loadPixelTexture(activeTexUrls['items/crystal_sword.png']),
    axe:        loadPixelTexture(activeTexUrls['items/crystal_axe.png']),
    neth_sword: optTex('items/netherite_sword.png'),
    neth_axe:   optTex('items/netherite_axe.png'),
    mace:       optTex('items/mace.png'),
    wind_charge:optTex('items/wind_charge.png'),
    firework:   optTex('items/firework_rocket.png'),
    ender_pearl:optTex('items/ender_pearl.png'),
    gapple:     optTex('items/golden_apple.png'),
    elytra_item:optTex('items/elytra_item.png'),
    neth_chest: optTex('items/netherite_chestplate.png'),
    bow:        loadPixelTexture(activeTexUrls['items/wooden_bow.png']),
    crossbow:   loadPixelTexture(activeTexUrls['items/crossbow.png']),
    potion:     loadPixelTexture(activeTexUrls['items/splash_potion.png']),
    carrot:     loadPixelTexture(activeTexUrls['items/golden_carrot.png']),
  };
  const shieldTex = loadShieldTexture(activeTexUrls['items/shield_front.png']);
  const elytraTexL = activeTexUrls['entity/elytra.png'] ? loadElytraWingTexture(activeTexUrls['entity/elytra.png'], false) : null;
  const elytraTexR = activeTexUrls['entity/elytra.png'] ? loadElytraWingTexture(activeTexUrls['entity/elytra.png'], true) : null;
  const totemTex = optTex('items/totem.png');

  for (const r of rigs) {
    r.diamondArmorTex = diaArmorTex;
    r.netheriteArmorTex = nethArmorTex;
    r.activeArmorKit = '';
    r.armorMat.map = ((currentKit === 'mace' || currentKit === 'stun_showcase') && nethArmorTex) ? nethArmorTex : diaArmorTex;
    Object.assign(r.itemTexCache, itemMaps);
    r.activeItemKey = '';
    r.swordMat.map = r.itemTexCache.sword;
    r.shieldMat.map = shieldTex;
    r.elytraMatL.map = elytraTexL;
    r.elytraMatR.map = elytraTexR;
    r.elytraMatL.color.setHex(elytraTexL ? 0xffffff : 0x94a3b8);
    r.elytraMatR.color.setHex(elytraTexR ? 0xffffff : 0x94a3b8);
    r.hasTotemTex = Boolean(totemTex);
    r.totemSpriteMat.map = totemTex;
    r.skinMat.needsUpdate = true;
    r.armorMat.needsUpdate = true;
    r.swordMat.needsUpdate = true;
    r.shieldMat.needsUpdate = true;
    r.elytraMatL.needsUpdate = true;
    r.elytraMatR.needsUpdate = true;
    r.totemSpriteMat.needsUpdate = true;
  }
  // Update flying Wind Charge & Ender Pearl projectile sprites
  if (typeof projSprites !== 'undefined') {
    projSprites.windTex = itemMaps.wind_charge;
    projSprites.pearlTex = itemMaps.ender_pearl;
    for (const pm of projMeshes) {
      if (pm.windMat) { pm.windMat.map = itemMaps.wind_charge; pm.windMat.needsUpdate = true; }
      if (pm.pearlMat) { pm.pearlMat.map = itemMaps.ender_pearl; pm.pearlMat.needsUpdate = true; }
    }
  }
  critSpriteMat.map = loadPixelTexture(activeTexUrls['particles/crit_star.png']);
  critSpriteMat.needsUpdate = true;
  refreshArenaTextures();
}

async function handlePackFile(file) {
  if (!file) return;
  packStatus.textContent = `Unpacking ${file.name}...`;
  try {
    const result = await loadResourcePackZip(file);
    Object.assign(activeTexUrls, DEFAULT_TEXTURES, result.textureUrls);
    refreshCharacterMaterials();
    if (result.sndCount > 0) {
      await sound.loadCustomSounds(result.soundBuffers);
    } else {
      sound.clearCustomSounds();
    }
    try { localStorage.setItem('mcviser_use_local_mc', '0'); } catch (_) {}
    packStatus.textContent = `✓ ${result.name} (${result.texCount} textures, ${result.sndCount} sounds)`;
  } catch (err) {
    packStatus.textContent = `Failed to load pack: ${err.message}`;
  }
}

async function loadLocalMinecraftAssets(saveChoice = true) {
  const btn = document.getElementById('btn-local-mc');
  if (btn) btn.disabled = true;
  packStatus.textContent = 'Scanning local Minecraft installation (read-only)...';
  try {
    const res = await fetch('/api/local-mc/scan', { method: 'POST' });
    const data = await res.json();
    if (!data.found) {
      packStatus.textContent = data.error || 'No local Minecraft installation found.';
      return;
    }
    Object.assign(activeTexUrls, DEFAULT_TEXTURES, data.textures || {});
    refreshCharacterMaterials();
    if (data.sounds && Object.keys(data.sounds).length > 0) {
      await sound.loadCustomSoundUrls(data.sounds);
    }
    if (saveChoice) {
      try { localStorage.setItem('mcviser_use_local_mc', '1'); } catch (_) {}
    }
    packStatus.textContent = `✓ Local Minecraft ${data.version} (${data.texCount} textures, ${data.sndCount} sounds • read-only)`;
  } catch (err) {
    packStatus.textContent = `Scan failed: ${err.message}`;
  } finally {
    if (btn) btn.disabled = false;
  }
}

document.getElementById('btn-local-mc').addEventListener('click', () => loadLocalMinecraftAssets(true));
try {
  if (localStorage.getItem('mcviser_use_local_mc') === '1') {
    loadLocalMinecraftAssets(false);
  }
} catch (_) {}

packDrop.addEventListener('click', () => filePack.click());
filePack.addEventListener('change', () => handlePackFile(filePack.files[0]));
packDrop.addEventListener('dragover', (e) => { e.preventDefault(); packDrop.classList.add('dragover'); });
packDrop.addEventListener('dragleave', () => packDrop.classList.remove('dragover'));
packDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  packDrop.classList.remove('dragover');
  if (e.dataTransfer.files.length > 0) handlePackFile(e.dataTransfer.files[0]);
});

const fileSkinP0 = document.getElementById('file-skin-p0');
const fileSkinP1 = document.getElementById('file-skin-p1');
document.getElementById('btn-skin-p0').addEventListener('click', () => fileSkinP0.click());
document.getElementById('btn-skin-p1').addEventListener('click', () => fileSkinP1.click());
fileSkinP0.addEventListener('change', () => {
  const f = fileSkinP0.files[0];
  if (!f) return;
  activeTexUrls['skins/fighter_cobalt.png'] = URL.createObjectURL(f);
  refreshCharacterMaterials();
  packStatus.textContent = `✓ P1 Skin: ${f.name}`;
});
fileSkinP1.addEventListener('change', () => {
  const f = fileSkinP1.files[0];
  if (!f) return;
  activeTexUrls['skins/fighter_crimson.png'] = URL.createObjectURL(f);
  refreshCharacterMaterials();
  packStatus.textContent = `✓ P2 Skin: ${f.name}`;
});

document.getElementById('btn-pack-reset').addEventListener('click', () => {
  Object.assign(activeTexUrls, DEFAULT_TEXTURES);
  sound.clearCustomSounds();
  refreshCharacterMaterials();
  try { localStorage.setItem('mcviser_use_local_mc', '0'); } catch (_) {}
  packStatus.textContent = 'Built-in Original Voxel Pack (CC0/MIT)';
});

// Matchup, Kit, Speed, Playback, Camera, Theme, Overlays
const selKit = document.getElementById('sel-kit');
const selP0  = document.getElementById('sel-p0');
const selP1  = document.getElementById('sel-p1');
let isPaused = false;
let currentSpeed = 1.0;
let camMode = 'autotrack';

// Pre-allocated 3D Projectile Pool (up to 6 simultaneous Arrows / Splash Potions / Wind Charges / Pearls)
const projMeshes = [];
const projSprites = { windTex: null, pearlTex: null };
const arrowGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6);
arrowGeo.rotateX(Math.PI * 0.5);
const potGeo = new THREE.SphereGeometry(0.16, 10, 10);
for (let k = 0; k < 6; k++) {
  const arrowM = new THREE.Mesh(arrowGeo, new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), new THREE.MeshLambertMaterial({ color: 0x38bdf8 }));
  tip.rotation.x = Math.PI * 0.5;
  tip.position.z = 0.36;
  arrowM.add(tip);
  arrowM.visible = false;
  scene.add(arrowM);

  const potM = new THREE.Mesh(potGeo, new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 }));
  potM.visible = false;
  scene.add(potM);

  const windMat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.1 });
  const windSp = new THREE.Sprite(windMat);
  windSp.scale.set(0.55, 0.55, 1);
  windSp.visible = false;
  scene.add(windSp);

  const pearlMat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.1 });
  const pearlSp = new THREE.Sprite(pearlMat);
  pearlSp.scale.set(0.42, 0.42, 1);
  pearlSp.visible = false;
  scene.add(pearlSp);

  projMeshes.push({ arrow: arrowM, pot: potM, windSp, windMat, pearlSp, pearlMat });
}

function populateAgentSelect(sel, ckpts, currentVal) {
  const opts = [
    { value: 'latest', label: '🤖 Latest Checkpoint (Auto)' },
    { value: 'scripted', label: '⚔ Scripted W-Tapper' },
    ...ckpts.map((c) => ({ value: c.path, label: `📦 ${c.name}` })),
  ];
  const prevSig = Array.from(sel.options).map((o) => o.value).join('|');
  const nextSig = opts.map((o) => o.value).join('|');
  if (prevSig !== nextSig) {
    sel.innerHTML = '';
    for (const o of opts) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      sel.appendChild(opt);
    }
  }
  if (currentVal && Array.from(sel.options).some((o) => o.value === currentVal)) {
    sel.value = currentVal;
  }
}

async function pollStatus() {
  try {
    const st = await (await fetch('/api/status')).json();
    if (st.kit && selKit.value !== st.kit) {
      selKit.value = st.kit;
      currentKit = st.kit;
    }
    populateAgentSelect(selP0, st.checkpoints || [], st.p0_mode);
    populateAgentSelect(selP1, st.checkpoints || [], st.p1_mode);
  } catch (_) {}
}
pollStatus();
setInterval(pollStatus, 4000);

selKit.addEventListener('change', () => {
  currentKit = selKit.value;
  userLightingOverride = false;
  const kitHalf = (currentKit === 'mace') ? 60 : (currentKit === 'stun_showcase' ? 32 : 30);
  const kitH    = (currentKit === 'mace') ? 120 : (currentKit === 'stun_showcase' ? 64 : 24);
  buildArena(kitHalf, kitHalf, kitH);
  postControl({ kit: currentKit });
});
selP0.addEventListener('change', () => postControl({ p0_mode: selP0.value }));
selP1.addEventListener('change', () => postControl({ p1_mode: selP1.value }));

document.querySelectorAll('#speed-btns .btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#speed-btns .btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentSpeed = Number(btn.dataset.speed);
    postControl({ speed: currentSpeed });
  });
});

document.getElementById('btn-pause').addEventListener('click', () => {
  isPaused = !isPaused;
  document.getElementById('btn-pause').textContent = isPaused ? '▶ Resume' : '⏸ Pause';
  postControl({ paused: isPaused });
});
document.getElementById('btn-step').addEventListener('click', () => {
  isPaused = true;
  document.getElementById('btn-pause').textContent = '▶ Resume';
  postControl({ paused: true, step_once: true });
});
document.getElementById('btn-reset').addEventListener('click', () => postControl({ reset: true }));
document.getElementById('btn-reset-score').addEventListener('click', () => postControl({ reset_score: true }));
document.getElementById('chk-det').addEventListener('change', (e) => postControl({ deterministic: e.target.checked }));

document.getElementById('sel-cam').addEventListener('change', (e) => {
  camMode = e.target.value;
  controls.enabled = (camMode === 'orbit');
  elCross.style.display = (camMode === 'fp0' || camMode === 'fp1') ? 'block' : 'none';
});
document.getElementById('sel-theme').addEventListener('change', (e) => {
  currentThemeMode = e.target.value;
  buildArena(currentArenaHalf, currentArenaHalf, currentArenaHeight);
});
document.getElementById('sel-time').addEventListener('change', (e) => {
  userLightingOverride = true;
  applyLighting(e.target.value);
});

document.getElementById('chk-armor').addEventListener('change', (e) => {
  for (const r of rigs) r.armorMeshes.forEach((m) => (m.visible = e.target.checked));
});
document.getElementById('chk-hitboxes').addEventListener('change', (e) => {
  for (const r of rigs) r.hitbox.visible = e.target.checked;
});
document.getElementById('chk-reach').addEventListener('change', (e) => {
  for (const r of rigs) r.reachRay.visible = e.target.checked;
});
document.getElementById('chk-vel').addEventListener('change', (e) => {
  for (const r of rigs) r.velArrow.visible = e.target.checked;
});
document.getElementById('chk-particles').addEventListener('change', (e) => {
  particlesEnabled = e.target.checked;
});

// ============================================================================
// Live SSE State Stream + Smooth 60 FPS Interpolation Loop
// ============================================================================
let prevFrame = null;
let currFrame = null;
let lastFrameTime = performance.now();

const es = new EventSource('/api/stream');
es.onmessage = (evt) => {
  const frame = JSON.parse(evt.data);
  prevFrame = currFrame || frame;
  currFrame = frame;
  lastFrameTime = performance.now();

  const kit = frame.kit || 'sword';
  const kitChanged = (kit !== currentKit);
  currentKit = kit;
  if (selKit.value !== kit) selKit.value = kit;
  const fHalf = frame.arena ? frame.arena[0] : currentArenaHalf;
  const fHeight = (frame.arena && frame.arena[2]) ? frame.arena[2] : currentArenaHeight;
  if (kitChanged || Math.abs(fHalf - currentArenaHalf) > 0.5 || Math.abs(fHeight - currentArenaHeight) > 0.5) {
    buildArena(fHalf, frame.arena ? frame.arena[1] : fHalf, fHeight);
  }

  const isMaceKit = (kit === 'mace' || kit === 'stun_showcase');
  // Trigger combat SFX, swing animation, and particles on events
  for (let i = 0; i < 2; i++) {
    const p = frame.p[i];
    const opp = frame.p[1 - i];
    const f = p.flags;
    if (f & FLAG_SWUNG) {
      // Prevent 15-20 CPS spam from freezing the arm at swingTimer=1.0:
      // only restart swing animation once the previous swing is >55% complete (like Minecraft LivingEntity.swing)
      if (rigs[i].swingTimer < 0.45) {
        rigs[i].swingTimer = 1.0;
      }
      if (kit === 'axe' && (p.slot === 2 || p.slot === 3)) {
        sound.play('bow');
      } else if (!(f & FLAG_LANDED_HIT)) {
        if ((f & FLAG_SPECIAL_EVENT) && (kit === 'axe' || isMaceKit) && p.slot === 1) {
          sound.play('shield_break');
        } else if (!(f & FLAG_BLOCKED_IFRAMES)) {
          sound.play('weak');
        } else {
          sound.play('nodamage');
        }
      }
    }
    if ((f & FLAG_SPECIAL_EVENT) && (kit === 'axe' || isMaceKit) && !(f & FLAG_SWUNG) && p.blocking) {
      sound.play('shield_block');
    }
    if ((f & FLAG_SPECIAL_EVENT) && kit === 'diapot') {
      sound.play('potion');
      spawnParticles(p.x, p.y, p.z, false, true);
    }
    if (isMaceKit) {
      const prevP = prevFrame ? prevFrame.p[i] : null;
      const poppedTotem = prevP && (p.totems < prevP.totems) && (frame.tick > 1);
      const ignitedFirework = (kit === 'stun_showcase') && (p.fw > 0) && (!prevP || prevP.fw <= 0);
      if (poppedTotem) {
        sound.play('totem');
        spawnParticles(p.x, p.y + 0.6, p.z, true, true);
      } else if (ignitedFirework) {
        sound.play('firework');
        spawnParticles(p.x, p.y + 0.3, p.z, false, true);
      } else if ((f & FLAG_SPECIAL_EVENT) && !(f & FLAG_LANDED_HIT) && !p.blocking && !(f & FLAG_SWUNG) && kit === 'mace') {
        // Wind Charge blast impulse on player
        sound.play('wind_charge');
        spawnParticles(p.x, p.y, p.z, false, true);
      }
      if ((p.fw || 0) > 0 && (frame.tick % 2 === 0)) {
        // Sparkling rocket exhaust trail behind gliding player
        spawnParticles(p.x - p.vx * 0.35, Math.max(0.2, p.y + 0.3 - p.vy * 0.35), p.z - p.vz * 0.35, false, true);
      }
    }
    if (f & FLAG_LANDED_HIT) {
      const isCrit = (f & FLAG_WAS_CRIT) !== 0;
      const isSkb  = (f & FLAG_WAS_SPRINT_KB) !== 0;
      const isMaceSmash = isMaceKit && isCrit && ((f & FLAG_SPECIAL_EVENT) !== 0);
      if (isMaceSmash) {
        sound.play('mace_smash');
        spawnParticles(opp.x, opp.y + 0.5, opp.z, true, true);
      } else if (isCrit) {
        sound.play('crit');
      } else if (isSkb) {
        sound.play('knockback');
      } else {
        sound.play('strong');
      }
      sound.play('hurt');
      spawnParticles(opp.x, opp.y, opp.z, isCrit, isSkb);
    }
    if (f & FLAG_KILLED_OPPONENT) {
      sound.play('kill');
    }
  }

  // Projectiles are updated smoothly at 60 FPS inside animate() using frame.proj + velocity interpolation!

  // Update HUD
  elP0Name.textContent = frame.labels[0];
  elP1Name.textContent = frame.labels[1];
  elScore0.textContent = String(frame.wins[0]);
  elScore1.textContent = String(frame.wins[1]);
  elTickMeta.textContent = `Tick ${frame.tick} • ${currentSpeed}×`;

  const p0 = frame.p[0], p1 = frame.p[1];
  renderHearts(elP0Hearts, p0.hp);
  renderHearts(elP1Hearts, p1.hp);
  elP0Hp.textContent = p0.absorption > 0 ? `${p0.hp.toFixed(1)} +${p0.absorption.toFixed(0)} HP` : `${p0.hp.toFixed(1)} HP`;
  elP1Hp.textContent = p1.absorption > 0 ? `${p1.hp.toFixed(1)} +${p1.absorption.toFixed(0)} HP` : `${p1.hp.toFixed(1)} HP`;
  elP0Cd.style.width = `${Math.round(p0.cd * 100)}%`;
  elP1Cd.style.width = `${Math.round(p1.cd * 100)}%`;
  const fmtSt = (p) => p.gliding ? 'GLIDE' : (p.blocking ? 'BLOCK' : (p.sprint ? 'SPRINT' : (p.crouch ? 'SNEAK' : (p.ground ? 'WALK' : 'AIR'))));
  elP0State.textContent = fmtSt(p0);
  elP1State.textContent = fmtSt(p1);

  const fmtKit = (p) => {
    if (kit === 'axe') {
      const sh = p.shield_cd > 0
        ? `<span class="kit-pill shield-cd">🛡 ${(p.shield_cd / 20).toFixed(1)}s</span>`
        : `<span class="kit-pill shield-ok">🛡 ${p.blocking ? 'BLOCK' : 'OK'}</span>`;
      const xb = p.xbow ? `<span class="kit-pill">⚡ XBow</span>` : '';
      return `<span class="kit-pill">🏹 ${p.arrows}</span>${sh}${xb}`;
    }
    if (kit === 'diapot') {
      const sp = p.speed_ticks > 0 ? `<span class="kit-pill buff-spd">⚡ ${Math.ceil(p.speed_ticks / 20)}s</span>` : '';
      const st = p.str_ticks > 0 ? `<span class="kit-pill buff-str">⚔ ${Math.ceil(p.str_ticks / 20)}s</span>` : '';
      return `<span class="kit-pill">🧪 ${p.heal_pots}</span>${sp}${st}`;
    }
    if (kit === 'mace') {
      const el = p.elytra ? `<span class="kit-pill buff-spd">🪽 ${p.gliding ? 'FLY' : 'ELY'}</span>` : `<span class="kit-pill">🛡 CHEST</span>`;
      const tot = `<span class="kit-pill buff-str">🗿 ${p.totems}</span>`;
      const wc = `<span class="kit-pill">💨 ${p.wind_charges}</span>`;
      const gp = `<span class="kit-pill">🍎 ${p.food_items}</span>`;
      return `${el}${tot}${wc}${gp}`;
    }
    if (kit === 'stun_showcase') {
      const el = p.elytra ? `<span class="kit-pill buff-spd">🪽 ${p.gliding ? 'FLY' : 'ELY'}</span>` : `<span class="kit-pill">🛡 CHEST</span>`;
      const fw = (p.fw || 0) > 0
        ? `<span class="kit-pill buff-str">🚀 ${(p.fw / 20).toFixed(1)}s</span>`
        : (p.wind_charges > 0 ? `<span class="kit-pill">🚀 ${p.wind_charges}</span>` : '');
      const sh = p.shield_cd > 0
        ? `<span class="kit-pill shield-cd">🛡 ${(p.shield_cd / 20).toFixed(2)}s</span>`
        : (p.blocking ? `<span class="kit-pill shield-ok">🛡 BLOCK</span>` : '');
      return `${el}${fw}${sh}`;
    }
    return '';
  };
  elP0Kit.innerHTML = fmtKit(p0);
  elP1Kit.innerHTML = fmtKit(p1);

  if (frame.train && frame.train.iter) {
    const tr = frame.train;
    elTrainInf.innerHTML =
      `Live Training: <strong>it ${tr.iter}</strong> • ` +
      `<strong>${(tr.agent_steps / 1e6).toFixed(1)}M</strong> steps • ` +
      `<strong>${(tr.agent_sps / 1e3).toFixed(0)}k</strong> ag/s • ` +
      `Acc <strong>${(tr.hit_acc * 100).toFixed(1)}%</strong> • ` +
      `Crit <strong>${(tr.crit_rate * 100).toFixed(1)}%</strong> • ` +
      `DPS <strong>${tr.dps.toFixed(2)}</strong>`;
  }
};

function wrapDeg(d) {
  return ((d + 540) % 360) - 180;
}

function lerpAngleDeg(a, b, t) {
  return a + wrapDeg(b - a) * t;
}

const clock = new THREE.Clock();
const camLookTarget = new THREE.Vector3(0, 1.2, 0);
let camLookInit = false;
const interpStates = [
  { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, eyeH: 1.62 },
  { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, eyeH: 1.62 },
];

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const nowSec = performance.now() * 0.001;

  if (currFrame && prevFrame) {
    const tickMs = (1000 / 20) / Math.max(0.1, currentSpeed);
    const alpha = Math.min(1.0, (performance.now() - lastFrameTime) / tickMs);
    const frameReset = currFrame.tick <= prevFrame.tick;
    const damp = (rate) => 1.0 - Math.exp(-rate * dt);

    for (let i = 0; i < 2; i++) {
      const a = prevFrame.p[i];
      const b = currFrame.p[i];
      const rig = rigs[i];

      // Don't interpolate across episode resets or Ender Pearl / respawn teleports (check 3D dist + tick reset!)
      const jumpSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2;
      const snapped = frameReset || jumpSq > 16.0;
      const t = snapped ? 1.0 : alpha;

      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      const vx = a.vx + (b.vx - a.vx) * t;
      const vy = a.vy + (b.vy - a.vy) * t;
      const vz = a.vz + (b.vz - a.vz) * t;
      const yaw = lerpAngleDeg(a.yaw, b.yaw, t);
      const pitch = a.pitch + (b.pitch - a.pitch) * t;

      // Reset transient animation blends cleanly on episode reset / teleport
      if (snapped || !rig.bodyYawInit) {
        rig.bodyYaw = yaw;
        rig.bodyYawInit = true;
        if (frameReset) {
          rig.glideBlend = b.gliding ? 1 : 0;
          rig.crouchBlend = b.crouch ? 1 : 0;
          rig.blockBlend = b.blocking ? 1 : 0;
          rig.wingOpen = b.gliding ? 1 : 0;
          rig.swingTimer = 0;
          rig.glidePitch = Math.PI * 0.5;
          rig.glideRoll = 0;
        }
      }

      rig.root.position.set(x, y, z);

      // Keep team ring + soft drop-shadow pinned on floor y=0 directly under the player!
      rig.groundMarker.position.set(x, 0, z);
      const airScale = Math.max(0.42, 1.0 - y * 0.032);
      rig.groundShadow.scale.setScalar(airScale);
      if (y > 0.35) {
        rig.altLine.visible = true;
        const ap = rig.altLine.geometry.attributes.position;
        ap.setXYZ(1, 0, y, 0);
        ap.needsUpdate = true;
      } else {
        rig.altLine.visible = false;
      }

      // Smooth pose blends (framerate-independent exponential damping — zero 1-frame snapping!)
      const isGliding = Boolean(b.gliding);
      const isCrouching = Boolean(b.crouch) && !isGliding;
      const isBlocking = Boolean(b.blocking);
      rig.glideBlend  += ((isGliding ? 1.0 : 0.0) - rig.glideBlend) * damp(15.0);
      rig.crouchBlend += ((isCrouching ? 1.0 : 0.0) - rig.crouchBlend) * damp(16.0);
      rig.blockBlend  += ((isBlocking ? 1.0 : 0.0) - rig.blockBlend) * damp(18.0);
      const gb = rig.glideBlend;
      const cb = rig.crouchBlend;
      const bb = rig.blockBlend;

      // Authentic Minecraft bodyYaw vs headYaw:
      // - While gliding: align body heading along actual horizontal flight velocity (fallback to look yaw)
      // - While walking/attacking: smoothly follow look yaw, clamping head twist to ±50°
      const hspeed = Math.hypot(vx, vz);
      let desiredBodyYaw = yaw;
      if (isGliding && hspeed > 0.08) {
        desiredBodyYaw = Math.atan2(-vx, vz) * (180 / Math.PI);
      }
      const followRate = (isGliding || hspeed > 0.04 || rig.swingTimer > 0.2) ? 14.0 : 6.0;
      const prevBodyYaw = rig.bodyYaw;
      rig.bodyYaw = lerpAngleDeg(rig.bodyYaw, desiredBodyYaw, damp(followRate));
      // Clamp head-to-body twist to ±55° like vanilla Minecraft LivingEntity.tickHeadTurn
      const headDiff = wrapDeg(yaw - rig.bodyYaw);
      if (!isGliding && Math.abs(headDiff) > 55) {
        rig.bodyYaw = yaw - Math.sign(headDiff) * 55;
      }
      const headYawRel = isGliding ? Math.max(-35, Math.min(35, wrapDeg(yaw - rig.bodyYaw))) : wrapDeg(yaw - rig.bodyYaw);
      const turnRateDeg = wrapDeg(rig.bodyYaw - prevBodyYaw) / Math.max(dt, 1e-3);

      // Apply heading yaw on yawRoot (pure world-Y), then pitch & bank on bodyRoot (local X & Z!)
      // Fixes the classic XYZ Euler glitch where players rolled sideways/upside-down when gliding!
      rig.yawRoot.rotation.y = -rig.bodyYaw * Math.PI / 180;

      // Exact Minecraft Elytra flight pitch from velocity vector + subtle turn banking
      if (isGliding) {
        const flightPitch = -Math.atan2(vy, Math.max(0.08, hspeed)); // + when diving down, - when climbing
        const targetPitch = Math.PI * 0.5 + Math.max(-0.82, Math.min(0.88, flightPitch));
        rig.glidePitch += (targetPitch - rig.glidePitch) * damp(12.0);
        const targetRoll = Math.max(-0.42, Math.min(0.42, turnRateDeg * 0.0022));
        rig.glideRoll += (targetRoll - rig.glideRoll) * damp(10.0);
      } else {
        rig.glideRoll += (0 - rig.glideRoll) * damp(12.0);
      }

      // Smoothly pivot bodyRoot around center-of-mass (standing y=0.85 -> gliding y=0.34 inside 0.6m hitbox!)
      rig.bodyRoot.position.y = rig.centerY * (1.0 - gb) + 0.34 * gb;
      rig.bodyRoot.rotation.x = rig.glidePitch * gb;
      rig.bodyRoot.rotation.z = rig.glideRoll * gb;

      // Authentic Minecraft crouch posture (feet stay grounded on y=0; torso tilts forward; head/arms lower cleanly)
      rig.torso.pivot.rotation.x = 0.48 * cb;
      rig.torso.pivot.position.set(
        rig.torso.basePos[0],
        rig.torso.basePos[1] - 0.08 * cb,
        rig.torso.basePos[2] - 0.04 * cb,
      );
      rig.rLeg.pivot.position.set(
        rig.rLeg.basePos[0],
        rig.rLeg.basePos[1],
        rig.rLeg.basePos[2] - 0.16 * cb,
      );
      rig.lLeg.pivot.position.set(
        rig.lLeg.basePos[0],
        rig.lLeg.basePos[1],
        rig.lLeg.basePos[2] - 0.16 * cb,
      );
      rig.head.pivot.position.set(
        rig.head.basePos[0],
        rig.head.basePos[1] - 0.18 * cb,
        rig.head.basePos[2] + 0.08 * cb,
      );
      rig.rArm.pivot.position.set(
        rig.rArm.basePos[0],
        rig.rArm.basePos[1] - 0.14 * cb,
        rig.rArm.basePos[2] + 0.05 * cb,
      );
      rig.lArm.pivot.position.set(
        rig.lArm.basePos[0],
        rig.lArm.basePos[1] - 0.14 * cb,
        rig.lArm.basePos[2] + 0.05 * cb,
      );

      // Head orientation: looks forward (-45°) in Superman glide, tracks look yaw+pitch otherwise
      const normalHeadPitch = Math.max(-1.45, Math.min(1.45, pitch * Math.PI / 180));
      rig.head.pivot.rotation.x = normalHeadPitch * (1.0 - gb) + (-0.78) * gb;
      rig.head.pivot.rotation.y = (-headYawRel * Math.PI / 180) * (1.0 - gb);

      // 3D Elytra wings visibility & smooth aerodynamic spread animation (ElytraModel.setupAnim)
      const isMaceVisual = (currentKit === 'mace' || currentKit === 'stun_showcase');
      const showElytra = isMaceVisual && Boolean(b.elytra);
      rig.elytraGroup.visible = showElytra;
      if (showElytra) {
        const fallingAir = (!b.ground && vy < -0.08) ? 0.35 : 0.0;
        const targetWing = isGliding ? 1.0 : Math.max(fallingAir, cb * 0.25);
        rig.wingOpen += (targetWing - rig.wingOpen) * damp(12.0);
        const wo = rig.wingOpen;
        const flutter = isGliding ? Math.sin(nowSec * 16.0 + i * 2.1) * 0.025 : 0.0;
        const wingSpreadZ = 0.16 + wo * 0.78 + flutter; // spreads cleanly outward into swept wings
        const wingLiftX   = 0.18 + wo * 0.16;           // lifts cleanly off the back (-Z, zero torso clipping!)
        const wingSweepY  = wo * 0.18;                  // subtle aerodynamic sweep-back
        rig.elytraL.rotation.set(wingLiftX, -wingSweepY,  wingSpreadZ);
        rig.elytraR.rotation.set(wingLiftX,  wingSweepY, -wingSpreadZ);
      } else {
        rig.wingOpen = 0;
      }
      // Hide torso chestplate mesh while wearing Elytra
      const armorOn = document.getElementById('chk-armor').checked;
      rig.torso.armorMesh.visible = armorOn && !showElytra;

      // Limb animation: walk/sprint on ground, calm pose in mid-air, streamlined Superman pose when gliding!
      if (b.ground && hspeed > 0.015 && !isGliding) {
        rig.walkPhase += dt * (b.sprint ? 15.0 : 10.5) * Math.min(1.8, hspeed / 0.15);
        rig.stepTimer += dt * (b.sprint ? 3.8 : 2.6);
        if (rig.stepTimer >= 1.0) {
          rig.stepTimer = 0;
          sound.play('step');
        }
      } else if (!b.ground && !isGliding) {
        // Gentle decay in mid-air so players don't frantically sprint-kick while flying through air
        rig.walkPhase *= Math.exp(-3.5 * dt);
      } else {
        rig.walkPhase *= Math.exp(-9.0 * dt);
      }
      const airDamp = b.ground ? 1.0 : 0.28;
      const swingAmp = Math.min(0.85, hspeed * 3.6) * airDamp * (1.0 - gb);
      const glideFlutter = Math.sin(nowSec * 9.0 + i) * 0.04 * gb;

      rig.rLeg.pivot.rotation.x = Math.sin(rig.walkPhase) * swingAmp + (0.06 + glideFlutter) * gb;
      rig.lLeg.pivot.rotation.x = -Math.sin(rig.walkPhase) * swingAmp + (0.06 - glideFlutter) * gb;
      rig.rLeg.pivot.rotation.z = -0.04 * gb;
      rig.lLeg.pivot.rotation.z =  0.04 * gb;

      // Left arm base pose (walking -> streamlined glide -> smooth shield raise)
      const lArmWalkX = Math.sin(rig.walkPhase) * swingAmp * 0.7;
      const lArmGlideX = 0.22;
      const lArmBaseX = lArmWalkX * (1.0 - gb) + lArmGlideX * gb;
      rig.lArm.pivot.rotation.x = lArmBaseX * (1.0 - bb) + (-0.88) * bb;
      rig.lArm.pivot.rotation.z = 0.18 * gb * (1.0 - bb);

      // Update dynamic mainhand item texture, 3D Mace, scale & orientation based on active kit + slot
      let itemKey = 'sword';
      let itemTint = 0xffffff;
      let showMace = false;
      if (currentKit === 'axe') {
        if (b.slot === 1) itemKey = 'axe';
        else if (b.slot === 2) itemKey = 'crossbow';
        else if (b.slot === 3) itemKey = 'bow';
      } else if (currentKit === 'diapot') {
        if (b.slot === 1) { itemKey = 'potion'; itemTint = 0xf43f5e; }
        else if (b.slot === 2) { itemKey = 'potion'; itemTint = 0x38bdf8; }
        else if (b.slot === 3) { itemKey = 'potion'; itemTint = 0xf59e0b; }
        else if (b.slot === 4) { itemKey = 'carrot'; }
      } else if (isMaceVisual) {
        if (b.slot === 0) {
          if (rig.itemTexCache.neth_sword) { itemKey = 'neth_sword'; itemTint = 0xffffff; }
          else { itemKey = 'sword'; itemTint = 0x94a3b8; }
        } else if (b.slot === 1) {
          if (rig.itemTexCache.neth_axe) { itemKey = 'neth_axe'; itemTint = 0xffffff; }
          else { itemKey = 'axe'; itemTint = 0x94a3b8; }
        } else if (b.slot === 2) {
          if (rig.itemTexCache.mace) { itemKey = 'mace'; itemTint = 0xe0f2fe; }
          else { showMace = true; rig.maceHeadMat.emissive.setHex(0x38bdf8); }
        } else if (b.slot === 3) {
          if (rig.itemTexCache.mace) { itemKey = 'mace'; itemTint = 0xfef3c7; }
          else { showMace = true; rig.maceHeadMat.emissive.setHex(0xf59e0b); }
        } else if (b.slot === 4) {
          if (currentKit === 'stun_showcase') {
            if (rig.itemTexCache.firework) { itemKey = 'firework'; itemTint = 0xffffff; }
            else { itemKey = 'carrot'; itemTint = 0xf43f5e; }
          } else if (rig.itemTexCache.wind_charge) { itemKey = 'wind_charge'; itemTint = 0xffffff; }
          else { itemKey = 'potion'; itemTint = 0xe0f2fe; }
        } else if (b.slot === 5) {
          if (rig.itemTexCache.ender_pearl) { itemKey = 'ender_pearl'; itemTint = 0xffffff; }
          else { itemKey = 'potion'; itemTint = 0x0d9488; }
        } else if (b.slot === 6) {
          if (rig.itemTexCache.gapple) { itemKey = 'gapple'; itemTint = 0xffffff; }
          else { itemKey = 'carrot'; itemTint = 0xfacc15; }
        } else if (b.slot === 7) {
          if (b.elytra && rig.itemTexCache.neth_chest) { itemKey = 'neth_chest'; itemTint = 0xffffff; }
          else if (!b.elytra && rig.itemTexCache.elytra_item) { itemKey = 'elytra_item'; itemTint = 0xffffff; }
          else { itemKey = 'sword'; itemTint = 0x475569; }
        }
      }
      rig.maceGroup.visible = showMace;
      rig.swordMesh.visible = !showMace;
      if (rig.activeItemKey !== itemKey) {
        rig.activeItemKey = itemKey;
        rig.swordMat.map = rig.itemTexCache[itemKey] || rig.itemTexCache.sword;
        rig.swordMat.needsUpdate = true;
        const isSmallHandheld = (
          itemKey === 'wind_charge' || itemKey === 'firework' || itemKey === 'ender_pearl' ||
          itemKey === 'gapple' || itemKey === 'potion' || itemKey === 'carrot' ||
          itemKey === 'elytra_item' || itemKey === 'neth_chest'
        );
        if (itemKey === 'axe' || itemKey === 'neth_axe') {
          rig.swordMesh.position.set(0.0, -0.38, 0.34);
          rig.swordMesh.scale.set(1, -1, 1);
          rig.swordMesh.rotation.set(0, -Math.PI * 0.5, Math.PI * 0.5 - 0.26);
        } else if (isSmallHandheld) {
          rig.swordMesh.position.set(0.0, -0.38, 0.24);
          rig.swordMesh.scale.set(0.64, 0.64, 1);
          rig.swordMesh.rotation.set(0, -Math.PI * 0.35, -0.15);
        } else {
          rig.swordMesh.position.set(0.0, -0.38, 0.35);
          rig.swordMesh.scale.set(1, 1, 1);
          rig.swordMesh.rotation.set(0, -Math.PI * 0.5, -0.26);
        }
      }
      rig.swordMat.color.setHex(itemTint);

      // Update 3D Offhand Shield / Totem of Undying with smooth raise/lower blend
      const showShield = (currentKit === 'axe') || (isMaceVisual && b.offhand === 0);
      const showTotem  = (isMaceVisual && b.offhand === 1 && b.totems > 0);
      rig.totemSpriteMesh.visible = showTotem && rig.hasTotemTex;
      rig.totemGroup.visible = showTotem && !rig.hasTotemTex;
      if (showShield) {
        rig.shieldMesh.visible = true;
        rig.lArm.pivot.rotation.y = -0.55 * bb;
        rig.shieldMesh.position.set(
          0.16 * (1.0 - bb) + (-0.08) * bb,
          -0.36 * (1.0 - bb) + (-0.30) * bb,
          0.16 * (1.0 - bb) + 0.28 * bb,
        );
        rig.shieldMesh.rotation.set(0, -Math.PI * 0.38 * (1.0 - bb), 0);
        rig.shieldMat.opacity = (b.shield_cd > 0 && !isBlocking) ? 0.32 : 1.0;
      } else {
        rig.shieldMesh.visible = false;
        rig.lArm.pivot.rotation.y = 0;
      }

      // Right arm animation: smooth swing, bow/crossbow aim, Golden Apple/Carrot eating, or streamlined glide
      if (rig.swingTimer > 0) {
        rig.swingTimer = Math.max(0, rig.swingTimer - dt * 5.8);
        const s = Math.sin(rig.swingTimer * Math.PI);
        rig.rArm.pivot.rotation.x = -0.32 - s * 1.42;
        rig.rArm.pivot.rotation.y = s * 0.42;
        rig.rArm.pivot.rotation.z = -0.08 * gb;
      } else if (b.use_kind === 4) {
        // Eating Golden Apple / Golden Carrot animation
        rig.eatPhase += dt * 28.0;
        rig.rArm.pivot.rotation.x = -1.18 + Math.sin(rig.eatPhase) * 0.14;
        rig.rArm.pivot.rotation.y = 0.36;
        rig.rArm.pivot.rotation.z = 0;
      } else if (b.use_kind === 2 || b.use_kind === 3 || b.xbow) {
        // Aiming bow / crossbow forward
        rig.rArm.pivot.rotation.x = -1.35 + (pitch * Math.PI / 180) * 0.7;
        rig.rArm.pivot.rotation.y = 0.08;
        rig.rArm.pivot.rotation.z = 0;
      } else {
        const rWalkX = -Math.sin(rig.walkPhase) * swingAmp * 0.65 - 0.14;
        rig.rArm.pivot.rotation.x = rWalkX * (1.0 - gb) + 0.22 * gb;
        rig.rArm.pivot.rotation.y = 0;
        rig.rArm.pivot.rotation.z = -0.18 * gb;
      }

      // Switch genuine Netherite vs Diamond armor texture per kit + red hurt flash
      const wantArmorKit = (isMaceVisual && rig.netheriteArmorTex) ? 'netherite' : 'diamond';
      if (rig.activeArmorKit !== wantArmorKit) {
        rig.activeArmorKit = wantArmorKit;
        rig.armorMat.map = wantArmorKit === 'netherite' ? rig.netheriteArmorTex : rig.diamondArmorTex;
        rig.armorMat.needsUpdate = true;
      }
      const hurtTint = b.hurt > 0 ? 0xff7070 : 0xffffff;
      const armorBase = (isMaceVisual && !rig.netheriteArmorTex) ? 0x52525b : 0xffffff;
      rig.skinMat.color.setHex(hurtTint);
      rig.armorMat.color.setHex(b.hurt > 0 ? 0xff7070 : armorBase);

      // Dynamic F3+B Hitbox & exact Eye Height (1.8m/1.62m standing, 1.5m/1.27m crouch, 0.6m/0.40m Elytra glide!)
      const boxH = 1.8 * (1.0 - gb) * (1.0 - cb) + 1.5 * cb + 0.6 * gb;
      const eyeH = 1.62 * (1.0 - gb) * (1.0 - cb) + 1.27 * cb + 0.40 * gb;
      rig.hitbox.scale.y = boxH / 1.8;
      rig.hitbox.position.y = boxH * 0.5;

      // Update Reach Ray orientation (exact Minecraft calculateViewVector)
      const rx = pitch * Math.PI / 180;
      const ry = -yaw * Math.PI / 180;
      const dir = new THREE.Vector3(Math.sin(ry) * Math.cos(rx), -Math.sin(rx), Math.cos(ry) * Math.cos(rx));
      rig.reachRay.position.y = eyeH;
      const posAttr = rig.reachRay.geometry.attributes.position;
      posAttr.setXYZ(1, dir.x * 3.0, dir.y * 3.0, dir.z * 3.0);
      posAttr.needsUpdate = true;

      // Update Velocity Vector arrow
      const vLen = Math.hypot(vx, vy, vz);
      if (rig.velArrow.visible && vLen > 0.01) {
        rig.velArrow.setDirection(new THREE.Vector3(vx, vy, vz).normalize());
        rig.velArrow.setLength(Math.min(3.5, vLen * 5.0));
      }

      interpStates[i].x = x;
      interpStates[i].y = y;
      interpStates[i].z = z;
      interpStates[i].yaw = yaw;
      interpStates[i].pitch = pitch;
      interpStates[i].eyeH = eyeH;
    }

    // Smooth 60 FPS Projectile Interpolation (Arrows, Splash Potions, Wind Charges & Ender Pearls)
    const projs = currFrame.proj || [];
    for (let k = 0; k < projMeshes.length; k++) {
      const pm = projMeshes[k];
      pm.arrow.visible = false;
      pm.pot.visible = false;
      pm.windSp.visible = false;
      pm.pearlSp.visible = false;
      if (k < projs.length) {
        const pr = projs[k];
        // Extrapolate smoothly across the 50ms tick interval (back-anchored so projectiles never overshoot walls)
        const dtTick = alpha - 0.5;
        const px = pr.x + pr.vx * dtTick;
        const py = Math.max(0.08, pr.y + pr.vy * dtTick);
        const pz = pr.z + pr.vz * dtTick;
        if (pr.kind === 1) {
          pm.arrow.visible = true;
          pm.arrow.position.set(px, py, pz);
          pm.arrow.lookAt(px + pr.vx, py + pr.vy, pz + pr.vz);
        } else if (pr.kind === 5 && projSprites.windTex) {
          pm.windSp.visible = true;
          pm.windSp.position.set(px, py, pz);
          pm.windMat.rotation = nowSec * 9.0 + k;
        } else if (pr.kind === 6 && projSprites.pearlTex) {
          pm.pearlSp.visible = true;
          pm.pearlSp.position.set(px, py, pz);
        } else {
          pm.pot.visible = true;
          pm.pot.position.set(px, py, pz);
          const col = pr.kind === 2 ? 0xf43f5e
            : (pr.kind === 3 ? 0x38bdf8
            : (pr.kind === 4 ? 0xf59e0b
            : (pr.kind === 5 ? 0xe0f2fe : 0x0d9488)));
          const sc = pr.kind === 5 ? 1.55 : (pr.kind === 6 ? 1.15 : 1.0);
          pm.pot.scale.setScalar(sc);
          pm.pot.material.color.setHex(col);
        }
      }
    }

    // Framerate-independent Smooth Camera Modes (zero 20Hz jitter in Auto-Track & First-Person!)
    const p0r = rigs[0].root.position;
    const p1r = rigs[1].root.position;
    if (camMode === 'autotrack') {
      const mid = new THREE.Vector3().addVectors(p0r, p1r).multiplyScalar(0.5);
      const maxY = Math.max(p0r.y, p1r.y);
      const vertSep = Math.abs(p0r.y - p1r.y);
      // Shift look target higher when airborne so the top fighter stays below the HUD bar
      mid.y = Math.max(1.2, mid.y + 1.3 + vertSep * 0.22);
      const sep = Math.max(4.8, p0r.distanceTo(p1r) + vertSep * 0.85);
      const desired = new THREE.Vector3(
        mid.x + sep * 0.90,
        Math.max(mid.y + 3.8 + sep * 0.26, maxY + 3.6),
        mid.z + sep * 1.00,
      );
      const camDamp = damp(6.0);
      if (!camLookInit) {
        camLookTarget.copy(mid);
        camLookInit = true;
      } else {
        camLookTarget.lerp(mid, damp(8.0));
      }
      camera.position.lerp(desired, camDamp);
      camera.lookAt(camLookTarget);
    } else if (camMode === 'stadium') {
      const ang = nowSec * 0.14;
      const rad = currentArenaHalf >= 45 ? currentArenaHalf * 1.75 : currentArenaHalf * 1.48;
      const elev = currentArenaHalf >= 45 ? 58.0 : 26.0;
      const desired = new THREE.Vector3(Math.cos(ang) * rad, elev, Math.sin(ang) * rad);
      camera.position.lerp(desired, damp(4.5));
      camera.lookAt(0, currentArenaHalf >= 45 ? 26.0 : 5.5, 0);
    } else if (camMode === 'top') {
      const mid = new THREE.Vector3().addVectors(p0r, p1r).multiplyScalar(0.5);
      const maxY = Math.max(p0r.y, p1r.y);
      camera.position.lerp(new THREE.Vector3(mid.x, Math.max(15.0, maxY + 12.0), mid.z + 0.01), damp(6.0));
      camera.lookAt(mid);
    } else if (camMode === 'fp0' || camMode === 'fp1') {
      const idx = camMode === 'fp0' ? 0 : 1;
      const st = interpStates[idx];
      const rx = st.pitch * Math.PI / 180;
      const ry = -st.yaw * Math.PI / 180;
      const look = new THREE.Vector3(Math.sin(ry) * Math.cos(rx), -Math.sin(rx), Math.cos(ry) * Math.cos(rx));
      camera.position.set(st.x + look.x * 0.28, st.y + st.eyeH, st.z + look.z * 0.28);
      camera.lookAt(camera.position.clone().add(look));
    }
  }

  // Update Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      scene.remove(pt.sp);
      pt.sp.material.dispose();
      particles.splice(i, 1);
    } else {
      pt.vy -= 9.5 * dt;
      pt.sp.position.x += pt.vx * dt;
      pt.sp.position.y = Math.max(0.05, pt.sp.position.y + pt.vy * dt);
      pt.sp.position.z += pt.vz * dt;
      pt.sp.material.opacity = pt.life / pt.maxLife;
    }
  }

  // Drift Minecraft voxel clouds slowly across the sky
  if (cloudMesh && cloudData.length > 0) {
    const cdummy = new THREE.Object3D();
    for (let i = 0; i < cloudData.length; i++) {
      const c = cloudData[i];
      c.cx += c.speed * dt;
      if (c.cx > c.spread) c.cx = -c.spread;
      cdummy.position.set(c.cx, c.cy, c.cz);
      cdummy.scale.set(c.sx, c.sy, c.sz);
      cdummy.updateMatrix();
      cloudMesh.setMatrixAt(i, cdummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  }

  if (camMode === 'orbit') controls.update();
  renderer.render(scene, camera);
  if (recCompCtx && recCompCanvas) {
    recCompCtx.drawImage(renderer.domElement, 0, 0, recCompCanvas.width, recCompCanvas.height);
    drawRecordingHud(recCompCtx, recCompCanvas.width, recCompCanvas.height);
  }
}

// ============================================================================
// Optional Isolated Video + WebAudio Recorder (?autorecord=60&kit=mace&...)
// Captures ONLY the composited 3D canvas + SoundEngine WebAudio (zero mic/OS audio!)
// ============================================================================
let recCompCanvas = null;
let recCompCtx = null;

function drawRecordingHud(ctx, W, H) {
  if (!currFrame) return;
  const p0 = currFrame.p[0], p1 = currFrame.p[1];
  const barW = Math.min(720, W - 40);
  const bx = (W - barW) / 2;
  const by = 14;
  const bh = 74;

  ctx.save();
  ctx.fillStyle = 'rgba(13, 17, 23, 0.84)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, bh, 12);
  ctx.fill();
  ctx.stroke();

  // Score center
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(String(currFrame.wins[0]), W / 2 - 26, by + 36);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(':', W / 2, by + 35);
  ctx.fillStyle = '#f87171';
  ctx.fillText(String(currFrame.wins[1]), W / 2 + 26, by + 36);

  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`ELYMACE • Tick ${currFrame.tick}`, W / 2, by + 58);

  const drawSide = (p, label, side) => {
    const isL = side === 0;
    const x0 = isL ? bx + 16 : bx + barW - 16;
    ctx.textAlign = isL ? 'left' : 'right';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = isL ? '#38bdf8' : '#f87171';
    const shortLabel = (label || (isL ? 'P1' : 'P2')).slice(0, 26);
    ctx.fillText(shortLabel, x0, by + 23);

    // HP bar
    const hpBarW = 190;
    const hpX = isL ? bx + 16 : bx + barW - 16 - hpBarW;
    const hpY = by + 32;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(hpX, hpY, hpBarW, 10);
    const hpFrac = Math.max(0, Math.min(1, p.hp / 20.0));
    ctx.fillStyle = hpFrac > 0.35 ? '#22c55e' : '#ef4444';
    ctx.fillRect(hpX, hpY, hpBarW * hpFrac, 10);
    if (p.absorption > 0) {
      const absFrac = Math.min(1, p.absorption / 8.0);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(hpX, hpY - 3, hpBarW * absFrac, 3);
    }

    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    const absTxt = p.absorption > 0 ? `+${p.absorption.toFixed(0)} ` : '';
    const kitTxt = currentKit === 'mace'
      ? `  •  Totems:${p.totems}  WC:${p.wind_charges}  ${p.elytra ? (p.gliding ? 'GLIDE' : 'ELY') : 'CHEST'}`
      : '';
    ctx.fillText(`${p.hp.toFixed(1)} ${absTxt}HP${kitTxt}`, x0, by + 60);
  };
  drawSide(p0, currFrame.labels[0], 0);
  drawSide(p1, currFrame.labels[1], 1);
  ctx.restore();
}

async function maybeStartAutoRecord() {
  const params = new URLSearchParams(window.location.search);
  const sec = Number(params.get('autorecord') || '0');
  if (!sec || sec <= 0) return;

  // Hide sidebar panel & DOM HUD for clean recording
  const panel = document.getElementById('settings-panel');
  if (panel) panel.classList.add('collapsed');
  const kit = params.get('kit') || 'mace';
  const p0  = params.get('p0')  || 'latest';
  const p1  = params.get('p1')  || 'scripted';
  const cam = params.get('cam') || 'autotrack';
  camMode = cam;

  // Load real local Minecraft textures & sounds (read-only from RAM)
  await loadLocalMinecraftAssets(false);
  // Ensure audio is unmuted at comfortable showcase volume, routed ONLY to capture stream (silent on host speakers!)
  sound.setMuted(false);
  sound.setVolume(0.82);
  const audioStream = sound.getCaptureStream(true);

  // Configure matchup & reset cleanly
  currentKit = kit;
  await postControl({ kit, p0_mode: p0, p1_mode: p1, speed: 1.0, paused: false, reset: true, reset_score: true });

  // Give textures & SSE 1.5s to settle before recording starts
  await new Promise((r) => setTimeout(r, 1500));

  recCompCanvas = document.createElement('canvas');
  recCompCanvas.width = renderer.domElement.width || 1280;
  recCompCanvas.height = renderer.domElement.height || 720;
  recCompCtx = recCompCanvas.getContext('2d');

  const vidStream = recCompCanvas.captureStream(30);
  const combined = new MediaStream([
    ...vidStream.getVideoTracks(),
    ...audioStream.getAudioTracks(),
  ]);

  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const chunks = [];
  const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 6_500_000, audioBitsPerSecond: 192_000 });
  recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const donePromise = new Promise((resolve) => {
    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: mimeType });
      const res = await fetch('/api/save-recording', {
        method: 'POST',
        headers: { 'Content-Type': mimeType },
        body: blob,
      });
      const info = await res.json();
      document.title = `RECORDING_DONE:${info.bytes}`;
      resolve(info);
    };
  });

  recorder.start(1000);
  document.title = `RECORDING:${sec}s:${mimeType}`;
  setTimeout(() => recorder.stop(), sec * 1000);
  await donePromise;
}

animate();
maybeStartAutoRecord();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
