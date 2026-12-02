#!/usr/bin/env node
/**
 * Помощник сборки Android-приложения AI Ustaz (TWA, pro.aiustaz.app) в GitHub Actions — .github/workflows/android-twa.yml.
 *
 * Владелец 29.11.2026: «сначала Google Play, и максимально быстро». Bubblewrap собирает AAB из twa/twa-manifest.json;
 * этот скрипт готовит копию манифеста для сборки, убирает рекламный ID из AndroidManifest.xml и проверяет APK.
 * Только Node, без зависимостей. Ничего секретного не печатает и не пишет в git.
 *
 * Контракт:
 *   node twa/ci/twa-ci.mjs манифест <выход.json> --код <versionCode> [--версия <versionName>] --ключ <путь keystore> [--алиас <alias>]
 *     — копия twa/twa-manifest.json для сборки: appVersionCode / appVersionName, signingKey (путь и alias во временной
 *       папке раннера). Проверяет: пакет pro.aiustaz.app, Play Billing выключен, AD_ID нигде не упомянут, адреса значков и
 *       манифеста PWA отвечают 200 и это картинки / JSON (сайт выкачен) — иначе код 1 с объяснением.
 *   node twa/ci/twa-ci.mjs без-рекламного-id <AndroidManifest.xml>
 *     — добавляет <uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove"/> (правило
 *       CLAUDE.md: никакого AD_ID; так же — twa/README.md, шаг 4). Повторный запуск ничего не меняет.
 *   node twa/ci/twa-ci.mjs проверить-разрешения <вывод aapt2 dump permissions>
 *     — код 1, если в APK есть AD_ID, реклама или биллинг; печатает список разрешений.
 *   node twa/ci/twa-ci.mjs звуки <папка Android-проекта>
 *     — азан и такбир в уведомлениях о намазе (владелец 01.12.2026: «чтобы азан звучал, обычное уведомление и… между
 *       азаном и этим. Голос. Аллаху Акбар»). Если в content/sounds/ есть ОБЕ записи (adhan.*, takbir.*: ogg, mp3, wav
 *       или m4a; ≤ 5 МБ; имена общие с iPhone-приложением) и content/sounds/sources.json с их sha256, автором, лицензией
 *       и ссылкой — копирует их в app/src/main/res/raw
 *       (aiustaz_adhan.*, aiustaz_takbir.*) и вставляет в сгенерированный Bubblewrap DelegationService.java методы из
 *       twa/ci/delegation-sounds.java: по метке «:adhan» / «:takbir» в конце тега уведомления — канал со своим звуком.
 *       Записей нет — ничего не меняет (приложение как раньше, код 0). Повторный запуск ничего не меняет.
 *   манифест … — если записи есть (то же условие), к startUrl и адресам ярлыков добавляется snd=1: сайт по нему узнаёт,
 *     что на телефоне приложение со звуками, и показывает «Азан» и «Такбир» (app/src/notify/push.ts своиЗвуки).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ПАКЕТ = 'pro.aiustaz.app';
const РЕКЛАМНЫЙ_ID = 'com.google.android.gms.permission.AD_ID';
/** Разрешения, которых в APK быть не должно (CLAUDE.md: без рекламы, трекинга и платных функций). */
const ЗАПРЕЩЁННЫЕ = [/AD_ID/i, /ACCESS_ADSERVICES/i, /com\.android\.vending\.BILLING/i, /ACCESS_FINE_LOCATION/i, /RECORD_AUDIO/i, /READ_CONTACTS/i];

function выйти(текст) {
  console.error('✗ ' + текст);
  process.exit(1);
}

function параметр(имя, обязательно = true) {
  const и = process.argv.indexOf('--' + имя);
  const з = и > 0 ? process.argv[и + 1] : undefined;
  if (обязательно && (!з || з.startsWith('--'))) выйти(`нет --${имя}`);
  return з;
}

async function проверитьАдрес(адрес, ждём) {
  let ответ;
  try {
    ответ = await fetch(адрес, { redirect: 'manual' });
  } catch (е) {
    выйти(`${адрес}: нет связи (${е.message})`);
  }
  const тип = ответ.headers.get('content-type') ?? '';
  if (ответ.status !== 200 || !тип.startsWith(ждём))
    выйти(`${адрес}: ${ответ.status} ${тип} — ждём 200 и ${ждём}. Сначала выкатите сайт (сборка mugalim → batr-world), потом обновите адреса в twa/twa-manifest.json (npm run test:install в app/ покажет нужные имена).`);
}

