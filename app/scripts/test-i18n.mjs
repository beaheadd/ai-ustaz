#!/usr/bin/env node
/**
 * Проверка переводов интерфейса: ru (источник), kk, uz и en (черновики для редактора-носителя).
 *
 * Владелец 20.11.2026: «Потом нужно добавить узбекский язык» (латиница); «Казахский, русский, узбекский, английский.
 * 4 языка должно быть для старта». typecheck ловит пропуск ключа в kk/uz/en; этот тест — то, чего typecheck не видит:
 *  1. Общий словарь (src/i18n/ru.ts, kk.ts, uz.ts, en.ts): у каждого ключа ru есть непустой kk, uz и en, подстановки {имя} те же.
 *  2. Все локальные словари экранов (создатьСловарь({ ru, kk, uz, en }) в src/**): те же ключи, непустые строки (если
 *     ru не пустой), те же подстановки {имя}. Словари разбираются компилятором TypeScript (без запуска React Native).
 *  3. uz — латиница: без кириллицы, кроме разрешённого (названия языков в переключателе; казахские буквы «қ», «ғ» как
 *     звуки; названия каналов). «ʻ» (U+02BB) в oʻ/gʻ, а не апостроф ' или ’; тутук белгиси — «ʼ» (U+02BC), не ’.
 *  3а. en — без кириллицы (кроме названий языков), апостроф — ASCII ' (не ’ и не узбекские ʻ ʼ, кроме «Oʻzbekcha»),
 *     кавычки — “…”, не «…».
 *  4. Онбординг и подсказки языка: языкБраузера('uz-UZ') = 'uz', 'en-US' = 'en'; ЯЗЫК_HTML.uz = 'uz-Latn', en = 'en'.
 *  5. Названия намазов uz и en, подписи официального времени, плеер en, названия сур en (Tanzil).
 *  7. Владелец 28.11.2026: ar, tr, id, ur — ленивые словари src/i18n/locales/lang-<язык>.json (общий + словари экранов
 *     по имени — второй аргумент создатьСловарь). У каждого словаря экрана с именем — все ключи ru на всех 8 языках,
 *     непустые строки, те же подстановки, без лишних ключей; словарь без перевода целиком (новый, чужой ветки) —
 *     ПРЕДУПРЕЖДЕНИЕ (типы разрешают: показывается en), частично — ошибка. ar/ur — арабское письмо (ar — без урдуских
 *     ی ک ہ ے; ur — без арабских ي ك), без кириллицы; tr/id — без кириллицы, апостроф ASCII '.
 *  7б. Владелец 02.12.2026: «…Индия, Пакистан, Бангладеш» → «Да» на бенгальский интерфейс: bn — 9-й язык, ленивый словарь
 *     lang-bn.json (как ar/tr/id/ur): бенгальское письмо в каждой строке с буквами (кроме бренда и родных названий
 *     языков), без кириллицы, цифры — западные 0–9 (не ০–৯), кавычки “…”; язык телефона bn-BD и bn-IN → bn; раздел
 *     алфавита — «আরবি বর্ণমালা»; намазы, даты, отсчёт, ведомства, румбы — на bn.
 *  7в. Владелец 03.12.2026: «Нужно добавить на наш сайт туркоязычные языки. Киргизский, татарский, азербайджанский языки…
 *     Китайский ещё нужно добавить. В Китае тоже есть мусульмане.» — ky, tt, az, zh (13 языков), ленивые чанки как bn
 *     (таблицы главного чанка — тоже в чанке). ky, tt — кириллица (ky без татарских/казахских ә җ һ қ ғ ұ і; tt без
 *     казахских қ ғ ұ і); az — латиница без кириллицы; zh — иероглифы в каждой строке с буквами (кроме бренда и имён
 *     собственных латиницей), без кириллицы. Словарь не переведён целиком — предупреждение (показывается en).
 *  8. Владелец 28.11.2026: «про Казахстан много не должно быть» — на главной, в первом входе, карточке намаза, чате,
 *     хадисе, «Ещё» и «О приложении» нет ДУМК / ҚМДБ / QMDB / SAMK / muftyat / Imam AI ни на одном языке
 *     («Разработано в Казахстане» — только «О приложении»; подробности ведомства — «Время намаза» → «Как считаем»).
 *  9. Владелец 01.12.2026: «Да, переименуй раздел тоже» — раздел алфавита kk «Араб әліппесі», uz «Arab alifbosi» (плитка
 *     главной и заголовок экрана), ru «Алфавит», en «Alphabet»; подпись экрана kk/uz — «28 әріп · Тәжуидке дейін» /
 *     «28 ta harf · Tajviddan oldin» (не повтор названия).
 *  9в. Владелец 02.12.2026: «Жаттықтырғыш деген маған ұнап тұрған жоқ. Это не тренажер» — тренажёр алфавита в интерфейсе
 *     «Задания» на 9 языках (заголовок экрана AlifbaTrainerScreen и блок на шаге буквы), кнопки — «Перейти к заданиям»;
 *     прежних слов (Тренажёр, Жаттықтырғыш, Mashq, Practice, Alıştırma, Latihan, التمرين) в этих строках нет.
 * Запуск: npm run test:i18n
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const КОРЕНЬ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ИСХОДНИКИ = path.join(КОРЕНЬ, 'src');
let проверок = 0;
const ошибки = [];
const ошибка = (где, что) => ошибки.push(`${где}: ${что}`);

const подстановки = (с) => [...с.matchAll(/\{([^{}]+)\}/g)].map((м) => м[1]).sort().join(',');
// Кириллица в uz допустима только в этих строках (по смыслу — не узбекский текст).
const КИРИЛЛИЦА_МОЖНО = [
  /^Русский$/, /^Қазақша$/, /^Рус$/, // названия языков и кнопка «Рус» (перейти на русский)
  /«Ұстаз Еркінбек Шоқай»/, // название канала партнёра — как у автора
];
const КИРИЛЛИЦА = /[а-яёәіңғүұқөһ]/i;

function проверитьUz(где, с) {
  if (КИРИЛЛИЦА.test(с.replace(/\{[^{}]+\}/g, '')) && !КИРИЛЛИЦА_МОЖНО.some((р) => р.test(с))) ошибка(где, `кириллица в uz: «${с}»`);
  // оʻ/gʻ — только U+02BB; ' (U+0027) и ’ (U+2019) после o/g — ошибка; ‘ (U+2018) — тоже.
  if (/[oOgG]['’‘ʼ]/.test(с)) ошибка(где, `oʻ/gʻ не через U+02BB: «${с}»`);
  if (/[A-Za-zʻ]’[A-Za-z]/.test(с)) ошибка(где, `тутук белгиси — U+02BC, не ’: «${с}»`);
}

// Кириллица в en — только названия языков в переключателе и кнопка «Рус» (перейти на русский).
const КИРИЛЛИЦА_EN_МОЖНО = [/^Русский$/, /^Қазақша$/, /^Рус$/];
function проверитьEn(где, с) {
  const без = с.replace(/\{[^{}]+\}/g, '');
  if (КИРИЛЛИЦА.test(без) && !КИРИЛЛИЦА_EN_МОЖНО.some((р) => р.test(с))) ошибка(где, `кириллица в en: «${с}»`);
  if (/[’ʼ]/.test(без) || (/ʻ/.test(без) && с !== 'Oʻzbekcha')) ошибка(где, `апостроф в en — ASCII ', не ’/ʻ/ʼ: «${с}»`);
  if (/[«»„]/.test(без)) ошибка(где, `кавычки в en — “…”: «${с}»`);
}

function сравнить(где, ru, перевод, язык) {
  for (const ключ of Object.keys(ru)) {
    проверок++;
    const р = ru[ключ];
    const п = перевод[ключ];
    if (typeof п !== 'string') {
      ошибка(где, `нет ключа «${ключ}» в ${язык}`);
      continue;
    }
    if (р.trim() && !п.trim()) ошибка(где, `пустая строка «${ключ}» в ${язык}`);
    // kk-плеер: транслитерации сур на kk нет — «{сура}-сүре» вместо «{имя}» (названиеДляСессии передаёт и имя, и сура).
    const осознанно = где === 'audio/texts.ts' && язык === 'kk' && (ключ === 'название' || ключ === 'бисмилла');
    if (!осознанно && подстановки(р) !== подстановки(п)) ошибка(где, `подстановки «${ключ}» в ${язык}: {${подстановки(п)}} ≠ ru {${подстановки(р)}}`);
    if (язык === 'uz') проверитьUz(`${где} «${ключ}»`, п);
    if (язык === 'en') проверитьEn(`${где} «${ключ}»`, п);
  }
  for (const ключ of Object.keys(перевод)) if (!(ключ in ru)) ошибка(где, `лишний ключ «${ключ}» в ${язык}`);
}

// ── 1. Общий словарь ──
const { ru } = await import('../src/i18n/ru.ts');
const { kk } = await import('../src/i18n/kk.ts');
const { uz } = await import('../src/i18n/uz.ts');
const { en } = await import('../src/i18n/en.ts');
сравнить('i18n/kk.ts', ru, kk, 'kk');
сравнить('i18n/uz.ts', ru, uz, 'uz');
сравнить('i18n/en.ts', ru, en, 'en');

// ── 7. Новые языки: ленивые словари ──
const НОВЫЕ = ['ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh'];
/** Языки с таблицами главного чанка в ленивом чанке (i18n/languages.ts ЯЗЫКИ_ТАБЛИЦ). */
const ТАБЛИЧНЫЕ = ['bn', 'ky', 'tt', 'az', 'zh'];
const ЛОКАЛИ = Object.fromEntries(
  НОВЫЕ.map((я) => [я, JSON.parse(fs.readFileSync(path.join(ИСХОДНИКИ, 'i18n', 'locales', `lang-${я}.json`), 'utf8'))]),
);
const предупреждения = [];
const АРАБСКОЕ = /[\u0600-\u06FF]/;
const БЕНГАЛЬСКОЕ = /[\u0980-\u09FF]/;
const ЦИФРЫ_БЕНГАЛЬСКИЕ = /[\u09E6-\u09EF]/;
const КИТАЙСКОЕ = /[\u4E00-\u9FFF]/;
// Строки ky/tt/zh из одних латинских имён собственных (источник, ссылка, магазин) — письмо не проверяем.
const ЛАТИНИЦА_МОЖНО = /^(HadeethEnc № \{[^{}]+\}|HadeethEnc 第 \{[^{}]+\} 号|aiustaz\.pro|Google Play|App Store|Tanzil Uthmani v1\.1|AI Ustaz.*)$/;
// Строки без букв языка (бренд, числа, подстановки, родные названия языков) — письмо не проверяем.
const БЕЗ_БУКВ_МОЖНО = /^(AI Ustaz|Google Play|Русский|Қазақша|Oʻzbekcha|English|Türkçe|Bahasa Indonesia|বাংলা|العربية|اردو|Кыргызча|Татарча|Azərbaycanca|简体中文)$/;
function проверитьНовый(где, с, язык) {
  const без = с.replace(/\{[^{}]+\}/g, '');
  if (язык === 'ky' || язык === 'tt') {
    // Кириллица; латиница — только имена собственные внутри строки (Chrome, Tanzil, HadeethEnc).
    if (/\p{L}/u.test(без) && !КИРИЛЛИЦА.test(без) && !БЕЗ_БУКВ_МОЖНО.test(с.trim()) && !ЛАТИНИЦА_МОЖНО.test(с.trim())) ошибка(где, `в ${язык} нет кириллицы: «${с}»`);
    const чужие = язык === 'ky' ? /[әӘҗҖһҺқҚғҒұҰіІ]/ : /[қҚғҒұҰіІ]/;
    if (чужие.test(без) && !/^(Қазақша)$/.test(с)) ошибка(где, `чужие буквы в ${язык}: «${с}»`);
    return;
  }
  if (КИРИЛЛИЦА.test(без) && !/^(Русский|Қазақша)$/.test(с)) ошибка(где, `кириллица в ${язык}: «${с}»`);
  if (язык === 'zh' && /\p{L}/u.test(без) && !КИТАЙСКОЕ.test(без) && !БЕЗ_БУКВ_МОЖНО.test(с.trim()) && !ЛАТИНИЦА_МОЖНО.test(с.trim())) ошибка(где, `в zh нет иероглифов: «${с}»`);
  if (язык === 'az' && /[äÄ]/.test(без)) ошибка(где, `в az — «ə», не «ä»: «${с}»`);
  if (язык === 'tr' || язык === 'id') {
    if (/[’ʼ]/.test(без)) ошибка(где, `апостроф в ${язык} — ASCII ': «${с}»`);
    if (/[«»]/.test(без)) ошибка(где, `кавычки в ${язык} — “…”: «${с}»`);
  }
  if ((язык === 'ar' || язык === 'ur') && /\p{L}/u.test(без) && !АРАБСКОЕ.test(без) && !БЕЗ_БУКВ_МОЖНО.test(с.trim())) {
    ошибка(где, `в ${язык} нет арабского письма: «${с}»`);
  }
  if (язык === 'ar' && /[\u06CC\u06A9\u06C1\u06D2\u06BA\u0679\u0688\u0691]/.test(без) && с !== 'اردو') ошибка(где, `урдуские буквы в ar: «${с}»`);
  if (язык === 'ur' && /[\u064A\u0643]/.test(без) && с !== 'العربية') ошибка(где, `арабские ي/ك в ur (нужны ی/ک): «${с}»`);
  if (язык === 'bn') {
    // Латиница в bn — только имена собственные внутри бенгальской строки (Chrome, TestFlight, Tanzil); строка без
    // бенгальских букв — бренд или родное название языка.
    if (/\p{L}/u.test(без) && !БЕНГАЛЬСКОЕ.test(без) && !БЕЗ_БУКВ_МОЖНО.test(с.trim()) && !/^(Google Play|aiustaz\.pro)$/.test(с.trim())) ошибка(где, `в bn нет бенгальского письма: «${с}»`);
    if (ЦИФРЫ_БЕНГАЛЬСКИЕ.test(без)) ошибка(где, `в bn цифры — западные 0–9, не ০–৯: «${с}»`);
    if (/[«»]/.test(без)) ошибка(где, `кавычки в bn — “…”: «${с}»`);
  }
}
// Таблицы главного чанка в ленивых чанках (i18n/tables.ts; 02.12.2026): названия ведомств расчёта — у ar, tr, id, ur, bn;
// у bn ещё намазы, месяцы, дни, отсчёт, подписи расчёта, страны, «সূরা …». В node кладём сами.
const { МЕТОДЫ: МЕТОДЫ_Т } = await import('../src/prayer/methods.ts');
{
  const { установитьТаблицы } = await import('../src/i18n/tables.ts');
  for (const я of НОВЫЕ) {
    const в = ЛОКАЛИ[я].таблицы?.['prayer/methods']?.ведомство ?? {};
    assert.deepEqual(Object.keys(в).sort(), Object.keys(МЕТОДЫ_Т).sort(), `lang-${я}.json: таблицы «prayer/methods».ведомство — все методы`);
    for (const [к, с] of Object.entries(в)) проверитьНовый(`lang-${я} таблицы ведомство ${к}`, с, я);
    установитьТаблицы(я, ЛОКАЛИ[я].таблицы);
  }
  // Структура таблиц — как у bn (тот же набор ключей) у всех табличных языков; ky/tt — кириллица, az/zh — без неё.
  const ключи = (з, п = '') => (з && typeof з === 'object' && !Array.isArray(з) ? Object.entries(з).flatMap(([к, в]) => ключи(в, `${п}.${к}`)) : [п]);
  const ЭТАЛОН = new Set(ключи(ЛОКАЛИ.bn.таблицы));
  for (const я of ТАБЛИЧНЫЕ) {
    const т = ЛОКАЛИ[я].таблицы;
    assert.ok(т && т['prayer/day'] && т['prayer/methods'] && т['prayer/official'] && т['prayer/world'] && т['quran/common'], `lang-${я}.json: таблицы`);
    // дата и месяцГод — необязательные шаблоны (ky «3-декабрь», zh «12月3日», «2026年12月»).
    const свои = ключи(т).filter((к) => к !== '.prayer/day.дата' && к !== '.prayer/day.месяцГод');
    for (const к of свои) if (!ЭТАЛОН.has(к)) ошибка(`lang-${я}.json таблицы`, `лишний ключ ${к}`);
    for (const к of ЭТАЛОН) if (!свои.includes(к)) ошибка(`lang-${я}.json таблицы`, `нет ключа ${к}`);
    const обойти = (з, где) => {
      if (typeof з === 'string') {
        проверок++;
        if (ЦИФРЫ_БЕНГАЛЬСКИЕ.test(з)) ошибка(где, `цифры — западные 0–9: «${з}»`);
        if (я === 'ky' || я === 'tt') проверитьНовый(где, з, я);
        else if (КИРИЛЛИЦА.test(з.replace(/\{[^{}]+\}/g, ''))) ошибка(где, `кириллица в ${я}: «${з}»`);
      } else if (з && typeof з === 'object') for (const [к, в] of Object.entries(з)) обойти(в, `${где}.${к}`);
    };
    обойти(т, `lang-${я} таблицы`);
    assert.equal(т['prayer/day'].месяцы.length, 12, `${я}: 12 месяцев`);
    assert.equal(т['prayer/day'].дни.length, 7, `${я}: 7 дней`);
  }
}
for (const я of НОВЫЕ) {
  const л = ЛОКАЛИ[я];
  assert.ok(л.общий && л.словари, `lang-${я}.json: общий и словари`);
  сравнить(`i18n/locales/lang-${я}.json (общий)`, ru, л.общий, я);
  for (const [к, с] of Object.entries(л.общий)) проверитьНовый(`lang-${я} общий «${к}»`, с, я);
}

