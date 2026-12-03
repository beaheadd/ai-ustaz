# Сервер AI Ustaz — уведомления и официальное время намаза

Владелец 20.11.2026 (скрин уведомлений Muslim Pro): «Нам тоже нужно добавить уведомления, чтобы правильные, красивые
уведомления время намаза приходило к клиенту.» Дизайн, приватность, тексты — `docs/дизайн/07-уведомления.md`.
Владелец 20.11.2026: «Время намаза Казахстан, Узбекистан бери из официальных источников… чтобы с местными один в один у
нас время было. А остальные по такой методологии можно считать» — раздел «Официальное время намаза» ниже.

Это первый «свой» API mugalim (CLAUDE.md: Python FastAPI + PostgreSQL, прод 127.0.0.1:8031): Web Push и годовые таблицы
времени намаза ДУМК/УМУз.

## Как устроено

```
телефон (aiustaz.pro)                         сервер в РК (/opt/mugalim/server)
  prayer/times.ts считает 30 дней  ──POST /api/push/subscribe──▶  app.py  (mugalim-api, 127.0.0.1:8031)
  ДУМК на устройстве; на сервер:         подписка, язык, город,        │  проверка (push.py), лимиты (БД)
  подписка + язык + город строкой +      расписание — без координат    ▼
  {at, key, time, before, next}                                    PostgreSQL mugalim (своя база, peer)
                                                                       ▲
  push-sw.js показывает уведомление ◀── Web Push (VAPID, aes128gcm) ── jobs.py (mugalim-jobs, раз в 20 с)
```

