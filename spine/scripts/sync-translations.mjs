import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultSettingsDir = 'C:/Users/sdmsa/내 드라이브/Obsidian/Obsidian/NIKKE/Settings';
const settingsDir = process.env.OBSIDIAN_SETTINGS_DIR || defaultSettingsDir;
const targetTranslationsFile = path.resolve(__dirname, '../src/data/translations.ts');
const targetManufacturersFile = path.resolve(__dirname, '../src/data/manufacturers.ts');

function findFile(dir, fileName) {
  if (!fs.existsSync(dir)) return null;
  const directPath = path.join(dir, fileName);
  if (fs.existsSync(directPath)) return directPath;
  const target = fileName.toLowerCase();
  const files = fs.readdirSync(dir);
  const found = files.find(f => f.toLowerCase() === target);
  return found ? path.join(dir, found) : null;
}

function autoBalanceParentheses(str) {
  if (!str) return str;
  let openCount = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') openCount++;
    else if (str[i] === ')') openCount--;
  }
  let result = str;
  while (openCount > 0) {
    result += ')';
    openCount--;
  }
  return result;
}

export function formatCharacterDisplayName(char, fallbackName = '') {
  if (char) {
    const pureName = (char.name || fallbackName || '').trim();
    const alt = (char.alternate || '').trim();
    const varnt = (char.variant || '').trim();

    if (pureName === '퀸' && (alt === '마코토' || varnt === '마코토')) {
      return '퀸 (마코토)';
    }

    const cleanAlt = alt ? alt.replace(/[()]/g, '').trim() : '';
    const cleanVar = varnt ? varnt.replace(/[()]/g, '').trim() : '';

    if (varnt && varnt !== '-') {
      if (cleanVar === '가칭' || cleanVar === '임시') {
        return `${pureName} (${cleanVar})`;
      }
      return `${pureName}: ${varnt}`;
    } else if (alt && alt !== '-') {
      if (cleanAlt === '가칭' || cleanAlt === '임시') {
        return `${pureName} (${cleanAlt})`;
      }
      return `${pureName}: ${alt}`;
    }

    if (fallbackName && fallbackName !== pureName) {
      return formatCharacterDisplayName(null, fallbackName);
    }
    return pureName;
  }

  if (!fallbackName) return '';

  const cleanName = autoBalanceParentheses(
    fallbackName.replace(/\(\s*\(\s*(.*?)\s*\)\s*\)/g, '($1)').trim()
  );

  if (/^퀸\s*[:：(]\s*마코토\s*\)?$/.test(cleanName)) {
    return '퀸 (마코토)';
  }

  const parenMatch = cleanName.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (parenMatch) {
    const candPure = parenMatch[1].trim();
    const candExt = autoBalanceParentheses(parenMatch[2].trim());
    const cleanCandExt = candExt.replace(/[()]/g, '').trim();
    if (
      cleanCandExt === '가칭' ||
      cleanCandExt === '임시' ||
      (candPure === '퀸' && cleanCandExt === '마코토')
    ) {
      return `${candPure} (${cleanCandExt})`;
    }
    return `${candPure}: ${candExt}`;
  }

  const colonMatch = cleanName.match(/^(.+?)\s*[:：]\s*(.+)$/);
  if (colonMatch) {
    const candPure = colonMatch[1].trim();
    const candExt = autoBalanceParentheses(colonMatch[2].trim());
    const cleanCandExt = candExt.replace(/[()]/g, '').trim();
    if (candPure === '퀸' && cleanCandExt === '마코토') {
      return '퀸 (마코토)';
    }
    if (cleanCandExt === '가칭' || cleanCandExt === '임시') {
      return `${candPure} (${cleanCandExt})`;
    }
    return `${candPure}: ${candExt}`;
  }

  return cleanName;
}

