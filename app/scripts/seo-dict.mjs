/**
 * Словари экранов приложения для SEO-страниц группы 3 (scripts/seo-pages.mjs): строки — дословно из исходников
 * приложения (литерал создатьСловарь в .tsx/.ts) и из locales/lang-*.json (ar, tr, id, ur, bn) — как их показывает
 * само приложение (src/i18n/index.tsx строкаСловаря: свой блок → чанк языка → en). Для SEO запасного en НЕТ: язык
 * без своей строки — страницы на этом языке не собираются (правило «только языки, на которых у приложения есть тексты»).
 *
 * Контракт:
 *   словарьЭкрана(файл, переменная) → { языки: { ru, kk, uz, en, ar?, tr?, … }, имя?: 'screens/…' } — блоки литерала и
 *     чанков lang-*.json (под именем второго аргумента создатьСловарь);
 *   строкиЯзыка(словарь, язык, ключи) → { ключ: строка } | null — null, если хоть одной строки на языке нет (без en);
 *   строка(словарь, язык, ключ) — строка языка или ошибка сборки.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ky, tt, az, zh — с 03.12.2026 (этап 3: SEO на 4 языках), строки — из своих чанков, как у bn.
const НОВЫЕ = ['ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh'];
const чанки = {};
const чанк = (я) => (чанки[я] ??= JSON.parse(fs.readFileSync(path.join(корень, `src/i18n/locales/lang-${я}.json`), 'utf8')).словари ?? {});

/** Литерал после «<переменная> = создатьСловарь(» и имя словаря (второй аргумент, если есть). */
function литерал(файл, переменная) {
  const с = fs.readFileSync(path.join(корень, файл), 'utf8');
  const м = с.indexOf(`${переменная} = создатьСловарь(`);
  if (м < 0) throw new Error(`seo-dict: нет «${переменная} = создатьСловарь(» в ${файл}`);
  const начало = с.indexOf('{', м);
  let глубина = 0;
  let кавычка = null;
  for (let i = начало; i < с.length; i++) {
    const ч = с[i];
    if (кавычка) {
      if (ч === '\\') i++;
      else if (ч === кавычка) кавычка = null;
      continue;
    }
    if (ч === "'" || ч === '"' || ч === '`') кавычка = ч;
    else if (ч === '/' && с[i + 1] === '/') i = с.indexOf('\n', i);
    else if (ч === '{') глубина++;
    else if (ч === '}' && --глубина === 0) {
      const текст = с.slice(начало, i + 1);
      const без = текст.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''").replace(/\/\/[^\n]*/g, '');
      if (/\$\{|=>|\bfunction\b|\(|`/.test(без)) throw new Error(`seo-dict: словарь ${переменная} в ${файл} — не простой литерал`);
      const хвост = с.slice(i + 1, i + 200).match(/^\s*,\s*'([^']+)'\s*,?\s*\)/);
      return { объект: new Function(`return ${текст}`)(), имя: хвост?.[1] };
    }
  }
  throw new Error(`seo-dict: словарь ${переменная} в ${файл} не закрыт`);
}

const кэш = new Map();
export function словарьЭкрана(файл, переменная) {
  const к = `${файл}#${переменная}`;
  if (кэш.has(к)) return кэш.get(к);
  const { объект, имя } = литерал(файл, переменная);
  for (const я of ['ru', 'kk', 'uz', 'en']) if (!объект[я]) throw new Error(`seo-dict: ${к} без блока ${я}`);
  const языки = { ...объект };
  for (const я of НОВЫЕ) {
    const изЧанка = имя ? чанк(я)[имя] : undefined;
    if (изЧанка || объект[я]) языки[я] = { ...(изЧанка ?? {}), ...(объект[я] ?? {}) };
  }
  const итог = { языки, имя };
  кэш.set(к, итог);
  return итог;
}

export function строкиЯзыка(словарь, язык, ключи) {
  const б = словарь.языки[язык];
  if (!б) return null;
  const итог = {};
  for (const к of ключи) {
    if (typeof б[к] !== 'string' || !б[к].trim()) return null;
    итог[к] = б[к];
  }
  return итог;
}

export function строка(словарь, язык, ключ) {
  const с = словарь.языки[язык]?.[ключ];
  if (typeof с !== 'string' || !с.trim()) throw new Error(`seo-dict: нет строки «${ключ}» на ${язык} (${словарь.имя ?? 'словарь'})`);
  return с;
}

/**
 * Строка интерфейса приложения (src/i18n/<я>.ts для ru/kk/uz/en; locales/lang-<я>.json «общий» — ar/tr/id/ur/bn),
 * например 'экран.хадисы'. Нет строки — ошибка сборки (без запасного en).
 */
const интерфейс = {};
export function строкаИнтерфейса(язык, ключ) {
  if (!интерфейс[язык]) {
    if (НОВЫЕ.includes(язык)) интерфейс[язык] = JSON.parse(fs.readFileSync(path.join(корень, `src/i18n/locales/lang-${язык}.json`), 'utf8')).общий ?? {};
    else {
      const с = fs.readFileSync(path.join(корень, `src/i18n/${язык}.ts`), 'utf8');
      интерфейс[язык] = {};
      for (const м of с.matchAll(/^\s*'([^']+)':\s*'((?:[^'\\]|\\.)*)',?\s*$/gm)) интерфейс[язык][м[1]] = м[2].replace(/\\'/g, "'");
    }
  }
  const с = интерфейс[язык][ключ];
  if (typeof с !== 'string' || !с.trim()) throw new Error(`seo-dict: нет строки интерфейса «${ключ}» на ${язык}`);
  return с;
}