| Файл | Что |
|---|---|
| `push.py` | чистые функции: проверка подписки и расписания (только https-адреса push-сервисов, ≤ 31 дня, ≤ 12 в сутки, время = момент по UTC+5, лишних полей нет), тексты ru/kk/uz/en (uz — латиница; uz и en — черновик; en: Fajr, Dhuhr… пятница — «Jumu'ah prayer»), «пора / поздно», TTL |
| `app.py` | FastAPI: `register(app, хранилище=, публичный_ключ=, отправить=)` и `создать_приложение()` (прод) |
| `jobs.py` | цикл отправки: наступившие → pywebpush; 404/410 — удалить подписку; опоздание > 10 мин — не слать; за 3 дня до конца расписания — одно тихое «обновите время»; раз в час — уборка |
| `db.py` | `Хранилище` на psycopg 3: миграции, подписка, расписание, «взять наступившие» (FOR UPDATE SKIP LOCKED — дважды не шлём), лимиты, журнал |
| `boot.py` | страж: база только `mugalim` / `mugalim_test_*`, нет таблиц BATR, адрес — только `MUGALIM_DATABASE_URL` (DATABASE_URL BATR и `/etc/world.env` не читаем); иначе — выход с кодом 78 |
| `envnum.py` | копия `speech/aiustaz_speech/envnum.py` (docs/источники-кода.md) |
| `vapid.py` | VAPID-ключи — только на сервере, сразу в `/etc/mugalim.env` (600), один раз |
| `prayer.py` | официальное время намаза КЗ/УЗ: `GET /api/prayer/official`, скачивание и проверка таблиц ДУМК, правило УМУз в точке региона, фоновое обновление (раздел ниже) |
| `prayer_places.json` | пункты наших списков (KZ 168 → пункт ДУМК, UZ 176 → координаты); собирает `tools/prayer/build_server_places.py` |
| `migrations/NNN_*.sql` | только добавляющие (тест `test_миграции_только_добавляющие`); 003 — таблицы времени намаза; 004 — база знаний «Спросить AI Ustaz»; 005 — язык uz (столбец `lang_ui`: ограничение `lang` из 001 не меняем, для uz там запасной `ru`); 006 — язык en (столбец `lang_code` ru/kk/uz/en — db.py читает `COALESCE(lang_code, lang_ui, lang)`, в `lang` и `lang_ui` для en пишет запасной `ru`; таблица `kb_texts_en` — английские тексты базы знаний, словарь `english`: в `kb_texts` язык ограничен ru/kk/uz). **Сервер выкатывать раньше клиента:** старый сервер ответит на en-подписку и en-вопрос 400 `lang`; 025 — языки ar, tr, id, ur уведомлений (владелец 28.11.2026; столбец `lang_tag` из 8 языков — db.py читает `COALESCE(lang_tag, lang_code, lang_ui, lang)`, в `lang_code` пишет запасной `en`; чат для этих языков клиент спрашивает с `lang: 'en'`) |
| `rates.py` | курсы валют мира к тенге для закята: `GET /api/zakat/rates`, НБ РК → ЦБ РФ → ЕЦБ → открытый набор CC0, проверка; миграция 026 (раздел «Цены золота и серебра…») |
| `metals.py` | цены золота и серебра за 1 г в тенге для калькулятора закята: `GET /api/zakat/prices`, выгрузка НБ РК + ЦБ РФ раз в сутки (поток `metals` в jobs), проверка; миграция 021 (раздел ниже) |
| `stats.py` | своя анонимная статистика (установки PWA, Google Play, App Store; активные пользователи; без ботов и автоматических проверок, «откуда открыли» — 02.12.2026): `POST /api/stats/e` (только aiustaz.pro; без cookie, IP, строки браузера, мест), суточные итоги, сводка для админки; сырые события 90 дней (владелец 27.11.2026) |
| `site_verify.py` | «Интеграции»: коды подтверждения сайта (Google Search Console, Яндекс Вебмастер, Bing) и файлы `/google<код>.html`, `/yandex_<код>.html`, `/BingSiteAuth.xml` без скриптов (владелец 29.11.2026, миграция 030) |
| `admin.py` | админка: вход по 4-значному коду из письма (SMTP 127.0.0.1:25, HMAC кода, `MUGALIM_ADMIN_SECRET`), роли owner/admin/viewer, сеансы (cookie HttpOnly, SameSite=Strict), админы, журнал действий, `GET /api/admin/stats` |
| `account.py` | аккаунты приложения по желанию (владелец 28.11.2026): вход по 4-значному коду из письма или Google (ID token — подпись по ключам Google, aud, iss, exp, email_verified), 16+, сеансы (cookie `aiustaz_account`, SameSite=Lax, Path=/api/account), документы синхронизации с версиями, «Скачать мои данные», «Удалить аккаунт», мост в админку; миграция 027 (раздел ниже) |
| `content_admin.py` | настройки содержимого: чтецы (включены, по умолчанию), хадисы (скрыть, проверено устазом) — только отметки, без текста; `GET /api/content/config` для приложения; версии с sha256 |
| `feedback.py` | «Сообщить об ошибке» (владелец 28.11.2026): `POST /api/feedback` (только aiustaz.pro), раздел «Ошибки» админки, уборка контакта через 90 дней после закрытия, письмо админам раз в сутки (раздел ниже) |
| `quiz.py`, `nick.py` | Мусабака — состязание в знаниях (бывш. «викторина», владелец 29.11.2026): раунд 3/4/3 по уровням, гибкие очки (уровень × скорость × серия) — по серверу, лимиты, списки лидеров неделя / всё время (только ник аккаунта 16+), ник с фильтром; банк — `quiz_bank.json` (`tools/quiz/build_quiz.py`); миграция 029 (раздел ниже) |
| `referral.py` | конкурс приглашений (владелец 29.11.2026): своя ссылка `?r=<код>`, визит нового устройства и возвращение на другой день по Алматы, лидеры периода, призы по местам из админки; миграция 029 |
| `admin_static/` | собранная админка (`node admin/build.mjs`, вне git mugalim) — nginx отдаёт на https://aiustaz.pro/admin/ |
| `deploy/` | `mugalim-api.service`, `mugalim-jobs.service`, `setup-server.sh` |

## Админка и статистика (007; владелец 27.11.2026 — docs/дизайн/12-админка-и-статистика.md)

| Метод | Путь | Кто | Что |
|---|---|---|---|
| POST | `/api/stats/e` | приложение (aiustaz.pro) | события `{v:1, sid, sess, lang, dev, os, st, src?, ref, ver, utm?:{s?,m?,c?}, wd?:1, ev:[{t:'o'\|'v'\|'b'\|'i'\|'a', s?, n?, d?}]}` → 204; ref — группа источника (google, instagram, … или домен второго уровня), utm — метки ссылки (030); wd — navigator.webdriver (035: такой заход и заход бота по заголовку User-Agent — в `stats_auto`, не в людей); 60/мин с IP, 30/мин на устройство |
| GET | `/api/content/config` | приложение | `{формат, версия, sha256, чтецы:{включены, поУмолчанию}, хадисы:{скрыты, проверены}}`, ETag, 5 мин |
| POST | `/api/admin/login/code`, `/login/verify`, `/logout` | все | вход по 4-значному коду из письма (5 попыток, 10 минут, 5 кодов в час на почту, 20 с IP); ответ «код отправлен» одинаков для любой почты |
| GET | `/api/admin/me`, `/sessions`; POST `/sessions/revoke` | вошедший | кто я, мои входы |
| GET/POST | `/api/admin/users`, `/users/update`, `/users/remove` | владелец | админы; владельца из `MUGALIM_ADMIN_OWNER_EMAILS` не изменить |
| GET | `/api/admin/stats?days=1\|7\|30\|90` или `?from=ГГГГ-ММ-ДД&to=ГГГГ-ММ-ДД` | просмотр+ | сводка для первой страницы за период (≤ 366 дней, по Алматы): установки сайт / Google Play / App Store (034), активные пользователи (DAU, 7 из 7, 4+ из 7, липкость, D1/D7 — 02.12.2026), «Пришли и остались» (D1 / D7 — дни 7–13 / D30 — дни 30–36, «ещё рано»), постоянные (≥ 4 дня из 30), DAU/WAU/MAU, когорты по неделям, «Откуда пришли», «Кампании (UTM)» |
| GET/POST | `/api/admin/integrations` | просмотр+ / админ+ | коды подтверждения Google Search Console, Яндекс Вебмастера, Bing (`site_verify.py`, `site_settings` 030; журнал) |
| GET | `/google<код>.html`, `/yandex_<код>.html`, `/BingSiteAuth.xml` | поисковики | файл подтверждения — только если код сохранён, иначе 404 (nginx: regex-локация → 8031) |
| GET | `/api/admin/audit` | админ+ | журнал действий |
| GET | `/api/admin/content`; POST `/content/reciters`, `/content/hadith`; GET `/content/hadith/approved` | просмотр+ / админ+ | чтецы и отметки хадисов, выгрузка для `content/hadith/одобрено.json` |

Владелец 29.11.2026: Google Analytics / gtag не ставим — «Ок делай 3 пункта»: своя «Откуда пришли» и «Кампании (UTM)»
(клиент шлёт только группу источника и utm_source/medium/campaign), Search Console — DNS (сам владелец), раздел
«Интеграции» (файлы подтверждения без скриптов). Тесты — `server/tests/test_stats_referrer.py`.

Владелец 02.12.2026 (по снимку «Админ-панель → Статистика»): «можем ли сюда добавить установки с Apple и активные
клиенты? Сколько активных людей, то есть каждый день пользуется?» → в ответе `GET /api/admin/stats`:
- `установки` / `установкиВсего` — `{pwa, twa, ios}`: ios — первое открытие iPhone-приложения (оболочка `ios-app/`,
  `app_shell 'ios'`), одно устройство — один раз; таблица `stats_installs_ios` (миграция 034, прошлые открытия
  досчитаны из сырых сеансов); `ряд[i].ios`, итоги `stats_daily` `install|ios`, столбец CSV «Установок из App Store (iPhone)».
- `активные` (всегда от сегодня): прежние `день, вчера, неделя, месяц, постоянные (≥ 4 из 30), среднееЗаДень, регулярность`
  и новые `окно7 {с, по, дней}` (7 полных дней — вчера и 6 до него), `среднее7` (среднее DAU), `каждыйДень` (7 из 7),
  `постоянные7` (≥ 4 из 7), `липкость` (DAU/MAU, %), `d1` / `d7` — `{сегодня, вчера}: {день, новых, вернулись}` (новые
  вчера → сегодня, новые 7 дней назад → сегодня; «вчера» — тот же счёт на день раньше), `поДням` — DAU за 30 дней.
Устройство — тот же анонимный id, сутки — по Алматы; новых данных не собираем. Тесты — `server/tests/test_stats_active.py`.

Владелец 02.12.2026 (по админке: «Активные сегодня 60, за месяц 489, каждый день 0, вернулись на 2-й день 0%»): «Реально
100 человек пользуются?» → на предложение «1) отсеять ботов и наши автоматические проверки; 2) показывать, откуда открыли —
браузер, встроенный браузер мессенджера, установленное приложение» — «Да» (миграция 035):
- **Автоматы не люди.** Сервер смотрит заголовок User-Agent запроса в памяти (`stats.вид_автомата`): `preview` —
  предпросмотры ссылок (WhatsApp/…, TelegramBot, facebookexternalhit, Twitterbot, Slackbot, Discordbot, …), `headless` —
  HeadlessChrome, Playwright, puppeteer, Lighthouse, Selenium, `bot` — Googlebot, YandexBot, bingbot, сканеры, curl,
  python-requests, `empty` — без строки; клиент добавляет `wd: 1`, если `navigator.webdriver === true` (`webdriver`).
  Такие пакеты пишутся ТОЛЬКО в `stats_auto (day, sess, sid, kind, hits)` — ни в устройства, активные дни, сеансы,
  установки, просмотры и время; поэтому их нет ни в плитках людей, ни в DAU/WAU/MAU, установках, D1/D7 и графиках.
  Сводка: `автоматы {с, заходов, устройств, сегодня, поВидам}` (заход — сеанс в день); итоги `stats_daily` `auto|<вид>`.
