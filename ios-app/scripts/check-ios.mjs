#!/usr/bin/env node
/**
 * Проверка iOS-оболочки AI Ustaz (iPhone и iPad) без Mac (Linux, Node): node scripts/check-ios.mjs  (npm run check в ios-app/)
 *
 * Решение владельца 30.11.2026: приложение для iPhone — оболочка Capacitor над https://aiustaz.pro/ + нативные функции;
 * владелец 30.11.2026 «сделай, чтобы приложение было и для айпада» — с версии 1.0.1 iPhone и iPad (TARGETED_DEVICE_FAMILY
 * "1,2", на iPad — все четыре ориентации и многозадачность Split View / Slide Over, без UIRequiresFullScreen).
 * Собрать и подписать проект здесь нельзя (нужен Xcode — это делает .github/workflows/ios-build.yml на macOS), поэтому
 * проверяем всё, что можно прочитать: настройки оболочки, Info.plist, переводы строк разрешений, проект Xcode,
 * манифест приватности, значок, зависимости и жёсткие правила CLAUDE.md (без рекламы и трекинга: ни ATT, ни рекламного
 * идентификатора, ни SDK рекламы/аналитики/оплаты).
 * Читает только файлы репозитория; сеть не нужна. Ошибка — код выхода 1 и список.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ЗДЕСЬ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const КОРЕНЬ = path.resolve(ЗДЕСЬ, '..');
const require = createRequire(import.meta.url);
const plist = require('plist');
const xcode = require('xcode');

const ошибки = [];
let проверок = 0;
function проверить(условие, что) {
  проверок += 1;
  if (!условие) ошибки.push(что);
}
const читать = (п) => fs.readFileSync(path.join(ЗДЕСЬ, п), 'utf8');
const есть = (п) => fs.existsSync(path.join(ЗДЕСЬ, п));

// ── Настройки оболочки ──────────────────────────────────────────────────────────────────────────────────────────────
const конфиг = JSON.parse(читать('capacitor.config.json'));
проверить(конфиг.appId === 'pro.aiustaz.app', 'appId — pro.aiustaz.app (как у Android TWA)');
проверить(конфиг.appName === 'AI Ustaz', 'appName — «AI Ustaz»');
проверить(конфиг.server?.url === 'https://aiustaz.pro/?source=ios', 'server.url — https://aiustaz.pro/?source=ios');
проверить(
  Array.isArray(конфиг.server?.allowNavigation) && конфиг.server.allowNavigation.every((х) => х === 'aiustaz.pro' || х === 'www.aiustaz.pro'),
  'allowNavigation — только aiustaz.pro (чужие адреса открываются в Safari)',
);
проверить(конфиг.server?.cleartext !== true, 'без http (cleartext)');
проверить(конфиг.ios?.limitsNavigationsToAppBoundDomains === true, 'ios.limitsNavigationsToAppBoundDomains = true (service worker и офлайн)');
const платформа = fs.readFileSync(path.join(КОРЕНЬ, 'app', 'src', 'install', 'platform.ts'), 'utf8');
const метка = платформа.match(/МЕТКА_UA_IOS = '([^']+)'/)?.[1];
проверить(!!метка && String(конфиг.ios?.appendUserAgent ?? '').startsWith(метка + '/'), `ios.appendUserAgent начинается с «${метка}/» (app/src/install/platform.ts МЕТКА_UA_IOS)`);
проверить(конфиг.ios?.webContentsDebuggingEnabled !== true, 'отладка WebView в выпуске выключена');
проверить(есть(path.join(конфиг.webDir, конфиг.server?.errorPath ?? '-')), 'server.errorPath есть в webDir (страница «Нет связи»)');
проверить(есть(path.join(конфиг.webDir, 'index.html')), 'webDir/index.html есть');
проверить(!конфиг.plugins?.CapacitorHttp?.enabled && !конфиг.plugins?.CapacitorCookies?.enabled, 'CapacitorHttp/Cookies выключены (запросы сайта — как в браузере)');

// ── Info.plist ──────────────────────────────────────────────────────────────────────────────────────────────────────
const инфо = plist.parse(читать('ios/App/App/Info.plist'));
проверить(инфо.CFBundleDisplayName === 'AI Ustaz', 'CFBundleDisplayName — «AI Ustaz»');
проверить(инфо.ITSAppUsesNonExemptEncryption === false, 'ITSAppUsesNonExemptEncryption = NO');
for (const ключ of ['NSMicrophoneUsageDescription', 'NSLocationWhenInUseUsageDescription', 'NSMotionUsageDescription'])
  проверить(typeof инфо[ключ] === 'string' && инфо[ключ].length > 20, `Info.plist: ${ключ}`);
for (const ключ of ['NSUserTrackingUsageDescription', 'NSLocationAlwaysAndWhenInUseUsageDescription', 'NSLocationAlwaysUsageDescription', 'NSContactsUsageDescription', 'NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'GADApplicationIdentifier', 'SKAdNetworkItems', 'FacebookAppID'])
  проверить(!(ключ in инфо), `Info.plist: ${ключ} — нельзя/не нужно (CLAUDE.md: без ATT, рекламы и трекинга)`);
const домены = инфо.WKAppBoundDomains ?? [];
проверить(домены.includes('aiustaz.pro') && домены.includes('localhost') && домены.length <= 10, 'WKAppBoundDomains: aiustaz.pro, localhost (не больше 10)');
const ориентацииIPad = инфо['UISupportedInterfaceOrientations~ipad'] ?? [];
проверить(
  ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'].every((о) => ориентацииIPad.includes(о)) && ориентацииIPad.length === 4,
  'iPad: UISupportedInterfaceOrientations~ipad — все четыре ориентации (нужно для Split View и Slide Over)',
);
проверить(!('UIRequiresFullScreen' in инфо) && !('UIRequiresFullScreen~ipad' in инфо), 'iPad: без UIRequiresFullScreen (многозадачность Split View / Slide Over)');
проверить(инфо.UILaunchStoryboardName === 'LaunchScreen' && есть('ios/App/App/Base.lproj/LaunchScreen.storyboard'), 'заставка — LaunchScreen.storyboard (iPad: обязательна для многозадачности)');
const ориентации = инфо.UISupportedInterfaceOrientations ?? [];
проверить(
  ориентации.includes('UIInterfaceOrientationPortrait') && ориентации.includes('UIInterfaceOrientationLandscapeLeft') && ориентации.includes('UIInterfaceOrientationLandscapeRight') && !ориентации.includes('UIInterfaceOrientationPortraitUpsideDown'),
  'ориентации: все, кроме «вверх ногами»',
);
проверить(JSON.stringify(инфо.UIRequiredDeviceCapabilities) === '["arm64"]', 'UIRequiredDeviceCapabilities — arm64');
проверить(JSON.stringify(инфо.UIBackgroundModes ?? []) === '["audio"]', 'фоновый режим — только audio (чтение кари при выключенном экране); без remote-notification и location');

// ── Переводы строк разрешений ──────────────────────────────────────────────────────────────────────────────────────
const ЯЗЫКИ = ['en', 'ru', 'kk', 'uz', 'ar', 'tr', 'id', 'ur'];
for (const я of ЯЗЫКИ) {
  const файл = `ios/App/App/${я}.lproj/InfoPlist.strings`;
  if (!есть(файл)) {
    проверить(false, `нет ${файл}`);
    continue;
  }
  const т = читать(файл);
  const строки = [...т.matchAll(/^"([A-Za-z]+)" = "((?:[^"\\]|\\.)*)";$/gm)].map((м) => [м[1], м[2]]);
  проверить(
    JSON.stringify(строки.map(([к]) => к).sort()) === JSON.stringify(['NSLocationWhenInUseUsageDescription', 'NSMicrophoneUsageDescription', 'NSMotionUsageDescription']),
    `${файл}: ровно три строки разрешений`,
  );
  проверить(строки.every(([, з]) => з.length > 15), `${файл}: строки не пустые`);
  if (я === 'ur') проверить(!/[يك]/.test(т), `${файл}: урду — ی ک, а не арабские ي ك`);
  if (я === 'ar') проверить(!/[یکہے]/.test(т), `${файл}: арабский — без урдуских букв`);
  if (я === 'en') проверить(строки.every(([к, з]) => инфо[к] === з), `${файл}: = Info.plist`);
}

// ── Проект Xcode ────────────────────────────────────────────────────────────────────────────────────────────────────
const проект = xcode.project(path.join(ЗДЕСЬ, 'ios/App/App.xcodeproj/project.pbxproj'));
проект.parseSync();
const объекты = проект.hash.project.objects;
const настройки = Object.values(объекты.XCBuildConfiguration).filter((н) => н?.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER);
проверить(настройки.length === 2, 'у цели App две конфигурации (Debug, Release)');
for (const н of настройки) {
  const б = н.buildSettings;
  проверить(б.PRODUCT_BUNDLE_IDENTIFIER === 'pro.aiustaz.app', `${н.name}: Bundle ID pro.aiustaz.app`);
  проверить(String(б.TARGETED_DEVICE_FAMILY).replace(/"/g, '') === '1,2', `${н.name}: iPhone и iPad (TARGETED_DEVICE_FAMILY = "1,2")`);
  проверить(б.CODE_SIGN_STYLE === 'Automatic', `${н.name}: автоматическая подпись`);
  проверить(!б.DEVELOPMENT_TEAM, `${н.name}: Team ID не в git — его даёт сборка из секрета APPLE_TEAM_ID`);
  проверить(String(б.SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD) === 'NO', `${н.name}: без «Designed for iPhone» на Mac`);
  проверить(Number(б.IPHONEOS_DEPLOYMENT_TARGET) >= 15, `${н.name}: iOS 15+ (getUserMedia, MediaRecorder, App-Bound Domains)`);
}
const регионы = объекты.PBXProject[проект.hash.project.rootObject].knownRegions;
проверить(ЯЗЫКИ.every((я) => регионы.includes(я)), 'knownRegions — 8 языков (язык iPhone → navigator.language в WKWebView)');
const группа = Object.values(объекты.PBXVariantGroup).find((г) => г?.name === 'InfoPlist.strings');
const пути = new Set(Object.values(объекты.PBXFileReference).filter((ф) => typeof ф === 'object').map((ф) => String(ф.path).replace(/"/g, '')));
проверить(!!группа && группа.children.length === ЯЗЫКИ.length, 'InfoPlist.strings — группа переводов в проекте');
проверить(ЯЗЫКИ.every((я) => пути.has(`${я}.lproj/InfoPlist.strings`)), 'каждый InfoPlist.strings — в проекте');
for (const ф of ['PrivacyInfo.xcprivacy', 'ViewController.swift', 'SceneDelegate.swift', 'AppDelegate.swift']) проверить(пути.has(ф), `${ф} — в проекте`);
const ресурсы = JSON.stringify(Object.values(объекты.PBXResourcesBuildPhase));
проверить(ресурсы.includes('InfoPlist.strings in Resources') && ресурсы.includes('PrivacyInfo.xcprivacy in Resources'), 'переводы и манифест приватности — в ресурсах сборки');
проверить(JSON.stringify(Object.values(объекты.PBXSourcesBuildPhase)).includes('ViewController.swift in Sources'), 'ViewController.swift — в исходниках сборки');
проверить(читать('ios/App/App/SceneDelegate.swift').includes('rootViewController = ViewController()'), 'SceneDelegate ставит ViewController()');
const схема = читать('ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme');
const цель = Object.entries(объекты.PBXNativeTarget).find(([, ц]) => ц?.name === 'App')?.[0];
проверить(!!цель && схема.includes(`BlueprintIdentifier = "${цель}"`) && /<ArchiveAction\s+buildConfiguration = "Release"/.test(схема), 'общая схема App: цель App, архив — Release');

// ── Манифест приватности, значок ───────────────────────────────────────────────────────────────────────────────────
const приватность = plist.parse(читать('ios/App/App/PrivacyInfo.xcprivacy'));
проверить(приватность.NSPrivacyTracking === false && (приватность.NSPrivacyTrackingDomains ?? []).length === 0, 'PrivacyInfo: без отслеживания и доменов отслеживания');
проверить((приватность.NSPrivacyCollectedDataTypes ?? []).every((т) => т.NSPrivacyCollectedDataTypeTracking === false), 'PrivacyInfo: ничего — для отслеживания');
const значок = fs.readFileSync(path.join(ЗДЕСЬ, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'));
проверить(значок.readUInt32BE(16) === 1024 && значок.readUInt32BE(20) === 1024, 'значок 1024×1024');
проверить(значок[25] === 2, 'значок без альфа-канала (PNG RGB — требование App Store)');
const наборЗначков = JSON.parse(читать('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json')).images ?? [];
проверить(наборЗначков.length === 1 && наборЗначков[0].idiom === 'universal' && наборЗначков[0].size === '1024x1024', 'AppIcon — один 1024 «universal» (Xcode 26 сам делает размеры iPhone и iPad)');
const заставка = fs.readFileSync(path.join(ЗДЕСЬ, 'ios/App/App/Assets.xcassets/Splash.imageset/splash-light.png'));
проверить(заставка.readUInt32BE(16) >= 2732 && заставка.readUInt32BE(20) >= 2732, 'заставка ≥ 2732×2732 (iPad Pro 13" — без растягивания)');

// ── Зависимости ────────────────────────────────────────────────────────────────────────────────────────────────────
const пакет = JSON.parse(читать('package.json'));
const все = { ...пакет.dependencies, ...пакет.devDependencies };
проверить(Object.values(все).every((в) => /^\d+\.\d+\.\d+$/.test(в)), 'версии закреплены точно (без ^ и ~)');
проверить(Object.keys(все).every((и) => и.startsWith('@capacitor/')), 'только пакеты @capacitor/* (MIT)');
const ЗАПРЕТ = /admob|google-mobile-ads|firebase|analytics|appsflyer|adjust|facebook|fbsdk|onesignal|branch|amplitude|mixpanel|segment|purchases|revenuecat|in-app-purchase|billing|tracking-transparency|idfa|kaspi/i;
const замок = JSON.parse(читать('package-lock.json'));
const вЗамке = Object.keys(замок.packages ?? {}).filter((к) => к.startsWith('node_modules/'));
проверить(!вЗамке.some((к) => ЗАПРЕТ.test(к)), 'в package-lock нет SDK рекламы, аналитики, трекинга и оплаты');
for (const [и, в] of Object.entries(все)) проверить(замок.packages?.[`node_modules/${и}`]?.version === в, `package-lock: ${и}@${в}`);
const spm = читать('ios/App/CapApp-SPM/Package.swift');
const удалённые = [...spm.matchAll(/\.package\(url: "([^"]+)"/g)].map((м) => м[1]);
проверить(удалённые.length === 1 && удалённые[0] === 'https://github.com/ionic-team/capacitor-swift-pm.git', 'Swift-пакеты: из сети только capacitor-swift-pm');
проверить(spm.includes(`exact: "${все['@capacitor/ios']}"`), 'capacitor-swift-pm — та же точная версия, что @capacitor/ios');
проверить(!ЗАПРЕТ.test(spm.replace(/CapacitorLocalNotifications|local-notifications/g, '')), 'Package.swift без SDK рекламы и аналитики');

// ── Лицензии и workflow ────────────────────────────────────────────────────────────────────────────────────────────
const лицензии = fs.readFileSync(path.join(КОРЕНЬ, 'licenses', 'README.md'), 'utf8');
for (const и of Object.keys(все)) проверить(лицензии.split('\n').some((с) => с.includes(и) && с.includes(`| ${все[и]} |`)), `licenses/README.md: строка таблицы ${и} | ${все[и]}`);
проверить(fs.existsSync(path.join(КОРЕНЬ, 'licenses', 'ios', 'capacitor-MIT.txt')), 'licenses/ios/capacitor-MIT.txt');
const экранЛицензий = fs.readFileSync(path.join(КОРЕНЬ, 'app', 'src', 'legal', 'ios-licenses.json'), 'utf8');
for (const и of Object.keys(пакет.dependencies)) проверить(экранЛицензий.includes(`"${и}"`), `экран «Лицензии» (app/src/legal/ios-licenses.json): ${и}`);
const сборка = fs.readFileSync(path.join(КОРЕНЬ, '.github', 'workflows', 'ios-build.yml'), 'utf8');
for (const с of ['APP_STORE_CONNECT_ISSUER_ID', 'APP_STORE_CONNECT_KEY_ID', 'APP_STORE_CONNECT_KEY_P8', 'APPLE_TEAM_ID'])
  проверить(сборка.includes(`secrets.${с}`), `ios-build.yml читает секрет ${с}`);
const сборкаБезКомментариев = сборка.split('\n').filter((с) => !/^\s*#/.test(с)).join('\n');
проверить(!/echo[^\n]*\$\{\{\s*secrets\./.test(сборкаБезКомментариев) && !/set -x|set -o xtrace/.test(сборкаБезКомментариев), 'ios-build.yml не печатает секреты (нет echo ${{ secrets… }} и set -x)');
проверить(/workflow_dispatch:/.test(сборка) && !/^\s+(push|pull_request):/m.test(сборка), 'сборка — только по кнопке (workflow_dispatch)');

if (ошибки.length) {
  console.error(`ОШИБКИ (${ошибки.length} из ${проверок}):\n - ` + ошибки.join('\n - '));
  process.exit(1);
}
console.log(`OK: iOS-оболочка (iPhone и iPad) — ${проверок} проверок`);
