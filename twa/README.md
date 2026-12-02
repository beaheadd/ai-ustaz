# AI Ustaz → Android-приложение (TWA) и установка с сайта

> Решение владельца 19.11.2026: «Сразу нужно сделать ещё TWA приложение для загрузки из сайта и объяснение в APPLE,
> чтобы добавить на рабочий стол». Образец — AiAlem (`batr-world/android-aialem/README-GOOGLE-PLAY.md`), но это
> **отдельное приложение** со своим пакетом, ключом и карточкой в Play.

**Самый лёгкий путь — без Play, прямо с сайта.** Откройте на телефоне `https://aiustaz.pro` → «Ещё» →
«Установить приложение» (`#/install`):
- Android, Chrome — кнопка «Установить» (или ⋮ → «Установить приложение»): значок на экране, полный экран без
  адресной строки (WebAPK по манифесту `/pwa/manifest.<md5>.json`);
- iPhone, Safari — «Поделиться» (квадрат со стрелкой) → «На экран „Домой“» → «Добавить»;
- из Instagram, Telegram, WhatsApp, Facebook, TikTok страница подскажет открыть ссылку в Chrome/Safari.
Ссылку для рассылки: `https://aiustaz.pro/#/install`. Код — `app/src/install/`, `app/src/screens/InstallScreen.tsx`.

Ниже — Android-приложение для Google Play (TWA): Chrome открывает сайт `aiustaz.pro` во весь экран. Любая правка
сайта сразу видна в приложении — переиздавать в Play нужно, только если поменялись значки, название или цвета.
Пакет для Play Console (тексты, анкеты, графика) — `twa/play/`.

| Что | Значение |
|---|---|
| Пакет (packageId) | **`pro.aiustaz.app`** — навсегда, сменить после публикации нельзя (домен `aiustaz.pro` задом наперёд) |
| Сайт | `https://aiustaz.pro/` — приложение в корне (владелец 29.11.2026; старые `/aiustaz/…` → 301 на `/…`); старт — `/?source=twa` |
| Ярлык (долгое нажатие на значок) | «Таджвид» → `#/course` |
| Ключ подписи | `C:\aiustaz-build\twa\signing.keystore`, alias **`aiustaz`** — только у вас, **НЕ в git**, не в чат |
| Оплата Google Play | выключена (`playBilling: false`) — приложение бесплатное |
| Уведомления | **включены** (`enableNotifications: true`, владелец 20.11.2026: уведомления о времени намаза) — Chrome передаёт уведомления сайта aiustaz.pro приложению (раздел «Уведомления о времени намаза» ниже) |
| Значки | `https://aiustaz.pro/pwa/…png` (рисует `tools/icons/make-icons.mjs`, имена — с md5) |
| Микрофон | разрешение **сайта** aiustaz.pro в Chrome: при первой записи Chrome спросит сам. Отозвать — долгое нажатие на значок → «Настройки сайта» (`enableSiteSettingsShortcut`) |
| Поворот экрана | `orientation: default` — как у PWA (`any`; владелец 28.11.2026: «Экран не поворачивается… Добавь, чтобы поворачивалось») |
| Целевой API | Bubblewrap 1.28 собирает `targetSdkVersion 36` (Android 16), `minSdkVersion 23`. Требование Play на конец 2026: новые приложения и обновления — API 36 (с 31.08.2026). Если Play при загрузке пишет «целевой уровень API устарел» — собрать свежим Bubblewrap / PWABuilder |
| Отпечатки ключей (assetlinks) | **одно место** — поле `fingerprints` этого `twa-manifest.json` (раздел «Отпечатки» ниже) |
| Удаление аккаунта (Play) | в приложении: «Ещё» → «Аккаунт» → «Удалить аккаунт»; ссылка для Play: `https://aiustaz.pro/account-delete.html` |

---

## Как собрать AAB — три пути (владелец 29.11.2026: «сначала Google Play, и максимально быстро»)