- **Откуда открыли.** `stats_sessions.inapp` — приложение встроенного браузера по User-Agent (`stats.приложение_ua`:
  whatsapp, instagram, facebook — FBAN/FBAV/FB_IAB, telegram, tiktok, line, snapchat, other — WebView Android).
  Категории `ВХОДЫ`: browser, inapp, pwa (значок с сайта), twa (Google Play), ios (App Store). Сводка
  `откудаОткрыли {с, сегодня, '7', приложения7}: [{ключ, люди, новые, вернулись, сеансы}]` (вернулись — открывали хотя
  бы в 2 разных дня); итоги `entry|<категория>`, `inapp|<приложение>`.
- **Честный D1 по установленным:** `активные.d1Установленные {сегодня, вчера, за7}` — поставили приложение (первое
  открытие pwa/twa/ios: `stats_installs` ∪ `stats_installs_ios`) в день X → открыли в день X+1.
- Строку User-Agent по-прежнему не храним — только вывод. Прошлое пересчитать нельзя (в сырых сеансах её нет): отсев и
  «откуда открыли» — с 02.12.2026 (`stats.ОТСЕВ_С`), так и подписано в админке. Тесты — `server/tests/test_stats_auto.py`.

Изменения в админке — только POST с `X-Aiustaz-Admin: 1` и своим Origin. Окружение: `MUGALIM_ADMIN_SECRET` (создаёт
setup-server.sh), `MUGALIM_ADMIN_OWNER_EMAILS` (через запятую; ставит workflow batr-world «AI Ustaz admin: set owner» из
секрета `AIUSTAZ_ADMIN_OWNER_EMAIL`, затем перезапуск mugalim-api). Тесты: `server/tests/test_admin.py` (временная база),
`admin/e2e-admin.mjs` (Playwright против `admin/test_server.py` с выдуманными данными).

## Аккаунты приложения (`account.py`, миграция 027; владелец 28.11.2026 — docs/дизайн/13-аккаунт-и-синхронизация.md)

Владелец: «создай вход, чтобы кто хочет, мог заходить входом, и у него прогресс сохраняется. И с другого устройства он также
может зайти с сохраненным прогрессом»; «Google авторизация»; «Код четырёхзначный сделай». Клиент — `app/src/account/`.

| Метод | Путь | Что |
|---|---|---|
| GET | `/api/account/config` | `{google_client_id \| null, apple_client_id \| null, apple_redirect \| null, код: 4}` — нет client ID — нет кнопки Google / Apple |
| POST | `/api/account/start` `{email}` | код 4 цифры письмом («Код входа: 1234»); 400 `email`, 429 `rate` (5 в час на почту, 20 в час с IP), 503 `mail` / `no_secret` |
| POST | `/api/account/verify` `{email, code, age16}` | `{ок, я}` + cookie; 400 `code` (5 попыток, 10 минут), 400 `age` — новый аккаунт без 16+ |
| POST | `/api/account/google` `{credential, age16}` | ID token Google → `{ок, я}` + cookie; 400 `token`, 503 `google` (нет `MUGALIM_GOOGLE_CLIENT_ID`), 503 `keys` (ключи Google недоступны и кэша нет) |
| POST | `/api/account/apple/nonce` | `{nonce}` — одноразовый (10 минут, в базе только sha256, миграция 037); 503 `apple` — не настроен, 429 `rate` |
| POST | `/api/account/apple` `{id_token, nonce, age16}` | id_token Apple (владелец 03.12.2026) → `{ок, я}` + cookie; aud ∈ `MUGALIM_APPLE_CLIENT_IDS`, nonce в токене = выданный (или его sha256 hex — нативный вход), гасится один раз; 400 `token` / `nonce` / `email` / `age`, 503 `apple` / `keys` |
| GET | `/api/account/me` | `{email, создан, способы, роль, закят, скрытая}` (скрытая — почта-пересылка Apple); 401 `login` |
| POST | `/api/account/logout`, `/logout-all`; GET `/sessions`; POST `/sessions/revoke {id}` | выход, выход везде, мои входы |
| POST | `/api/account/settings` `{zakat: bool}` | «Сохранять суммы закята в аккаунте»; выключили — документ `zakat` удалён сразу |
| GET / PUT | `/api/account/sync` | `{docs:{ключ:{v, at, data}}, закят}` / `{docs:{ключ:{base, data}}}` → `{docs:{ключ:{v, at}}, conflicts:{ключ: текущий \| null}}`; ключи `progress`, `dhikr`, `quran`, `settings`, `zakat`; документ ≤ 64 КБ, тело ≤ 256 КБ, 30 записей в минуту |
| GET | `/api/account/export` | JSON «мои данные» (attachment) |
| POST | `/api/account/delete` `{confirm: true}` | аккаунт, сеансы, документы и коды — удалены сразу |
| POST | `/api/account/admin` | почта аккаунта — админ → cookie `aiustaz_admin` (Path=/api/admin, SameSite=Strict) и `{адрес: '/admin/'}`; иначе 403 `role`; в `admin_audit` — «вход через аккаунт приложения» |

Изменения — только с `X-Aiustaz-Account: 1` и своим Origin. Сервер не сливает документы — пишет только поверх версии, которую
видел клиент; сливает приложение (`app/src/account/merge.ts`). Окружение: `MUGALIM_ADMIN_SECRET` (HMAC кодов, своя область),
`MUGALIM_GOOGLE_CLIENT_ID` (ставит workflow batr-world «AI Ustaz account: Google client ID» из секрета или переменной
`AIUSTAZ_GOOGLE_CLIENT_ID`), `MUGALIM_APPLE_CLIENT_IDS` (через запятую: первым — Services ID сайта, дальше — bundle ID
`pro.aiustaz.app`; старое имя `MUGALIM_APPLE_SERVICES_ID` — запасное) и `MUGALIM_APPLE_REDIRECT` (нет — `https://aiustaz.pro/`).
Ключи Google — `https://www.googleapis.com/oauth2/v3/certs`, Apple — `https://appleid.apple.com/auth/keys` (кэш в
`account_jwks` на 6 часов). Уборка — jobs.py раз в час. Тесты —
`server/tests/test_account.py`, `app/scripts/e2e-account.mjs` (+ `app/scripts/e2e-account-server.py`).

## Мусабака (викторина) и конкурс приглашений (`quiz.py`, `nick.py`, `referral.py`, миграции 029, 031, 033; владелец 29.11.2026)

Владелец: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее количество вопросов,
он набирает очки. И такой будет список лидеров… Мы разыгрываем призы между теми, кто привлечёт к нашему приложению
наибольшее количество людей… у каждого будет своя ссылка». Призы — по местам, без жребия; приглашённый — новое устройство,
впервые открывшее AI Ustaz по ссылке и вернувшееся на другой день по Алматы; в списках — ник аккаунта 16+. Клиент —
`app/src/game/`, `app/src/screens/QuizScreen.tsx`, `InviteScreen.tsx`; админка — «Игры» (`admin/src/pages/game.ts`).
Все пути — под `/api/account/` (кука аккаунта Path=/api/account; nginx-локация уже есть); изменения — POST с
`X-Aiustaz-Account: 1` и своим Origin.

