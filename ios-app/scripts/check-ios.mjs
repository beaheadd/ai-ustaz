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
import { createHash } from 'node:crypto';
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
const настройки = Object.values(объекты.XCBuildConfiguration).filter((н) => н?.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER === 'pro.aiustaz.app');
проверить(настройки.length === 2, 'у цели App две конфигурации (Debug, Release)');
for (const н of настройки) {
  const б = н.buildSettings;
  проверить(б.PRODUCT_BUNDLE_IDENTIFIER === 'pro.aiustaz.app', `${н.name}: Bundle ID pro.aiustaz.app`);
  проверить(String(б.TARGETED_DEVICE_FAMILY).replace(/"/g, '') === '1,2', `${н.name}: iPhone и iPad (TARGETED_DEVICE_FAMILY = "1,2")`);
  проверить(б.CODE_SIGN_STYLE === 'Automatic', `${н.name}: автоматическая подпись`);
  проверить(!б.DEVELOPMENT_TEAM, `${н.name}: Team ID не в git — его даёт сборка из секрета APPLE_TEAM_ID`);
  проверить(String(б.SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD) === 'NO', `${н.name}: без «Designed for iPhone» на Mac`);
  проверить(Number(б.IPHONEOS_DEPLOYMENT_TARGET) >= 15, `${н.name}: iOS 15+ (getUserMedia, MediaRecorder, App-Bound Domains)`);
  проверить(б.CODE_SIGN_ENTITLEMENTS === 'App/App.entitlements', `${н.name}: права приложения — App/App.entitlements (App Groups для виджета)`);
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

// ── Виджет «Время намаза» (владелец 30.11.2026: «на экране блокировки, как Sajda»), свой модуль AiUstaz, звуки ──────────
const ГРУППА = 'group.pro.aiustaz.app';
// Права: виджет — только App Groups; приложение — App Groups и Sign in with Apple (владелец 03.12.2026: «Можно заходить
// именно в приложение айфона?» — вход через Apple в приложении, с 1.0.3). Ничего больше (ни Push, ни iCloud).
for (const [п, нужно] of [
  ['ios/App/App/App.entitlements', { 'com.apple.security.application-groups': [ГРУППА], 'com.apple.developer.applesignin': ['Default'] }],
  ['ios/App/PrayerWidget/PrayerWidget.entitlements', { 'com.apple.security.application-groups': [ГРУППА] }],
]) {
  const права = есть(п) ? plist.parse(читать(п)) : {};
  проверить(JSON.stringify(права) === JSON.stringify(нужно), `${п}: только ${Object.keys(нужно).join(' и ')} (${JSON.stringify(нужно)})`);
}
const виджетЦель = Object.entries(объекты.PBXNativeTarget).find(([, ц]) => ц?.name === 'PrayerWidget');
проверить(!!виджетЦель && виджетЦель[1].productType === '"com.apple.product-type.app-extension"', 'цель PrayerWidget — расширение (app-extension)');
const настройкиВиджета = Object.values(объекты.XCBuildConfiguration).filter((н) => н?.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER === 'pro.aiustaz.app.widget');
проверить(настройкиВиджета.length === 2, 'у цели PrayerWidget две конфигурации (Debug, Release), Bundle ID pro.aiustaz.app.widget');
for (const н of настройкиВиджета) {
  const б = н.buildSettings;
  проверить(б.CODE_SIGN_ENTITLEMENTS === 'PrayerWidget/PrayerWidget.entitlements' && б.CODE_SIGN_STYLE === 'Automatic' && !б.DEVELOPMENT_TEAM, `виджет ${н.name}: права, автоматическая подпись, Team ID не в git`);
  проверить(б.INFOPLIST_FILE === 'PrayerWidget/Info.plist' && String(б.SKIP_INSTALL) === 'YES' && String(б.APPLICATION_EXTENSION_API_ONLY) === 'YES', `виджет ${н.name}: Info.plist, SKIP_INSTALL, только API расширений`);
  проверить(Number(б.IPHONEOS_DEPLOYMENT_TARGET) >= 16, `виджет ${н.name}: iOS 16+ (виджеты экрана блокировки)`);
  проверить(String(б.TARGETED_DEVICE_FAMILY).replace(/"/g, '') === '1,2', `виджет ${н.name}: iPhone и iPad`);
  проверить(б.MARKETING_VERSION === настройки[0]?.buildSettings?.MARKETING_VERSION, `виджет ${н.name}: та же MARKETING_VERSION, что у приложения`);
}
const цельПриложения = Object.values(объекты.PBXNativeTarget).find((ц) => ц?.name === 'App');
const встраивание = Object.values(объекты.PBXCopyFilesBuildPhase ?? {}).find((ф) => ф?.name === '"Embed Foundation Extensions"');
проверить(!!встраивание && String(встраивание.dstSubfolderSpec) === '13' && JSON.stringify(встраивание.files).includes('PrayerWidget.appex'), 'App: виджет встраивается в PlugIns (Embed Foundation Extensions)');
проверить(!!цельПриложения && цельПриложения.dependencies.length === 1 && JSON.stringify(цельПриложения.buildPhases).includes('Embed Foundation Extensions'), 'App зависит от PrayerWidget и встраивает его');
const исходники = JSON.stringify(Object.values(объекты.PBXSourcesBuildPhase));
for (const ф of ['PrayerWidget.swift', 'PrayerWidgetData.swift', 'AiUstazPlugin.swift']) проверить(исходники.includes(`${ф} in Sources`), `${ф} — в исходниках сборки`);
const скрипты = Object.values(объекты.PBXShellScriptBuildPhase ?? {}).filter((ф) => typeof ф === 'object');
const звукиСборки = скрипты.find((ф) => ф.name === '"Copy notification sounds"');
проверить(
  !!звукиСборки && JSON.stringify(цельПриложения?.buildPhases ?? []).includes('Copy notification sounds') && /content\/sounds/.test(звукиСборки.shellScript) && /adhan:namaz-azan/.test(звукиСборки.shellScript) && /takbir:namaz-takbir/.test(звукиСборки.shellScript),
  'App: фаза «Copy notification sounds» — content/sounds/adhan.*, takbir.* → namaz-azan.*, namaz-takbir.* (нет файла — ничего)',
);
// Одни имена записей с Android (twa/ci/twa-ci.mjs звуки): adhan.*, takbir.*.
const twaCi = fs.readFileSync(path.join(КОРЕНЬ, 'twa', 'ci', 'twa-ci.mjs'), 'utf8');
проверить(twaCi.includes("найти('adhan')") && twaCi.includes("найти('takbir')"), 'записи звуков — те же имена, что у Android (twa-ci.mjs: adhan.*, takbir.*)');
проверить(настройки.every((н) => String(н.buildSettings.ENABLE_USER_SCRIPT_SANDBOXING) === 'NO'), 'App: фаза звуков читает content/sounds/ — без песочницы скриптов');
const инфоВиджета = plist.parse(читать('ios/App/PrayerWidget/Info.plist'));
проверить(инфоВиджета.NSExtension?.NSExtensionPointIdentifier === 'com.apple.widgetkit-extension', 'виджет: NSExtensionPointIdentifier = com.apple.widgetkit-extension');
проверить(инфоВиджета.CFBundleShortVersionString === '$(MARKETING_VERSION)' && инфоВиджета.CFBundleVersion === '$(CURRENT_PROJECT_VERSION)', 'виджет: версия и сборка — как у приложения');
const приватностьВиджета = plist.parse(читать('ios/App/PrayerWidget/PrivacyInfo.xcprivacy'));
проверить(приватностьВиджета.NSPrivacyTracking === false && (приватностьВиджета.NSPrivacyCollectedDataTypes ?? []).length === 0, 'виджет: PrivacyInfo без отслеживания и сбора данных');
проверить((инфо.CFBundleURLTypes ?? []).some((т) => (т.CFBundleURLSchemes ?? []).includes('aiustaz')), 'Info.plist: схема aiustaz:// (нажатие на виджет)');
const swiftВиджета = читать('ios/App/PrayerWidget/PrayerWidget.swift') + читать('ios/App/PrayerWidget/PrayerWidgetData.swift');
const swiftМодуля = читать('ios/App/App/AiUstazPlugin.swift');
проверить(swiftВиджета.includes(`"${ГРУППА}"`) && swiftМодуля.includes(`"${ГРУППА}"`), `виджет и модуль AiUstaz — одна группа ${ГРУППА}`);
проверить(swiftВиджета.includes('"prayer-widget.v1.json"') && swiftМодуля.includes('"prayer-widget.v1.json"'), 'виджет и модуль — один файл prayer-widget.v1.json');
проверить(!/URLSession|URLRequest|CLLocation|ASIdentifierManager|AppTrackingTransparency/.test(swiftВиджета + swiftМодуля), 'виджет и модуль AiUstaz: без сети, геолокации и трекинга');
for (const сем of ['accessoryInline', 'accessoryCircular', 'accessoryRectangular', 'systemSmall', 'systemMedium']) проверить(swiftВиджета.includes('.' + сем), `виджет: семейство ${сем}`);
проверить(swiftВиджета.includes('containerBackground(for: .widget)') && swiftВиджета.includes('widgetURL(URL(string: "aiustaz://home"))'), 'виджет: containerBackground (iOS 17) и нажатие → aiustaz://home');
проверить(/registerPluginInstance\(AiUstazPlugin\(\)\)/.test(читать('ios/App/App/ViewController.swift')), 'ViewController регистрирует модуль AiUstaz');
проверить(/jsName = "AiUstaz"/.test(swiftМодуля) && /"writeWidget"/.test(swiftМодуля) && /"sounds"/.test(swiftМодуля), 'модуль AiUstaz: writeWidget и sounds');
// Вход через Apple в приложении (AiUstaz.appleSignIn, с 1.0.3): метод объявлен и есть, только системные фреймворки,
// scope — только почта, nonce — sha256 hex (server/account.py при native: true), отмена — свой код, ответ — на главном.
// Скобки Swift (сборка 1.0.3 #1 упала на Mac: лишняя «}» закрыла класс, appleSignIn оказался вне его — «static methods may
// only be declared on a type»). Здесь, на Linux, swiftc нет — считаем глубину { } без строк и комментариев: баланс в каждом
// файле, методы @objc и static — только внутри типа, а все @objc func модуля — прямо в классе AiUstazPlugin (глубина 1).
function глубиныSwift(текст) {
  const чистый = текст.replace(/\/\*[\s\S]*?\*\//g, (м) => м.replace(/[^\n]/g, ' ')).split('\n').map((с) => с.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, ''));
  let глубина = 0; let минимум = 0; const строки = [];
  for (const с of чистый) { строки.push({ с, глубина }); for (const з of с) { if (з === '{') глубина++; else if (з === '}') { глубина--; минимум = Math.min(минимум, глубина); } } }
  return { строки, итог: глубина, минимум };
}
for (const ф of ['ios/App/App/AiUstazPlugin.swift', 'ios/App/App/ViewController.swift', 'ios/App/App/SceneDelegate.swift', 'ios/App/App/AppDelegate.swift', 'ios/App/PrayerWidget/PrayerWidget.swift', 'ios/App/PrayerWidget/PrayerWidgetData.swift']) {
  const г = глубиныSwift(читать(ф));
  проверить(г.итог === 0 && г.минимум === 0, `${ф}: скобки { } сбалансированы (итог ${г.итог}, минимум ${г.минимум})`);
  проверить(!г.строки.some((х) => х.глубина === 0 && /^\s*(?:@objc\s+func|(?:\w+\s+)*static\s+func)\b/.test(х.с)), `${ф}: методы @objc и static — внутри типа`);
}
{
  const г = глубиныSwift(swiftМодуля);
  const начало = г.строки.findIndex((х) => /^public class AiUstazPlugin\b/.test(х.с));
  let конец = начало; while (конец + 1 < г.строки.length && г.строки[конец + 1].глубина >= 1) конец++;
  const методы = г.строки.map((х, i) => ({ ...х, i })).filter((х) => /@objc func \w+\(_ call: CAPPluginCall\)/.test(х.с));
  проверить(начало >= 0 && методы.length >= 3 && методы.every((х) => х.i > начало && х.i <= конец && х.глубина === 1), `модуль AiUstaz: все @objc func (${методы.length}) — прямо в классе AiUstazPlugin`);
}
проверить(/CAPPluginMethod\(name: "appleSignIn", returnType: CAPPluginReturnPromise\)/.test(swiftМодуля) && /@objc func appleSignIn\(_ call: CAPPluginCall\)/.test(swiftМодуля), 'модуль AiUstaz: метод appleSignIn объявлен (pluginMethods) и есть (@objc)');
проверить(/^import AuthenticationServices$/m.test(swiftМодуля) && /^import CryptoKit$/m.test(swiftМодуля), 'appleSignIn: только системные AuthenticationServices и CryptoKit');
проверить(/ASAuthorizationAppleIDProvider\(\)\.createRequest\(\)/.test(swiftМодуля) && /requestedScopes = \[\.email\]/.test(swiftМодуля), 'appleSignIn: ASAuthorizationAppleIDProvider, scope — только email (без имени)');
проверить(/\.nonce = AiUstazPlugin\.sha256\(nonce\)/.test(swiftМодуля) && /SHA256\.hash\(data:/.test(swiftМодуля) && swiftМодуля.includes('"%02x"'), 'appleSignIn: в запрос Apple — sha256 hex от nonce сервера');
проверить(/presentationContextProvider = self/.test(swiftМодуля) && /bridge\?\.viewController\?\.view\.window/.test(swiftМодуля) && /DispatchQueue\.main\.async/.test(swiftМодуля), 'appleSignIn: лист — на главном потоке, окно — из bridge.viewController');
проверить(/\.code == \.canceled/.test(swiftМодуля) && /reject\("canceled", "canceled"\)/.test(swiftМодуля), 'appleSignIn: отмена человеком — отдельный код canceled');
проверить(/"identityToken": токен/.test(swiftМодуля) && /"authorizationCode": код/.test(swiftМодуля), 'appleSignIn: ответ — identityToken и authorizationCode');
const сервер = fs.readFileSync(path.join(КОРЕНЬ, 'server', 'account.py'), 'utf8');
проверить(/ПАКЕТЫ_ПРИЛОЖЕНИЙ = frozenset\(\{'pro\.aiustaz\.app'\}\)/.test(сервер) && сервер.includes("'apple_native'"), 'server/account.py: bundle ID pro.aiustaz.app — нативный вход (config apple_native)');
const идентификаторы = fs.readFileSync(path.join(ЗДЕСЬ, 'store', 'asc_ids.py'), 'utf8');
проверить(идентификаторы.includes("'APPLE_ID_AUTH'") && идентификаторы.includes("'PRIMARY_APP_CONSENT'"), 'store/asc_ids.py: включает Sign in with Apple у App ID (APPLE_ID_AUTH)');
проверить(/"namaz-azan"/.test(swiftМодуля) && /"namaz-takbir"/.test(swiftМодуля), 'модуль AiUstaz: ищет namaz-azan и namaz-takbir (имена фазы сборки)');
// Звуки уведомлений (владелец 30.11.2026: «Азан», «Такбир», «Обычный звук»): записи живого муэдзина — content/sounds/,
// каждая в sources.json (sha256, автор, лицензия без NC/ND, ссылка); для iOS — PCM WAV/CAF не длиннее 30 с.
function длинаPCM(байты) {
  if (байты.toString('ascii', 0, 4) === 'RIFF' && байты.toString('ascii', 8, 12) === 'WAVE') {
    let о = 12;
    let fmt = null;
    while (о + 8 <= байты.length) {
      const id = байты.toString('ascii', о, о + 4);
      const размер = байты.readUInt32LE(о + 4);
      if (id === 'fmt ') fmt = { формат: байты.readUInt16LE(о + 8), байтВСек: байты.readUInt32LE(о + 16) };
      if (id === 'data' && fmt) return fmt.формат === 1 ? размер / fmt.байтВСек : null;
      о += 8 + размер + (размер % 2);
    }
    return null;
  }
  if (байты.toString('ascii', 0, 4) === 'caff') {
    let о = 8;
    let desc = null;
    while (о + 12 <= байты.length) {
      const id = байты.toString('ascii', о, о + 4);
      const размер = Number(байты.readBigInt64BE(о + 4));
      if (id === 'desc') desc = { частота: байты.readDoubleBE(о + 12), формат: байты.toString('ascii', о + 20, о + 24), байтНаПакет: байты.readUInt32BE(о + 28) };
      if (id === 'data' && desc) return desc.формат === 'lpcm' && desc.байтНаПакет ? (размер === -1 ? байты.length - о - 16 : размер - 4) / desc.байтНаПакет / desc.частота : null;
      if (размер < 0) break;
      о += 12 + размер;
    }
  }
  return null;
}
const ЗВУКИ_ПАПКА = path.join(КОРЕНЬ, 'content', 'sounds');
const звуки = JSON.parse(fs.readFileSync(path.join(ЗВУКИ_ПАПКА, 'sources.json'), 'utf8'));
проверить(Array.isArray(звуки.файлы), 'content/sounds/sources.json: список «файлы»');
for (const з of звуки.файлы ?? []) {
  const п = path.join(ЗВУКИ_ПАПКА, String(з.файл ?? ''));
  проверить(/^(adhan|takbir)(-source)?\.(caf|wav|ogg|mp3|m4a|flac|oga|opus)$/.test(з.файл ?? '') && fs.existsSync(п), `content/sounds/${з.файл}: есть`);
  if (!fs.existsSync(п)) continue;
  const байты = fs.readFileSync(п);
  проверить(createHash('sha256').update(байты).digest('hex') === з.sha256, `content/sounds/${з.файл}: sha256 = sources.json`);
  // Своя запись по договору с муэдзином (владелец 02.12.2026 пришлёт запись азана): лицензия «Договор …», ссылка не нужна.
  const договор = /^Договор /.test(з.лицензия ?? '');
  проверить(!!з.автор && (договор || /^https:\/\//.test(з.ссылка ?? '')) && (договор || /^(CC0|CC BY(-SA)? [0-9.]+|Public domain)/i.test(з.лицензия ?? '')) && !/NC|ND/.test(з.лицензия ?? ''), `content/sounds/${з.файл}: автор, ссылка, открытая лицензия без NC/ND (или «Договор …»)`);
  // CC BY и CC BY-SA — только с атрибуцией (владелец 02.12.2026: мединский азан, CC BY 3.0): в записи — строка «атрибуция»
  // с автором, страницей файла и «Изменено…», «лицензияСсылка» на текст той же версии лицензии; страница файла — в
  // licenses/README.md и в content/sources.json с той же лицензией (экран «Лицензии» показывает атрибуцию).
  const сс = /^CC BY(-SA)? ([0-9.]+)$/i.exec(з.лицензия ?? '');
  if (сс) {
    const атр = String(з.атрибуция ?? '');
    const страница = String(з.ссылка ?? '').replace(/^https:\/\//, '');
    const текстЛицензии = `https://creativecommons.org/licenses/by${сс[1] ? '-sa' : ''}/${сс[2]}/`;
    проверить(
      атр.includes(String(з.автор).split(/[\s(]/)[0]) && атр.includes(страница) && /Изменено|без изменений/i.test(атр) && з.лицензияСсылка === текстЛицензии,
      `content/sounds/${з.файл}: ${з.лицензия} — атрибуция (автор, страница файла, «Изменено…») и лицензияСсылка ${текстЛицензии}`,
    );
    const источникиКонтента = JSON.parse(fs.readFileSync(path.join(КОРЕНЬ, 'content', 'sources.json'), 'utf8')).источники ?? [];
    проверить(
      fs.readFileSync(path.join(КОРЕНЬ, 'licenses', 'README.md'), 'utf8').includes(страница) &&
        источникиКонтента.some((и) => и.ссылка === страница && и.лицензия === з.лицензия && String(и.атрибуция ?? '').includes(String(з.автор).split(/[\s(]/)[0])),
      `content/sounds/${з.файл}: атрибуция на экране «Лицензии» (content/sources.json) и в licenses/README.md`,
    );
  }
  if (/^(adhan|takbir)\.(caf|wav)$/.test(з.файл)) {
    const длина = длинаPCM(байты);
    // Оба — не длиннее 30 с (предел звука уведомления iOS); takbir — «Часть азана», «Аллаху акбар» ×4 (владелец 02.12.2026).
    const предел = 30;
    проверить(длина !== null && длина > 1 && длина <= предел, `content/sounds/${з.файл}: PCM, ${длина?.toFixed(1)} с ≤ ${предел} с (предел звука уведомления iOS — 30 с)`);
  }
}
// adhan-phrases.json — разметка фраз для экрана «Азан» сайта (02.12.2026), не звук.
for (const ф of fs.readdirSync(ЗВУКИ_ПАПКА).filter((ф) => ф !== 'sources.json' && ф !== 'adhan-phrases.json'))
  проверить((звуки.файлы ?? []).some((з) => з.файл === ф), `content/sounds/${ф}: записан в sources.json (источник, лицензия)`);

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
проверить(сборка.includes('ios-app/store/asc_ids.py') && сборка.includes('com.apple.developer.applesignin'), 'ios-build.yml: возможности App ID (asc_ids.py) и проверка права Sign in with Apple в .ipa');

if (ошибки.length) {
  console.error(`ОШИБКИ (${ошибки.length} из ${проверок}):\n - ` + ошибки.join('\n - '));
  process.exit(1);
}
console.log(`OK: iOS-оболочка (iPhone и iPad) — ${проверок} проверок`);