| Путь | Компьютер нужен? | Ключ | Когда |
|---|---|---|---|
| **А. PWABuilder.com** | нет (можно с телефона, удобнее с компьютера) | создаёт PWABuilder, хранится у вас | **первый выпуск — быстрее всего** |
| **Б. GitHub Actions** (`.github/workflows/android-twa.yml`) | нет | создаёт workflow (`keygen`) или ключ из пути А; лежит в секретах GitHub | обновления; всё повторяемо и с проверкой AD_ID |
| В. Bubblewrap на Windows | да | `C:\aiustaz-build\twa\signing.keystore` | шаги 0–5 ниже, как раньше |

Ключ загрузки выбирается **один раз**: какой ключ подписал первый AAB в Play, тем и подписывать дальше (при включённом
«Подписании приложений Google Play» потерянный ключ загрузки сбрасывают через поддержку Play — приложение не пропадёт).
Если начали с пути А и хотите дальше собирать путём Б — положите ключ PWABuilder в секреты (Б, шаг 1, вариант 2).

### А. PWABuilder.com — по шагам
1. Убедитесь, что выкачена сборка с корнем (переезд 29.11.2026): `https://aiustaz.pro/` открывает приложение сразу
   (адрес не меняется на /aiustaz/), `https://aiustaz.pro/.well-known/assetlinks.json` отдаёт JSON.
2. Откройте **https://www.pwabuilder.com** → в поле адреса: `https://aiustaz.pro/` → **Start**. Отчёт: манифест
   и service worker найдены (предупреждения про скриншоты и «related applications» — не мешают).
3. **Package for stores** → **Android** → **Generate Package** → откроются **Options** (вкладки «All Settings»). Заполнить:
   | Поле | Значение |
   |---|---|
   | Package ID | `pro.aiustaz.app` (навсегда) |
   | App name / Short name (launcher) | `AI Ustaz` / `AI Ustaz` |
   | App version / Version code | `1.0.0` / `1` (каждая следующая загрузка — код больше) |
   | Host | `aiustaz.pro` |
   | Start URL | `/?source=twa` |
   | Theme color / Theme color dark | `#F7F2E8` / `#0C1715` |
   | Background color | `#F7F2E8` |
   | Nav color / Nav color dark | `#F7F2E8` / `#0C1715` (Nav divider — `#E2D9C8` / `#2E423D`) |
   | Splash fade out duration | `300` |
   | Icon URL | `https://aiustaz.pro/pwa/icon-512.8b67da689b0df8a059a6562f5be4518f.png` |
   | Maskable icon URL | `https://aiustaz.pro/pwa/icon-maskable-512.d2cc79135fce116d16cef6eb16bc3f01.png` |
   | Monochrome icon URL | `https://aiustaz.pro/pwa/icon-mono-512.525d816309347a384a949ddfde7490f7.png` |
   | Manifest URL | как в `webManifestUrl` этого `twa-manifest.json` |
   | Display mode | `Standalone` |
   | Orientation | `Default` |
   | Fallback behavior | `Custom Tabs` |
   | Notification delegation | **Включить** (уведомления о времени намаза) |
   | Location delegation | выключить |
   | Google Play billing | **выключить** (приложение бесплатное) |
   | Settings shortcut | включить (разрешения сайта: микрофон, уведомления) |
   | ChromeOS only / Meta Quest | выключить |
   | Signing key | **Create new** → Key full name `AI Ustaz`, Organization `BATR.KZ`, Organizational unit `AI Ustaz`, Country code `KZ`; пароли — свои или сгенерированные (их покажет `signing-key-info.txt`) |
   Адреса значков и манифеста — те же, что в этом файле; если PWABuilder подставил свои из манифеста — оставить его.
4. **Download Package** → zip. Внутри: `app-release-bundle.aab` (в Play), `app-release-signed.apk` (на свой телефон для
   проверки), `signing.keystore` + `signing-key-info.txt` (**ключ и пароли — храните в двух местах, НЕ в git, не в чат и
   не в почту**), `assetlinks.json` (в нём SHA-256 вашего ключа — пришлите агенту).
5. Play Console — `play/checklist.md` (загрузить AAB во внутреннее тестирование).
6. **AD_ID с телефона:** Play Console → AI Ustaz → **Тестирование и выпуск → Обзор App Bundle (App bundle explorer)** →
   версия → **Разрешения**: только `INTERNET`, `POST_NOTIFICATIONS` и служебные TWA; `com.google.android.gms.permission.AD_ID`
   быть не должно. Есть — не выпускать, сказать агенту (сборка путём Б убирает его сама).