| Метод | Путь | Что |
|---|---|---|
| GET | `/api/account/quiz/topics` | темы банка по порядку: `{темы: [{id, всего, в_игре, рейтинг, можно}]}` (рейтинг — проверенных ≥ 10; можно — всего ≥ 10). Приложение с 01.12.2026 не спрашивает: раунд общий — вопросы разных тем, не больше 2 одной (для старых клиентов) |
| POST | `/api/account/quiz/start` `{lang, dev?, topic?}` | раунд 3 лёгких + 4 средних + 3 сложных: `{раунд, рейтинг, тема, тренировка, осталось, вопрос:{i, из, q, n?, ar?, o[4], уровень, база, секунд, серия, черновик?}}`; `topic` — тема (нет — общий раунд: все вопросы банка с ru и en, черновики с `черновик: true`, не больше 2 одной темы, рейтинг — владелец 01.12.2026); тема без 10 проверенных — тренировка по черновикам без рейтинга; 400 `topic`; **только со входом** (владелец 03.12.2026: «Обязательно нужен вход»): без аккаунта — 401 `login`, раунд не создаётся; `dev` — необязателен; 429 `day_limit` (10 в сутки на аккаунт — `MUGALIM_QUIZ_ROUNDS_DAY`), 429 `rate` (30 раундов в час с IP-хэша), 503 `bank` |
| POST | `/api/account/quiz/answer` `{раунд, i, выбор}` | `{верно, правильный, очки, база, скорость, серия, уровень, мс, счёт, верных, ист?, ссылки?, далее, итог: {…, по_уровням, тренировка}}` (ист — подпись источника вопроса, ссылки — адреса источников у мечетей); выбор −1 — время вышло; 409 `order`, 410 `expired` (новый раунд бросает прежний; 10 минут без ответа) |
| POST | `/api/account/quiz/next` `{раунд}` | следующий вопрос — время идёт только с этой минуты; повтор — тот же вопрос, `прошло_мс` не сбрасывается |
| GET | `/api/account/quiz/leaders?period=week\|all` | топ-50 `{место, ник, очки, верных, я}` + своё место; неделя — пн–вс по Алматы |
| GET / POST | `/api/account/game/me`, `/api/account/game/nick {nick}` | ник: 3–20, буквы/цифры/пробел/_; 400 `nick_len`/`nick_chars`/`nick_contact`/`nick_reserved`/`nick_bad`, 409 `nick_taken` |
| POST | `/api/account/ref/visit` `{code, dev}` | первое открытие по ссылке на новом устройстве → `{ок, токен}` или `{ок:false, причина: code\|seen\|self\|banned}`; 10 в час с IP-хэша |
| POST | `/api/account/ref/return` `{dev, токен}` | на другой день по Алматы (≤ 30 дней) → `{засчитано: true}`; иначе `причина`: `same_day`, `already`, `unknown`, `late`, `self`, `day_cap` (≤ 50 в сутки на пригласившего — `MUGALIM_REF_MAX_PER_DAY`) |
| GET | `/api/account/ref/me`, `/ref/leaders`, `/ref/contest` | своя ссылка (`MUGALIM_REF_SITE`), засчитано/ждут; лидеры периода; период, мест, призы |
| GET / POST | `/api/admin/game/quiz`, `/game/bank`, `/game/ref`, `/game/settings`, `/game/user` | админка «Игры»: лидеры с почтой (admin+), черновики банка, период и призы (admin+), скрыть ник / дисквалифицировать (admin+, `admin_audit`) |

Очки (владелец 29.11.2026: «гибкий… в зависимости от времени… и от сложности вопроса»; одно место — `quiz.очки()`):
округл(база × скорость × серия); база — лёгкий 50, средний 100, сложный 200; время — 10 / 15 / 20 с; скорость — ×1,0 в
первую секунду, линейно до ×0,3 к концу; серия — +10 % за каждый предыдущий подряд верный ответ раунда, до +50 %; неверно
или позже времени + 3 с — 0. Максимум раунда — 1635. Уровень вопроса — «сложность» банка, после 30 показов — по доле верных
(≥ 75 % лёгкий, 40–75 % средний, < 40 % сложный; `quiz_question_stats`, миграция 031, кэш 10 мин). Хранится: `game_profiles` (ник, скрыт, дисквалифицирован, код), `quiz_rounds` (без аккаунта — 7 дней),
`ref_visits` (sha256 номера устройства, день, sha256 токена; незасчитанные — 31 день), `game_settings`. IP не храним.
Темы (владелец 01.12.2026: «добавить побольше данных: 99 имён Аллаха, потом информацию про мечети… А то там только
Коран»): поле «тема» банка — quran, names, mosques, namaz, farz, umra, zakat, alphabet, other (`tools/quiz/build_quiz.py`,
`tools/quiz/themes.py`, `content/quiz/mosques.json` — у каждого вопроса источники). Черновики играются только тренировкой
по теме: `quiz_rounds.topic`, `quiz_rounds.rated = FALSE` (миграция 033) — в списки лидеров не идут; «Мои данные» —
`тренировок`. Уборка — jobs.py раз в час. Тесты — `server/tests/test_quiz.py`, `test_referral.py`; e2e — `app/scripts/e2e-quiz.mjs`,
`e2e-invite.mjs` (подставной сервер `e2e-game-mock.mjs`), `admin/e2e-admin.mjs` («Игры»).

## «Сообщить об ошибке» (`feedback.py`, миграция 022; владелец 28.11.2026)

Владелец: «клиент мог выделить и нажать на кнопку „Ошибка“. И написать, какая там ошибка… Любой человек увидел ошибку,
нажал, он попадает к нам и обрабатывает. Если это реальная ошибка, то мы улучшаем». Клиент — `app/src/feedback/`.

| Метод | Путь | Кто | Что |
|---|---|---|---|
| POST | `/api/feedback` | приложение (aiustaz.pro) | `{cat, text, route, quote?, ref?, contact?, ver?, lang?, theme?, dev?}` → `{ок}`; лишнее поле — 400 `body`; `cat` — quran/hadith/translation/dhikr/prayer/ui/other; `text` 5–1000; `quote` ≤ 500; `route` — hash-адрес приложения (`#/hadith/item?n=1751`); `ref` — `2:255`, `hadith:1751`; `contact` ≤ 200 (по желанию). 403 `origin`, 413 `size` (> 8 КБ), 429 `rate` (3/мин, 20/час, 60/сутки с хэша IP), 503 `db` |
| GET | `/api/admin/feedback?status=&cat=&before=&limit=` | просмотр+ | список новыми сверху, кратко, без контакта; `дальше` — id для «Показать ещё» |
| GET | `/api/admin/feedback/item?id=` | просмотр+ | сообщение целиком; контакт — только админ+ |
| GET | `/api/admin/feedback/count` | просмотр+ | `{новых, заНеделю, новыхЗаНеделю, всего}` — значок пункта «Ошибки», плитка статистики |
| POST | `/api/admin/feedback/update` `{id, status?, note?}` | админ+ | статус (новое / в работе / исправлено / не ошибка / дубль) и заметка; каждое изменение — в `admin_audit` |

