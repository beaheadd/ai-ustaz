/**
 * Хадисы-основания зикров и дуа для листа ⓘ: загрузка файлов dhikr/hadith-<язык>.<хэш>.json (статические файлы сборки).
 *
 * Решение владельца 02.12.2026 (по снимкам Sajda): «в зикрах нужно добавить, когда поступил этот зикр или это дуа… Там
 * есть значок… нажимаешь и появляется информация касательно этого. Что сказал пророк, когда поступил этот зикр».
 * Правило 2 CLAUDE.md: хадисы — только из проверенной базы (HadeethEnc.com: сборник и номер, степень и кто её дал),
 * текст и перевод — дословно (условия HadeethEnc: без изменений, добавлений и удалений; ссылка на источник).
 * Файлы собирает tools/dhikr/build_dhikr.py из той же выгрузки, что и раздел «Хадисы»; имена и sha256 — ХАДИСЫ_ЗИКРОВ
 * (manifest.generated.ts). Хадис, скрытый в «Хадисах» до проверки устазом (акыда, цитата Корана в тексте…), — без
 * текста: { скрыт: true, степень, такхридж, ссылка }.
 *
 * Контракт:
 *   языкПереводаХадиса(язык) → 'ru' | 'en' | 'uz' | null — свой перевод HadeethEnc (ru, en, uz), kk → ru (казахского у
 *     HadeethEnc нет), tr/id/ur → en (переводы tr/id/ur в эту сборку не входят), ar → null (только арабский);
 *   проверитьХадисыЗикров(сырые, язык) → ФайлХадисов | null — строгая проверка формы;
 *   useХадисыЗикров(язык, нужно) → { ar: Состояние, перевод: Состояние | null } — грузит только когда нужно (лист открыт).
 */
import { загрузитьФайл, изКэша, useЗагрузка } from '../quran/data';
import type { Язык } from '../i18n/languages';
import { ХАДИСЫ_ЗИКРОВ } from './manifest.generated';

export type ЯзыкХадиса = keyof typeof ХАДИСЫ_ЗИКРОВ;
export type ХадисЗикра = {
  скрыт?: true;
  title?: string;
  hadeeth?: string;
  grade: string;
  attribution: string;
  link: string;
  hadeeth_ar?: string;
};
export type ФайлХадисов = { язык: ЯзыкХадиса; версияВыгрузки: string; хадисы: Record<string, ХадисЗикра> };

export function языкПереводаХадиса(язык: Язык): Exclude<ЯзыкХадиса, 'ar'> | null {
  if (язык === 'ar') return null;
  if (язык === 'ru' || язык === 'en' || язык === 'uz') return язык;
  return язык === 'kk' ? 'ru' : 'en';
}

const строка = (з: unknown): з is string => typeof з === 'string' && з.trim().length > 0;
const ССЫЛКА = /^https:\/\/hadeethenc\.com\/[^\s"'<>]+$/;

export function проверитьХадисыЗикров(сырые: unknown, язык: ЯзыкХадиса): ФайлХадисов | null {
  if (!сырые || typeof сырые !== 'object') return null;
  const ф = сырые as Record<string, unknown>;
  if (ф.формат !== 1 || ф.источник !== 'hadeethenc' || ф.язык !== язык || !строка(ф.версияВыгрузки)) return null;
  if (!ф.хадисы || typeof ф.хадисы !== 'object') return null;
  const хадисы: Record<string, ХадисЗикра> = {};
  for (const [id, з] of Object.entries(ф.хадисы as Record<string, unknown>)) {
    if (!/^\d{1,6}$/.test(id) || !з || typeof з !== 'object') return null;
    const х = з as Record<string, unknown>;
    if (!строка(х.grade) || !строка(х.attribution) || !строка(х.link) || !ССЫЛКА.test(х.link)) return null;
    if (х.скрыт === true) {
      хадисы[id] = { скрыт: true, grade: х.grade, attribution: х.attribution, link: х.link };
      continue;
    }
    if (х.скрыт !== undefined || !строка(х.hadeeth)) return null;
    if (язык !== 'ar' && !строка(х.title)) return null;
    if (х.hadeeth_ar !== undefined && (язык === 'ar' || !строка(х.hadeeth_ar))) return null;
    хадисы[id] = {
      ...(язык !== 'ar' ? { title: х.title as string } : null),
      hadeeth: х.hadeeth,
      grade: х.grade,
      attribution: х.attribution,
      link: х.link,
      ...(х.hadeeth_ar !== undefined ? { hadeeth_ar: х.hadeeth_ar as string } : null),
    };
  }
  return { язык, версияВыгрузки: ф.версияВыгрузки, хадисы };
}

const ключКэша = (я: ЯзыкХадиса) => 'зикры-хадисы-' + я;

function загрузить(я: ЯзыкХадиса) {
  const з = ХАДИСЫ_ЗИКРОВ[я];
  return загрузитьФайл(ключКэша(я), з.файл, з.sha256, (сырые: unknown) => проверитьХадисыЗикров(сырые, я));
}

/** Арабский файл и файл перевода языка интерфейса; нужно = false — ничего не грузить (лист закрыт). */
export function useХадисыЗикров(язык: Язык, нужно: boolean) {
  const перевод = языкПереводаХадиса(язык);
  const ar = useЗагрузка(нужно ? ключКэша('ar') : null, изКэша<ФайлХадисов>(ключКэша('ar')), () => загрузить('ar'));
  const пер = useЗагрузка(нужно && перевод ? ключКэша(перевод) : null, перевод ? изКэша<ФайлХадисов>(ключКэша(перевод)) : null, () => загрузить(перевод ?? 'en'));
  return { ar, перевод: перевод ? пер : null, языкПеревода: перевод };
}