7. Агенту прислать: SHA-256 из `assetlinks.json` zip-файла и (после загрузки) SHA-256 «ключа подписи приложения» —
   раздел «Отпечатки» ниже.

### Б. GitHub Actions — без компьютера
Workflow **«Android (TWA) — AAB для Google Play»** (`.github/workflows/android-twa.yml`, ручной запуск): ставит JDK 17,
Android SDK (build-tools 36.1.0, android-36) и Bubblewrap 1.28, собирает проект из `twa/twa-manifest.json`, убирает AD_ID
(`twa/ci/twa-ci.mjs`), подписывает, проверяет разрешения APK (`aapt2`) и отдаёт артефакт с AAB и APK.
1. **Секреты** (GitHub → mugalim → Settings → Secrets and variables → Actions → New repository secret), имена — ровно такие:
   | Секрет | Что положить |
   |---|---|
   | `ANDROID_KEYSTORE_PASSWORD` | пароль хранилища ключа: ≥ 8 знаков, **только латинские буквы и цифры** |
   | `ANDROID_KEYSTORE_BASE64` | ключ (keystore) в base64 — см. варианты ниже |
   | `ANDROID_KEY_PASSWORD` | пароль ключа; **не задавать**, если он такой же, как у хранилища (у ключа из `keygen` — такой же) |
   | `ANDROID_KEY_ALIAS` | alias ключа; не задавать для ключа из `keygen` (`aiustaz`); у ключа PWABuilder — `my-key-alias` (см. `signing-key-info.txt`) |
   - **Вариант 1 — ключа ещё нет (без компьютера):** задайте `ANDROID_KEYSTORE_PASSWORD` → Actions → workflow → Run
     workflow → `action = keygen` → в итоге запуска (Summary) — SHA-256 ключа; внизу — артефакт `aiustaz-upload-key` (живёт
     1 день): скачайте, откройте `ANDROID_KEYSTORE_BASE64.txt`, скопируйте весь текст в секрет `ANDROID_KEYSTORE_BASE64`,
     zip сохраните у себя в двух местах, артефакт удалите (корзина). Второй раз `keygen` не создаст ключ, пока секрет задан.
   - **Вариант 2 — ключ PWABuilder (путь А):** нужен компьютер один раз. Windows PowerShell:
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes("signing.keystore")) | Set-Clipboard` → вставить в
     `ANDROID_KEYSTORE_BASE64`; пароли и alias — из `signing-key-info.txt` (`ANDROID_KEYSTORE_PASSWORD`,
     `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS`). Пароли с кавычками и `$` не подойдут — тогда путь А и для обновлений.
2. **Сборка:** Run workflow → `action = build`, `version_code` — `1` для первой загрузки, дальше каждый раз +1
   (`version_name` по желанию, иначе `1.0.<код>`). Через ~10 минут: Summary — версия и SHA-256 ключа загрузки; артефакт
   `aiustaz-android-<код>` (30 дней) — `app-release-bundle.aab` в Play, `app-release-signed.apk` — на телефон.
3. Сборка падает с понятной причиной, если: нет секретов; сайт не выкачен (значки или манифест PWA не отвечают —
   обновить адреса здесь, `npm run test:install` в `app/` покажет имена); в APK появился AD_ID, реклама или биллинг.
4. Загрузка в Play — вручную (первая загрузка нового приложения — всегда вручную). Автозагрузку можно добавить позже
   (сервисный аккаунт Play, секрет JSON) — по решению владельца.

## Шаг 0. Один раз
- Должна быть выкачена сборка AI Ustaz со значками: откройте в телефоне
  `https://aiustaz.pro/pwa/icon-512.8b67da689b0df8a059a6562f5be4518f.png` — картинка открывается.
  (Для batr-world нужно исключение в `.gitignore`: `!web/public/aiustaz/pwa/*.png` — иначе выкатка из GitHub
  потеряет значки.)
- Node.js на компьютере. Java (JDK 17) и Android SDK Bubblewrap скачает сам.