Хранится: раздел, цитата, экран, место, текст (почта и телефоны в тексте и цитате → `[почта]`, `[номер]`), версия сборки,
язык, тема, класс устройства; контакт — только если оставили, `NULL` через 90 дней после закрытия (`closed_at`; jobs.py).
Не хранится: IP (только хэш в `push_limits` для лимита), строка браузера, id статистики. Письмо админам (owner/admin):
раз в сутки после 9:00 по Алматы, если есть новые, — число по разделам и ссылка https://aiustaz.pro/admin/#/feedback, без
текста и контактов (SMTP 127.0.0.1:25; отметка дня — `feedback_digest`; `MUGALIM_FEEDBACK_DIGEST=0` — не слать).
nginx aiustaz.pro: `location = /api/feedback` (только POST, ≤ 8 КБ, без журнала доступа); на batr.kz его нет — там
приложение показывает «Отправить можно на aiustaz.pro» и ссылку на то же место.

## API

Все ответы `Cache-Control: no-store`; ошибки — `{"ошибка": "<код>"}` (присланное не возвращаем).

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| GET | `/api/push/key` | — | `{"key": "<публичный VAPID, base64url>"}` (503 — ключа нет) |
| POST | `/api/push/subscribe` | `{subscription:{endpoint, keys:{p256dh, auth}, expirationTime?}, lang:'ru'\|'kk', city:'Алматы', items:[{at, key, time, before, next?:{key,time}}]}` | `{ок, пунктов, до}`; повтор заменяет расписание целиком |
| POST | `/api/push/unsubscribe` | `{endpoint}` | `{ок}` — подписка и расписание удалены сразу |
| POST | `/api/push/test` | `{endpoint}` | `{ок}` — тестовое уведомление сразу (404 — нет подписки, 410 — подписка умерла и удалена, 429 — чаще 3 раз за 10 мин) |
| POST | `/api/push/diag` | `{step, error, browser, perm}` | `{ок}` — почему на телефоне не включилось (владелец 01.12.2026): шаг (`разрешение`/`sw`/`subscribe`/`ключ`/`сеть`/`сервер`), имя исключения или код, вид браузера, разрешение → `push_log` (`diag`, `detail`), без IP и адреса; 20/мин с IP. Отказы subscribe/test/unsubscribe пишутся как `reject:<путь>` |
| GET | `/api/push/health` | — | `{ок, ключ}` |

Лимиты (в БД): subscribe 10/мин с IP, unsubscribe 20/мин, test 10/мин с IP и 3/10 мин на подписку. IP — только хэш
(из `X-Real-IP` nginx), окно — минута, чистится через час. Тело ≤ 64 КБ. `Origin`, если есть, — только
`https://aiustaz.pro` / `https://www.aiustaz.pro` (`MUGALIM_PUSH_ORIGINS`).

## Официальное время намаза КЗ/УЗ (`prayer.py`, миграция 003)

```
телефон (aiustaz.pro)                     сервер                                ведомства
  место КЗ/УЗ из списка (id) ──GET /api/prayer/official?src=dumk&place=almaty&year=2026──▶ app.py (только из БД)
  таблица на год — в localStorage ◀── 200 {days[365×6], point, updated, sha} + ETag / 304          │
                                        jobs.py, поток prayer-official (раз в 60 с, ≤ 12 таблиц) ──▶ api.muftyat.kz
                                          два одинаковых ответа подряд, проверка, сверка ≤ 10 мин ──▶ new.islom.uz/api/v1/regions
```

| | ДУМК (`src=dumk`) | УМУз (`src=umuz`) |
|---|---|---|
| Пункты | 168 мест приложения → пункт ДУМК (`prayer_places.json`, точные строки координат из `/cities/`); 5 пунктов — «дубль» (у ДУМК две записи с одной точкой: Есік, Абай, Щучинск, Жітіқара, Тобыл — API отвечает 500) → `404 no_official`, телефон считает сам | 176 мест → ближайший регион из официального списка (≤ 80 км) |
| Откуда время | `https://api.muftyat.kz/prayer-times/<год>/<широта>/<долгота>` — таблица ДУМК (method `table`) | правило УМУз, как на muslim.uz и islom.uz: adhan 15,5°/15,5°, аср ханафи, шом = закат + 4; точка — регион из `https://new.islom.uz/api/v1/regions` (method `rule`); `MUGALIM_UMUZ_MODEL=farq` — «Ташкент + differ_minute» |
| Проверка | 365/366 дней подряд, «ЧЧ:ММ», порядок 6 времён, сверка со своим расчётом методом ДУМК ≤ 10 мин, два одинаковых ответа подряд | то же; сверка — правило в точке нашего места (ловит неверный регион) |

API (только чтение из БД, 60 запросов в минуту с IP-хэша):

| Запрос | Ответ |
|---|---|
| `GET /api/prayer/official?src=dumk\|umuz&place=<id>&year=<год>` | `200 {src, place, year, start, offset:300, days:[[fajr, sunrise, dhuhr, asr, maghrib, isha] × 365/366], point:{id, name}, method:'table'\|'rule', updated, checked, sha}`, `ETag`, `Cache-Control: public, max-age=86400`; `304` по `If-None-Match` |
| нет таблицы | `404 {ошибка:'not_ready'}` (no-store) — пункт ставится в очередь, jobs скачает за минуту |
| у ведомства нет таблицы | `404 {ошибка:'no_official'}` (кэш сутки) |
| не тот src / пункт не из списка (координаты не принимаем) / год не из [текущий − 1; текущий + 1] | `400 {ошибка:'src'\|'place'\|'year'}` |

Фоном (jobs, поток `prayer-official`, раз в `MUGALIM_PRAYER_TICK_SEC` = 60 с, до 12 таблиц за раз, пауза 2 с между
запросами к ДУМК): сначала то, что просили телефоны, потом недостающие таблицы текущего года (с 1 ноября — и следующего),
потом не сверенные 7 дней (`MUGALIM_PRAYER_RECHECK_DAYS`). Неудача — в журнал (`prayer_log`), следующая попытка пункта —
не раньше чем через час; принятая таблица не меняется на непроверенную. Первое заполнение всех 163 + 176 таблиц —
около часа. Живая проверка 20.11.2026 (этот код против api.muftyat.kz, 2026 год): см. `docs/исследование/13-время-намаза-думк.md`.

Хранится (`prayer_official`, `prayer_wanted`, `prayer_log` — год, `prayer_meta`): таблицы ведомств по пунктам,
очередь, журнал, последний принятый список регионов УМУз. Ни IP, ни координат пользователей.

## Цены золота и серебра для закята (`metals.py`, миграция 021)

Владелец 28.11.2026: «Данные серебра и золота подтягивай сам из официальных источников. Не нужно, чтобы человек это
делал.» Калькулятор `#/zakat` подставляет цены сам; поля цены — за «Изменить цену вручную».