async function манифест() {
  const выход = process.argv[3];
  if (!выход) выйти('нет пути выхода');
  const код = Number(параметр('код'));
  if (!Number.isInteger(код) || код < 1 || код > 2100000000) выйти('--код — целое число ≥ 1 (versionCode; каждая загрузка в Play — больше прежнего)');
  const версия = параметр('версия', false) || `1.0.${код}`;
  if (!/^[0-9A-Za-z.\-+ ]{1,40}$/.test(версия)) выйти('--версия — например 1.0.2');
  const twa = JSON.parse(fs.readFileSync(path.join(корень, 'twa', 'twa-manifest.json'), 'utf8'));
  if (twa.packageId !== ПАКЕТ) выйти(`packageId должен быть ${ПАКЕТ}`);
  if (twa.features?.playBilling?.enabled) выйти('Play Billing включён — приложение бесплатное (CLAUDE.md)');
  if (JSON.stringify(twa).includes('AD_ID')) выйти('в twa-manifest.json упомянут AD_ID');
  await проверитьАдрес(twa.iconUrl, 'image/png');
  await проверитьАдрес(twa.maskableIconUrl, 'image/png');
  await проверитьАдрес(twa.monochromeIconUrl, 'image/png');
  await проверитьАдрес(twa.webManifestUrl, 'application/json');
  for (const я of twa.shortcuts ?? []) await проверитьАдрес(я.chosenIconUrl, 'image/png');
  if (звукиЕсть()) {
    const сМеткой = (адрес) => (/[?&]snd=1(?:[&#]|$)/.test(адрес) ? адрес : адрес.replace(/^([^#]*?)(\?[^#]*)?(#.*)?$/, (_, п, з, х) => п + (з ? з + '&' : '?') + 'snd=1' + (х ?? '')));
    twa.startUrl = сМеткой(twa.startUrl || '/');
    for (const я of twa.shortcuts ?? []) я.url = сМеткой(я.url);
    console.log('звуки азана и такбира есть: startUrl ' + twa.startUrl);
  }
  twa.appVersionCode = код;
  twa.appVersionName = версия;
  twa.appVersion = версия;
  twa.signingKey = { path: path.resolve(параметр('ключ')), alias: параметр('алиас', false) || twa.signingKey?.alias || 'aiustaz' };
  fs.writeFileSync(выход, JSON.stringify(twa, null, 2) + '\n');
  console.log(`twa-manifest для сборки: ${ПАКЕТ} ${версия} (${код}), alias ${twa.signingKey.alias}, отпечатков в assetlinks: ${(twa.fingerprints ?? []).length}`);
}

function безРекламногоId() {
  const файл = process.argv[3];
  if (!файл || !fs.existsSync(файл)) выйти(`нет AndroidManifest.xml: ${файл}`);
  let xml = fs.readFileSync(файл, 'utf8');
  if (xml.includes(РЕКЛАМНЫЙ_ID)) {
    console.log('AD_ID уже убран');
    return;
  }
  const тег = /<manifest\b[^>]*>/.exec(xml);
  if (!тег) выйти('нет тега <manifest>');
  let открытие = тег[0];
  if (!открытие.includes('xmlns:tools=')) открытие = открытие.replace('<manifest', '<manifest xmlns:tools="http://schemas.android.com/tools"');
  xml = xml.replace(тег[0], `${открытие}\n    <uses-permission android:name="${РЕКЛАМНЫЙ_ID}" tools:node="remove" />`);
  fs.writeFileSync(файл, xml);
  console.log('AD_ID: добавлено tools:node="remove" в ' + файл);
}

function проверитьРазрешения() {
  const файл = process.argv[3];
  if (!файл || !fs.existsSync(файл)) выйти(`нет вывода aapt2: ${файл}`);
  const строки = fs.readFileSync(файл, 'utf8').split('\n').map((с) => с.trim()).filter(Boolean);
  const разрешения = строки.map((с) => /name='([^']+)'/.exec(с)?.[1]).filter(Boolean);
  if (!строки.some((с) => с.includes(ПАКЕТ))) выйти(`в выводе aapt2 нет пакета ${ПАКЕТ}`);
  console.log('Разрешения APK:\n  ' + разрешения.join('\n  '));
  const плохие = разрешения.filter((р) => ЗАПРЕЩЁННЫЕ.some((з) => з.test(р)));
  if (плохие.length) выйти('в APK запрещённые разрешения: ' + плохие.join(', '));
  console.log('OK: AD_ID, рекламы и биллинга нет');
}

// ── Азан и такбир (владелец 01.12.2026) ──
const ПАПКА_ЗВУКОВ = path.join(корень, 'content', 'sounds');
const РАСШИРЕНИЯ = ['ogg', 'mp3', 'wav', 'm4a'];
const МАКС_ЗВУК = 5 * 1024 * 1024;
const МЕТКА_ВСТАВКИ = 'AI Ustaz: азан и такбир';

/** { adhan: путь, takbir: путь } — обе записи с источником и sha256 в sources.json; нет обеих — null; одна или без источника — ошибка. */
function записи() {
  const найти = (имя) => РАСШИРЕНИЯ.map((р) => path.join(ПАПКА_ЗВУКОВ, `${имя}.${р}`)).find((ф) => fs.existsSync(ф));
  const з = { adhan: найти('adhan'), takbir: найти('takbir') };
  if (!з.adhan && !з.takbir) return null;
  if (!з.adhan || !з.takbir) выйти('в content/sounds/ нужны обе записи — adhan.* и takbir.* (или ни одной)');
  let источники;
  try {
    источники = JSON.parse(fs.readFileSync(path.join(ПАПКА_ЗВУКОВ, 'sources.json'), 'utf8'));
  } catch {
    выйти('нет content/sounds/sources.json — у каждой записи: файл, sha256, автор, лицензия, ссылка (общая схема с iPhone)');
  }
  for (const [имя, файл] of Object.entries(з)) {
    const размер = fs.statSync(файл).size;
    if (размер < 1000 || размер > МАКС_ЗВУК) выйти(`${path.basename(файл)}: ${размер} байт — нужно 1 КБ…5 МБ`);
    const sha = crypto.createHash('sha256').update(fs.readFileSync(файл)).digest('hex');
    const и = (источники.файлы ?? []).find((ф) => ф.файл === path.basename(файл));
    // Своя запись по договору с муэдзином (лицензия «Договор …») — без ссылки; чужая — открытая лицензия и ссылка.
    if (!и || и.sha256 !== sha || !и.автор || !и.лицензия || /NC|ND/.test(и.лицензия) || (!/^Договор /.test(и.лицензия) && !/^https:\/\//.test(и.ссылка ?? '')))
      выйти(`${path.basename(файл)}: в sources.json нет записи с этим sha256, автором, открытой лицензией (без NC/ND) и ссылкой (${имя})`);
    // CC BY / CC BY-SA — только с атрибуцией (владелец 02.12.2026: мединский азан, CC BY 3.0): строка «атрибуция» с автором
    // и страницей файла и «лицензияСсылка» на ту же версию лицензии (полная проверка с экраном «Лицензии» — check-ios).
    const сс = /^CC BY(-SA)? ([0-9.]+)$/i.exec(и.лицензия);
    if (/^CC BY/i.test(и.лицензия) && (!сс || !String(и.атрибуция ?? '').includes(String(и.автор).split(/[\s(]/)[0]) ||
        !String(и.атрибуция ?? '').includes(String(и.ссылка).replace(/^https:\/\//, '')) ||
        и.лицензияСсылка !== `https://creativecommons.org/licenses/by${сс[1] ? '-sa' : ''}/${сс[2]}/`))
      выйти(`${path.basename(файл)}: ${и.лицензия} — нужна атрибуция (автор, страница файла) и лицензияСсылка на текст лицензии (${имя})`);
  }
  return з;
}

function звукиЕсть() {
  return записи() !== null;
}

function звуки() {
  const проект = process.argv[3];
  if (!проект || !fs.existsSync(path.join(проект, 'app', 'src', 'main'))) выйти(`нет Android-проекта: ${проект}`);
  const з = записи();
  if (!з) {
    console.log('content/sounds/: записей азана и такбира нет — приложение без своих звуков (обычный звук уведомлений)');
    return;
  }
  const raw = path.join(проект, 'app', 'src', 'main', 'res', 'raw');
  fs.mkdirSync(raw, { recursive: true });
  for (const [имя, файл] of Object.entries(з)) {
    for (const р of РАСШИРЕНИЯ) fs.rmSync(path.join(raw, `aiustaz_${имя}.${р}`), { force: true });
    fs.copyFileSync(файл, path.join(raw, `aiustaz_${имя}${path.extname(файл)}`));
  }
  const найтиСервис = (папка) => {
    for (const ф of fs.readdirSync(папка, { withFileTypes: true })) {
      const п = path.join(папка, ф.name);
      if (ф.isDirectory()) {
        const н = найтиСервис(п);
        if (н) return н;
      } else if (ф.name === 'DelegationService.java') return п;
    }
    return null;
  };
  const сервис = найтиСервис(path.join(проект, 'app', 'src', 'main', 'java'));
  if (!сервис) выйти('нет DelegationService.java — включены ли уведомления (enableNotifications) в twa-manifest.json?');
  let код = fs.readFileSync(сервис, 'utf8');
  if (!код.includes(МЕТКА_ВСТАВКИ)) {
    if (!/extends\s+com\.google\.androidbrowserhelper\.trusted\.DelegationService/.test(код)) выйти(`${сервис}: не наследует DelegationService android-browser-helper`);
    const вставка = fs.readFileSync(path.join(корень, 'twa', 'ci', 'delegation-sounds.java'), 'utf8');
    const конец = код.lastIndexOf('}');
    код = код.slice(0, конец) + '\n' + вставка + код.slice(конец);
    fs.writeFileSync(сервис, код);
  }
  console.log(`звуки: ${path.basename(з.adhan)}, ${path.basename(з.takbir)} → res/raw; каналы «Азан» и «Такбир» — в ${path.relative(проект, сервис)}`);
}

const команда = process.argv[2];
if (команда === 'манифест') await манифест();
else if (команда === 'без-рекламного-id') безРекламногоId();
else if (команда === 'проверить-разрешения') проверитьРазрешения();
else if (команда === 'звуки') звуки();
else выйти('команда: манифест | без-рекламного-id | проверить-разрешения | звуки');
