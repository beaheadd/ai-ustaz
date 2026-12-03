/**
 * Города для SEO-страниц «Время намаза» (scripts/seo-pages.mjs) — какие города на каком языке и как они называются.
 *
 * Владелец 02.12.2026: «Да, начинай SEO с намаза и сур». Координаты, пояс и страна города берутся ТОЛЬКО из своих
 * данных приложения: места РК (src/prayer/places-kz.json, ДУМК/GeoNames), Узбекистана (places-uz.json) и мира
 * (app/public/prayer — GeoNames, tools/prayer/build_world.py). Здесь — только выбор городов и их названия на языках, у
 * которых своих названий мест в данных нет (ar, tr, id, ur, bn, ky, tt, az, zh; en — привычное английское: Mecca, не Makkah).
 * Названия — черновик для редактора-носителя (как названия мест в приложении).
 *
 * Владелец 03.12.2026: «Да, начинай. Обязательно добавь все крупные города мира дополнительно.» — с 195 страниц до ≈ 2000:
 *   РК — все места списка приложения на kk, ru, en; УЗ — все места на uz, ru, en (+ kk для 14 крупных); мир — данные и
 *   критерий отбора в scripts/seo-cities-data.mjs (en — все города ≥ 1 млн; ar, tr, id, ur, bn, ru — свои страны).
 *
 * Контракт:
 *   ГОРОДА_KZ, ГОРОДА_UZ — id всех мест списков РК и УЗ (порядок списков приложения), кроме БЕЗ_СТРАНИЦЫ (id → почему);
 *     КРУПНЫЕ_KZ, КРУПНЫЕ_UZ — крупные
 *     (города республиканского значения и областные центры; столица и центры вилоятов);
 *   МИР — { slug: { страна, en: имя GeoNames для поиска, ш, д, имена: { язык: название } } } — город мира
 *     (seo-cities-data.mjs; ш/д — только чтобы выбрать запись, если в стране два места с одним именем);
 *   ИМЕНА_KZ_UZ — названия мест РК/УЗ на en (и kk для мест УЗ, uz для мест РК, если есть такая страница);
 *   ОБЛАСТИ_EN — английские названия областей РК и УЗ (группы списка городов en);
 *   ГЛАВНЫЕ — { язык: [slug…] } — крупные города языка: блок на хабе языка /<язык>/ и таблица киблы (как список до
 *     03.12.2026);
 *   ГОРОДА_ЯЗЫКА — { язык: [slug…] } — все страницы языка: сначала ГЛАВНЫЕ, затем места РК, УЗ и мира (по населению).
 * slug — адрес страницы (/<язык>/namaz/<slug>); у мест РК/УЗ — их id в списке приложения; у мира — латиница имени,
 * при совпадении — с областью или страной (hyderabad — Пакистан, hyderabad-telangana — Индия). Один slug — один город
 * на всех языках (hreflang).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { МИР, ИМЕНА_KZ_UZ, ОБЛАСТИ_EN } from './seo-cities-data.mjs';

export { МИР, ИМЕНА_KZ_UZ, ОБЛАСТИ_EN };

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const места = (ф) => JSON.parse(fs.readFileSync(path.join(корень, 'src/prayer', ф), 'utf8')).места.map((м) => м[0]);

/**
 * Места без страницы — сервер не отдаёт таблицу ведомства (не «у ведомства нет таблицы» — с таким ответом страница по
 * расчёту, seo-prayer.mjs), а «ещё не скачана» (404 not_ready). Страница появится, когда таблица будет: убрать отсюда.
 */
export const БЕЗ_СТРАНИЦЫ = {
  qoraqalpogiya: 'УМУз: 03.12.2026 сервер отвечает not_ready на 2026 и 2027 год',
};
export const ГОРОДА_KZ = места('places-kz.json').filter((id) => !БЕЗ_СТРАНИЦЫ[id]);
export const ГОРОДА_UZ = места('places-uz.json').filter((id) => !БЕЗ_СТРАНИЦЫ[id]);

export const КРУПНЫЕ_KZ = [
  'astana', 'almaty', 'shymkent', 'karaganda', 'aktobe', 'taraz', 'pavlodar', 'ust-kamenogorsk', 'semey', 'atyrau',
  'kostanay', 'kyzylorda', 'uralsk', 'petropavlovsk', 'aktau', 'turkestan', 'taldykorgan', 'kokshetau', 'zhezkazgan', 'konaev',
];
export const КРУПНЫЕ_UZ = [
  'toshkent', 'samarqand', 'buxoro', 'andijon', 'fargona', 'namangan', 'navoiy', 'qarshi', 'nukus', 'termiz', 'urganch',
  'jizzax', 'guliston', 'nurafshon',
];

const СВЯТЫЕ = ['mecca', 'medina'];

