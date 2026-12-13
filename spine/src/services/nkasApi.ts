import type { CharacterItem, BurstItem, MonsterItem, FavoriteItem, EventSceneItem, CharacterPose } from '../types';
import { getKoreanName, getCharacterSubInfo, getCharacterColor, getCharacterVariantType, isCharacterNpc, MARKDOWN_CHARACTERS } from '../data/translations';
import { getCharacterManufacturer } from '../data/manufacturers';
import characterPosesData from '../data/characterPoses.json';

// 외부 NKAS Spine 에셋 CDN 호스트 주소 (서드파티 도메인이므로 유지)
const SPINE_BASE = 'https://nkas-l2d.pages.dev';
const MAIN_BASE = 'https://nkas.pages.dev';
const CACHE_KEY = 'nikke_cached_nkas_data_v11';

export interface FetchedData {
  characters: CharacterItem[];
  bursts: BurstItem[];
  monsters: MonsterItem[];
  favorites: FavoriteItem[];
  eventScenes: EventSceneItem[];
  newIds: Set<string>;
  aliases: Record<string, string[]>;
  colors: Record<string, string>;
  cachedAt?: number;
}

export function getCharacterPoseFileName(charId: string, pose: CharacterPose): string {
  if (pose === 'idle') return charId;
  if (pose === 'aim') return charId.replace('_', '_aim_');
  if (pose === 'cover') return charId.replace('_', '_cover_');
  return charId;
}

export function extractBaseCharacterId(burstId: string): string {
  const m1 = burstId.match(/^(c\d+)_(?:sk[i|l]llcut)_(\d+)$/i);
  if (m1) return `${m1[1]}_${m1[2]}`;
  const m2 = burstId.match(/^(c\d+_\d+)_(?:sk[i|l]llcut)/i);
  if (m2) return m2[1];
  return burstId.replace(/_sk[i|l]llcut.*$/i, '');
}

/**
 * Retrieve cached NKAS metadata from localStorage
 */
