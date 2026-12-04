# Лицензии AI Ustaz — сводка

Правило проекта (CLAUDE.md): каждая зависимость — на экране «Лицензии» в приложении и здесь, в `licenses/`.
Эта страница — краткая сводка. Полные тексты:

- `app-web-bundle.txt` — каждый пакет, попавший в веб-бандл, с версией и полным текстом лицензии.
  Создаёт `app/scripts/gen-licenses.mjs` (`npm run licenses` в `app/`), руками не править.
- `fonts/` — тексты лицензий своих файлов шрифтов не из npm (`Inter-OFL.txt`, `KFGQPC-Hafs-EULA.txt`; источник — в первой строке «# …»).
- `data/` — атрибуция своих данных не из npm: `GeoNames-CC-BY-4.0.txt` (координаты мест для времени намаза; шапка «# …» — источник), `Tanzil-Metadata-CC-BY-3.0.txt` (страницы мусхафа, 20.11.2026), `HadeethEnc-terms.txt` (хадисы аль-Бухари с переводом — условия HadeethEnc.com дословно, 21.11.2026), `AlQuranCloud-terms.txt` (аудио чтения Корана потоком с cdn.islamic.network — разделы условий AlQuran Cloud о записях дословно, 27.11.2026), `QuranEnc-terms.txt` (перевод смыслов Корана на en, tr, id, ur, uz — условия QuranEnc.com дословно, 28.11.2026), `HisnAlMuslim-terms.txt` (арабский текст зикров и дуа с огласовками — «Хисн аль-муслим», API hisnmuslim.com; условия сайта ещё не прочитаны — сайт закрыт из облачной сессии, 29.11.2026), `Tirmidhi-3507-terms.txt` (99 имён Аллаха — арабский текст «Джами‘ ат-Тирмизи» № 3507, издание sunnah.com в наборе fawazahmed0/hadith-api, The Unlicense; условия sunnah.com ещё не прочитаны, 29.11.2026).
- `server/` — тексты лицензий пакетов сервера уведомлений (раздел «Сервер AI Ustaz» ниже).
- `upstream/` — тексты MIT для пакетов, у которых в npm нет файла LICENSE (источник с тегом — в шапке файла):
  - `react-native-LICENSE.txt` — facebook/react-native@v0.88.1, для `@react-native/js-polyfills`, `@react-native/normalize-colors`;
  - `metro-LICENSE.txt` — facebook/metro@v0.87.1, для `metro-runtime`.
  Если в бандл попадёт пакет без текста лицензии, генератор завершится с ошибкой.

Состояние на 18.11.2026 (прототип v0, веб-сборка для batr.kz/aiustaz).

## Пакеты в веб-бандле (27)

| Лицензия | Пакеты |
|---|---|
| MIT (23) | react, react-dom, scheduler, react-native-web, @react-native/js-polyfills, @react-native/normalize-colors, metro-runtime, expo, expo-asset, expo-font, expo-modules-core, @expo/cli (шаблон страницы и рантайм), @react-native-async-storage/async-storage, @babel/runtime, fbjs, invariant, inline-style-prefixer, css-in-js-utils, postcss-value-parser, styleq, merge-options, is-plain-obj, adhan 4.4.6 (batoulapps/adhan-js — расчёт времени намаза на устройстве, без изменений; 19.11.2026) |
| BSD-3-Clause (1) | hyphenate-style-name |
| MIT (пакет) + SIL OFL 1.1 (шрифт) (1) | @expo-google-fonts/amiri-quran — шрифт Amiri Quran идёт в сборку файлом `.ttf` |
| KFGQPC EULA (1) | KFGQPC HAFS Uthmanic Script 3.0 — шрифт «Мединский мусхаф» (Комплекс короля Фахда, 28.11.2026): бесплатно использовать, копировать, распространять; не продавать и не изменять. Веб — WOFF Комплекса без изменений (`app/public/fonts/`, статика, не JS), нативно — TTF из архива. Текст — `licenses/fonts/KFGQPC-Hafs-EULA.txt`, sha256 — `content/sources.json` («kfgqpc-hafs») |
| SIL OFL 1.1 (1) | Inter 4.001 — шрифт интерфейса, своё подмножество (`app/src/assets/fonts/inter-400/600.woff2`, нативно `.ttf`) из `@expo-google-fonts/inter@0.4.2`; без Reserved Font Name, поэтому подмножество без переименования. Текст — `licenses/fonts/Inter-OFL.txt`, скрипт — `tools/fonts/subset_ui_font.py` (дизайн-система 19.11.2026) |

Только в нативной сборке (в веб-бандл не попадает): `react-native-svg` 15.16.0 (MIT) — SVG значков, эмблемы и орнамента на iOS/Android; на вебе те же компоненты рисуют обычные `<svg>` браузера (`app/src/components/primitives/svg.web.tsx`).

Только для сборки (в бандл не попадают): TypeScript (Apache-2.0), @types/react (MIT), сборщик Metro (MIT).

Значки приложения (PWA, экран «Домой», 19.11.2026) — свои PNG из своей эмблемы (`tools/icons/make-icons.mjs`, Playwright только рисует, в сборку не входит). Новых пакетов в веб-бандле нет.

**Android-приложение (TWA, `twa/`, Google Play)** собирает владелец Bubblewrap (`@bubblewrap/cli`, Apache-2.0) на своём компьютере. В APK попадают библиотеки Google `com.google.androidbrowserhelper:androidbrowserhelper` и `androidx.browser` (обе Apache-2.0) — они только открывают сайт aiustaz.pro в Chrome и показывают его уведомления; рекламы и аналитики в них нет; `twa/ci/delegation-sounds.java` (звуки азана и такбира) — по примеру android-browser-helper (Apache-2.0, `docs/источники-кода.md`); `AD_ID` проверяется перед загрузкой (`twa/README.md`, шаг 4). Сам сайт внутри — тот же веб-бандл (лицензии — на экране «Лицензии»).

**iPhone-приложение (оболочка Capacitor, `ios-app/`, App Store; решение владельца 30.11.2026 «оболочка + нативное»).**
Внутри — тот же сайт aiustaz.pro в WKWebView и нативные модули. Версии закреплены точно (`ios-app/package.json`,
`package-lock.json`; Swift-пакет `capacitor-swift-pm` — `exact`). Список виден на экране «Лицензии» (раздел
«Приложение для iPhone», `app/src/legal/ios-licenses.json`). Полные тексты — `licenses/ios/` (без изменений, источник —
в первой строке «# …»). В веб-бандл ничего из этого не попадает: сайт пользуется мостом, который вставляет оболочка.

| Пакет | Версия | Лицензия | Зачем |
|---|---|---|---|
| @capacitor/ios + capacitor-swift-pm | 8.6.2 | MIT (`licenses/ios/capacitor-MIT.txt`); входящий в него Cordova iOS — Apache-2.0 (`licenses/ios/cordova-Apache-2.0.txt`) | оболочка: WKWebView с aiustaz.pro, мост к нативным модулям |
| @capacitor/core, @capacitor/cli | 8.6.2 | MIT | `cap sync` при сборке (в приложение не входят) |
| @capacitor/local-notifications | 8.3.1 | MIT (`licenses/ios/capacitor-plugins-MIT.txt`) | уведомления о намазе по расписанию на самом телефоне (без сервера и APNs) |
| @capacitor/haptics | 8.0.2 | MIT | тактильный отклик счётчика зикров |
| @capacitor/share | 8.0.3 | MIT | системный лист «Поделиться» |

Рекламы, аналитики, трекинга, оплаты, ATT и рекламного идентификатора нет — проверяет `ios-app/scripts/check-ios.mjs`.

Копилефта (GPL, AGPL, LGPL, SSPL), некоммерческих лицензий и NPL в бандле нет — генератор это проверяет.
Аналитики, рекламы и трекеров в зависимостях нет.

## Сервер AI Ustaz — уведомления о времени намаза (20.11.2026)

Владелец 20.11.2026: «правильные, красивые уведомления время намаза приходило к клиенту». Сервер `server/` (API 127.0.0.1:8031
и фоновые задачи `mugalim-jobs`) работает в Казахстане; в приложение и веб-бандл эти пакеты НЕ попадают. Версии закреплены
в `server/requirements.txt`; список виден и на экране «Лицензии» (раздел «Сервер AI Ustaz», `app/src/legal/server-licenses.json`).
Полные тексты — `licenses/server/` (из колёс PyPI, без изменений; источник — в первой строке «# …»).

| Пакет | Версия | Лицензия | Зачем |
|---|---|---|---|
| pywebpush | 2.5.0 | MPL-2.0 | отправка Web Push: шифрование aes128gcm и подпись VAPID; используется как библиотека, без изменений (файлы MPL не меняем — условий раскрытия своего кода нет) |
| py-vapid | 1.9.6 | MPL-2.0 | подпись VAPID (зависимость pywebpush), без изменений |
| http-ece | 1.2.1 | MIT | шифрование тела push (зависимость pywebpush); файла лицензии в колесе нет — поле License: MIT в METADATA (автор Martin Thomson) |
| cryptography | 50.0.1 | Apache-2.0 OR BSD-3-Clause (берём BSD-3-Clause) | ключи P-256, создание VAPID-ключей на сервере (`server/vapid.py`) |
| requests | 2.34.2 | Apache-2.0 | HTTP к push-сервисам браузеров |
| fastapi | 0.165.0 | MIT | API `/api/push/` |
| uvicorn | 0.54.0 | BSD-3-Clause | процесс API |
| adhanpy | 1.0.5 | MIT | своя проверка официального времени намаза КЗ/УЗ и правило УМУз (`server/prayer.py`; округление — своё, как adhan-js); владелец 20.11.2026 |
| anthropic | 2.11.0 | Apache-2.0 (пакет перешёл с MIT на Apache-2.0 в 2.0.0; текст — `licenses/server/anthropic-Apache-2.0.txt`) | официальный SDK Claude для «Спросить AI Ustaz» (`server/ask.py`), только режим «ии» и только при `MUGALIM_ASK_LLM=1` и ключе в `/etc/mugalim.env`; без флага не импортируется. Ставит с собой (pip, без изменений): httpx2 и httpcore2 2.16.2 (BSD-3-Clause), anyio 4.16 (MIT), jiter 0.19 (MIT), docstring-parser 0.18 (MIT), opentelemetry-api 1.45 (Apache-2.0; телеметрию никуда не шлём — экспортёра нет), sniffio (MIT OR Apache-2.0), truststore 0.10 (MIT); pydantic и typing-extensions уже есть через fastapi. Владелец 20.11.2026 |
| faster-whisper | 1.1.1 | MIT (`licenses/server/faster-whisper-MIT.txt`) | чат AI Ustaz: вопрос голосом (владелец 27.11.2026) — распознавание речи на НАШЕМ сервере в РК, отдельная служба `mugalim-asr` (`server/asr_service.py`, окружение `/opt/mugalim/asr-venv`, `server/requirements-asr.txt`); ставится только при `MUGALIM_ASK_VOICE=1`. Ставит с собой (pip, без изменений): ctranslate2 (MIT), tokenizers (Apache-2.0), huggingface-hub (Apache-2.0), av / PyAV (BSD-3-Clause; FFmpeg внутри колеса — LGPL-2.1, как библиотека), onnxruntime (MIT, VAD) |
| веса Whisper small (OpenAI) | — | MIT (`licenses/server/whisper-weights-MIT.txt`) | модель распознавания для faster-whisper (формат CTranslate2), скачивается один раз в `/opt/mugalim/asr-models`; дальше без сети |
| deepdml/whisper-small-ar-quran-mix-norm (веса) | 2d0929e | Apache-2.0 (`licenses/server/whisper-small-ar-quran-Apache-2.0.txt`; основа — openai/whisper-small, MIT; в репозитории модели файла LICENSE нет — лицензия указана в карточке модели) | речевой сервис (`speech/`, служба `mugalim-speech`): слежение за чтением Корана по СЛОВАМ без таджвида — подсветка прочитанных слов и чтение по памяти (владелец 03.12.2026: «в Коране подключи обычный Whisper»; с 04.12.2026 вместо tarteel-ai/whisper-base-ar-quran@5c3c53f — на быстром чтении «он не может распознать»). Распознавание на НАШЕМ сервере в РК, аудио наружу не уходит; веса скачиваются один раз в `/opt/mugalim/models` (sha256 сверяется, `speech/deploy/setup-speech.sh`), в памяти — int8-квантование torch без сохранения. Пакеты те же, что у quran-muaalem (torch, transformers) |
| Tesseract OCR + tessdata ara, rus, kaz, eng | пакеты дистрибутива | Apache-2.0 (`licenses/server/tesseract-Apache-2.0.txt`) | чат AI Ustaz: вопрос фото (владелец 27.11.2026) — распознавание текста на НАШЕМ сервере (`server/ask_media.py`), без ИИ-зрения и внешних API; ставится только при `MUGALIM_ASK_PHOTO=1` |
| maxminddb | 2.8.2 | Apache-2.0 (`licenses/server/maxminddb-Apache-2.0.txt`) | страна и город по IP для своей статистики (владелец 30.11.2026: «из каких городов, стран люди заходят») — чтение файла базы mmdb на НАШЕМ сервере (`server/geo.py`), без внешних API; IP не сохраняется. Колесо с C-расширением (libmaxminddb внутри, Apache-2.0), без изменений |
| DB-IP «IP to City Lite» (данные) | ежемесячно | CC BY 4.0 (`licenses/server/dbip-city-lite-CC-BY-4.0.txt`) | база стран и городов по IP; скачивает `mugalim-jobs` (download.db-ip.com, без ключа) в `/opt/mugalim/geo/`, в git не хранится. Атрибуция «IP Geolocation by DB-IP» со ссылкой на db-ip.com — экран «Лицензии» и админка (под таблицей стран) |
| psycopg (+ psycopg-binary) | 3.3.9 | LGPL-3.0-only | PostgreSQL (своя база `mugalim`); динамически подключаемая библиотека без изменений — условие LGPL «можно заменить библиотеку» выполняется (пакет ставится pip отдельно) |

Только на сервере, наружу ходит лишь к push-сервисам браузеров (fcm.googleapis.com, updates.push.services.mozilla.com,
web.push.apple.com, *.notify.windows.com) и к источникам официального времени намаза (api.muftyat.kz — ДУМК,
new.islom.uz — список регионов УМУз; только служба mugalim-jobs). «Спросить AI Ustaz» по умолчанию наружу не ходит
(поиск по своей базе); api.anthropic.com — только если владелец включит режим «ии» (`MUGALIM_ASK_LLM=1`, решение
и границы — `docs/дизайн/08-спросить-устаза.md`): уходит обезличенный вопрос и найденные записи базы, без аудио и IP. Firebase SDK, аналитики и рекламы нет: Web Push — стандарт браузера, ключи
VAPID создаются только на сервере (`/etc/mugalim.env`, права 600).

## Контент

| Что | Источник | Лицензия и условия |
|---|---|---|
| Текст Корана для показа — весь Коран, 114 сур (вкладка «Коран», `app/public/quran`), аль-Фатиха 1:1–7 и слова в примерах объяснений | Tanzil Quran Text (Uthmani, Version 1.1), tanzil.net — копия со знаками остановки, саджды ۩ и руб‘ аль-хизба ۞, татвилем и малыми мимами после танвина (`content/quran/quran-uthmani-marks.xml`, загружена 19.11.2026, sha256 `af9311c5…2916`; параметры загрузки и полный sha — `content/sources.json` и `tools/quran/quran_common.py`) | CC BY 3.0 (creativecommons.org/licenses/by/3.0/). Только дословные копии, текст менять нельзя; указан источник и ссылка на tanzil.net; блок копирайта воспроизводится на экране «Лицензии» и лежит в каждом производном файле суры и индекса. |
| Страницы мединского мусхафа (604), джузы и четверти хизба — виды чтения Корана (`app/public/quran/tajweed/index`) | Tanzil Quran Metadata (ver 1.0), tanzil.net/res/text/metadata/quran-data.js (`content/quran/quran-data.js`, загружен 20.11.2026, sha256 `9e9930c5…4ca4`; только `Page`, `Juz`, `HizbQaurter` — номера «сура:аят») | CC BY 3.0. Атрибуция — `licenses/data/Tanzil-Metadata-CC-BY-3.0.txt`, экран «Лицензии» (`sources.json` «tanzil-metadata») и строка источника под страницей. Разметка таджвида — своя (`tools/quran/tajweed_rules.py`), чужих данных нет. |
| Перевод смыслов Корана (en, tr, id, ur, uz) — `app/public/quran-trans` | QuranEnc.com, API `translation/sura/{ключ}/{сура}` (выгрузка 28.11.2026 на раннере GitHub, batr-world `deploy/aiustaz-quran-trans.py`; сырьё как есть — `content/quran-trans/raw`, sha256 — `content/sources.json` «quranenc» и `tools/quran_trans/build_translations.py` ЭТАЛОНЫ) | Условия QuranEnc (7 пунктов) — `licenses/data/QuranEnc-terms.txt`, экран «Лицензии» (`sources.json` «quranenc»), подпись, версия и ссылка у каждого показа. Без изменений; поле arabic_text (Коран QuranEnc) не публикуется. Решение владельца 28.11.2026: только издания из официального списка QuranEnc, без тафсира и без ru и kk. |
| 99 имён Аллаха — арабские имена с огласовками (`app/public/names`) | «Джами‘ ат-Тирмизи» № 3507, издание sunnah.com в наборе fawazahmed0/hadith-api@df57907 (`content/names/tirmidhi-ar/3507.json`, загружено 29.11.2026, sha256 `6028fa16…df6f`; сверено с AhmedBaset/hadith-json@70b83d6) | Набор — The Unlicense; условия sunnah.com не прочитаны (решение владельца) — `licenses/data/Tirmidhi-3507-terms.txt`, экран «Лицензии» (`sources.json` «tirmidhi-3507»). Имена вырезаются посимвольно, без изменений; хадис и оценки не показываются. Произношение и значения — свой черновик (проверяет устаз). |
| Пословные тайминги чтения — подсветка слова, которое читает кари (`app/public/quran-words`) | quran-align, Collin Fair (github.com/cpfair/quran-align), релиз release-2016-11-24; приняты только записи, сверенные с нашими файлами по длительности (batr-world `deploy/aiustaz-word-timings.py`; `content/quran-words/report.json`, sha256 — `content/quran-words/manifest.json`) | CC BY 4.0. Атрибуция и что изменено — `licenses/data/quran-align-CC-BY-4.0.txt`, экран «Лицензии» (`sources.json` «quran-align»). Текста Корана в данных нет — только номера слов и время. Код quran-align (MIT) не используем. |
| Текст Корана для фонетики (только речевой сервис, на экран не выводится) | Tanzil Quran Text (Uthmani, Version 1.1) из пакета quran-transcript 0.6.4 (без знаков остановки) | CC BY 3.0, те же условия. В приложении и сборке его нет. |
| ИИ-предупреждение (урок 0 и «О проекте») | файл NOTICE пакета quran-muaalem (github.com/obadx/quran-muaalem) | QML-1.0. Тексты ar и ru — официальные, kk — наш перевод (черновик). Модель quran-muaalem в прототипе не используется. |
| Шрифт Amiri Quran | @expo-google-fonts/amiri-quran 0.4.1 | SIL Open Font License 1.1 |
| Методика и порядок уроков | «Муаллим сани», Ахмадхади Максуди (1868–1941) | Берём метод и структуру, не тексты и не вёрстку изданий. Название в интерфейсе — нейтральное («по методике Ахмадхади Максуди»), пока не проверены товарные знаки (программа курса §16, вопрос 1). |
| Уроки, подсказки, примеры объяснений | `docs/программа-курса.md`, `docs/каталог-ошибок.md` (свои документы) | Свой контент проекта, статус — черновик (проверка устаза и подпись совета ещё впереди). |
| Координаты 168 мест РК (время намаза и кибла) | GeoNames (geonames.org), выгрузка cities1000 через npm `cities.json` 1.1.66 — 162 места; 6 мест — точка из общедоступного списка мест ДУМК (Алатау, Қаскелең, Жем, Қордай, Байқоңыр, Казталов). Файл — `app/src/prayer/places-kz.json` | GeoNames — CC BY 4.0: атрибуция на экране «Лицензии» (`licenses/data/GeoNames-CC-BY-4.0.txt`, генератор лицензий) и на экране «Время намаза». Пакет `cities.json` в бандл не входит (только выборка при сборке списка). |
| Магнитное склонение мест (компас киблы) | Модель WMM2025, NOAA NCEI / NGA, на 01.01.2027 (расчёт при сборке списка, npm `geomagnetism` 0.2.0, Apache-2.0 — в бандл не входит) | Общественное достояние. Модель действует до 13.11.2029 — пересобрать список с WMM2030. |
| Время намаза | Свой расчёт на устройстве библиотекой adhan 4.4.6 (MIT) по методу ДУМК: ISNA 15°/15°, аср ханафи, правило высоких широт TwilightAngle, поправки ДУМК ±3/±5 мин, UTC+5. Метод — из исходника muftyat.kz и сверки с таблицами api.muftyat.kz (исследование 13) | Таблицы ДУМК в репозиторий и бандл не кладём (письменного разрешения нет): подпись «Расчёт по методу ДУМК (±1 мин)», не «по данным ДУМК». |
| Азан в уведомлениях о времени намаза — «Полный азан» (по умолчанию, владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза») и «Часть азана»; `content/sounds/` → Android-приложение (`res/raw`, `twa/ci/twa-ci.mjs звуки`) и iPhone-приложение (фаза «Copy notification sounds») | «Call to prayer from the Prophet's Mosque» — ejaz215 (Freesound #33937), via Wikimedia Commons: commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg (загружено 02.12.2026; sha256 каждой нарезки — `content/sounds/sources.json`) | CC BY 3.0 (creativecommons.org/licenses/by/3.0/). Атрибуция — `licenses/data/Adhan-Medina-ejaz215-CC-BY-3.0.txt`, экран «Лицензии» (`sources.json` «adhan-medina»). Изменено: моно, фильтр низких частот (срез ниже 60 Гц), выравнивание громкости (−16 LUFS), обрезка для уведомления (полный 185,8 с; iPhone — начало 29,5 с; «Аллаху акбар» дважды — 17,7 с), затухание. Живой муэдзин, без синтеза; статус — черновик, запись слушает устаз (правило 11). Проверки лицензии ботом Commons нет — если правообладатель попросит, уберём. |

Голоса кари в прототипе нет; синтез арабской речи не используется. Чужая запись — только азан уведомлений (строка выше, CC BY 3.0).

## Видео и аудио учителей-партнёров — только по договору

Решение владельца 19.11.2026: в каждом уроке — видео, аудио и объяснение. Видео и аудио — от учителей-партнёров
(исследование: `docs/исследование/12-книги-и-видео-партнёры.md`). Данные — `content/media.json`
(генератор `tools/media/build_media.py`, проверка `tools/media/check_media.py`).

| Источник | Что | Условия |
|---|---|---|
| Шейх Алижон кари, канал AlQuranuz (YouTube UCfLQuhJsVgpgpkIz-BnVa_w), «Muallimi soniy», 72 урока, узб. | видео уроков 1–2 и сур; аудио букв и слогов — по договору | На канале: «Sahifalarimizdagi materiallardan ruxsatsiz foydalanish taqiqlanadi» (без разрешения использовать запрещено). **Разрешения нет** (19.11.2026). |
| Устаз Еркінбек Шоқай, канал «Ұстаз Еркінбек Шоқай» (UCQDge2vG-ZZzF2LmxdIVp7g), курс таджвида, каз. | видео уровня 3–4 | **Разрешения нет** (19.11.2026). |
| Д-р Айман Рушди Сувайд, канал «Dr. Ayman Swaid» (UCKtLDrh3IgxwcZtxiTvOQAA), «شرح كتاب التجويد المصور», 45 выпусков, араб.; книга — Dar al-Ghouthani | видео уровня 3–4 (дополнительно) | Книга — издание с авторским правом. **Разрешения нет** (19.11.2026). |

- **Без договора — не показываем.** У каждого источника `разрешено: false`; приложение не показывает ученикам ни видео,
  ни аудио такого источника (предпросмотр для владельца — отдельная сборка `EXPO_PUBLIC_MEDIA_PREVIEW=1`, не для batr.kz).
- **Включает владелец**, когда договор подписан: `content/media.json` → `источники.<id>.разрешено: true`,
  `дата_разрешения`, `условия` (кратко: что разрешено, срок, атрибуция) → `python3 -I -B tools/media/build_media.py`.
  Сюда же — строка о договоре в таблице выше.
- **Что просим в договоре:** бесплатное некоммерческое использование в AI Ustaz без рекламы и платы; файлы видео и аудио
  для своего сервера в РК; указание авторства на каждом экране (атрибуция в `media.json` показывается под каждым видео,
  «Голос: …» — под каждым клипом); право использовать записи как эталон проверки. Модель на голосе автора не обучаем
  без отдельного согласия, клонирования голоса нет.
- **YouTube не встраиваем** (реклама и метки Google — против правила «без рекламы и трекинга» и QML): пока нет своих
  файлов, урок учителя открывается ссылкой `youtube.com/watch` во внешнем приложении с пояснением
  «там может быть реклама, она не от нас». В сборке нет ни одного запроса к YouTube (CSP `frame-src 'none'`,
  `media-src 'self'`).
- Копии с сайтов загрузок (noor-book и т. п.) и перезаливы сторонних каналов не используем.

## Как обновлять

1. Новая зависимость в `app/` — только по необходимости, затем `npm run licenses` (обновит экран и `app-web-bundle.txt`).
2. Новый источник контента — запись в `content/sources.json` через `tools/build_content.py` и строка в таблице выше.
3. Скопированный чужой код — запись в `docs/источники-кода.md` (файл → репозиторий@коммит:путь → что изменено).