## Шаг 1. Bubblewrap и папка сборки (Windows, cmd)
```bat
npm install -g @bubblewrap/cli@latest
mkdir C:\aiustaz-build\twa
copy "<папка mugalim>\twa\twa-manifest.json" C:\aiustaz-build\twa\
cd C:\aiustaz-build\twa
bubblewrap doctor
```
`bubblewrap doctor` при первом запуске спросит, скачать ли JDK 17 и Android SDK, — **Yes** (Enter).
Нужна версия Bubblewrap **1.27 или новее** (`bubblewrap --version`) — она собирает под Android 16 (API 36),
которого Play требует от новых приложений.

## Шаг 2. Ключ подписи (один раз в жизни приложения)
Найдите `keytool` из Java Bubblewrap:
```bat
dir /s /b "%USERPROFILE%\.bubblewrap\keytool.exe"
```
и вместо `keytool` пишите полный путь в кавычках:
```bat
"<путь к keytool.exe>" -genkeypair -v -keystore C:\aiustaz-build\twa\signing.keystore -alias aiustaz -keyalg RSA -keysize 2048 -validity 10000
```
- Пароль придумайте и **запишите вместе с alias `aiustaz`** в менеджер паролей. На вопросы «имя, организация,
  город» — например `AI Ustaz`, `BATR.KZ`, `Almaty`, `KZ`.
- `signing.keystore` сохраните ещё в двух местах (флешка + облако). Никому не отправляйте, не кладите в git, в чат и почту.
- В Play будет включено «Подписание приложений Google Play»: ваш ключ — только «ключ загрузки». Потеряете — ключ
  загрузки сбрасывается через поддержку Play, приложение не пропадёт.

## Шаг 3. Собрать
```bat
cd C:\aiustaz-build\twa
bubblewrap update --skipVersionUpgrade
bubblewrap build
```
`update` создаёт Android-проект из `twa-manifest.json` (скачает значки с aiustaz.pro), `build` спросит пароль
(дважды — хранилища и ключа; если отдельный не задавали — один и тот же). На выходе:
- `app-release-bundle.aab` — **это загружаете в Google Play**;
- `app-release-signed.apk` — поставить на свой телефон для проверки.

## Шаг 4. Проверить, что нет рекламного ID (AD_ID) — обязательно
По правилам проекта и лицензии модели (QML) в приложении не должно быть рекламного идентификатора.
Найдите `aapt2`:
```bat
dir /s /b "%USERPROFILE%\.bubblewrap\android_sdk\build-tools\aapt2.exe"
```
и проверьте разрешения готового APK:
```bat
"<путь к aapt2.exe>" dump permissions C:\aiustaz-build\twa\app-release-signed.apk
"<путь к aapt2.exe>" dump permissions C:\aiustaz-build\twa\app-release-signed.apk | findstr /i "AD_ID"
```
Вторая команда **ничего не должна вывести**. В списке — только `INTERNET`, `POST_NOTIFICATIONS` (уведомления о времени
намаза, Android 13+) и служебные разрешения TWA.
Если `com.google.android.gms.permission.AD_ID` появился (его может принести библиотека), откройте
`C:\aiustaz-build\twa\app\src\main\AndroidManifest.xml`, добавьте в тег `<manifest …>` атрибут
`xmlns:tools="http://schemas.android.com/tools"`, а внутрь — строку
```xml
<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />
```
затем снова `bubblewrap build` (без `update` — он перезаписывает проект) и проверку. После каждого
`bubblewrap update` эту правку повторить. В Play Console в «Рекламный идентификатор» отвечать «Нет».

## Уведомления о времени намаза (владелец 20.11.2026)
- **Как работает в приложении.** Уведомления присылает сам сайт aiustaz.pro (Web Push, свой сервер AI Ustaz в РК —
  `server/`). С `enableNotifications: true` Bubblewrap добавляет в APK службу делегирования уведомлений
  (`DelegationService` из androidbrowserhelper) и разрешение `POST_NOTIFICATIONS`. Chrome **делегирует** уведомления
  сайта приложению: они приходят от «AI Ustaz» (значок приложения в шторке, свои настройки в «Настройки → Приложения →
  AI Ustaz → Уведомления»), а не от Chrome. Firebase SDK, аналитики и рекламы в APK это не добавляет.