function normalizeHexColor(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const clean = raw.replace(/[\\#]/g, '').trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean) || /^[0-9A-F]{3}$/.test(clean)) {
    return `#${clean}`;
  }
  return '';
}

function formatSubInfo(info) {
  const processInfo = (str, isSquad = false) => {
    if (!str || str === '-') return [];
    const list = str
      .replace(/엑스트라/g, '기타')
      .split(/[,/·|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return isSquad
      ? list.filter((s) => !['기타', 'NPC', '엑스트라', '???', '-'].includes(s))
      : list;
  };

  const totalItems = [];
  const seen = new Set();
  const addItem = (text) => {
    if (text && text !== '-' && !seen.has(text)) {
      totalItems.push(text);
      seen.add(text);
    }
  };

  processInfo(info.company).forEach((c) => addItem(c));
  processInfo(info.squad, true).forEach((s) => addItem(s));
  processInfo(info.role).forEach((r) => addItem(r));

  return totalItems.join(' · ');
}

function getVariantKind(lowerId, cleanAlt, cleanSkin, isNpc) {
  if (cleanSkin || (!isNpc && /_\d+$/.test(lowerId) && !lowerId.endsWith('_00'))) {
    return 'skin';
  }
  if (cleanAlt) return 'alt';
  return 'base';
}

const COMP_FILE_TO_MANUFACTURER = {
  'ELYSION.md': 'elysion',
  'MISSILIS.md': 'missilis',
  'TETRA.md': 'tetra',
  'PILGRIM.md': 'pilgrim',
  'HERETIC.md': 'heretic',
  'ABNORMAL.md': 'abnormal',
  'NPC.md': 'npc',
  'EXTRA.md': 'npc'
};

const SECTION_TO_MANUFACTURER = {
  '엘리시온': 'elysion',
  '미실리스': 'missilis',
  '테트라': 'tetra',
  '필그림': 'pilgrim',
  '에덴': 'pilgrim',
  '헬레틱': 'heretic',
  '어브노멀': 'abnormal',
  'NPC': 'npc',
  '기타': 'npc',
  '엑스트라': 'npc',
  'V.T.C.': 'npc'
};

function sanitizeName(str) {
  if (!str) return '';
  return str
    .normalize('NFC')
    .replace(/[().\s_\-:\\/]/g, '')
    .toLowerCase();
}

function getSourcePriority(sourceFile) {
  if (!sourceFile) return 0;
  const lower = sourceFile.toLowerCase();
  // CHARACTERS_META.md 최우선 > 엘리시온 > 미실리스 > 테트라 > 필그림 > 헬레틱 > 어브노멀 > NPC/기타
  if (lower === 'characters_meta.md') return 30;
  if (lower === 'elysion.md') return 20;
  if (lower === 'missilis.md') return 19;
  if (lower === 'tetra.md') return 18;
  if (lower === 'pilgrim.md') return 17;
  if (lower === 'heretic.md') return 16;
  if (lower === 'abnormal.md') return 15;
  if (lower === 'npc.md') return 12;
  return 10;
}

function shouldUpdateManufacturer(currentMfg, newMfg) {
  if (!currentMfg) return true;
  if (currentMfg === 'npc' && newMfg && newMfg !== 'npc') return true;
  return false;
}

function shouldUpdateSubInfo(currentSubInfo, newSubInfo, isNpcRow) {
  if (!currentSubInfo) return true;
  if (currentSubInfo === 'NPC' && newSubInfo && newSubInfo !== 'NPC') return true;
  if (!isNpcRow && newSubInfo) return true;
  return false;
}

function run() {
  const idToKorean = {};
  const idToSubInfo = {};
  const idToColor = {};
  const idToVariant = {};
  const idToNpc = {};
  const nameToKorean = {};
  const nameToSubInfo = {};
  const nameToColor = {};

  const idToManufacturer = {};
  const nameToManufacturer = {};
  const markdownCharMap = new Map(); // `${lowerId}__${sanitizeName(displayName)}` -> entry + priority

  // Track primary character per ID (by source priority) and store colliding characters
  // under composite keys `${id}__${sanitizeName(name)}`, matching nikke-spine-character-list.
  const idBaseInfo = {}; // lowerId -> { pureName, priority }
  const idManufacturersSet = {}; // lowerId -> Set<manufacturer>
  const idDistinctNames = {}; // lowerId -> Set<sanitizedName>
  const upsertIdRecord = (lowerId, charName, displayName, subInfo, hexColor, manufacturer, sourceFile, isNpc) => {
    const pureName = (charName || '').trim();
    if (!pureName || pureName === '-') return;
    const sNew = sanitizeName(pureName);
    const newPriority = getSourcePriority(sourceFile);
    const existing = idBaseInfo[lowerId];
    if (!idManufacturersSet[lowerId]) idManufacturersSet[lowerId] = new Set();
    if (manufacturer) idManufacturersSet[lowerId].add(manufacturer);
    if (!idDistinctNames[lowerId]) idDistinctNames[lowerId] = new Set();
    if (sNew) idDistinctNames[lowerId].add(sNew);

    const isHigherPriority = Boolean(existing && newPriority > existing.priority);
    const compositeKey = `${lowerId}__${sNew}`;
    if (!idToKorean[compositeKey] || !isNpc || isHigherPriority) {
      idToKorean[compositeKey] = displayName;
    }
    if (subInfo && shouldUpdateSubInfo(idToSubInfo[compositeKey], subInfo, isNpc)) {
      idToSubInfo[compositeKey] = subInfo;
    }
    if (hexColor && (!idToColor[compositeKey] || !isNpc || isHigherPriority)) {
      idToColor[compositeKey] = hexColor;
    }
    if (isHigherPriority || shouldUpdateManufacturer(idToManufacturer[compositeKey], manufacturer)) {
      idToManufacturer[compositeKey] = manufacturer;
    }
    if (idToNpc[compositeKey] === undefined || !isNpc || isHigherPriority) {
      idToNpc[compositeKey] = Boolean(isNpc);
    }

    const isSameCharacter = !existing || sanitizeName(existing.pureName) === sNew;
    if (isSameCharacter) {
      if (existing && newPriority < existing.priority) {
        return;
      }
      idBaseInfo[lowerId] = { pureName, priority: newPriority };
      idToKorean[lowerId] = displayName;
      if (subInfo && shouldUpdateSubInfo(idToSubInfo[lowerId], subInfo, isNpc)) {
        idToSubInfo[lowerId] = subInfo;
      }
      if (hexColor && (!idToColor[lowerId] || !isNpc || isHigherPriority)) {
        idToColor[lowerId] = hexColor;
      }
      if (isHigherPriority || shouldUpdateManufacturer(idToManufacturer[lowerId], manufacturer)) {
        idToManufacturer[lowerId] = manufacturer;
      }
      if (idToNpc[lowerId] === undefined || !isNpc || isHigherPriority) {
        idToNpc[lowerId] = Boolean(isNpc);
      }
    } else if (newPriority > existing.priority) {
      idBaseInfo[lowerId] = { pureName, priority: newPriority };
      idToKorean[lowerId] = displayName;
      if (subInfo) idToSubInfo[lowerId] = subInfo;
      if (hexColor) idToColor[lowerId] = hexColor;
      if (manufacturer) idToManufacturer[lowerId] = manufacturer;
      idToNpc[lowerId] = Boolean(isNpc);
    }
  };

  // 1. Read company markdown files (7-col: 공식 ID | 캐릭터 | 이격 | 스킨 | 스쿼드 | 색상 | 역할)
  const companyFiles = ['ELYSION.md', 'MISSILIS.md', 'TETRA.md', 'PILGRIM.md', 'HERETIC.md', 'ABNORMAL.md', 'NPC.md', 'EXTRA.md'];
  for (const compFile of companyFiles) {
    const filePath = findFile(settingsDir, compFile);
    if (!filePath || !fs.existsSync(filePath)) continue;
    const compKey = COMP_FILE_TO_MANUFACTURER[compFile] || 'npc';
    const company = compFile.replace('.md', '');

    const compContent = fs.readFileSync(filePath, 'utf8');
    const compLines = compContent.split('\n');
    for (const cLine of compLines) {
      const trimmed = cLine.trim();
      if (!trimmed.startsWith('|') || trimmed.includes('공식 ID') || trimmed.includes('---')) continue;
      const cols = trimmed.split('|').map(s => s.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1);
      if (cols.length >= 7) {
        const [id, charName, altName, skinName, squad, _color, role] = cols;
        if (!id || id === '-') continue;
        const lowerId = id.toLowerCase();
        const isNpc = compKey === 'npc' || ['NPC', '기타', '엑스트라'].includes((role || '').trim());

        const cleanAlt = altName && altName !== '-' ? altName : '';
        const cleanSkin = skinName && skinName !== '-' ? skinName : '';
        const displayName = formatCharacterDisplayName({
          name: charName,
          alternate: cleanAlt,
          variant: cleanSkin
        }, charName);
        const subInfo = formatSubInfo({ company, squad, role });
        const hexColor = normalizeHexColor(_color);
        if (hexColor && charName && charName !== '-' && !cleanAlt && !cleanSkin && !isNpc) {
          const lowerName = charName.toLowerCase();
          if (!nameToColor[lowerName]) {
            nameToColor[lowerName] = hexColor;
          }
        }

        upsertIdRecord(lowerId, charName, displayName, subInfo, hexColor, compKey, compFile, isNpc);

        const mdVariantType = getVariantKind(lowerId, cleanAlt, cleanSkin, isNpc);
        if (!idToVariant[lowerId] || !isNpc) {
          idToVariant[lowerId] = mdVariantType;
        }

        // Record canonical Markdown character card entry (ordered & prioritized by source file)
        // Exclude mass-produced NPC variants like "마리아-102", "마리아-2"
        const isExcludedMariaVariant = /^마리아-\d+$/.test((charName || '').trim());
        const mdKey = `${lowerId}__${sanitizeName(displayName)}`;
        const mdPriority = getSourcePriority(compFile);
        const existingMd = markdownCharMap.get(mdKey);
        if (!isExcludedMariaVariant && (!existingMd || mdPriority > existingMd.priority)) {
          markdownCharMap.set(mdKey, {
            id: lowerId,
            displayName,
            subInfo: subInfo || undefined,
            color: hexColor || undefined,
            manufacturer: compKey,
            variantType: mdVariantType,
            isNpc: isNpc || undefined,
            priority: mdPriority
          });
        }

        // Manufacturer mapping (by name)
        if (charName && charName !== '-') {
          const lowerName = charName.toLowerCase();
          if (shouldUpdateManufacturer(nameToManufacturer[lowerName], compKey)) {
            nameToManufacturer[lowerName] = compKey;
          }
        }
      }
    }
  }

  // 2. Read CHARACTERS_META.md (6-col: 공식 ID | 캐릭터명 | 이격 | 스킨명 | 역할 | 표시용 한글명)
  const metaPath = findFile(settingsDir, 'CHARACTERS_META.md');
  if (metaPath && fs.existsSync(metaPath)) {
    const content = fs.readFileSync(metaPath, 'utf8');
    const lines = content.split('\n');
    let currentManufacturer = 'npc';
    let colMap = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('## ')) {
        const secName = trimmed.replace(/^##\s+/, '').trim();
        currentManufacturer = SECTION_TO_MANUFACTURER[secName] || 'npc';
        continue;
      }
      if (!trimmed.startsWith('|') || trimmed.includes('---')) continue;
      const cols = trimmed.split('|').map(s => s.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1);

      if (cols.some(c => c.includes('공식 ID') || c.includes('공식ID'))) {
        colMap = {};
        cols.forEach((col, idx) => {
          const c = col.replace(/\s+/g, '');
          if (c.includes('공식ID') || c === 'ID') colMap.id = idx;
          else if (c.includes('캐릭터명') || c === '캐릭터' || c === '이름') colMap.charName = idx;
          else if (c.includes('이격')) colMap.altName = idx;
          else if (c.includes('스킨명') || c === '스킨') colMap.skinName = idx;
          else if (c.includes('역할')) colMap.role = idx;
          else if (c.includes('한글명') || c.includes('표시용')) colMap.krDisplayName = idx;
        });
        continue;
      }

      if (cols.length >= 6) {
        const getCol = (key, fallbackIdx) =>
          colMap && colMap[key] !== undefined && colMap[key] < cols.length ? cols[colMap[key]] : cols[fallbackIdx];
        const id = getCol('id', 0);
        const charName = getCol('charName', 1);
        const altName = getCol('altName', 2);
        const skinName = getCol('skinName', 3);
        const role = getCol('role', 4);
        const krDisplayName = getCol('krDisplayName', 5);

        if (!id || id === '-') continue;
        const lowerId = id.toLowerCase();

        const isNpc = currentManufacturer === 'npc' || (role || '').trim() === 'NPC';
        const cleanAlt = altName && altName !== '-' ? altName : '';
        const cleanSkin = skinName && skinName !== '-' ? skinName : '';
        const finalDisplayName =
          krDisplayName && krDisplayName !== '-'
            ? krDisplayName
            : formatCharacterDisplayName(
                { name: charName, alternate: cleanAlt, variant: cleanSkin },
                charName
              );

        const variantType = getVariantKind(lowerId, cleanAlt, cleanSkin, isNpc);
        const isBase = !isNpc && variantType === 'base';
        idToVariant[lowerId] = variantType;

        const subInfo = isNpc ? 'NPC' : undefined;
        upsertIdRecord(lowerId, charName, finalDisplayName, subInfo, '', currentManufacturer, 'CHARACTERS_META.md', isNpc);

        // Register/update canonical Markdown character card entry (CHARACTERS_META.md has top priority)
        const isExcludedMariaVariant = /^마리아-\d+$/.test((charName || '').trim());
        if (charName && charName !== '-' && finalDisplayName && finalDisplayName !== '-' && !isExcludedMariaVariant) {
          const mdKey = `${lowerId}__${sanitizeName(finalDisplayName)}`;
          const mdPriority = getSourcePriority('CHARACTERS_META.md');
          const existingMd = markdownCharMap.get(mdKey);
          if (!existingMd || mdPriority >= existingMd.priority) {
            markdownCharMap.set(mdKey, {
              id: lowerId,
              displayName: finalDisplayName,
              subInfo: (existingMd && existingMd.subInfo && existingMd.subInfo !== 'NPC' ? existingMd.subInfo : subInfo) || undefined,
              color: existingMd?.color || undefined,
              manufacturer: currentManufacturer,
              variantType,
              isNpc: isNpc || undefined,
              priority: mdPriority
            });
          }
        }

        if (charName && charName !== '-') {
          const charLower = charName.toLowerCase();
          if (!nameToKorean[charLower] || isBase) {
            nameToKorean[charLower] = finalDisplayName;
          }
          if (subInfo && (!nameToSubInfo[charLower] || isBase)) {
            nameToSubInfo[charLower] = subInfo;
          }
          if (!nameToManufacturer[charLower] || isBase || shouldUpdateManufacturer(nameToManufacturer[charLower], currentManufacturer)) {
            nameToManufacturer[charLower] = currentManufacturer;
          }
        }
      }
    }
  }

  // 3. Preserve any additional keys from existing translations.ts
  if (fs.existsSync(targetTranslationsFile)) {
    const existingContent = fs.readFileSync(targetTranslationsFile, 'utf8');
    const kvRegex = /"([^"]+)":\s*"([^"]+)"/g;
    let match;
    let section = '';

    for (const line of existingContent.split('\n')) {
      if (line.includes('export const ID_TO_KOREAN')) {
        section = 'id_korean';
        continue;
      }
      if (line.includes('export const NAME_TO_KOREAN')) {
        section = 'name_korean';
        continue;
      }
      if (line.includes('export const ID_TO_SUBINFO')) {
        section = 'id_subinfo';
        continue;
      }
      if (line.includes('export const NAME_TO_SUBINFO')) {
        section = 'name_subinfo';
        continue;
      }
      if (line.includes('export const ID_TO_COLOR')) {
        section = 'id_color';
        continue;
      }
      if (line.includes('export const NAME_TO_COLOR')) {
        section = 'name_color';
        continue;
      }
      if (line.includes('export const ID_TO_VARIANT')) {
        section = 'id_variant';
        continue;
      }
      if (line.includes('export function getKoreanName') || line.includes('export function getCharacterSubInfo') || line.includes('export function getCharacterColor') || line.includes('export function getCharacterVariantType') || line.includes('export interface ') || line.includes('export const ID_TO_SHARED') || line.trim() === '};') {
        section = '';
        continue;
      }

      if (section === 'id_korean') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          const lowerKey = key.toLowerCase();
          if (!idToKorean[lowerKey]) idToKorean[lowerKey] = val;
        }
      } else if (section === 'name_korean') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          if (!nameToKorean[key.toLowerCase()]) nameToKorean[key.toLowerCase()] = val;
        }
      } else if (section === 'id_subinfo') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          const lowerKey = key.toLowerCase();
          if (!idToSubInfo[lowerKey]) idToSubInfo[lowerKey] = val;
        }
      } else if (section === 'name_subinfo') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          if (!nameToSubInfo[key.toLowerCase()]) nameToSubInfo[key.toLowerCase()] = val;
        }
      } else if (section === 'id_color') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          if (!idToColor[key.toLowerCase()]) idToColor[key.toLowerCase()] = val;
        }
      } else if (section === 'name_color') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          if (!nameToColor[key.toLowerCase()]) nameToColor[key.toLowerCase()] = val;
        }
      } else if (section === 'id_variant') {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          const lowerKey = key.toLowerCase();
          if (!idToVariant[lowerKey] && (val === 'base' || val === 'alt' || val === 'skin')) {
            idToVariant[lowerKey] = val;
          }
        }
      }
    }
  }

  // 4. Preserve existing manufacturers.ts keys
  if (fs.existsSync(targetManufacturersFile)) {
    const existingMfg = fs.readFileSync(targetManufacturersFile, 'utf8');
    let inIdMfg = false;
    let inNameMfg = false;
    const kvRegex = /"([^"]+)":\s*"([^"]+)"/g;
    let match;

    for (const line of existingMfg.split('\n')) {
      if (line.includes('export const ID_TO_MANUFACTURER')) {
        inIdMfg = true;
        inNameMfg = false;
        continue;
      }
      if (line.includes('export const NAME_TO_MANUFACTURER')) {
        inIdMfg = false;
        inNameMfg = true;
        continue;
      }
      if (line.includes('export function getCharacterManufacturer')) {
        inIdMfg = false;
        inNameMfg = false;
        continue;
      }

      if (inIdMfg) {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          const lowerKey = key.toLowerCase();
          if (!idToManufacturer[lowerKey]) {
            idToManufacturer[lowerKey] = val === 'other' ? 'npc' : val;
          }
        }
      }
      if (inNameMfg) {
        while ((match = kvRegex.exec(line)) !== null) {
          const [_, key, val] = match;
          if (!nameToManufacturer[key.toLowerCase()]) {
            nameToManufacturer[key.toLowerCase()] = val === 'other' ? 'npc' : val;
          }
        }
      }
    }
  }

  const sharedConflictIds = Object.keys(idManufacturersSet).filter((id) => {
    const nonOtherMfgs = Array.from(idManufacturersSet[id]).filter((m) => m !== 'npc');
    return nonOtherMfgs.length > 1 && idDistinctNames[id] && idDistinctNames[id].size > 1;
  });

  const markdownCharacters = Array.from(markdownCharMap.values()).map(({ priority: _p, ...rest }) => rest);

  // Write translations.ts
  const idEntries = Object.entries(idToKorean)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const subInfoEntries = Object.entries(idToSubInfo)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const nameEntries = Object.entries(nameToKorean)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const nameSubInfoEntries = Object.entries(nameToSubInfo)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const idColorEntries = Object.entries(idToColor)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const nameColorEntries = Object.entries(nameToColor)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const idVariantEntries = Object.entries(idToVariant)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const idNpcEntries = Object.entries(idToNpc)
    .filter(([, v]) => v)
    .map(([k]) => `  "${k}": true`)
    .join(',\n');

  const translationsOutput = `// Auto-generated Korean name & metadata mappings from Obsidian NIKKE Settings
export const ID_TO_KOREAN: Record<string, string> = {
${idEntries}
};

export const ID_TO_SUBINFO: Record<string, string> = {
${subInfoEntries}
};

export const NAME_TO_KOREAN: Record<string, string> = {
${nameEntries}
};

export const NAME_TO_SUBINFO: Record<string, string> = {
${nameSubInfoEntries}
};

export const ID_TO_COLOR: Record<string, string> = {
${idColorEntries}
};

export const NAME_TO_COLOR: Record<string, string> = {
${nameColorEntries}
};

export type CharacterVariantKind = 'base' | 'alt' | 'skin';

export const ID_TO_VARIANT: Record<string, CharacterVariantKind> = {
${idVariantEntries}
};

export const ID_TO_NPC: Record<string, boolean> = {
${idNpcEntries}
};

export interface MarkdownCharacterEntry {
  id: string;
  displayName: string;
  subInfo?: string;
  color?: string;
  manufacturer: string;
  variantType: CharacterVariantKind;
  isNpc?: boolean;
}

export const MARKDOWN_CHARACTERS: MarkdownCharacterEntry[] = ${JSON.stringify(markdownCharacters, null, 2)};

export function sanitizeName(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFC')
    .replace(/[().\\s_\\-:\\\\/]/g, '')
    .toLowerCase();
}

function isNameCompatible(inputName: string, recordName: string): boolean {
  const sInput = sanitizeName(inputName);
  const sRecord = sanitizeName(recordName);
  if (!sInput || !sRecord) return true;
  if (sInput === sRecord || sInput.includes(sRecord) || sRecord.includes(sInput)) {
    return true;
  }

  // Check translated Korean name of inputName (including prefix and parenthetical tokens)
  const lower = inputName.toLowerCase().trim();
  const parenTokens = Array.from(lower.matchAll(/\\(([^)]+)\\)/g)).map((m) => m[1].trim());
  const prefixes = [
    lower,
    lower.split(/[:-]/)[0].trim(),
    lower.split(/[:\\-(]/)[0].trim(),
    ...parenTokens
  ].filter(Boolean);

  for (const key of prefixes) {
    const kr = NAME_TO_KOREAN[key];
    if (kr) {
      const sKr = sanitizeName(kr);
      if (sKr === sRecord || sKr.includes(sRecord) || sRecord.includes(sKr)) {
        return true;
      }
    }
  }

  return false;
}

const SHARED_CONFLICT_IDS = new Set(${JSON.stringify(sharedConflictIds)});

/**
 * Resolve the exact key in ID_TO_* (either composite \`\${id}__\${sanitizeName(name)}\` or plain \`id\`),
 * blocking cross-character contamination when an ID is shared across different manufacturers.
 */
export function resolveCharacterIdKey(id?: string, name?: string): string | undefined {
  if (!id) return undefined;
  const cleanId = id.toLowerCase().trim();
  const baseId = cleanId.split('_')[0];

  if (name) {
    const candidateNames = [sanitizeName(name)];
    const lower = name.toLowerCase().trim();
    const parenTokens = Array.from(lower.matchAll(/\\(([^)]+)\\)/g)).map((m) => m[1].trim());
    const prefixes = [
      lower,
      lower.split(/[:-]/)[0].trim(),
      lower.split(/[:\\-(]/)[0].trim(),
      ...parenTokens
    ].filter(Boolean);
    for (const key of prefixes) {
      const kr = NAME_TO_KOREAN[key];
      if (kr) {
        candidateNames.push(sanitizeName(kr));
        candidateNames.push(sanitizeName(kr.split(/[:(]/)[0].trim()));
      }
    }

    for (const sName of candidateNames) {
      if (!sName) continue;
      const compClean = \`\${cleanId}__\${sName}\`;
      if (ID_TO_KOREAN[compClean]) return compClean;
      const compBase = \`\${baseId}__\${sName}\`;
      if (ID_TO_KOREAN[compBase]) return compBase;
    }
  }

  const directKey = ID_TO_KOREAN[cleanId] ? cleanId : (ID_TO_KOREAN[baseId] ? baseId : undefined);
  if (directKey) {
    if (name && SHARED_CONFLICT_IDS.has(baseId) && !isNameCompatible(name, ID_TO_KOREAN[directKey])) {
      return undefined;
    }
    return directKey;
  }

  return undefined;
}

export function getKoreanName(name: string, id?: string): string | undefined {
  const key = resolveCharacterIdKey(id, name);
  if (key && ID_TO_KOREAN[key]) return ID_TO_KOREAN[key];

  if (name) {
    const lower = name.toLowerCase().trim();
    if (NAME_TO_KOREAN[lower]) return NAME_TO_KOREAN[lower];
    const prefix = lower.split(/[:-]/)[0].trim();
    if (NAME_TO_KOREAN[prefix]) return NAME_TO_KOREAN[prefix];
  }

  return undefined;
}

export function getCharacterSubInfo(id?: string, name?: string): string | undefined {
  const key = resolveCharacterIdKey(id, name);
  if (key && ID_TO_SUBINFO[key]) return ID_TO_SUBINFO[key];
  if (id && !key && ID_TO_KOREAN[id.toLowerCase().trim().split('_')[0]]) {
    // Shared ID blocked due to incompatible name: fall through to name-based lookup only
  } else if (id) {
    const cleanId = id.toLowerCase().trim();
    const baseId = cleanId.split('_')[0];
    if (ID_TO_SUBINFO[cleanId]) return ID_TO_SUBINFO[cleanId];
    if (ID_TO_SUBINFO[baseId]) return ID_TO_SUBINFO[baseId];
  }

  if (name) {
    const lower = name.toLowerCase().trim();
    if (NAME_TO_SUBINFO[lower]) return NAME_TO_SUBINFO[lower];
    const prefix = lower.split(/[:-]/)[0].trim();
    if (NAME_TO_SUBINFO[prefix]) return NAME_TO_SUBINFO[prefix];
  }

  return undefined;
}

export function getCharacterColor(id?: string, name?: string): string | undefined {
  const key = resolveCharacterIdKey(id, name);
  if (key && ID_TO_COLOR[key]) return ID_TO_COLOR[key];
  if (id && !key && ID_TO_KOREAN[id.toLowerCase().trim().split('_')[0]]) {
    // Shared ID blocked due to incompatible name
  } else if (id) {
    const cleanId = id.toLowerCase().trim();
    const baseId = cleanId.split('_')[0];
    if (ID_TO_COLOR[cleanId]) return ID_TO_COLOR[cleanId];
    if (ID_TO_COLOR[baseId]) return ID_TO_COLOR[baseId];
  }

  if (name) {
    const lower = name.toLowerCase().trim();
    if (NAME_TO_COLOR[lower]) return NAME_TO_COLOR[lower];
    const prefix = lower.split(/[:-]/)[0].trim();
    if (NAME_TO_COLOR[prefix]) return NAME_TO_COLOR[prefix];
  }

  return undefined;
}

export function isCharacterNpc(id?: string, name?: string): boolean {
  const key = resolveCharacterIdKey(id, name);
  if (key && ID_TO_NPC[key] !== undefined) return ID_TO_NPC[key];
  if (id) {
    const cleanId = id.toLowerCase().trim();
    const baseId = cleanId.split('_')[0];
    if (ID_TO_NPC[cleanId] !== undefined) return ID_TO_NPC[cleanId];
    if (ID_TO_NPC[baseId] !== undefined) return ID_TO_NPC[baseId];
    if (cleanId.startsWith('c9')) return true;
  }
  return false;
}

export function getCharacterVariantType(id?: string, name?: string): CharacterVariantKind {
  if (id) {
    const cleanId = id.toLowerCase().trim();
    const baseId = cleanId.split('_')[0];
    if (ID_TO_VARIANT[cleanId]) return ID_TO_VARIANT[cleanId];
    if (!isCharacterNpc(id, name) && /_\\d+$/.test(cleanId) && !cleanId.endsWith('_00')) {
      return 'skin';
    }
    if (name && name.includes(' - ')) {
      return 'skin';
    }
    if (ID_TO_VARIANT[baseId]) {
      return ID_TO_VARIANT[baseId];
    }
  }

  if (name) {
    if (name.includes(' - ')) return 'skin';
    if (name.includes(':')) return 'alt';
  }

  return 'base';
}
`;

  fs.writeFileSync(targetTranslationsFile, translationsOutput, 'utf8');
  console.log(`Successfully generated translations.ts with ${Object.keys(idToKorean).length} IDs, ${Object.keys(idToSubInfo).length} subInfo entries, ${Object.keys(idToColor).length} color entries, and ${Object.keys(nameToKorean).length} name keys.`);

  // Write manufacturers.ts
  const idMfgEntries = Object.entries(idToManufacturer)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const nameMfgEntries = Object.entries(nameToManufacturer)
    .map(([k, v]) => `  "${k}": "${v}"`)
    .join(',\n');

  const manufacturersOutput = `import iconCorpAll from '../assets/corp/icn_corp_all.png';
import iconElysion from '../assets/corp/ELYSION.webp';
import iconMissilis from '../assets/corp/MISSILIS.webp';
import iconTetra from '../assets/corp/TETRA.webp';
import iconPilgrim from '../assets/corp/PILGRIM.webp';
import iconHeretic from '../assets/corp/HERETIC.webp';
import iconAbnormal from '../assets/corp/ABNORMAL.webp';
import iconUnknown from '../assets/corp/icn_corp_unknown.png';
import { resolveCharacterIdKey, ID_TO_KOREAN } from './translations';

// Auto-generated from Obsidian NIKKE Settings
export type ManufacturerType = 'all' | 'elysion' | 'missilis' | 'tetra' | 'pilgrim' | 'heretic' | 'abnormal' | 'npc';

export interface ManufacturerInfo {
  id: ManufacturerType;
  label: string;
  enLabel: string;
  color: string;
  badgeBg: string;
  icon: string;
}

export const MANUFACTURERS: ManufacturerInfo[] = [
  { id: 'all', label: 'ALL', enLabel: 'All', color: 'text-neutral-200', badgeBg: 'bg-[#333333] text-white', icon: iconCorpAll },
  { id: 'elysion', label: '엘리시온', enLabel: 'Elysion', color: 'text-blue-400', badgeBg: 'bg-blue-950/80 text-blue-300 border-blue-600/50', icon: iconElysion },
  { id: 'missilis', label: '미실리스', enLabel: 'Missilis', color: 'text-emerald-400', badgeBg: 'bg-emerald-950/80 text-emerald-300 border-emerald-600/50', icon: iconMissilis },
  { id: 'tetra', label: '테트라', enLabel: 'Tetra', color: 'text-amber-400', badgeBg: 'bg-amber-950/80 text-amber-300 border-amber-600/50', icon: iconTetra },
  { id: 'pilgrim', label: '필그림', enLabel: 'Pilgrim', color: 'text-purple-400', badgeBg: 'bg-purple-950/80 text-purple-300 border-purple-600/50', icon: iconPilgrim },
  { id: 'heretic', label: '헬레틱', enLabel: 'Heretic', color: 'text-red-400', badgeBg: 'bg-red-950/80 text-red-300 border-red-600/50', icon: iconHeretic },
  { id: 'abnormal', label: '어브노멀', enLabel: 'Abnormal', color: 'text-rose-400', badgeBg: 'bg-rose-950/80 text-rose-300 border-rose-600/50', icon: iconAbnormal },
  { id: 'npc', label: 'NPC', enLabel: 'NPC', color: 'text-zinc-300', badgeBg: 'bg-zinc-800 text-zinc-200 border-zinc-600/60', icon: iconUnknown }
];

export const ID_TO_MANUFACTURER: Record<string, ManufacturerType> = {
${idMfgEntries}
};

export const NAME_TO_MANUFACTURER: Record<string, ManufacturerType> = {
${nameMfgEntries}
};

export function getCharacterManufacturer(id: string, name?: string): ManufacturerType {
  if (!id && !name) return 'all';
  const cleanId = (id || '').toLowerCase().trim();
  const baseId = cleanId.split('_')[0];

  // 1. Check composite key or compatible ID
  const resolvedKey = resolveCharacterIdKey(id, name);
  if (resolvedKey && ID_TO_MANUFACTURER[resolvedKey]) return ID_TO_MANUFACTURER[resolvedKey];
  if (!resolvedKey && ID_TO_KOREAN[baseId]) {
    // Shared ID blocked due to incompatible name: fall through to name-based lookup
  } else {
    if (ID_TO_MANUFACTURER[cleanId]) return ID_TO_MANUFACTURER[cleanId];
    if (ID_TO_MANUFACTURER[baseId]) return ID_TO_MANUFACTURER[baseId];
  }

  // 2. Check exact or prefix name
  if (name) {
    const lowerName = name.toLowerCase().trim();
    if (NAME_TO_MANUFACTURER[lowerName]) return NAME_TO_MANUFACTURER[lowerName];
    const prefix = lowerName.split(/[:-]/)[0].trim();
    if (NAME_TO_MANUFACTURER[prefix]) return NAME_TO_MANUFACTURER[prefix];
  }

  // 3. Fallback: Collab pattern c8xx (only when not explicitly mapped by ID or Name)
  if (/^c8\\d{2}/.test(cleanId)) return 'abnormal';

  return 'npc';
}
`;

  fs.writeFileSync(targetManufacturersFile, manufacturersOutput, 'utf8');
  console.log(`Successfully generated manufacturers.ts with ${Object.keys(idToManufacturer).length} IDs and ${Object.keys(nameToManufacturer).length} name keys.`);
}

run();