| | Откуда | Единица |
|---|---|---|
| Золото | Национальный банк РК, «Стоимость 1 грамма золота в тенге»: `https://nationalbank.kz/ru/gold/zoloto` (HTML-таблица «Дата / Стоимость», 30 рабочих дней). Формула НБ РК: фиксинг LBMA (утро предыдущего дня, $/тр. унция) × курс USD/KZT НБ РК ÷ 31,1034768 | ₸ за 1 г |
| Серебро | НБ РК серебро не публикует. Та же формула НБ РК: учётная цена серебра Банка России (`https://www.cbr.ru/scripts/xml_metall.asp`, Code 2, ₽ за 1 г) ÷ курс доллара ЦБ РФ (`XML_dynamic.asp`, R01235) × курс USD/KZT НБ РК на дату золота (`https://nationalbank.kz/rss/get_rates.cfm?fdate=ДД.ММ.ГГГГ`). LBMA напрямую — 403 и лицензия | ₸ за 1 г |

Проверка: две выгрузки подряд совпали; золото 10 000–1 000 000 ₸/г, серебро 50–20 000 ₸/г, золото/серебро 20–200; дата
не в будущем и не старше 10 дней; скачок к прошлому дню < 30 %; сверка — золото ЦБ РФ тем же пересчётом отличается от
НБ РК не больше 5 % (день ЦБ РФ — тот, где сверка ближе: тот же фиксинг; ноябрь 2026 — 0,03–1,9 %). Не прошло — запись в
`metal_log`, прежняя цена остаётся. Образцы настоящих ответов — `tests/fixtures/metals/`, тесты — `tests/test_metals.py`.

| Запрос | Ответ |
|---|---|
| `GET /api/zakat/prices` | `200 {date, gold_per_g, silver_per_g, currency:'KZT', unit:'g', source, silver_source, silver_method:'cbr-usd-nbk', updated}`, `Cache-Control: public, max-age=10800`, ETag / 304; 60 в минуту с хэша IP |
| цен ещё нет | `503 {ошибка:'not_ready'}` (no-store) — клиент оставляет ручной ввод |

**Валюты мира** (`rates.py`, миграция 026; владелец 28.11.2026: «Должен быть выбор валюты всего мира»). Цены — в тенге;
приложение пересчитывает по курсу к тенге. Источники по старшинству (образцы — `tests/fixtures/rates/`, условия —
`content/sources.json`): НБ РК `nationalbank.kz/rss/get_rates.cfm` (47 валют, ₸ за quant) → Банк России `XML_daily.asp`
(+11: DZD, BHD, BOB, CUP, NGN, NZD, BDT, TMT, ETB, RSD, MMK; кросс через доллар) → ЕЦБ `eurofxref-daily.xml` (+ISK, PHP)
→ fawazahmed0/exchange-api, CC0 (остальные ≈ 93). Итого 154 действующих кода ISO 4217 из 154. Проверка: свежесть
источника, сверка кросс-курсов источника с НБ РК (медиана ≤ 3 %, иначе источник целиком не берём), границы, скачок валюты
≥ 30 % — валюту не берём, две одинаковые выгрузки подряд. Курса нет — приложение просит цену 1 г вручную.

| Запрос | Ответ |
|---|---|
| `GET /api/zakat/rates` | `200 {date, base:'KZT', updated, count, rates:{КОД:[₸ за 1, 'nbk'\|'cbr'\|'ecb'\|'fx']}, sources:{источник:{date, url}}}` ≈ 4 КБ, кэш 3 ч, ETag; 503 — курсов ещё нет |

nginx aiustaz.pro (batr-world `deploy/aiustaz-app.nginx.conf`): `location = /api/zakat/rates` — как у цен.
nginx aiustaz.pro (batr-world `deploy/aiustaz-app.nginx.conf`): `location = /api/zakat/prices` → 127.0.0.1:8031, только GET,
без журнала. Серверу нужен выход к `nationalbank.kz`, `www.cbr.ru`, `www.ecb.europa.eu` и `cdn.jsdelivr.net` (HTTPS) — для `mugalim-jobs`.

## «Спросить AI Ustaz» — чат в центре меню (`ask.py`, `ask_media.py`, `quran_ref.py`, `kb.py`, `kb_load.py`, миграции 004 и 020)

Владелец 20.11.2026: «люди могут задавать свои вопросы и получать ответы … Только с нашей базы данных, в интернете не
будет искать … Сделай эту функцию, но не выкатывай.» Дизайн, границы и вопросы владельцу —
`docs/дизайн/08-спросить-устаза.md`; формат базы — `docs/база-знаний.md`.

| Запрос | Ответ |
|---|---|
| `POST /api/ask/v1` `{q: 3…500 символов, lang: 'ru'\|'kk'\|'uz'\|'en'}` | `200 {вид: 'ответ'\|'нет-в-базе'\|'к-имаму'\|'вне-темы', режим: 'поиск'\|'ии', текст, источники: [{id, вид, заголовок, ссылка, текст, арабский, источник, степень, кто_оценил, черновик, версия}], черновик}` |
| ошибки | `400 question\|lang`, `413 size` (тело > 8 КБ), `429 rate` (10/мин и 100/сутки по Алматы с хэша IP), `403 origin`, `503 kb` (база пуста или недоступна) |
| `GET /api/ask/health` | `{ок: true, записей, режим}` |

**Владелец 27.11.2026: выкатываем (режим «поиск», без внешнего ИИ).** `setup-server.sh` ставит `MUGALIM_ASK=1` и грузит
`kb/*.jsonl` (в копии batr-world — `aiustaz/server/kb/`: `spravka.jsonl`, `site.jsonl`). Дополнительно:

| Запрос | Ответ |
|---|---|
| «как читается аят 2:255», «сура Ихлас», «аят аль-Курси» (ru/kk/uz/en; `quran_ref.ссылка_из_вопроса`) | `200 {вид: 'ответ', намерение: 'аят', источники: [{вид: 'коран', ссылка: '2:255', текст: ''}]}` — текста Корана нет: аят показывает приложение из своей копии Tanzil |
| `POST /api/ask/report` `{ответ, причина: неверно\|непонятно\|другое, комментарий?, источники?}` | `200 {ок}` — в `ask_reports` (180 дней): id ответа, причина, обезличенный комментарий, id записей; текста вопроса нет. 5/мин, 30/сутки |
| `POST /api/ask/voice?lang=` тело — аудио ≤ 1,5 МБ | `200 {текст}` — распознаёт служба `mugalim-asr` (127.0.0.1:8033, faster-whisper на CPU, `asr_service.py`); 404 `off` без `MUGALIM_ASK_VOICE=1`; 422 `empty`; 503 `asr` |
| `POST /api/ask/photo?lang=` тело — JPEG/PNG/WebP ≤ 2 МБ | ответ чата + `распознано` (без арабского); OCR — `tesseract` (ara+rus+kaz+eng, stdin→stdout, nice, 25 с); арабский → `quran_ref.сопоставить` (F1 по триграммам, порог 0,55 и отрыв 0,08) → «аят»; 404 `off` без `MUGALIM_ASK_PHOTO=1` |
| `GET /api/ask/health` | `+ {голос, фото}` — клиент показывает 🎤 и 📷 только по ним |