- **Разрешение.** На Android 13+ при нажатии переключателя на экране «Ещё → Уведомления о намазе» система сразу
  спросит разрешение для приложения AI Ustaz (владелец 30.11.2026: без нашего пояснения перед ним), и сразу придёт
  «Уведомления включены». Отказ — одна строка, где включить в настройках телефона.
- **После включения** (уже есть в этом манифесте): `bubblewrap update` → `bubblewrap build` → шаг 4 (в списке
  разрешений появится `android.permission.POST_NOTIFICATIONS` — это ожидаемо) → в Play Console обновить анкету
  «Безопасность данных» (`twa/play/data-safety.md`: идентификатор подписки и город для расписания). Если приложение уже
  загружено в Play — поднять `appVersionCode`.
- **Азан и такбир** (владелец 01.12.2026: «чтобы азан звучал, обычное уведомление и… между азаном и этим. Голос.
  Аллаху Акбар»; 02.12.2026: «полный азан, часть азана и простое уведомление» — на экране «Полный азан» = `:adhan`,
  «Часть азана» = `:takbir`, «Аллаху акбар» дважды; adhan.ogg здесь — полный азан, ≤ 5 МБ). С 02.12.2026 записи есть
  (владелец: «Проба 6 мединский оставляй по умолчанию на азан время намаза»): мединский азан, ejaz215, CC BY 3.0 —
  `adhan.ogg` полный, 185,8 с, Ogg Vorbis 1,7 МБ; `takbir.ogg` 17,7 с; «Полный азан» — по умолчанию. Web Push в Chrome свой звук не умеет, а приложение — умеет: Chrome отдаёт уведомление в
  `DelegationService` (`onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName)`).
  Сборка (`twa/ci/twa-ci.mjs звуки`, шаг workflow «Android-проект») вставляет в сгенерированный `DelegationService.java`
  методы из `twa/ci/delegation-sounds.java`: метка `:adhan` / `:takbir` в конце тега (её ставит `app/public/push-sw.js`
  по полю `sound` от сервера) → свой канал «Азан» / «Такбир» (IMPORTANCE_HIGH, звук из `res/raw`, USAGE_NOTIFICATION —
  беззвучный режим глушит), метка снимается — уведомление заменяет напоминание («одно живое уведомление»). Нет метки —
  как раньше. Основа — официальный пример `demos/twa-notification-delegation` android-browser-helper (Apache-2.0).
  **Записи** — `content/sounds/adhan.*` и `content/sounds/takbir.*` (ogg/mp3/wav/m4a, ≤ 5 МБ; общие с iPhone-приложением)
  и `content/sounds/sources.json` (`{"файлы": [{"файл", "sha256", "автор", "лицензия", "ссылка"}]}` — схема общая с
  iPhone, проверяет и `ios-app/scripts/check-ios.mjs`): живой муэдзин с открытой лицензией без NC/ND, без синтеза
  (CLAUDE.md, правило 3); у CC BY / CC BY-SA — ещё «атрибуция» и «лицензияСсылка» (иначе сборка останавливается). Пока записей нет — шаг ничего не
  меняет, а сайт под выбором «Полный азан» / «Часть азана» пишет «На этом устройстве звучит стандартный сигнал». С записями `манифест` добавляет к `startUrl` `snd=1` — по нему сайт
  узнаёт, что приложение со звуками (`app/src/notify/push.ts` своиЗвуки), — значит, нужна новая сборка AAB и выпуск
  в Play (поднять `appVersionCode`). Проверка на телефоне: выбрать «Полный азан» → «Проверить уведомление» → звучит азан;
  в «Настройки → Приложения → AI Ustaz → Уведомления» появились каналы «Полный азан · Full adhan» и «Часть азана ·
  Adhan (beginning)».
- **Проверка на телефоне.** Установить AAB/APK → открыть → «Ещё» → «Уведомления о намазе» → включить → «Проверить
  уведомление»: в шторке сразу «Уведомления включены · AI Ustaz» (следующий намаз) со значком приложения; нажатие открывает «Время намаза».
- Своего звука (азана) нет: системный звук уведомлений. Запись азана кари — только по договору, будущая опция.