export function getCachedNKASData(): FetchedData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.characters) && parsed.characters.length > 0) {
      return {
        ...parsed,
        newIds: new Set(parsed.newIdsList || [])
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Save NKAS metadata to localStorage cache
 */
export function saveNKASDataToCache(data: FetchedData): void {
  try {
    const toSave = {
      ...data,
      newIdsList: Array.from(data.newIds),
      cachedAt: Date.now()
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(toSave));
  } catch (e) {
    console.warn('Failed to save NKAS data to localStorage cache', e);
  }
}

export function clearNKASDataCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export async function fetchAllNKASData(
  forceRefresh: boolean = false,
  onBackgroundUpdate?: (fresh: FetchedData) => void
): Promise<FetchedData> {
  if (forceRefresh) {
    clearNKASDataCache();
  }
  const cached = getCachedNKASData();
  // If cache exists and not forced, return cached data immediately and refresh with cache-bypass in background
  if (cached && !forceRefresh) {
    setTimeout(() => {
      fetchFreshNKASData(true)
        .then(fresh => {
          saveNKASDataToCache(fresh);
          onBackgroundUpdate?.(fresh);
        })
        .catch(() => {});
    }, 1000);
    return cached;
  }

  const fresh = await fetchFreshNKASData(forceRefresh);
  saveNKASDataToCache(fresh);
  return fresh;
}

async function fetchFreshNKASData(forceRefresh: boolean = false): Promise<FetchedData> {
  const cacheBust = forceRefresh ? `?t=${Date.now()}` : '';
  const fetchOptions: RequestInit = forceRefresh ? { cache: 'no-store' } : {};

  const [
    charsRes,
    burstsRes,
    monstersRes,
    favsRes,
    eventsRes,
    newRes,
    aliasesRes,
    colorsRes
  ] = await Promise.all([
    fetch(`${SPINE_BASE}/characters.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${SPINE_BASE}/bursts.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${SPINE_BASE}/monsters.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${SPINE_BASE}/favorites.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${SPINE_BASE}/eventscenes.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${SPINE_BASE}/new.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ([])),
    fetch(`${MAIN_BASE}/nk_data/aliases.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({})),
    fetch(`${MAIN_BASE}/nk_data/colors.json${cacheBust}`, fetchOptions).then(r => r.json()).catch(() => ({}))
  ]);

  const newIds = new Set<string>(Array.isArray(newRes) ? newRes : []);
  const posesMap = (characterPosesData || {}) as Record<string, CharacterPose[]>;

  // Process Characters: Markdown canonical list first, then characters.json fallback for missing entries
  const spineEntries = Object.entries(charsRes as Record<string, string>)
    .filter(([id, name]) => {
      const lowerId = id.toLowerCase();
      const lowerName = (name || '').toLowerCase();
      return !lowerId.includes('dummy') && !lowerName.includes('placeholder');
    });

  const spineByFull = new Map<string, { id: string; name: string }>();
  const spineByBase = new Map<string, { id: string; name: string }[]>();
  for (const [id, name] of spineEntries) {
    const lowerId = id.toLowerCase();
    const item = { id, name };
    spineByFull.set(lowerId, item);
    const baseId = lowerId.split('_')[0];
    if (!spineByBase.has(baseId)) spineByBase.set(baseId, []);
    spineByBase.get(baseId)!.push(item);
  }

  const buildThumbnails = (id: string) => ({
    icon: `${MAIN_BASE}/characters/si_${id}_s.png`,
    iconFallback: `${MAIN_BASE}/characters_missing_si/si_${id}_s.png`,
    medium: `${MAIN_BASE}/characters/mi_${id}_s.png`,
    full: `${MAIN_BASE}/characters/${id}.png`,
    hq: `${MAIN_BASE}/characters_hq/${id}.png`
  });

  const characters: CharacterItem[] = [];
  const coveredSpineIds = new Set<string>();

  for (const mdEntry of MARKDOWN_CHARACTERS) {
    const mdId = mdEntry.id.toLowerCase();
    const resolved =
      spineByFull.get(mdId) ||
      spineByFull.get(`${mdId}_00`) ||
      spineByBase.get(mdId)?.[0];
    if (!resolved) continue;

    coveredSpineIds.add(resolved.id.toLowerCase());
    const isNpc = Boolean(mdEntry.isNpc);
    const poses = posesMap[resolved.id] || (isNpc || resolved.id.startsWith('c9') ? ['idle'] : ['idle', 'aim', 'cover']);
    characters.push({
      id: resolved.id,
      uid: `${resolved.id}__${mdEntry.displayName}`,
      name: resolved.name,
      displayName: mdEntry.displayName,
      krName: mdEntry.displayName,
      subInfo: mdEntry.subInfo,
      manufacturer: mdEntry.manufacturer,
      variantType: mdEntry.variantType,
      isNpc: mdEntry.isNpc,
      color: mdEntry.color || colorsRes[resolved.name] || colorsRes[resolved.id],
      isNew: newIds.has(resolved.id),
      poses: poses as CharacterPose[],
      thumbnails: buildThumbnails(resolved.id)
    });
  }

  for (const [id, name] of spineEntries) {
    if (coveredSpineIds.has(id.toLowerCase())) continue;
    const isNew = newIds.has(id);
    const isNpc = isCharacterNpc(id, name);
    const krName = getKoreanName(name, id);
    const subInfo = getCharacterSubInfo(id, name);
    const displayName = krName || name;
    const poses = posesMap[id] || (isNpc ? ['idle'] : ['idle', 'aim', 'cover']);
    characters.push({
      id,
      uid: id,
      name,
      displayName,
      krName,
      subInfo,
      manufacturer: getCharacterManufacturer(id, name),
      variantType: getCharacterVariantType(id, name),
      isNpc: isNpc || undefined,
      isNew,
      poses: poses as CharacterPose[],
      color: getCharacterColor(id, name) || colorsRes[name] || colorsRes[id],
      thumbnails: buildThumbnails(id)
    });
  }

  // Process Bursts
  const bursts: BurstItem[] = Object.entries(burstsRes as Record<string, string>)
    .filter(([id, name]) => !id.toLowerCase().includes('dummy') && !(name || '').toLowerCase().includes('placeholder'))
    .map(([id, name]) => {
      const isNew = newIds.has(id);
      const baseCharId = extractBaseCharacterId(id);
      const krName = getKoreanName(name, baseCharId);
      const baseSubInfo = getCharacterSubInfo(baseCharId, name);
      const subInfo = baseSubInfo ? `${baseSubInfo} · 버스트` : '버스트 스킬컷';
      const displayName = krName ? `${krName}: 버스트` : `${name} (Burst)`;
      return {
        id,
        name,
        displayName,
        krName: displayName,
        subInfo,
        characterId: baseCharId,
        color: getCharacterColor(baseCharId, name) || colorsRes[name] || colorsRes[baseCharId],
        isNew,
        thumbnail: `${MAIN_BASE}/characters/si_${baseCharId}_s.png`
      };
    });

  // Process Monsters / Raptures
  const monsters: MonsterItem[] = Object.entries(monstersRes as Record<string, string>)
    .filter(([id, name]) => !id.toLowerCase().includes('dummy') && !(name || '').toLowerCase().includes('placeholder'))
    .map(([id, name]) => {
      return {
        id,
        name,
        displayName: name,
        subInfo: '랩쳐 / 보스',
        isNew: newIds.has(id),
        thumbnail: `${SPINE_BASE}/monsters/${id}/default/${id}.png`
      };
    });

  // Process Favorites
  const favorites: FavoriteItem[] = Object.entries(favsRes as Record<string, { name: string }>)
    .filter(([id]) => !id.toLowerCase().includes('dummy'))
    .map(([id, val]) => {
      const charMatch = id.match(/FavoriteItemScene_(c\d+_\d+)/);
      const charId = charMatch ? charMatch[1] : undefined;
      const krName = charId ? getKoreanName('', charId) : undefined;
      const baseSubInfo = charId ? getCharacterSubInfo(charId) : undefined;
      const subInfo = baseSubInfo ? `${baseSubInfo} · 애장품` : '애장품 스토리';
      const rawName = typeof val === 'object' && val?.name ? val.name : String(val || id);
      const displayName = krName ? `${krName}: 애장품` : rawName;
      return {
        id,
        name: rawName,
        displayName,
        krName: displayName,
        subInfo,
        characterId: charId,
        color: charId ? (getCharacterColor(charId) || colorsRes[charId]) : undefined,
        isNew: newIds.has(id),
        icon: charId ? `${MAIN_BASE}/favorite_items/si_favoriteitem_${charId}.png` : undefined,
        wallpaper: charId ? `${MAIN_BASE}/favorite_items/mi_favoriteitem_wallpaper_${charId}.png` : undefined,
        sceneSi: `${MAIN_BASE}/favorites/${id}_si.png`,
        sceneMi: `${MAIN_BASE}/favorites/${id}_mi.png`
      };
    });

  // Process Event Scenes
  const eventScenes: EventSceneItem[] = Object.entries(eventsRes as Record<string, { name: string; mi?: string }>)
    .filter(([id]) => !id.toLowerCase().includes('dummy'))
    .map(([id, val]) => {
      const rawName = typeof val === 'object' && val?.name ? val.name : String(val || id);
      return {
        id,
        name: rawName,
        displayName: rawName,
        subInfo: '이벤트 컷신',
        isNew: newIds.has(id),
        sceneSi: `${MAIN_BASE}/eventscenes/${id}_si.png`,
        sceneMi: `${MAIN_BASE}/eventscenes/${id}_mi.png`
      };
    });

  return {
    characters,
    bursts,
    monsters,
    favorites,
    eventScenes,
    newIds,
    aliases: aliasesRes || {},
    colors: colorsRes || {},
    cachedAt: Date.now()
  };
}

export function parseAtlasPngFiles(atlasText: string, defaultBaseName: string): string[] {
  const pngs = new Set<string>();
  const lines = atlasText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.toLowerCase().endsWith('.png')) {
      pngs.add(line);
    }
  }
  if (pngs.size === 0) {
    pngs.add(`${defaultBaseName}.png`);
  }
  return Array.from(pngs);
}