Аудио и фото живут только в памяти запроса и удаляются сразу; в журнал — длительность и итог. Голос и фото включаются
входами workflow `aiustaz-server.yml` (`ask_voice`, `ask_photo` = on|off): `setup-server.sh` ставит флаги, Tesseract
(пакеты дистрибутива) и окружение `/opt/mugalim/asr-venv` + модель (`MUGALIM_ASR_MODEL`, по умолчанию small) — голос
только при ≥ 2 ядрах и ≥ 2 ГБ свободной памяти (иначе флаг выключается сам).

Путь вопроса: классификатор (словари ru/kk/uz/en в `ask.py`, черновик) → `вне-темы` (политика, течения, экстремизм, споры
мазхабов, не-исламское) / тафсир (только запись базы вида «тафсир» с той же «сура:аят», ИИ-тафсира нет) / `к-имаму`
(личный фикх: шаблон «к имаму, в ДУМК, Imam AI» + общие материалы) / поиск PostgreSQL (`tsv` 'russian'/'simple' +
`tsv_simple` для префиксов; порог — доля совпавших слов `MUGALIM_ASK_MIN_SHARE`). Не нашли — `нет-в-базе` и +1 в
`ask_misses` за день (вопрос не храним). Режим `ии` — только при `MUGALIM_ASK_LLM=1` и ключе: обезличенный вопрос +
найденные записи → Claude (SDK `anthropic`, структурированный JSON) → валидатор → иначе откат в `поиск`.

Загрузка базы (на сервере, из `/opt/mugalim/server`, база — `MUGALIM_DATABASE_URL`):
```bash
python -m kb_load --check ../content/kb/spravka.jsonl   # только проверить
python -m kb_load ../content/kb/spravka.jsonl           # загрузить: всё или ничего, upsert по id, версия и sha256
```
nginx (когда владелец решит выкатывать — по образцу `/api/push/`): `location /api/ask/ { client_max_body_size 8k;
limit_except GET POST { deny all; } proxy_pass http://127.0.0.1:8031; … access_log off; }` — журнал доступа выключен
(IP не пишем), `proxy_read_timeout 20s` (ИИ — до 10 с).

## Что хранится (и сколько)

`push_subscriptions` — адрес push-сервиса браузера, ключи шифрования (p256dh, auth), язык, город строкой, конец
расписания; `push_items` — моменты на 30 дней (ключ намаза, местное время, «за N мин», следующий); `push_limits` —
счётчики по хэшу (час); `push_log` — хэш адреса, событие, код ответа, `detail` (диагностика и код отказа, миграция 032) (90 дней); `push_subscriptions.sound` — звук уведомлений (обычный / тихо / азан / такбир). Координат, имени, телефона, IP — нет.
Отписка — удаление сразу (каскад). Подписка, отвергнутая push-сервисом (404/410), — удаляется. Расписание, кончившееся
больше 30 дней назад, — удаляется вместе с подпиской.
«Спросить AI Ustaz»: `kb_entries`, `kb_texts` — база знаний (записи, не люди); `ask_log` — дата, вид ответа, режим,
код причины отката, число источников (90 дней); `ask_misses` — число «не нашли» за день. Текста вопроса и IP нет нигде;
лимиты — хэш IP в `push_limits` (минутные — час, суточные `askd:` — двое суток).
«Сообщить об ошибке»: `feedback` — раздел, цитата, экран, место, текст, версия, язык, тема, устройство, статус и заметка
разбора (кто, когда); контакт — только оставленный, удаляется через 90 дней после закрытия; `feedback_digest` — дата
письма админам. IP и строки браузера нет.

## Запуск локально и тесты

```bash
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest
.venv/bin/python -m pytest -q tests                      # логика без БД (тесты БД пропускаются)
# с настоящим PostgreSQL — своя временная база mugalim_test_<…> создаётся и удаляется в каждом тесте:
MUGALIM_TEST_PG='postgresql://postgres@127.0.0.1:5432/postgres' .venv/bin/python -m pytest -q tests
python3 -m py_compile app.py push.py jobs.py db.py boot.py envnum.py vapid.py prayer.py metals.py rates.py ask.py kb.py kb_load.py ask_media.py quran_ref.py asr_service.py feedback.py
# API вручную (своя база mugalim_dev):
MUGALIM_DATABASE_URL='dbname=mugalim_test_dev' MUGALIM_VAPID_PUBLIC=… MUGALIM_VAPID_PRIVATE=… \
  .venv/bin/python -m uvicorn --app-dir . --factory app:создать_приложение --port 8030
```
Прод-данные и `server/data` тесты не трогают (CLAUDE.md).

## Деплой на сервер BATR (то же, что речевой сервис)

`sudo bash server/deploy/setup-server.sh` (от root, из папки с исходниками) — идемпотентно:
пользователь `mugalim`, код в `/opt/mugalim/server`, venv, роль и база `mugalim` (UTF8) в уже работающем PostgreSQL
через `sudo -u postgres` (нет PostgreSQL — ставит пакет), VAPID-ключи в `/etc/mugalim.env` (600) — только если их нет,
`MUGALIM_VAPID_SUBJECT=https://aiustaz.pro`, службы `mugalim-api` (127.0.0.1:8031) и `mugalim-jobs`, проверка
`/api/push/health` и `/api/push/key` в конце. Миграции применяют сами службы при запуске. Чужие базы не читает.
В облачной сессии не запускать.

### Что ведущему сделать в batr-world (зона другого агента — здесь только инструкция)

1. **Код.** Скопировать `mugalim/server/` → `batr-world/aiustaz/server/` без `tests/`, `.venv/`, `__pycache__/`
   (`rsync -a --delete --exclude tests --exclude .venv --exclude __pycache__ mugalim/server/ batr-world/aiustaz/server/`)
   и положить `aiustaz/server/version.json`: `{"mugalim": "<коммит>", "дата": "…"}`. В `aiustaz/README.md` — строка
   про `aiustaz/server/` (как про `aiustaz/speech/`). Здесь не править — обновлять из mugalim.
2. **Workflow** `.github/workflows/aiustaz-server.yml` — по образцу `aiustaz-speech.yml`: `on: workflow_dispatch` и
   `push` в main по `paths: ['aiustaz/server/**']`, `concurrency: aiustaz-server`; шаги: ключ деплоя (те же секреты
   `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`) → `tar czf /tmp/server.tgz -C aiustaz server` → scp →
   на сервере распаковать во временную папку и `sudo timeout 900 bash "$D/server/deploy/setup-server.sh"`, при
   ошибке — `journalctl -u mugalim-api -u mugalim-jobs -n 40`; проверка места на диске ≥ 1 ГБ (torch не нужен);
   последний шаг — `curl -fsS https://aiustaz.pro/api/push/health` (после строки nginx ниже).
