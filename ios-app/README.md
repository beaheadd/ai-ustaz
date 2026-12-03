# AI Ustaz для iPhone и iPad (App Store) — «оболочка + нативное»

Решение владельца 30.11.2026: приложение для iPhone — это наш сайт **https://aiustaz.pro/** внутри приложения плюс
настоящие функции iPhone (чтобы Apple не отклонила по правилу 4.2 «просто сайт» и чтобы всё работало, как в
Android-приложении). Приложение не переписываем: оболочка — [Capacitor](https://capacitorjs.com) (MIT), каталог `ios-app/`.
Mac не нужен: сборка, подпись и загрузка в TestFlight — в GitHub Actions на macOS (`.github/workflows/ios-build.yml`).

Bundle ID **`pro.aiustaz.app`** (как у Android), имя **AI Ustaz**, iPhone и iPad (iPad — с версии 1.0.1), iOS 15+,
бесплатно, без рекламы, трекинга, ATT, рекламного идентификатора и покупок (CLAUDE.md).

### iPad (с версии 1.0.1)

Владелец 30.11.2026: «для айпад не адаптируется приложение, сделай чтобы приложение было и для айпада». Версия 1.0.0
(сборка 2) была только для iPhone — на iPad открывалась в режиме совместимости (увеличенный iPhone).
- `TARGETED_DEVICE_FAMILY = "1,2"` (Debug и Release); `MARKETING_VERSION` в проекте — 1.0.1 (сборка всё равно берёт
  версию из входа `version` workflow).
- `UISupportedInterfaceOrientations~ipad` — все четыре ориентации; `UIRequiresFullScreen` **нет** — работают Split View и
  Slide Over (Apple требует для них все ориентации и LaunchScreen.storyboard). У iPhone — как было (без «вверх ногами»).
- Значок — один `AppIcon-1024` «universal»: Xcode 26 сам делает размеры iPhone и iPad. Заставка 2732×2732 (aspect fill) —
  на iPad 13" значок ≈ 280 pt по центру.
- Отступы: на iPad без выреза `env(safe-area-inset-top)` = строка состояния (класс `aiustaz-ios`,
  `app/public/index.html`), низ — `env(safe-area-inset-bottom)` у нижнего меню. `preferredContentMode = mobile`: сайт
  получает мобильную страницу и `width=device-width`, а не «настольный» режим Safari на iPad.
- Строки разрешений — «устройство» вместо «iPhone» (8 языков).
- `SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD = NO` — на Mac не выпускаем.
- Скриншоты App Store для iPad 13" (2064×2752) — `store/screenshots-ipad/<локаль>/*.jpg`; шаг `screenshots` в
  `store/asc_store.py` заливает их в набор `APP_IPAD_PRO_3GEN_129`.
- Проверки: `scripts/check-ios.mjs` (семейство "1,2", ориентации iPad, без UIRequiresFullScreen, LaunchScreen, значок
  universal, заставка ≥ 2732) и проверка готового `.ipa` в ios-build.yml (`UIDeviceFamily = [1, 2]`, ориентации iPad).
- Выпуск 1.0.1 — после решения Apple по 1.0.0 (пока версия на проверке, новую не создать): ios-build `version=1.0.1` →
  ios-store `steps=texts,screenshots,build`, `version=1.0.1` → владелец «Добавить для проверки».

## Как устроено

```
iPhone ─ AI Ustaz.app (Capacitor 8.6.2, WKWebView)
          │  открывает https://aiustaz.pro/?source=ios   (capacitor.config.json → server.url)
          │  userAgent + «AIUstazIOS/1»                    (метка: сайт знает, что он в приложении)
          │  мост window.Capacitor                         (вставляет оболочка; в веб-бандл @capacitor/core не входит)
          ├─ LocalNotifications — уведомления о намазе по расписанию на самом телефоне
          ├─ Haptics            — отклик Taptic Engine на счётчике зикров
          ├─ Share              — системный лист «Поделиться»
          └─ AiUstaz (свой)     — виджет «Время намаза», звуки уведомлений, вход через Apple (appleSignIn, с 1.0.3)
```

- **Сайт тот же**, что в браузере и в Android-приложении: обновления приходят сами, без выпуска в App Store (тихо —
  при возвращении в приложение после паузы ≥ 10 мин; полосы «Вышло обновление» в приложении нет).
- **Офлайн и service worker.** WKWebView разрешает service worker только «своим» доменам — `WKAppBoundDomains` в
  `Info.plist`: `aiustaz.pro`, `www.aiustaz.pro`, `localhost` (страница оболочки «Нет связи»), и
  `limitsNavigationsToAppBoundDomains = true`. После первого запуска уроки, Коран и скачанное работают без сети, как на
  Android. Если при самом первом запуске сети нет — `www/offline.html` («Нет связи / Повторить», 8 языков).
- **Чужие адреса** (YouTube, HadeethEnc, почта…) открываются в Safari: внутри приложения — только aiustaz.pro
  (`server.allowNavigation`), остальное Capacitor отдаёт системе.
- **Разрешения.** Микрофон (проверка чтения, вопрос голосом) — системное окно iOS один раз (Capacitor сам разрешает
  WKWebView запись: `requestMediaCapturePermissionFor → grant`). Датчики движения для компаса киблы — тоже без лишнего
  окна (`requestDeviceOrientationAndMotionPermission → grant`). Геолокация — `navigator.geolocation` WebKit:
  окно iOS «При использовании» (строка `NSLocationWhenInUseUsageDescription`). Строки разрешений переведены на 8 языков
  (`ios/App/App/xx.lproj/InfoPlist.strings`; kk, uz, ar, tr, id, ur — черновик для редактора-носителя).
- **Заставка** — значок на фоне дизайна A: светлая `#F5EFE2`, тёмная `#0F4C45`; фон до первой отрисовки страницы —
  `ViewController.swift` (как фон до загрузки в `app/public/index.html`), без белой вспышки.
- **Вырез и строка состояния**: сайт ставит `<html class="aiustaz-ios">`, отступ `env(safe-area-inset-*)` —
  `app/public/index.html`; нижнее меню — со своим `safe-area-inset-bottom`.
- **Фоновое аудио** (`UIBackgroundModes: audio`): чтение Корана кари продолжается при выключенном экране (владелец 19.11.2026).

### Что делает сайт внутри приложения (код в `app/`)

| Где | Что |
|---|---|
| `src/native/iosShell.ts` | мост: `мостIOS()` (только `isNativePlatform()` и платформа `ios`), `естьМодуль`, `вызвать`, `слушать`, `отклик`, `поделиться`, класс `aiustaz-ios` |
| `src/install/platform.ts` | `Среда.оболочка = 'ios'` (метка userAgent, `?source=ios` или мост) → «установлено»: нет баннера и строки «Установить приложение» |
| `src/notify/local.ts`, `localPlan.ts` | уведомления о намазе — локальные (ниже); план грузится отдельным чанком только в приложении |
| `src/notify/push.ts`, `support.ts`, `useNotify.ts` | внутри приложения все функции уходят в `local.ts`; Web Push и `/api/push/` не трогаются |
| `src/screens/NotificationsScreen.tsx` | нажатие → окно iOS → сразу «Уведомления включены»; отказ — одна строка «Настройки» → «Уведомления» → AI Ustaz (владелец 30.11.2026) |
| `src/screens/MoreScreen.tsx` | без «Установить приложение»; «Поделиться AI Ustaz» → лист iOS |
| `src/screens/AccountScreen.tsx`, `src/account/apple.ts` | вход почтой + код — как на сайте; **«Войти через Apple» — нативный** (с 1.0.3: `AiUstaz.appleSignIn`, ниже «Вход через Apple»; в старых сборках кнопки нет); **«Войти через Google» нет** (окно accounts.google.com в WKWebView не открывается: allowNavigation — только aiustaz.pro, Google — `disallowed_useragent`) |
| `src/screens/DhikrCounterScreen.tsx` | нажатие — `Haptics.impact(LIGHT)`, конец круга — `notification(SUCCESS)` |
| `src/update/*` | полосы «Вышло обновление» нет — тихое обновление при возвращении |
| `src/screens/LicensesScreen.tsx` | раздел «Приложение для iPhone» (`src/legal/ios-licenses.json`) |

### Уведомления о намазе — локальные, без сервера и APNs

Web Push внутри WKWebView не работает, поэтому в приложении расписание ставит сам телефон (`@capacitor/local-notifications`).
Время считает телефон (как и сейчас, `notify/schedule.ts`), тексты — как у сервера: «Иша · 19:03», текст — город
(владелец 28.11.2026, «как Sajda»), пятничный зухр — «Джума», кнопки «Время намаза» и «Кибла», без текста Корана.
**На сервер ничего не уходит** — ни подписки, ни токена, ни расписания; серверных правок (APNs) не нужно, App ID без
Push Notifications.

Ограничение iOS — не больше **64** запланированных уведомлений у приложения. Поэтому ставим ближайшие 63 (5 намазов —
≈ 12 суток; с напоминанием заранее — ≈ 6) и одно тихое «Откройте AI Ustaz, чтобы обновить время намаза» в последние
сутки. Каждый запуск приложения и возвращение в него (не чаще раза в 6 ч) сдвигают окно вперёд.

### Виджет «Время намаза» (с версии 1.0.2)

Владелец 30.11.2026: «время намаза, чтобы постоянно на экране блокировки выходил, как Sajda». Расширение WidgetKit
`PrayerWidget` (`ios/App/PrayerWidget/`, Bundle ID **`pro.aiustaz.app.widget`**, iOS 16+; приложение — по-прежнему iOS 15+):
- экран блокировки: строка «Аср 14:29», прямоугольник (намаз, время, обратный отсчёт, город), круг (название и время);
  рабочий стол: малый (следующий намаз и отсчёт), средний (5 намазов и восход, текущий выделен). Нажатие — приложение
  на главной (`aiustaz://home`, `SceneDelegate.swift`).
- Данные: сайт в приложении (`app/src/notify/widget.ts`, `widgetSync.ts`) при каждом открытии, смене города, языка,
  мазхаба, официальной таблицы и при возвращении (раз в 6 ч) считает время на **30 дней** — тем же кодом, что карточка
  намаза (ДУМК/УМУз для KZ/UZ) — и через свой модуль **AiUstaz** (`App/AiUstazPlugin.swift`, регистрация —
  `ViewController.capacitorDidLoad`) пишет JSON в группу **`group.pro.aiustaz.app`** (`prayer-widget.v1.json`).
  Виджет только читает файл: без сети, без координат, названия и подписи — на языке приложения. Уведомления для этого
  включать не нужно.
- Права: `App/App.entitlements` и `PrayerWidget/PrayerWidget.entitlements` — только App Groups.
- Сборка: перед архивом `store/asc_ids.py` создаёт App ID виджета и включает App Groups у обоих App ID (шаг не
  останавливает сборку). В режиме `cloud` архив подписывается ad-hoc (права попадают в архив), не вышло — без подписи,
  как раньше. Проверка `.ipa`: `PlugIns/PrayerWidget.appex`, Bundle ID и версия; группа в подписи — иначе предупреждение.

**Один раз владельцу** (если сборка предупредила «в подписи нет группы»): developer.apple.com → Identifiers → «+» →
**App Groups** → `group.pro.aiustaz.app`; затем App ID `pro.aiustaz.app` и `pro.aiustaz.app.widget` → App Groups →
Configure → отметить группу → Save; запустить сборку снова (или `signing = automatic`).

### Вход через Apple в приложении (с версии 1.0.3)

Владелец 03.12.2026: «Сейчас приложение айфона вход работает через Apple? Можно заходить именно в приложение айфона?».
Окно Sign in with Apple JS (appleid.apple.com) в WKWebView не открывается, поэтому в приложении — системный лист Apple:
- `App/AiUstazPlugin.swift`, метод **`appleSignIn({ nonce })`** модуля AiUstaz: `ASAuthorizationAppleIDProvider`, scope
  только `email` (без имени), в запрос — **sha256 hex** от nonce сервера (`CryptoKit`); ответ — `identityToken` (JWT,
  `aud = pro.aiustaz.app`) и `authorizationCode`. Человек закрыл лист — код `canceled` (экран молчит); прочее — `failed`.
  Только системные `AuthenticationServices` и `CryptoKit`, без пакетов.
- Сайт (`app/src/account/apple.ts`, `AccountScreen.tsx`): кнопка есть, только если в сборке есть `appleSignIn`
  (`естьМетод('AiUstaz', 'appleSignIn')` — 1.0.1 и 1.0.2 её не покажут) **и** сервер отдаёт `apple_native: true`.
  Нажали → `POST /api/account/apple/nonce` → лист Apple → `POST /api/account/apple { id_token, nonce, age16, native: true }`.
- Сервер (`server/account.py`): `native: true` — `aud` только bundle ID и `nonce` в токене только sha256 выданного; сайт —
  `aud` только Services ID и nonce как есть. Секрет `.p8` не нужен (подпись — по открытым ключам Apple).
- Права: `App/App.entitlements` — `com.apple.developer.applesignin = [Default]`. Возможность «Sign in with Apple» у App ID
  `pro.aiustaz.app` включает `store/asc_ids.py` (шаг сборки до архива; уже включена — пропуск; в сводке запуска — строка).
  Проверка `.ipa`: право в подписи приложения — иначе предупреждение.

**Как включить** (один раз):
1. Сервер: в `/etc/mugalim.env` в `MUGALIM_APPLE_CLIENT_IDS` должен быть `pro.aiustaz.app` (вместе с Services ID сайта,
   если он есть: `pro.aiustaz.web,pro.aiustaz.app`; можно и только `pro.aiustaz.app` — тогда кнопка будет только в
   приложении). Перезапустить mugalim.service; проверка: `https://aiustaz.pro/api/account/config` → `"apple_native": true`.
   Веб-часть этой ветки должна быть выкачена (иначе сервер не знает `native`, а сайт — `appleSignIn`).
2. Сборка: Actions → «iPhone (App Store) — сборка и TestFlight», `version = 1.0.3` (номер сборки — номер запуска).
   В сводке: «Sign in with Apple — OK» (шаг App ID) и «Sign in with Apple в подписи приложения: да». Если шаг App ID
   написал ошибку — developer.apple.com → Identifiers → `pro.aiustaz.app` → отметить **Sign in with Apple** (Enable as a
   primary App ID) → Save, и запустить сборку снова.
3. TestFlight на iPhone: «Ещё» → «Вход и прогресс» → «Мне 16 лет или больше» → «Войти через Apple» → лист Apple (Face ID)
   → вошли, почта на экране (или адрес-пересылка, если «Скрыть e-mail»). Закрыть лист крестиком — без ошибки. Тот же
   Apple ID на сайте (когда там будет Services ID) и почта кодом — тот же аккаунт.

### Звук уведомлений: «Полный азан», «Часть азана», «Обычное уведомление», «Без звука» (с версии 1.0.2)

Владелец 30.11.2026 и 02.12.2026 («полный азан, часть азана и простое уведомление»). Значения поля «звук» прежние
('азан' = «Полный азан», 'такбир' = «Часть азана», 'обычный', 'тихо'). Запись — только живой муэдзин (своя по договору
или открытая лицензия без NC/ND); синтез нельзя. Файлы и имена — общие с Android (`twa/ci/twa-ci.mjs звуки`):
`content/sounds/adhan.caf|wav` (≤ 30 с — предел iOS: на iPhone «Полный азан» — первые ≈ 30 с), `takbir.caf|wav`
(«Часть азана» — начало той же записи, целые фразы «Аллаху акбар», ≤ 30 с), каждый — в `content/sounds/sources.json`
(sha256, автор, лицензия, ссылка; как нарезать — там же). Фаза сборки «Copy notification sounds» кладёт их в пакет как
`namaz-azan.*` / `namaz-takbir.*`; модуль AiUstaz `sounds()` сообщает сайту, что есть. Выбор — тот же, что на сайте и
в Android (`app/src/notify/SoundPicker.tsx`): все четыре варианта видны всегда; **пока записей в сборке нет**, под
выбором «На этом устройстве звучит стандартный сигнал» и звучит обычный звук iOS. Азан звучит только в само время
намаза (напоминание «через N мин» — обычным звуком; «Без звука» — без звука). Перед выпуском запись слушает устаз (правило 11).

**Запись есть с 02.12.2026** (владелец: «Проба 6 мединский оставляй по умолчанию на азан время намаза»): мединский азан,
ejaz215 (Freesound #33937, Wikimedia Commons), CC BY 3.0 — `adhan.caf` = начало азана 29,5 с (PCM 16 бит моно 44,1 кГц),
`takbir.caf` = «Аллаху акбар» дважды, 17,7 с (четыре такбира этой записи — 31 с голоса, в 30 с не входят). «Полный азан»
— выбор по умолчанию; под ним в приложении: «На iPhone звук уведомления — не дольше 30 секунд: звучит начало азана», и
плашка «Запись азана — черновик, слушает устаз». **Звуки — в пакете приложения: нужна новая сборка (workflow
ios-build) и выпуск в App Store**; до этого iPhone-приложение играет обычный звук iOS (веб-часть уже знает о записях).

## Порядок выпуска

1. **Сначала веб-часть** (эта ветка mugalim → сборка → batr-world, как обычно). Без неё приложение покажет старый сайт:
   «Установите приложение» и Web Push, которые в приложении не работают (риск отказа App Review).
2. Шаги владельца в Apple (ниже) — один раз.
3. Сборка в GitHub Actions → TestFlight → проверка на iPhone (список ниже) → отправка на проверку App Review.

## Что сделать владельцу (один раз)

1. **Team ID.** developer.apple.com/account → **Membership details** → Team ID (10 знаков).
2. **App ID.** developer.apple.com → Certificates, Identifiers & Profiles → **Identifiers** → «+» → App IDs → App →
   Description `AI Ustaz`, Bundle ID **Explicit** `pro.aiustaz.app`. Capabilities — руками ничего не нужно: App Groups и
   Sign in with Apple (с 1.0.3) включает сборка (`store/asc_ids.py`); Push Notifications **не** включать (уведомления
   локальные).
3. **Приложение в App Store Connect.** appstoreconnect.apple.com → Apps → «+» → New App: iOS, имя `AI Ustaz`, основной
   язык — Russian, Bundle ID `pro.aiustaz.app`, SKU `aiustaz-ios`, доступ — Full Access.
4. **Ключ App Store Connect API.** App Store Connect → **Users and Access → Integrations → App Store Connect API** →
   Team Keys → «+» (Generate API Key): имя `GitHub Actions AI Ustaz`, доступ **Admin**. Почему Admin: подпись в облаке
   (облачный сертификат Apple Distribution) с ролью App Manager падает с «Cloud signing permission error». Скачать
   `AuthKey_XXXXXXXXXX.p8` (скачивается **один раз**), записать **Key ID** и **Issuer ID** (над таблицей ключей).
5. **Секреты GitHub.** github.com/beaheadd/ai-ustaz → **Settings → Secrets and variables → Actions → New repository
   secret**, имена ровно такие:

   | Имя | Значение |
   |---|---|
   | `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID (вид `69a6de7…-…`) |
   | `APP_STORE_CONNECT_KEY_ID` | Key ID (10 знаков) |
   | `APP_STORE_CONNECT_KEY_P8` | содержимое файла `.p8` целиком, со строками `-----BEGIN PRIVATE KEY-----` и `-----END PRIVATE KEY-----` |
   | `APPLE_TEAM_ID` | Team ID (10 знаков) |

   Ключ в git и в журнал не попадает: сборка пишет его во временный файл (права 600) и удаляет в конце.

## Сборка и TestFlight

GitHub → **Actions → «iPhone (App Store) — сборка и TestFlight» → Run workflow** (ветка `main`):

- `version` — версия в App Store: `1.0.0`, потом `1.0.1`…; номер сборки — номер запуска, растёт сам;
- `upload` — загрузить в TestFlight (иначе только `.ipa` в артефакт, 14 дней);
- `signing` — `cloud` (по умолчанию: архив без подписи, подпись облачным сертификатом при экспорте — не нужен ни Mac, ни
  iPhone в Devices) или `automatic` (подпись уже при архиве; нужен хотя бы один зарегистрированный iPhone);
- `runner` — `macos-15` или `macos-26`; берётся самый новый Xcode 26.x (App Store с 28.04.2026 принимает только сборки на
  iOS 26 SDK — старее сборка остановится с понятной ошибкой).

Шаги: проверка оболочки (`scripts/check-ios.mjs`, Linux) → `npm ci` → `npx cap sync ios` → Swift-пакеты → `xcodebuild
archive` → `-exportArchive` (method `app-store-connect`) → проверка `.ipa` (Bundle ID, версия, iPhone и iPad
`UIDeviceFamily = [1, 2]`, ориентации iPad, нет ATT и SDK рекламы) → `xcrun altool --upload-app`. Через 5–30 минут сборка появится в **App Store Connect → Apps → AI Ustaz →
TestFlight** (сначала «Processing»). Вопроса о шифровании не будет: `ITSAppUsesNonExemptEncryption = NO`.
Внутреннее тестирование: TestFlight → Internal Testing → «+» → добавить себя → приложение **TestFlight** на iPhone.

### Если сборка упала

| Сообщение | Что сделать |
|---|---|
| «Не заданы секреты: …» | шаг 5 |
| `Cloud signing permission error` | ключ API с ролью Admin (шаг 4) |
| `No profiles for 'pro.aiustaz.app'` / `No App ID` | шаг 2 (App ID) и шаг 3 |
| `Your team has no devices…` | `signing = cloud` (или зарегистрировать iPhone для `automatic`) |
| экспорт `cloud` не подписал архив | запустить с `signing = automatic` (нужен iPhone в Devices) |
| «Нужен Xcode 26+» | `runner = macos-26` |
| `The bundle version must be higher…` | просто запустить ещё раз (номер сборки = номер запуска) |
| altool: `Unable to authenticate` | Key ID / Issuer ID / `.p8` перепутаны или ключ отозван |

Полные журналы архива и экспорта — артефакт `ios-logs-<номер>` (без секретов).

## Проверить на iPhone (TestFlight) — здесь это не проверить

- [ ] Первый запуск с сетью — сайт открылся, заставка без белой вспышки (светлая и тёмная тема iPhone).
- [ ] Второй запуск в авиарежиме — главная, урок, Коран открываются (service worker); первый запуск без сети — «Нет связи».
- [ ] «Ещё»: нет «Установить приложение», есть «Поделиться AI Ustaz» → лист iOS.
- [ ] Уведомления: включить → окно iOS → «Проверить уведомление» через 5 с (и в открытом приложении — баннером);
      дождаться времени намаза; нажатие → «Время намаза»; долгое нажатие → кнопки «Время намаза» / «Кибла»;
      «Настройки» → «Уведомления» → AI Ustaz — приложение в списке; выключить → больше не приходят.
- [ ] Проверка чтения голосом: окно микрофона iOS один раз, запись идёт, ответ приходит.
- [ ] Город по геолокации (возможно второе окно WebKit «aiustaz.pro хочет использовать геопозицию» — это норма WKWebView);
      кибла: «Включить компас» — стрелка двигается.
- [ ] Счётчик зикров — лёгкий отклик на каждое нажатие, «успех» на конце круга.
- [ ] Ссылки YouTube, HadeethEnc, почта поддержки — открываются в Safari / Почте, приложение остаётся.
- [ ] Чтение кари — играет при заблокированном экране.
- [ ] Мусхаф «Страницами» — поворот в альбомную; вырез не закрывает текст.
- [ ] «Аккаунт»: вход почтой и кодом; «Войти через Google» нет; «Удалить аккаунт» работает.
- [ ] **Вход через Apple** (1.0.3, на сервере `apple_native: true`): «Войти через Apple» → лист Apple → вошли; закрыть
      лист — без ошибки; «Скрыть e-mail» — строка «Почта скрыта через Apple»; выйти и войти снова — тот же аккаунт.
- [ ] Строка состояния: при теме приложения, отличной от темы iPhone, часы видны (фон полосы — по теме iPhone).
- [ ] **iPad** (1.0.1): приложение во весь экран (не «увеличенный iPhone»); портрет и альбом, «вверх ногами»; Split View
      и Slide Over (полоса многозадачности «…» сверху) — вёрстка подстраивается, без горизонтальной прокрутки; верх не
      под строкой состояния; «Страницами» в альбоме; микрофон, геолокация, компас (если есть), уведомления.

## Для App Review (Notes, по-английски — дополнить заметки из анкеты витрины)

```
AI Ustaz is a native iOS app: the content is our own web app (aiustaz.pro), and the iPhone app adds native features:
prayer time notifications scheduled on the device (UNUserNotificationCenter, with "Prayer times" and "Qibla" actions),
haptic feedback on the dhikr counter, the native share sheet, offline mode, microphone for the Quran reading check,
location and motion sensors for prayer times and the qibla compass. No ads, no tracking, no in-app purchases.
```

## Разработка

- Проверка без Mac (Linux): `cd ios-app && npm ci && npm run check` — настройки, Info.plist, переводы, проект Xcode,
  манифест приватности, значок, зависимости, правила CLAUDE.md, секреты в workflow.
- С Mac: `npm ci && npx cap sync ios && npx cap open ios` (Xcode, схема App).
- Значок и заставка: `python3 -I scripts/make_assets.py <icon-1024.png>` (Pillow; значок — RGB без альфы).
- Обновить Capacitor или модуль: точные версии в `package.json` (≥ 2 недель после выхода), `npm install`,
  `npx cap sync ios`, `licenses/README.md`, `licenses/ios/`, `app/src/legal/ios-licenses.json`, `npm run check`.
- Новый нативный модуль — только MIT/Apache, без рекламы и аналитики; сайт обязан проверять `естьМодуль()` (старые
  версии приложения из App Store его не знают).
- Тесты веб-части: `app/scripts/test-notify-ios.mjs` (план 64, тексты = сервер, мост), `app/scripts/e2e-ios.mjs`
  (сайт с подменённым мостом в Chromium).