export const ГЛАВНЫЕ = {
  kk: [...КРУПНЫЕ_KZ, ...СВЯТЫЕ, 'istanbul'],
  ru: [
    ...КРУПНЫЕ_KZ, ...КРУПНЫЕ_UZ,
    'moscow', 'saint-petersburg', 'kazan', 'ufa', 'grozny', 'makhachkala', 'bishkek', 'osh', 'dushanbe',
    ...СВЯТЫЕ, 'istanbul', 'cairo', 'dubai', 'london',
  ],
  uz: [...КРУПНЫЕ_UZ, ...СВЯТЫЕ],
  en: [
    ...СВЯТЫЕ, 'riyadh', 'jeddah', 'istanbul', 'cairo', 'dubai', 'abu-dhabi', 'doha', 'kuwait-city', 'london',
    'birmingham', 'manchester', 'new-york', 'toronto', 'paris', 'berlin', 'kuala-lumpur', 'jakarta', 'singapore',
    'karachi', 'lahore', 'dhaka', 'almaty', 'astana', 'shymkent', 'toshkent', 'samarqand', 'buxoro', 'bishkek', 'moscow', 'kazan',
  ],
  ar: [...СВЯТЫЕ, 'riyadh', 'jeddah', 'dammam', 'taif', 'cairo', 'alexandria', 'dubai', 'abu-dhabi', 'sharjah', 'doha', 'kuwait-city', 'manama', 'muscat', 'istanbul'],
  tr: ['istanbul', 'ankara', 'izmir', 'bursa', 'antalya', 'konya', 'adana', 'gaziantep', 'sanliurfa', 'kayseri', 'diyarbakir', 'trabzon', 'samsun', 'erzurum', 'mersin', ...СВЯТЫЕ],
  id: ['jakarta', 'surabaya', 'bandung', 'medan', 'semarang', 'makassar', 'palembang', 'yogyakarta', 'banda-aceh', 'padang', 'pekanbaru', 'malang', 'denpasar', 'balikpapan', 'bekasi', ...СВЯТЫЕ],
  ur: ['karachi', 'lahore', 'islamabad', 'rawalpindi', 'faisalabad', 'multan', 'peshawar', 'quetta', 'hyderabad', 'sialkot', 'gujranwala', ...СВЯТЫЕ],
  bn: ['dhaka', 'chattogram', 'khulna', 'rajshahi', 'sylhet', 'barishal', 'rangpur', 'mymensingh', 'comilla', 'narayanganj', ...СВЯТЫЕ],
  // ky, tt, az, zh — ведущий 03.12.2026, этап 3 (по образцу bn: свои страны и святые места).
  ky: ['bishkek', 'osh', 'jalal-abad', 'karakol', 'tokmok', 'kara-balta', 'uzgen', 'naryn', 'talas', 'balykchy', 'batken', ...СВЯТЫЕ, 'moscow', 'istanbul'],
  tt: ['kazan', 'naberezhnyye-chelny', 'nizhnekamsk', 'almetyevsk', 'zelenodolsk', 'bugulma', 'yelabuga', 'moscow', 'saint-petersburg', 'ufa', ...СВЯТЫЕ],
  az: ['baku', 'sumgayit', 'ganja', 'mingachevir', 'nakhchivan', 'lankaran', 'shirvan', 'sheki', 'yevlakh', ...СВЯТЫЕ, 'istanbul', 'moscow'],
  zh: ['beijing', 'shanghai', 'guangzhou', 'shenzhen', 'urumqi', 'kashgar', 'yinchuan', 'lanzhou', 'xining', 'linxia', 'xian', 'chengdu', 'chongqing', 'wuhan', 'tianjin', ...СВЯТЫЕ],
};

/** Все страницы языка: свои места РК/УЗ и города мира, у которых есть название на этом языке. */
const свои = {
  kk: [...ГОРОДА_KZ, ...КРУПНЫЕ_UZ],
  ru: [...ГОРОДА_KZ, ...ГОРОДА_UZ],
  uz: [...ГОРОДА_UZ, ...ГОРОДА_KZ.filter((id) => ИМЕНА_KZ_UZ[id]?.uz)],
  en: [...ГОРОДА_KZ, ...ГОРОДА_UZ],
};
export const ГОРОДА_ЯЗЫКА = Object.fromEntries(
  Object.entries(ГЛАВНЫЕ).map(([я, главные]) => {
    const все = [...(свои[я] ?? []), ...Object.keys(МИР).filter((s) => МИР[s].имена[я])];
    const лишние = главные.filter((s) => !все.includes(s));
    if (лишние.length) throw new Error(`seo-cities: главные ${я} без страницы: ${лишние.join(', ')}`);
    return [я, [...new Set([...главные, ...все])]];
  }),
);