3. **nginx aiustaz.pro** — в `deploy/aiustaz-app.nginx.conf` перед `location / { return 404; }`:
   ```nginx
   # Уведомления о времени намаза (mugalim/server, 127.0.0.1:8031) — только на своём домене. Тело — подписка и
   # расписание на 30 дней (≤ 64 КБ), без координат. Журнал доступа выключен: IP и адреса подписок не пишем.
   location /api/push/ {
       client_max_body_size 64k;
       limit_except GET POST { deny all; }
       proxy_pass http://127.0.0.1:8031;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_read_timeout 30s;
       access_log off;
       add_header Cache-Control "no-store" always;
       add_header X-Content-Type-Options "nosniff" always;
       add_header Content-Security-Policy "frame-ancestors 'none'" always;
       add_header Referrer-Policy "strict-origin-when-cross-origin" always;
       add_header Strict-Transport-Security "max-age=31536000" always;
   }
   ```
   Официальное время намаза (владелец 20.11.2026) — там же, рядом:
   ```nginx
   # Официальное время намаза КЗ/УЗ (mugalim/server/prayer.py, 127.0.0.1:8031): только GET, в запросе — src, id пункта
   # из списка приложения и год (координат нет). Ответ ≈ 18 КБ (gzip ≈ 4 КБ), кэшируется сутки (ETag).
   location = /api/prayer/official {
       limit_except GET { deny all; }
       proxy_pass http://127.0.0.1:8031;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_read_timeout 15s;
       access_log off;
       gzip on;
       gzip_types application/json;
       add_header X-Content-Type-Options "nosniff" always;
       add_header Content-Security-Policy "frame-ancestors 'none'" always;
       add_header Referrer-Policy "strict-origin-when-cross-origin" always;
       add_header Strict-Transport-Security "max-age=31536000" always;
   }
   ```
   (`Cache-Control` и `ETag` ставит сам API — здесь не перебивать.) В тест `test_aiustaz_domain.py` — те же проверки
   защитных заголовков и что `/api/prayer/` есть только у aiustaz.pro. Серверу BATR нужен выход наружу к
   `api.muftyat.kz` и `new.islom.uz` (HTTPS 443) — для службы `mugalim-jobs`.
   (`proxy_pass` без слэша в конце: путь `/api/push/…` уходит как есть.) `/aiustaz/push-sw.js` отдельной строки не
   требует — его уже отдаёт `location /aiustaz/` с `no-cache`. В тест `server/__tests__/test_aiustaz_domain.py` —
   проверку, что в новом location повторены защитные заголовки. **batr.kz** `/api/push/` не отдаёт и не должен.
4. **Сборка приложения** — обычная выкладка `tools/release-batr.sh` (в ней `push-sw.js`; check-dist его пропускает
   по узкому исключению). На batr.kz worker не регистрируется (решает имя хоста).
5. **Проверка после выкатки** (с телефона): aiustaz.pro → «Ещё» → «Уведомления о намазе» → включить → «Проверить
   уведомление». В Actions — `https://aiustaz.pro/api/push/health` → `{"ок":true,"ключ":true}`.

## Настройки (`/etc/mugalim.env`, root, 600)

| Ключ | По умолчанию | Что |
|---|---|---|
| `MUGALIM_DATABASE_URL` | `dbname=mugalim` (unix-сокет, peer) | только своя база |
| `MUGALIM_VAPID_PUBLIC` / `MUGALIM_VAPID_PRIVATE` | создаёт `setup-server.sh` | ключи Web Push (base64url); закрытый — секрет, не менять (подписки станут недействительны) |
| `MUGALIM_VAPID_SUBJECT` | `https://aiustaz.pro` | контакт VAPID (без личной почты) |
| `MUGALIM_PUSH_TICK_SEC` | 20 (5–60) | период цикла отправки |
| `MUGALIM_PUSH_WORKERS` | 8 (1–32) | параллельных отправок |
| `MUGALIM_PUSH_ORIGINS` | `https://aiustaz.pro,https://www.aiustaz.pro` | разрешённые Origin |
| `MUGALIM_PRAYER_FETCH` | 1 (0/1) | скачивать официальные таблицы (0 — API отдаёт только то, что уже в базе) |
| `MUGALIM_PRAYER_TICK_SEC` | 60 (20–3600) | период фонового обновления таблиц |
| `MUGALIM_PRAYER_MAX_DIFF_MIN` | 10 (1–30) | наибольшее расхождение таблицы со своим расчётом; больше — не принимаем |
| `MUGALIM_PRAYER_RECHECK_DAYS` | 7 (1–60) | как часто перепроверять принятую таблицу |
| `MUGALIM_UMUZ_MODEL` | `nuqta` | УМУз: `nuqta` — правило в точке региона (как islom.uz/taqvim), `farq` — Ташкент + differ_minute |
| `MUGALIM_UMUZ_REGIONS_URL` | `https://new.islom.uz/api/v1/regions` | список регионов УМУз (точки) |
| `MUGALIM_METALS_FETCH` | 1 (0/1) | скачивать цены золота и серебра (0 — API отдаёт то, что уже в базе) |
| `MUGALIM_METALS_HOUR` | 11 (0–23) | с какого часа по Алматы выгружать цены за сутки |
| `MUGALIM_METALS_TICK_SEC` | 600 (60–3600) | как часто проверять, пора ли |
| `MUGALIM_METALS_CHECK_PCT` | 5 (0,5–20) | сверка золота ЦБ РФ с НБ РК, % |
| `MUGALIM_METALS_MAX_JUMP_PCT` | 30 (5–90) | наибольший скачок к прошлому дню, % (и для курсов валют) |
| `MUGALIM_RATES_CHECK_PCT` | 3 (0,5–20) | сверка кросс-курсов ЦБ РФ, ЕЦБ, открытого набора с НБ РК (медиана), % |
| `MUGALIM_ASK_DRAFTS` | 1 (0/1) | «Спросить»: показывать записи со статусом «черновик» (всегда с пометкой); 1 — на время запуска среди своих |
| `MUGALIM_ASK_MIN_SHARE` | 0,3 (0,05–1) | порог релевантности: доля значимых слов вопроса, найденных в записи |
| `MUGALIM_FEEDBACK_DIGEST` | 1 (0/1) | письмо админам о новых сообщениях об ошибках раз в сутки (mugalim-jobs) |
| `MUGALIM_ASK_ORIGINS` | `https://aiustaz.pro,https://www.aiustaz.pro` | разрешённые Origin для `/api/ask/` |
| `MUGALIM_ASK_LLM` | 0 (0/1) | режим «ии» — только по решению владельца (вопрос свободным текстом уходит во внешний ИИ) |
| `ANTHROPIC_API_KEY` | — | ключ Claude API (секрет; только здесь, не в git и не в журнал); без него — режим «поиск» |
| `MUGALIM_ASK_MODEL` | `claude-opus-5-5` | модель для режима «ии» |

Лицензии: pywebpush и py-vapid — MPL-2.0 (без изменений), psycopg — LGPL-3.0 (библиотека без изменений), adhanpy —
MIT (своя проверка официального времени; округление — своё), остальное — MIT/BSD/Apache (`licenses/README.md`, раздел «Сервер AI Ustaz»; экран «Лицензии»).
