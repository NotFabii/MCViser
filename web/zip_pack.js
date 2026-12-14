/**
 * Pure browser-native ZIP Resource Pack unpacker (zero external JS dependencies!).
 * Uses the built-in Web Streams DecompressionStream('deflate-raw') API to extract
 * standard Minecraft-layout .zip texture/resource packs right inside the browser.
 *
 * Supports swapping:
 *   - Block textures (stone_bricks, chiseled_stone_bricks, polished_andesite, deepslate_tiles,
 *     polished_deepslate, quartz_block_top, quartz_pillar, oak_planks, grass_block_top, glass)
 *   - Skins (wide/steve.png, steve.png, wide/alex.png, alex.png)
 *   - Diamond Sword & Armor textures
 *   - HUD Hearts & Crit Particle
 *   - Optional OGG/WAV sounds inside assets/minecraft/sounds/...
 */

async function inflateRaw(compressedBytes) {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const chunks = [];
  const reader = ds.readable.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const total = chunks.reduce((a, b) => a + b.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

/**
 * Parse a standard ZIP ArrayBuffer into a Map<normalizedPath, Uint8Array>.
 * Handles Central Directory parsing so data descriptors (bit 3) work reliably.
 */
export async function parseZip(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);

  // Locate End of Central Directory record (0x06054b50)
  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid ZIP file (EOCD not found)');

  const cdEntries = view.getUint16(eocd + 10, true);
  let cdOffset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder('utf-8');
  const files = new Map();

  for (let i = 0; i < cdEntries; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOff = view.getUint32(cdOffset + 42, true);

    const rawName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    const normName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (normName.endsWith('/')) continue;
    // Only extract PNG textures and OGG/WAV sounds + pack.mcmeta
    const lower = normName.toLowerCase();
    if (!lower.endsWith('.png') && !lower.endsWith('.ogg') && !lower.endsWith('.wav') && !lower.endsWith('pack.mcmeta')) {
      continue;
    }

    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = compData.slice();
    } else if (method === 8) {
      data = await inflateRaw(compData);
    } else {
      continue;
    }
    files.set(lower, data);
  }
  return files;
}

// Map MCViser logical texture slots to standard Resource Pack candidate paths (modern + legacy)
const SLOT_CANDIDATES = {
  'blocks/stone_bricks.png':       ['textures/block/stone_bricks.png', 'textures/blocks/stonebrick.png'],
  'blocks/chiseled_stone.png':     ['textures/block/chiseled_stone_bricks.png', 'textures/blocks/stonebrick_carved.png'],
  'blocks/polished_stone.png':     ['textures/block/polished_andesite.png', 'textures/block/smooth_stone.png', 'textures/blocks/stone_andesite_smooth.png'],
  'blocks/deepslate_tiles.png':    ['textures/block/deepslate_tiles.png', 'textures/block/obsidian.png', 'textures/blocks/obsidian.png'],
  'blocks/polished_deepslate.png': ['textures/block/polished_deepslate.png', 'textures/block/deepslate_bricks.png'],
  'blocks/quartz_tile.png':        ['textures/block/quartz_block_top.png', 'textures/blocks/quartz_block_top.png'],
  'blocks/quartz_pillar.png':      ['textures/block/quartz_pillar.png', 'textures/block/quartz_block_side.png', 'textures/blocks/quartz_block_lines.png'],
  'blocks/wood_planks.png':        ['textures/block/oak_planks.png', 'textures/blocks/planks_oak.png'],
  'blocks/meadow_turf.png':        ['textures/block/moss_block.png', 'textures/block/grass_block_top.png', 'textures/blocks/grass_top.png'],
  'blocks/arena_glass.png':        ['textures/block/glass.png', 'textures/blocks/glass.png'],
  'skins/fighter_cobalt.png':      ['textures/entity/player/wide/steve.png', 'textures/entity/steve.png', 'skins/fighter_cobalt.png'],
  'skins/fighter_crimson.png':     ['textures/entity/player/wide/alex.png', 'textures/entity/alex.png', 'skins/fighter_crimson.png'],
  'skins/fighter_classic.png':     ['textures/entity/player/wide/steve.png', 'textures/entity/steve.png', 'skins/fighter_classic.png'],
  'items/crystal_sword.png':       ['textures/item/diamond_sword.png', 'textures/items/diamond_sword.png'],
  'items/crystal_axe.png':         ['textures/item/diamond_axe.png', 'textures/items/diamond_axe.png'],
  'items/netherite_sword.png':     ['textures/item/netherite_sword.png'],
  'items/netherite_axe.png':       ['textures/item/netherite_axe.png'],
  'items/mace.png':                ['textures/item/mace.png'],
  'items/wind_charge.png':         ['textures/item/wind_charge.png'],
  'items/ender_pearl.png':         ['textures/item/ender_pearl.png'],
  'items/golden_apple.png':        ['textures/item/golden_apple.png'],
  'items/totem.png':               ['textures/item/totem_of_undying.png'],
  'items/elytra_item.png':         ['textures/item/elytra.png'],
  'items/netherite_chestplate.png':['textures/item/netherite_chestplate.png'],
  'items/shield_front.png':        ['textures/entity/shield/shield_base_nopattern.png', 'textures/entity/shield_base_nopattern.png'],
  'entity/elytra.png':             ['textures/entity/equipment/wings/elytra.png', 'textures/entity/elytra.png'],
  'items/wooden_bow.png':          ['textures/item/bow.png', 'textures/items/bow_standby.png'],
  'items/crossbow.png':            ['textures/item/crossbow_standby.png', 'textures/item/crossbow_arrow.png'],
  'items/splash_potion.png':       ['textures/item/splash_potion.png', 'textures/items/potion_bottle_splash.png'],
  'items/golden_carrot.png':       ['textures/item/golden_carrot.png', 'textures/items/carrot_golden.png'],
  'armor/crystal_armor.png':       ['textures/entity/equipment/humanoid/diamond.png', 'textures/models/armor/diamond_layer_1.png'],
  'armor/crystal_leggings.png':    ['textures/entity/equipment/humanoid_leggings/diamond.png', 'textures/models/armor/diamond_layer_2.png'],
  'armor/netherite_armor.png':     ['textures/entity/equipment/humanoid/netherite.png', 'textures/models/armor/netherite_layer_1.png'],
  'armor/netherite_leggings.png':  ['textures/entity/equipment/humanoid_leggings/netherite.png', 'textures/models/armor/netherite_layer_2.png'],
  'hud/heart_full.png':            ['textures/gui/sprites/hud/heart/full.png'],
  'hud/heart_half.png':            ['textures/gui/sprites/hud/heart/half.png'],
  'hud/heart_empty.png':           ['textures/gui/sprites/hud/heart/container.png'],
  'particles/crit_star.png':       ['textures/particle/critical_hit.png'],
};

