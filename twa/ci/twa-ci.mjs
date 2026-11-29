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
 */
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

const команда = process.argv[2];
if (команда === 'манифест') await манифест();
else if (команда === 'без-рекламного-id') безРекламногоId();
else if (команда === 'проверить-разрешения') проверитьРазрешения();
else выйти('команда: манифест | без-рекламного-id | проверить-разрешения');