export const AssetUrls = {
  characterPose: (charId: string, pose: CharacterPose, fileOrExt: 'atlas' | 'skel' | 'png' | string) => {
    const baseName = getCharacterPoseFileName(charId, pose);
    if (fileOrExt.endsWith('.png') || fileOrExt.endsWith('.skel') || fileOrExt.endsWith('.atlas')) {
      return `${SPINE_BASE}/characters/${charId}/${pose}/${fileOrExt}`;
    }
    const cleanExt = fileOrExt.startsWith('.') ? fileOrExt.slice(1) : fileOrExt;
    return `${SPINE_BASE}/characters/${charId}/${pose}/${baseName}.${cleanExt}`;
  },

  burst: (burstId: string, fileOrExt: 'atlas' | 'skel' | 'png' | string) => {
    if (fileOrExt.endsWith('.png') || fileOrExt.endsWith('.skel') || fileOrExt.endsWith('.atlas')) {
      return `${SPINE_BASE}/bursts/${burstId}/${fileOrExt}`;
    }
    const cleanExt = fileOrExt.startsWith('.') ? fileOrExt.slice(1) : fileOrExt;
    return `${SPINE_BASE}/bursts/${burstId}/${burstId}.${cleanExt}`;
  },

  monster: (monsterId: string, fileOrExt: 'atlas' | 'skel' | 'png' | string) => {
    if (fileOrExt.endsWith('.png') || fileOrExt.endsWith('.skel') || fileOrExt.endsWith('.atlas')) {
      return `${SPINE_BASE}/monsters/${monsterId}/default/${fileOrExt}`;
    }
    const cleanExt = fileOrExt.startsWith('.') ? fileOrExt.slice(1) : fileOrExt;
    return `${SPINE_BASE}/monsters/${monsterId}/default/${monsterId}.${cleanExt}`;
  },

  favorite: (favId: string, fileOrExt: 'atlas' | 'skel' | 'png' | string) => {
    if (fileOrExt.endsWith('.png') || fileOrExt.endsWith('.skel') || fileOrExt.endsWith('.atlas')) {
      return `${SPINE_BASE}/favorites/${favId}/default/${fileOrExt}`;
    }
    const cleanExt = fileOrExt.startsWith('.') ? fileOrExt.slice(1) : fileOrExt;
    return `${SPINE_BASE}/favorites/${favId}/default/${favId}.${cleanExt}`;
  },

  eventScene: (eventId: string, fileOrExt: 'atlas' | 'skel' | 'png' | string) => {
    if (fileOrExt.endsWith('.png') || fileOrExt.endsWith('.skel') || fileOrExt.endsWith('.atlas')) {
      return `${SPINE_BASE}/eventscenes/${eventId}/${fileOrExt}`;
    }
    const cleanExt = fileOrExt.startsWith('.') ? fileOrExt.slice(1) : fileOrExt;
    return `${SPINE_BASE}/eventscenes/${eventId}/${eventId}.${cleanExt}`;
  },

  characterIcon: (charId: string) => `${MAIN_BASE}/characters/si_${charId}_s.png`,
  characterMedium: (charId: string) => `${MAIN_BASE}/characters/mi_${charId}_s.png`,
  characterFull: (charId: string) => `${MAIN_BASE}/characters/${charId}.png`,
  characterHQ: (charId: string) => `${MAIN_BASE}/characters_hq/${charId}.png`,
};