const SOUND_PATTERNS = {
  crit:      ['sounds/entity/player/attack/crit'],
  knockback: ['sounds/entity/player/attack/knockback'],
  strong:    ['sounds/entity/player/attack/strong'],
  weak:      ['sounds/entity/player/attack/weak'],
  nodamage:  ['sounds/entity/player/attack/nodamage'],
  sweep:     ['sounds/entity/player/attack/sweep'],
  hurt:      ['sounds/damage/hit'],
  step:         ['sounds/step/stone'],
  kill:         ['sounds/random/levelup', 'sounds/random/orb'],
  shield_block: ['sounds/item/shield/block'],
  shield_break: ['sounds/item/shield/break'],
  bow:          ['sounds/random/bow', 'sounds/item/crossbow/shoot'],
  potion:       ['sounds/random/glass'],
  mace_smash:   ['sounds/item/mace/smash_ground_heavy', 'sounds/item/mace/smash_ground', 'sounds/item/mace/smash_air'],
  wind_charge:  ['sounds/entity/wind_charge/wind_burst'],
  totem:        ['sounds/item/totem/use_totem'],
};

/**
 * Unpack a user-supplied Resource Pack ZIP into Blob URLs for textures & raw ArrayBuffers for sounds.
 */
export async function loadResourcePackZip(file) {
  const buf = await file.arrayBuffer();
  const entries = await parseZip(buf);

  const textureUrls = {};
  const soundBuffers = {};
  let texCount = 0;
  let sndCount = 0;

  // Helper to match path suffix (works even if the zip has a top-level wrapper folder!)
  const findBySuffix = (suffixes) => {
    for (const suf of suffixes) {
      for (const [path, data] of entries.entries()) {
        if (path.endsWith(suf)) return data;
      }
    }
    return null;
  };

  for (const [slot, candidates] of Object.entries(SLOT_CANDIDATES)) {
    const data = findBySuffix(candidates);
    if (data) {
      const blob = new Blob([data], { type: 'image/png' });
      textureUrls[slot] = URL.createObjectURL(blob);
      texCount++;
    }
  }

  for (const [cat, pats] of Object.entries(SOUND_PATTERNS)) {
    const arr = [];
    for (const [path, data] of entries.entries()) {
      if ((path.endsWith('.ogg') || path.endsWith('.wav')) && pats.some((p) => path.includes(p))) {
        arr.push(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
        sndCount++;
      }
    }
    if (arr.length > 0) soundBuffers[cat] = arr;
  }

  return { textureUrls, soundBuffers, texCount, sndCount, name: file.name };
}