## Отпечатки ключей → assetlinks.json (без них сверху видна адресная строка)
Нужны **два** SHA-256 (вида `AB:CD:…`, 32 пары; это не секрет):
1. **ключ подписи приложения** (ключ Google) — после первой загрузки AAB: Play Console → AI Ustaz → **Тестирование и
   выпуск → Целостность приложения → Подписание приложений** → «Сертификат ключа подписи приложения» → SHA-256;
2. **ключ загрузки** (ваш) — там же «Сертификат ключа загрузки»; он же — в `assetlinks.json` из zip PWABuilder, в Summary
   запуска GitHub Actions или `keytool -list -v -keystore … -alias aiustaz` (путь В).

**Пришлите оба агенту.** Куда они идут — ровно одно место: поле `fingerprints` этого файла:
```json
"fingerprints": [
  { "name": "play-app-signing", "value": "AB:CD:…:EF" },
  { "name": "upload-key", "value": "12:34:…:56" }
]
```
Дальше само: `npm run export:web` (app/scripts/after-export.mjs, п. 9) пишет `dist/twa/assetlinks.json`, выкладка
(`tools/release-batr.sh` → batr-world `web/public/aiustaz/twa/assetlinks.json`) и nginx aiustaz.pro отдаёт его по адресу
`https://aiustaz.pro/.well-known/assetlinks.json` (batr-world `deploy/aiustaz-app.nginx.conf`,
`location = /.well-known/assetlinks.json`). Неверный отпечаток — сборка падает (`check-dist`, п. 19); пустой список —
предупреждение. Пересобирать AAB после добавления отпечатков **не нужно**.

Проверка: `https://aiustaz.pro/.well-known/assetlinks.json` открывается, в нём `pro.aiustaz.app` и оба отпечатка;
переустановите приложение — адресной строки сверху нет. Проверка Google:
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://aiustaz.pro&relation=delegate_permission/common.handle_all_urls`.

## Шаг 6. Google Play Console
Пошагово — `twa/play/checklist.md` (создать приложение, внутреннее/закрытое тестирование, анкеты «Безопасность
данных», возрастной рейтинг, целевая аудитория, реклама — «Нет»).

## APK для установки «из сайта» (позже, по желанию)
Можно раздавать `app-release-signed.apk` напрямую (тем, у кого нет Play). Порядок, когда решите:
1. Подписанный APK (тот же ключ, что в Play) кладётся **вне git** (в batr-world `.gitignore` отбрасывает `*.apk`) на
   сервер, например в `/opt/aiustaz-files/aiustaz-1.0.0.apk`.
2. В nginx aiustaz.pro — отдельный путь:
   ```nginx
   location /download/ { alias /opt/aiustaz-files/; types { application/vnd.android.package-archive apk; } add_header Cache-Control "no-cache" always; }
   ```
3. На экране установки появится строка «Скачать APK» с размером и SHA-256 файла (добавить в `InstallScreen.tsx`).
Минусы: Android попросит разрешить «установку из неизвестных источников», обновления не приходят сами — поэтому
основной путь — сайт (PWA) и Google Play.

## Как выпускать обновления
Сайт обновляется сам. Переиздавать — только если поменялись значки, название, ярлыки, цвета или Bubblewrap/Android:
в `C:\aiustaz-build\twa` поднимите `appVersionCode` (+1) и `appVersionName`, `bubblewrap update`, проверка AD_ID (шаг 4),
`bubblewrap build`, новый AAB — в Play.
Перерисовали значки (`node tools/icons/make-icons.mjs`) — у них новые имена: обновите `iconUrl`, `maskableIconUrl`,
`monochromeIconUrl`, `chosenIconUrl`, `webManifestUrl` здесь (`npm run test:install` в `app/` покажет расхождение) и
сначала выкатите сайт.

## Частые проблемы
- **Сверху адресная строка** — `assetlinks.json` нет или в нём не те отпечатки (нужны оба: Google и ваш; раздел «Отпечатки»).
- **`bubblewrap update` не скачал значки** — сайт ещё без значков (404 на `…/pwa/icon-512.<md5>.png`).
- **Play: «целевой уровень API устарел»** — `npm install -g @bubblewrap/cli@latest`, затем `update` и `build`.
- **Микрофон не работает** — разрешение сайта: долгое нажатие на значок → «Настройки сайта» → Микрофон → Разрешить.

`signing.keystore` и пароль — **храните вечно**.