// ── 2. Локальные словари экранов ──
function значение(узел) {
  if (ts.isStringLiteral(узел) || ts.isNoSubstitutionTemplateLiteral(узел)) return узел.text;
  if (ts.isParenthesizedExpression(узел)) return значение(узел.expression);
  if (ts.isBinaryExpression(узел) && узел.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const а = значение(узел.left);
    const б = значение(узел.right);
    return а == null || б == null ? null : а + б;
  }
  return null;
}
function объект(узел) {
  if (!узел || !ts.isObjectLiteralExpression(узел)) return null;
  const итог = {};
  for (const св of узел.properties) {
    if (!ts.isPropertyAssignment(св)) return null;
    const имя = ts.isIdentifier(св.name) || ts.isStringLiteral(св.name) ? св.name.text : null;
    if (имя == null) return null;
    итог[имя] = значение(св.initializer) ?? объект(св.initializer);
  }
  return итог;
}
function файлы(папка) {
  return fs.readdirSync(папка, { withFileTypes: true }).flatMap((з) =>
    з.isDirectory() ? файлы(path.join(папка, з.name)) : /\.tsx?$/.test(з.name) ? [path.join(папка, з.name)] : [],
  );
}
let словарей = 0;
const имена = new Map();
/** Разобранные словари по имени (второй аргумент создатьСловарь) — для точечных проверок ниже (п. 9). */
const словариПоИмени = new Map();
for (const файл of файлы(ИСХОДНИКИ)) {
  const текст = fs.readFileSync(файл, 'utf8');
  if (!текст.includes('создатьСловарь')) continue;
  const ист = ts.createSourceFile(файл, текст, ts.ScriptTarget.Latest, true, файл.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const где = path.relative(КОРЕНЬ, файл);
  ts.forEachChild(ист, function обход(у) {
    if (ts.isCallExpression(у) && ts.isIdentifier(у.expression) && у.expression.text === 'создатьСловарь' && у.arguments.length >= 1) {
      const сл = объект(у.arguments[0]);
      const имя = у.arguments[1] && ts.isStringLiteral(у.arguments[1]) ? у.arguments[1].text : null;
      if (!сл) {
        // словарь из переменной (audio/texts.ts) — проверяется там, где объявлен (ниже)
        if (имя) имена.set(имя, где);
        return;
      }
      словарей++;
      if (имя) словариПоИмени.set(имя, сл);
      for (const язык of ['ru', 'kk', 'uz', 'en']) if (!сл[язык]) ошибка(где, `нет блока ${язык}`);
      if (сл.ru && сл.kk) сравнить(где, сл.ru, сл.kk, 'kk');
      if (сл.ru && сл.uz) сравнить(где, сл.ru, сл.uz, 'uz');
      if (сл.ru && сл.en) сравнить(где, сл.ru, сл.en, 'en');
      if (имя) {
        if (имена.has(имя)) ошибка(где, `имя словаря «${имя}» уже занято (${имена.get(имя)})`);
        имена.set(имя, где);
      }
      for (const язык of НОВЫЕ) {
        const блок = сл[язык] ?? (имя ? ЛОКАЛИ[язык].словари[имя] : undefined);
        if (!блок) {
          предупреждения.push(`${где}: нет перевода ${язык} (${имя ? 'имени «' + имя + '» нет в lang-' + язык + '.json' : 'словарь без имени'}) — показывается en`);
          continue;
        }
        if (сл.ru) сравнить(`${где} [${язык}]`, сл.ru, блок, язык);
        for (const [к, с] of Object.entries(блок)) if (typeof с === 'string') проверитьНовый(`${где} [${язык}] «${к}»`, с, язык);
      }
    }
    ts.forEachChild(у, обход);
  });
}
// Тексты плеера (audio/texts.ts) — словарь из переменных.
const { ТЕКСТЫ_ПЛЕЕРА, языкПлеера, названиеДляСессии } = await import('../src/audio/texts.ts');
сравнить('audio/texts.ts', ТЕКСТЫ_ПЛЕЕРА.ru, ТЕКСТЫ_ПЛЕЕРА.kk, 'kk');
сравнить('audio/texts.ts', ТЕКСТЫ_ПЛЕЕРА.ru, ТЕКСТЫ_ПЛЕЕРА.uz, 'uz');
сравнить('audio/texts.ts', ТЕКСТЫ_ПЛЕЕРА.ru, ТЕКСТЫ_ПЛЕЕРА.en, 'en');
for (const я of НОВЫЕ) {
  const блок = ЛОКАЛИ[я].словари['components/quran/PlayerBar'];
  if (!блок) ошибка('audio/texts.ts', `нет перевода ${я} (lang-${я}.json «components/quran/PlayerBar»)`);
  else сравнить(`audio/texts.ts [${я}]`, ТЕКСТЫ_ПЛЕЕРА.ru, блок, я);
}
// 9. Название раздела алфавита (владелец 01.12.2026: «Да, переименуй раздел тоже»; раньше о казахской обложке: «А почему
// здесь у тебя просто Әліппе? Почему не пишешь Араб әліппесі?»): kk «Араб әліппесі», uz «Arab alifbosi» — плитка главной
// и заголовок экрана одинаковы; ru «Алфавит», en «Alphabet» — как были; подпись экрана kk/uz не повторяет название.
{
  const плитка = словариПоИмени.get('components/HomeDhikr');
  const экран = словариПоИмени.get('screens/AlifbaScreen');
  const НАЗВАНИЕ = { ru: 'Алфавит', kk: 'Араб әліппесі', uz: 'Arab alifbosi', en: 'Alphabet' };
  const ПОДПИСЬ = { kk: '28 әріп · Тәжуидке дейін', uz: '28 ta harf · Tajviddan oldin' };
  if (!плитка || !экран) ошибка('п. 9', 'нет словарей components/HomeDhikr или screens/AlifbaScreen');
  else {
    for (const [я, н] of Object.entries(НАЗВАНИЕ)) {
      проверок += 2;
      if (плитка[я]?.алифба !== н) ошибка('components/HomeDhikr', `${я} «алифба»: «${плитка[я]?.алифба}», ждали «${н}»`);
      if (экран[я]?.заголовок !== н) ошибка('screens/AlifbaScreen', `${я} «заголовок»: «${экран[я]?.заголовок}», ждали «${н}»`);
    }
    for (const [я, п] of Object.entries(ПОДПИСЬ)) {
      проверок++;
      if (экран[я]?.подзаголовок !== п) ошибка('screens/AlifbaScreen', `${я} «подзаголовок»: «${экран[я]?.подзаголовок}», ждали «${п}»`);
    }
  }
}
// 9б. bn (владелец 02.12.2026, задача): раздел алфавита — «আরবি বর্ণমালা» (плитка главной — lang-bn.json, заголовок экрана —
// словарь экрана), подпись экрана — не повтор названия.
{
  проверок += 3;
  const плитка = ЛОКАЛИ.bn.словари['components/HomeDhikr'];
  const экран = словариПоИмени.get('screens/AlifbaScreen')?.bn ?? ЛОКАЛИ.bn.словари['screens/AlifbaScreen'];
  if (плитка?.алифба !== 'আরবি বর্ণমালা') ошибка('lang-bn.json components/HomeDhikr', `«алифба»: «${плитка?.алифба}», ждали «আরবি বর্ণমালা»`);
  if (экран?.заголовок !== 'আরবি বর্ণমালা') ошибка('screens/AlifbaScreen [bn]', `«заголовок»: «${экран?.заголовок}», ждали «আরবি বর্ণমালা»`);
  if (!экран?.подзаголовок || экран.подзаголовок === экран.заголовок) ошибка('screens/AlifbaScreen [bn]', 'подзаголовок повторяет название');
}
// 9в. Тренажёр алфавита → «Задания» (владелец 02.12.2026: «Жаттықтырғыш деген маған ұнап тұрған жоқ. Это не тренажер»).
{
  const ЗАДАНИЯ = {
    ru: ['Задания', 'Перейти к заданиям'],
    kk: ['Тапсырмалар', 'Тапсырмаларға өту'],
    uz: ['Topshiriqlar', 'Topshiriqlarga oʻtish'],
    en: ['Tasks', 'Go to tasks'],
    ar: ['المهام', 'إلى المهام'],
    tr: ['Görevler', 'Görevlere geç'],
    id: ['Tugas', 'Ke tugas'],
    ur: ['مشقیں', 'مشقوں پر جائیں'],
    bn: ['কাজ', 'কাজগুলোতে যান'],
    // ky, tt, az, zh (03.12.2026, этап 2: словари алфавита и заданий переведены).
    ky: ['Тапшырмалар', 'Тапшырмаларга өтүү'],
    tt: ['Биремнәр', 'Биремнәргә күчү'],
    az: ['Tapşırıqlar', 'Tapşırıqlara keç'],
    zh: ['练习', '去做练习'],
  };
  const СТАРЫЕ = /тренаж|Жаттықтырғыш|Mashq|Practice|Alıştırma|Latihan|التمرين|Машыктыргыч|Məşqedici|训练器/i;
  const экран = словариПоИмени.get('screens/AlifbaScreen');
  const тренажёр = словариПоИмени.get('screens/AlifbaTrainerScreen');
  if (!экран || !тренажёр) ошибка('п. 9в', 'нет словарей screens/AlifbaScreen или screens/AlifbaTrainerScreen');
  else
    for (const [я, [название, кнопка]] of Object.entries(ЗАДАНИЯ)) {
      проверок += 3;
      const э = экран[я] ?? ЛОКАЛИ[я]?.словари['screens/AlifbaScreen'];
      const т = тренажёр[я] ?? ЛОКАЛИ[я]?.словари['screens/AlifbaTrainerScreen'];
      if (т?.заголовок !== название) ошибка('screens/AlifbaTrainerScreen', `${я} «заголовок»: «${т?.заголовок}», ждали «${название}»`);
      if (э?.тренажёр !== название) ошибка('screens/AlifbaScreen', `${я} «тренажёр»: «${э?.тренажёр}», ждали «${название}»`);
      if (э?.кТренажёру !== кнопка) ошибка('screens/AlifbaScreen', `${я} «кТренажёру»: «${э?.кТренажёру}», ждали «${кнопка}»`);
      for (const [где, с] of [['screens/AlifbaScreen', э], ['screens/AlifbaTrainerScreen', т]])
        // «потренируемся» — глагол в итоге («Ещё потренируемся», uz «Yana mashq qilamiz»), не название раздела.
        for (const [к, з] of Object.entries(с ?? {})) if (к !== 'потренируемся' && typeof з === 'string' && СТАРЫЕ.test(з)) ошибка(где, `${я} «${к}»: старое название «${з.match(СТАРЫЕ)[0]}»`);
    }
}
// Лишние словари в lang-*.json (имя не встречается в коде) — ошибка: переименовали экран и забыли перевод.
for (const я of НОВЫЕ) for (const имя of Object.keys(ЛОКАЛИ[я].словари)) if (!имена.has(имя)) ошибка(`lang-${я}.json`, `словарь «${имя}» не найден в коде`);
assert.equal(языкПлеера('ar'), 'en');
assert.equal(языкПлеера('uz'), 'uz');
assert.equal(языкПлеера('en'), 'en');
assert.equal(названиеДляСессии({ язык: 'en', сура: 2, аят: 255, бисмилла: false, повтор: 1, из: 1, транслит: 'Al-Baqara' }), 'Surah Al-Baqara · ayah 255');
assert.equal(названиеДляСессии({ язык: 'en', сура: 2, аят: 255, бисмилла: false, повтор: 1, из: 1, транслит: null }), 'Surah 2 · ayah 255');
проверок += 3;
const сессия = { язык: 'uz', сура: 2, аят: 255, бисмилла: false, повтор: 1, из: 1 };
assert.equal(названиеДляСессии({ ...сессия, транслит: 'Baqara' }), 'Baqara surasi · 255-oyat');
assert.equal(названиеДляСессии({ ...сессия, транслит: null }), '2-sura · 255-oyat');
проверок += 3;
assert.ok(словарей >= 40, `найдено словарей экранов: ${словарей} (ожидалось ≥ 40)`);

// ── 4. Язык браузера, <html lang>, порядок переключателя ──
const индекс = fs.readFileSync(path.join(ИСХОДНИКИ, 'i18n', 'index.tsx'), 'utf8');
assert.match(индекс, /uz: 'uz-Latn'/, 'ЯЗЫК_HTML.uz = uz-Latn');
assert.match(индекс, /\{ код: 'uz', название: 'Oʻzbekcha' \}/, 'ЯЗЫКИ: Oʻzbekcha');
assert.match(индекс, /en: 'en', ar: 'ar'/, 'ЯЗЫК_HTML.en = en');
assert.match(индекс, /\{ код: 'en', название: 'English' \}/, 'ЯЗЫКИ: English');
assert.ok(индекс.includes("return код === 'ru' || код === 'kk' || код === 'uz' || код === 'en' || код === 'ar' || код === 'tr' || код === 'id' || код === 'ur' || код === 'bn' || код === 'ky' || код === 'tt' || код === 'az' || код === 'zh' ? код : null;"), 'языкБраузера знает 13 языков');
assert.ok(индекс.includes("if (код === 'in') return 'id';"), 'языкБраузера: старый код in → id');
for (const [код, имя, html] of [['ar', 'العربية'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['ur', 'اردو'], ['bn', 'বাংলা'], ['ky', 'Кыргызча'], ['tt', 'Татарча'], ['az', 'Azərbaycanca', 'az-Latn'], ['zh', '简体中文', 'zh-Hans']]) {
  assert.ok(индекс.includes(`{ код: '${код}', название: '${имя}' }`), `ЯЗЫКИ: ${имя}`);
  assert.ok(индекс.includes(`${код}: '${html ?? код}'`), `ЯЗЫК_HTML.${код}`);
}
const языкБраузера = (тег) => {
  // та же логика, что в i18n/index.tsx (файл с JSX — node его не импортирует; сверяем текст функции)
  const код = (тег ?? '').toLowerCase().split(/[-_]/)[0];
  if (код === 'in') return 'id';
  return ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh'].includes(код) ? код : null;
};
assert.equal(языкБраузера('ar-SA'), 'ar');
assert.equal(языкБраузера('tr-TR'), 'tr');
assert.equal(языкБраузера('in-ID'), 'id');
assert.equal(языкБраузера('id'), 'id');
assert.equal(языкБраузера('ur-PK'), 'ur');
// Владелец 02.12.2026: Бангладеш и Индия — бенгальский телефона (bn-BD, bn-IN) → bn.
assert.equal(языкБраузера('bn-BD'), 'bn');
assert.equal(языкБраузера('bn-IN'), 'bn');
assert.equal(языкБраузера('bn'), 'bn');
// Владелец 03.12.2026: ky-KG, tt-RU, az-AZ (и az-Latn-AZ), zh-CN/zh-Hans → свои языки.
assert.equal(языкБраузера('ky-KG'), 'ky');
assert.equal(языкБраузера('tt-RU'), 'tt');
assert.equal(языкБраузера('az-Latn-AZ'), 'az');
assert.equal(языкБраузера('zh-CN'), 'zh');
assert.equal(языкБраузера('zh-Hans'), 'zh');
проверок += 5;
const { справаНалево, основной, ВСЕ_ЯЗЫКИ } = await import('../src/i18n/languages.ts');
assert.deepEqual([...ВСЕ_ЯЗЫКИ], ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh']);
assert.ok(справаНалево('ar') && справаНалево('ur') && !справаНалево('tr') && !справаНалево('id') && !справаНалево('bn') && !справаНалево('ru'));
for (const я of ['ky', 'tt', 'az', 'zh']) {
  assert.ok(!справаНалево(я), `${я} — слева направо`);
  assert.equal(основной(я), 'en', `${я}: запасной — en`);
}
assert.equal(основной('bn'), 'en');
{
  const { ЛОКАЛЬ_INTL, языкСервера } = await import('../src/i18n/languages.ts');
  // Цифры — западные (как у ar и ur): bn-BD без -u-nu-latn дал бы ০–৯.
  assert.equal(ЛОКАЛЬ_INTL.bn, 'bn-BD-u-nu-latn');
  assert.equal(new Intl.NumberFormat(ЛОКАЛЬ_INTL.bn).format(1234.5).replace(/\D/g, ''), '12345');
  assert.equal(языкСервера('bn'), 'en', 'сервер bn пока не знает — en');
  assert.equal(языкСервера('ur'), 'ur');
  проверок += 4;
  // ky, tt, az, zh: сервер их пока не знает — en; Intl с западными цифрами.
  for (const [я, л] of [['ky', 'ky-KG'], ['tt', 'tt-RU'], ['az', 'az-Latn-AZ'], ['zh', 'zh-Hans-CN']]) {
    assert.equal(ЛОКАЛЬ_INTL[я], л);
    assert.equal(new Intl.NumberFormat(ЛОКАЛЬ_INTL[я]).format(1234.5).replace(/\D/g, ''), '12345');
    assert.equal(языкСервера(я), 'en');
    проверок += 3;
  }
}
assert.equal(основной('ar'), 'en');
assert.equal(основной('kk'), 'kk');
проверок += 20;
assert.ok(индекс.includes("const код = (тег ?? '').toLowerCase().split(/[-_]/)[0];"), 'языкБраузера: разбор тега');
assert.equal(языкБраузера('uz-UZ'), 'uz');
assert.equal(языкБраузера('uz-Latn-UZ'), 'uz');
assert.equal(языкБраузера('en-US'), 'en');
assert.equal(языкБраузера('en'), 'en');
assert.equal(языкБраузера('de-DE'), null);
проверок += 10;

// ── 5. Названия намазов uz (prayer/day.ts) ──
const { НАЗВАНИЯ, датаДня } = await import('../src/prayer/day.ts');
assert.deepEqual(
  Object.fromEntries(Object.entries(НАЗВАНИЯ).map(([к, н]) => [к, н.uz])),
  { fajr: 'Bomdod', sunrise: 'Quyosh', dhuhr: 'Peshin', asr: 'Asr', maghrib: 'Shom', isha: 'Xufton' },
);
assert.equal(датаДня('2026-11-20', 'uz'), '20-noyabr');
const { подписьОфициального } = await import('../src/prayer/official.ts');
assert.equal(подписьОфициального('umuz', '2026-11-20', 'uz'), 'Oʻzbekiston musulmonlari idorasi qoidasi boʻyicha · 20.11.2026 yangilandi');
assert.equal(подписьОфициального('dumk', '2026-11-20', 'uz'), 'QMDB maʼlumotlari boʻyicha · 20.11.2026 yangilandi');
проверок += 4;

// ── 5а. en: названия намазов, даты, подписи времени, метод, отсчёт, кибла ──
assert.deepEqual(
  Object.fromEntries(Object.entries(НАЗВАНИЯ).map(([к, н]) => [к, н.en])),
  { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
);
for (const [к, н] of Object.entries(НАЗВАНИЯ)) проверитьEn(`prayer/day.ts ${к}`, н.en + ' ' + н.послеEn);
assert.equal(датаДня('2026-11-20', 'en'), '20 November');
const { подписьДня, обратныйОтсчёт, обратныйОтсчётПолностью } = await import('../src/prayer/day.ts');
assert.equal(подписьДня('2026-11-20', 'en', '2026-11-20'), 'Today, 20 November');
assert.equal(обратныйОтсчёт(65 * 60_000, 'en'), 'in 1 h 05 min');
assert.equal(обратныйОтсчётПолностью(61 * 60_000, 'en'), 'in 1 hour 1 minute');
assert.equal(подписьОфициального('umuz', '2026-11-20', 'en'), 'Per the Muslim Board of Uzbekistan rule · updated 20.11.2026');
assert.equal(подписьОфициального('dumk', '2026-11-20', 'en'), 'Per SAMK data · updated 20.11.2026');
const { МЕТОДЫ, подписьМетода, подписьАсра } = await import('../src/prayer/methods.ts');
for (const м of Object.values(МЕТОДЫ)) проверитьEn(`prayer/methods.ts ${м.id}`, м.ведомство.en);
assert.equal(подписьМетода(МЕТОДЫ.dumk, 'en'), 'Calculated by the SAMK method (±1 min)');
for (const я of ['ru', 'kk', 'uz', 'en']) for (const м of ['hanafi', 'shafi']) assert.ok(подписьАсра(м, я).length > 4, `подписьАсра ${м} ${я}`);
assert.equal(подписьАсра('shafi', 'en'), "Asr: Shafi'i");
const { румб } = await import('../src/qibla/qibla.ts');
assert.equal(румб(231.5, 'en'), 'southwest');
const { ПРАВИЛА_ТАДЖВИДА } = await import('../src/quran/tajweed.ts');
for (const [к, п] of Object.entries(ПРАВИЛА_ТАДЖВИДА)) проверитьEn(`quran/tajweed.ts ${к}`, п.en);
const { названиеМеста } = await import('../src/prayer/places.ts');
assert.equal(названиеМеста({ kk: 'Шымкент', ru: 'Шымкент' }, 'en'), 'Shymkent');
assert.equal(названиеМеста({ kk: 'Өскемен', ru: 'Усть-Каменогорск' }, 'en'), 'Ust-Kamenogorsk');
assert.equal(названиеМеста({ kk: 'Мекке', ru: 'Мекка', en: 'Mecca' }, 'en'), 'Mecca');
проверок += 13;

// ── 6. Названия сур en — транслитерация Tanzil (tname) в индексе Корана ──
const папкаКорана = path.join(КОРЕНЬ, 'public', 'quran');
const файлИндекса = fs.readdirSync(папкаКорана).find((ф) => /^index\.[0-9a-f]{20}\.json$/.test(ф));
const индексКорана = JSON.parse(fs.readFileSync(path.join(папкаКорана, файлИндекса), 'utf8'));
assert.equal(индексКорана.суры.length, 114);
for (const с of индексКорана.суры) {
  проверок++;
  if (typeof с.транслит.en !== 'string' || !с.транслит.en.trim()) ошибка('индекс Корана', `нет названия en у суры ${с.сура}`);
  else if (КИРИЛЛИЦА.test(с.транслит.en) || /[’«»]/.test(с.транслит.en)) ошибка('индекс Корана', `en суры ${с.сура}: «${с.транслит.en}»`);
}
assert.equal(индексКорана.суры[0].транслит.en, 'Al-Faatiha');
assert.equal(индексКорана.суры[113].транслит.en, 'An-Naas');

// ── 5б. ar, tr, id, ur: намазы, даты, отсчёт, методы, кибла, суры ──
{
  const { НАЗВАНИЯ: Н, датаДня: д, подписьДня: пд, обратныйОтсчёт: оо, обратныйОтсчётПолностью: оп, короткийДень } = await import('../src/prayer/day.ts');
  assert.deepEqual(Object.values(Н).map((н) => н.tr), ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı']);
  assert.deepEqual(Object.values(Н).map((н) => н.id), ['Subuh', 'Terbit', 'Zuhur', 'Asar', 'Magrib', 'Isya']);
  assert.deepEqual(Object.values(Н).map((н) => н.ur), ['فجر', 'طلوع آفتاب', 'ظہر', 'عصر', 'مغرب', 'عشاء']);
  assert.deepEqual(Object.values(Н).map((н) => н.ar), ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء']);
  assert.equal(д('2026-11-20', 'tr'), '20 Kasım');
  assert.equal(д('2026-11-20', 'ar'), '20 نوفمبر');
  assert.equal(пд('2026-11-20', 'id', '2026-11-20'), 'Hari ini, 20 November');
  assert.equal(оо(65 * 60_000, 'tr'), '1 sa 05 dk sonra');
  assert.equal(оо(65 * 60_000, 'ar'), 'بعد 1 س 05 د');
  assert.equal(оп(2 * 60 * 60_000 + 3 * 60_000, 'ar'), 'بعد ساعتين و3 دقائق');
  assert.equal(оп(61 * 60_000, 'ur'), '1 گھنٹہ 1 منٹ باقی');
  assert.equal(короткийДень('2026-11-20', 'id').деньНедели, 'Jum');
  assert.deepEqual(Object.values(Н).map((н) => н.bn), ['ফজর', 'সূর্যোদয়', 'যোহর', 'আসর', 'মাগরিব', 'এশা']);
  assert.equal(д('2026-11-20', 'bn'), '20 নভেম্বর');
  assert.equal(пд('2026-11-20', 'bn', '2026-11-20'), 'আজ, 20 নভেম্বর');
  assert.equal(оо(65 * 60_000, 'bn'), '1 ঘণ্টা 05 মিনিট বাকি');
  assert.equal(оп(61 * 60_000, 'bn'), '1 ঘণ্টা 1 মিনিট বাকি');
  assert.equal(короткийДень('2026-11-20', 'bn').деньНедели, 'শুক্র');
  // Бангладеш (и Индия): метод Карачи, аср — ханафитский (владелец 02.12.2026).
  const { методСтраны } = await import('../src/prayer/methods.ts');
  assert.equal(методСтраны('BD').id, 'karachi');
  assert.equal(методСтраны('BD').мазхаб, 'hanafi');
  assert.equal(методСтраны('IN').id, 'karachi');
  assert.equal(подписьМетода(МЕТОДЫ.karachi, 'bn'), 'ইসলামিক সায়েন্সেস বিশ্ববিদ্যালয় (করাচি) পদ্ধতিতে হিসাব করা হয়েছে');
  assert.equal(подписьАсра('hanafi', 'bn'), 'আসর: হানাফি');
  // ky, tt, az, zh (03.12.2026): намазы, даты (ky «20-ноябрь», zh «11月20日»), отсчёт — из таблиц чанка.
  assert.deepEqual(Object.values(Н).map((н) => н.ky), ['Багымдат', 'Күн чыгуу', 'Бешим', 'Аср', 'Шам', 'Куптан']);
  assert.deepEqual(Object.values(Н).map((н) => н.tt), ['Иртәнге', 'Кояш чыгу', 'Өйлә', 'Икенде', 'Ахшам', 'Ястү']);
  assert.deepEqual(Object.values(Н).map((н) => н.az), ['Sübh', 'Günəş', 'Zöhr', 'Əsr', 'Məğrib', 'İşa']);
  assert.deepEqual(Object.values(Н).map((н) => н.zh), ['晨礼', '日出', '晌礼', '晡礼', '昏礼', '宵礼']);
  assert.equal(д('2026-11-20', 'ky'), '20-ноябрь');
  assert.equal(д('2026-11-20', 'tt'), '20 ноябрь');
  assert.equal(д('2026-11-20', 'az'), '20 noyabr');
  assert.equal(д('2026-11-20', 'zh'), '11月20日');
  assert.equal(пд('2026-11-20', 'zh', '2026-11-20'), '今天，11月20日');
  assert.equal(пд('2026-11-20', 'az', '2026-11-20'), 'Bu gün, 20 noyabr');
  assert.equal(оо(65 * 60_000, 'ky'), '1 саат 05 мүн калды');
  assert.equal(оо(65 * 60_000, 'zh'), '1小时05分钟后');
  assert.equal(оп(61 * 60_000, 'zh'), '1小时1分钟后');
  assert.equal(оп(61 * 60_000, 'tt'), '1 сәг 1 мин калды');
  assert.equal(короткийДень('2026-11-20', 'zh').деньНедели, '周五');
  assert.equal(подписьАсра('hanafi', 'az'), 'Əsr: Hənəfi');
  // Азербайджан (задача 03.12.2026): тем же способом, что другие города мира, без «официального».
  assert.ok(!['dumk', 'umuz'].includes(методСтраны('AZ').id), 'AZ — не ДУМК/УМУз');
  for (const я of ['ru', 'en', 'az']) if (/официал|official|rəsmi/i.test(подписьМетода(методСтраны('AZ'), я, { кратко: true }))) ошибка('prayer/methods.ts', `AZ ${я}: «официальное»`);
  проверок += 18;
  for (const я of НОВЫЕ) {
    assert.ok(подписьМетода(МЕТОДЫ.diyanet, я).length > 5);
    for (const м of Object.values(МЕТОДЫ)) assert.ok(м.ведомство[я]?.trim(), `ведомство ${м.id} ${я}`);
    assert.ok(румб(0, я).length >= (я === 'zh' ? 1 : 2), `румб ${я}`);
    assert.ok(подписьАсра('hanafi', я).length > 3);
  }
  // Владелец 28.11.2026: на главной и в первом входе — без имени ведомства.
  for (const я of ['ru', 'kk', 'uz', 'en', ...НОВЫЕ]) {
    const к = подписьМетода(МЕТОДЫ.dumk, я, { кратко: true });
    if (/ДУМК|ҚМДБ|QMDB|SAMK|Казахстан|Kazakh|كازاخستان|قازقستان|কাজাখস্তান|Казакстан|Qazaxıstan|哈萨克斯坦/.test(к)) ошибка('prayer/methods.ts', `кратко ${я}: «${к}»`);
    const о = подписьОфициального('dumk', '2026-11-20', я, { кратко: true });
    if (/ДУМК|ҚМДБ|QMDB|SAMK|Казахстан|Kazakh|كازاخستان|قازقستان|কাজাখস্তান|Казакстан|Qazaxıstan|哈萨克斯坦/.test(о)) ошибка('prayer/official.ts', `кратко ${я}: «${о}»`);
  }
  // названиеСуры/словоАятов (ar: «سورة الفاتحة (1)», «7 آيات») — screens/quran/common.ts импортирует хранилище без
  // расширения (node не грузит); проверяет e2e ar (scripts/e2e-langs.mjs).
  проверок += 30;
}

// ── 8. Нейтрально о Казахстане (владелец 28.11.2026) ──
{
  const ВИДНЫЕ = ['screens/HomeScreen', 'screens/OnboardingScreen', 'components/prayer/PrayerCard', 'screens/AskScreen', 'screens/HadithItemScreen', 'screens/MoreScreen', 'screens/AboutScreen', 'components/info/Roadmap'];
  const ЗАПРЕТ = /ДУМК|ҚМДБ|QMDB|SAMK|muftyat|Imam AI/;
  const СТРАНА = /Казахстан|Қазақстан|Qozogʻiston|Kazakhstan|Kazakistan|كازاخستان|قازقستان|কাজাখস্তান|Казакстан|Qazaxıstan|哈萨克斯坦/;
  const тексты = (имя) => {
    const tsx = path.join(ИСХОДНИКИ, имя + '.tsx');
    const файл = fs.existsSync(tsx) ? tsx : path.join(ИСХОДНИКИ, имя + '.ts');
    const ист = ts.createSourceFile(файл, fs.readFileSync(файл, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let сл = null;
    ts.forEachChild(ист, function о(у) {
      if (ts.isCallExpression(у) && ts.isIdentifier(у.expression) && у.expression.text === 'создатьСловарь') сл = объект(у.arguments[0]);
      ts.forEachChild(у, о);
    });
    return [сл.ru, сл.kk, сл.uz, сл.en, ...НОВЫЕ.map((я) => ЛОКАЛИ[я].словари[имя] ?? {})];
  };
  // Где страна — по делу: место хранения данных (сервер в РК) в «О приложении» и «Разработано в Казахстане».
  const СТРАНА_МОЖНО = { 'screens/AboutScreen': ['разработано', 'приватность1'] };
  for (const имя of ВИДНЫЕ) {
    for (const блок of тексты(имя)) {
      for (const [к, с] of Object.entries(блок)) {
        проверок++;
        if (ЗАПРЕТ.test(с)) ошибка(имя, `«${к}»: ведомство на видном месте (владелец 28.11.2026 — нейтрально): «${с}»`);
        if (СТРАНА.test(с) && !(СТРАНА_МОЖНО[имя] ?? []).includes(к)) ошибка(имя, `«${к}»: Казахстан на видном месте: «${с}»`);
      }
    }
  }
  for (const блок of тексты('screens/AboutScreen')) assert.ok(СТРАНА.test(блок['разработано'] ?? ''), '«Разработано в Казахстане» — в «О приложении» на всех языках');
}

for (const п of предупреждения) console.warn('ПРЕДУПРЕЖДЕНИЕ: ' + п);

if (ошибки.length) {
  console.error(`ОШИБКИ (${ошибки.length}):\n  - ` + ошибки.join('\n  - '));
  process.exit(1);
}
console.log(`OK: переводы интерфейса — общий словарь и ${словарей} словарей экранов, ${проверок} проверок`);
