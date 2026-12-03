"""Своя статистика посещений AI Ustaz: приём событий от приложения и итоги для админки.

Владелец 27.11.2026: «На админ панели первая страница должно быть показ статистики. Сколько человек зашло, сколько
человек пользовались, какие страницы смотрели, сколько времени находились на сайте… начнем уже фиксировать людей».
Владелец 30.11.2026 (закрытое тестирование Google Play, TWA pro.aiustaz.app): «Мне нужна полная информация. Актуальная,
полная: сколько людей зашли, сколько скачали приложение с сайта, сколько пользуются, что смотрят. Всё это — в админ
панели. Потом определение по IP… чтобы мы знали, из каких городов, стран люди заходят» → страна и город по IP
(server/geo.py, своя база DB-IP на сервере), источник открытия (сайт / с сайта (PWA) / Google Play (TWA)), установки,
действия (проверка голосом, «Страницами»), 8 языков, онлайн, вчера, удержание D30, разделы, чат, CSV (миграция 028).
Владелец 29.11.2026 (вместо тега Google Analytics — его НЕ ставим: правила проекта, QML, «трекинга нет» в анкетах
магазинов): «Ок делай 3 пункта» → «Откуда пришли» (группа источника: google, instagram, … или домен второго уровня
другого сайта; прямой заход) и «Кампании (UTM)» (utm_source / utm_medium / utm_campaign) за период; iPhone-приложение
в «как открыли» (миграция 030). Добавка владельца 29.11.2026: «нужно добавить вчера, этот месяц и выбор периода» →
сводка за любые даты с … по … (≤ 366 дней); «вернувшиеся» за период — устройства, которые в периоде открывали AI Ustaz
не в свой первый день (раньше за 7/30 дней выходил 0: считалось «посетители − новые»).
Владелец 02.12.2026 (по снимку «Админ-панель → Статистика»): «можем ли сюда добавить установки с Apple и активные
клиенты? Сколько активных людей, то есть каждый день пользуется?» → установки iPhone-приложения (App Store) — как Google
Play: первое открытие в оболочке ios-app/ (app_shell 'ios'), таблица stats_installs_ios (миграция 034); блок «Активные
пользователи» (сводка['активные']): активные сегодня (DAU), в среднем за день за 7 полных дней, WAU, MAU, «каждый день»
(7 из 7 полных дней), «постоянные» (4+ из 7), липкость (DAU/MAU), «вернулись на 2-й день» (D1: новые вчера → сегодня) и
через неделю (D7: новые 7 дней назад → сегодня), DAU по дням за 30 дней. Устройство — тот же анонимный sid, сутки — Алматы.
Владелец 02.12.2026 (по админке: «Активные сегодня 60, за месяц 489, каждый день 0, вернулись на 2-й день 0%»): «Реально
100 человек пользуются?» → на предложение «1) отсеять ботов и наши автоматические проверки; 2) показывать, откуда открыли —
браузер, встроенный браузер мессенджера, установленное приложение» — «Да» (миграция 035):
  1) автоматы (вид_автомата: боты и предпросмотры ссылок по строке браузера, безголовые браузеры — HeadlessChrome,
     Playwright, puppeteer, Lighthouse; флаг клиента wd — navigator.webdriver) в «людей» не пишутся вовсе: ни в устройства,
     ни в активные дни, сеансы, установки, просмотры и время — только в stats_auto (сеанс в день и вид); в админке —
     мелкой строкой «отсеяно автоматических заходов: N за период»;
  2) «откуда открыли» (ВХОДЫ): browser — браузер, inapp — встроенный браузер мессенджера или соцсети (приложение_ua:
     WhatsApp, Instagram, Facebook — FBAN/FBAV, Telegram, TikTok, Line, Snapchat, other — WebView другого приложения
     Android), pwa — значок с сайта, twa — Google Play, ios — App Store; сегодня и за 7 дней — людей, новых и вернувшихся
     хотя бы раз на другой день (у встроенных браузеров своё хранилище — почти каждое открытие ссылки = «новое устройство»);
  3) честное «вернулись на 2-й день» по установленным (pwa / twa / ios — номер устройства стабильный): поставили (первое
     открытие приложения) в день X → открыли снова в день X+1.
  Строку User-Agent по-прежнему не храним: сервер смотрит на неё в памяти при приёме, в базу — только вывод. Прошлое
  пересчитать нельзя (строки браузера в сырых сеансах нет) — отсев и «откуда открыли» действуют с ОТСЕВ_С.
Дизайн и приватность — docs/дизайн/12-админка-и-статистика.md. CLAUDE.md: без рекламы и рекламного трекинга, без
сторонней аналитики, данные пользователей не продаём и не передаём; база — на сервере в РК.

Что приходит (POST /api/stats/e, только с aiustaz.pro; клиент — app/src/stats/stats.ts):
  {v: 1, sid, sess, lang, dev, os, st: 0|1, src?: 'web'|'pwa'|'twa'|'ios', ref, ver, utm?: {s?, m?, c?}, wd?: 1,
   ev: [{t: 'o'|'v'|'b'|'i'|'a', s?: 'quran/sura', n?: 2, d?: 30}]}
  wd: 1 — navigator.webdriver === true (автоматизированный браузер; 02.12.2026); клиент шлёт поле только тогда, у людей
  его нет. Заголовок User-Agent запроса сервер сводит в памяти к выводу: вид_автомата (→ stats_auto, не в людей) и
  приложение_ua (встроенный браузер → stats_sessions.inapp); саму строку не хранит.
  sid — случайный анонимный id устройства (localStorage), sess — id сеанса (новый после 30 мин тишины);
  t: 'o' — открытие, 'v' — просмотр экрана s (путь экрана латиницей из routes.ts, n — номер суры/хадиса/урока),
  'b' — пульс раз в 30 с, пока страница видна: d секунд (≤ 60) на экране s; 'i' — браузер сообщил «установлено»
  (appinstalled); 'a' — действие s из ДЕЙСТВИЯ (check — проверка чтения голосом, pages — сура «Страницами»).
  src — как открыли: web (вкладка браузера), pwa (с экрана телефона, start_url ?source=pwa), twa (Google Play),
  ios (iPhone-приложение, оболочка ios-app/ — в базе source 'web' + app_shell 'ios', ограничение 028 не меняем).
Установки (одно устройство — один раз каждого вида): pwa — первое открытие с экрана телефона или appinstalled; twa —
  первое открытие приложения из Google Play (stats_installs, 028); ios — первое открытие iPhone-приложения
  (stats_installs_ios, 034). В итогах stats_daily — metric 'install', key 'pwa' | 'twa' | 'ios'.
  ref — откуда пришли: ГРУППА источника (группа_источника; клиент app/src/stats/referrer.ts сводит document.referrer к
  группе на устройстве; старые клиенты присылали домен — сервер сводит его сам). Полного адреса и параметров поиска нет.
  utm — метки ссылки (s — utm_source, m — utm_medium, c — utm_campaign): метка_utm — нижний регистр, [a-z0-9_.-], ≤ 64.
  ref и utm приходят только в первом пакете после загрузки страницы.
Место: страна (ISO) и город — по IP на нашем сервере (geo.ЧитательГео; IP от своего nginx в X-Real-IP), сохраняем
ТОЛЬКО страну и город сеанса. Чего НЕ храним: IP (только хэш на минуту для лимита — как у push), cookie, строку
User-Agent, координаты, содержимое экранов, текст поиска. Ответ — 204 без тела. Лимиты: 60 запросов в минуту с IP,
30 — на устройство.

Контракт:
  разобрать(данные) -> Пакет  (исключение ОшибкаСтатистики(код) — неверный формат)
  день_алматы(мс) -> date
  ХранилищеСтатистики(хранилище, гео=None) — поверх db.Хранилище (соединение и лимиты); гео — geo.ЧитательГео (состояние)
    .принять(пакет, сейчас_мс, место=geo.НЕТ_МЕСТА) — всё одной транзакцией
    .подвести_день(день) — суточные итоги stats_daily из сырых событий (повторный вызов перезаписывает день)
    .подвести_недостающие(сейчас_мс) -> int — вчера, сегодня и дни с событиями без итогов
    .сводка(дней, сейчас_мс, с_дня=None, по_дня=None) -> dict — для первой страницы админки (admin.py); период — последние
      дней по сегодня или даты с_дня … по_дня (по Алматы, ≤ 366 дней; сырые разрезы — только за последние 90 дней).
      Поля 02.12.2026 (ответ GET /api/admin/stats):
        установки / установкиВсего: {pwa, twa, ios} — за период / за всё время; ряд[i].ios — установки iPhone за день;
        активные (всегда от сегодня, не от периода): день (DAU сегодня), вчера, неделя (WAU, 7 дней с сегодня),
          месяц (MAU, 30 дней с сегодня), постоянные (≥ 4 дня из 30), постоянныйДней, среднееЗаДень и регулярность (как
          прежде: среднее DAU за 30 дней и оно / MAU, %) и новые:
          окно7 {с, по, дней} — 7 полных дней (вчера и 6 до него; дней — сколько из них после начала сбора),
          среднее7 — среднее DAU за дни окна7, каждыйДень — устройства, активные во все 7 дней окна7,
          постоянные7 — активные ≥ 4 дней из окна7, липкость — DAU/MAU, % (= регулярность),
          d1 {сегодня, вчера}: {день — день прихода, новых, вернулись} — новые в день прихода, открывшие на следующий день
            (сегодня: новые вчера → сегодня, день ещё идёт; вчера: новые позавчера → вчера),
          d7 {сегодня, вчера} — то же через 7 дней (новые 7 дней назад → сегодня; 8 дней назад → вчера),
          поДням [{день, активные}] — DAU за 30 дней по сегодня (сырые stats_active),
          d1Установленные (035) {сегодня, вчера}: {день, новых, вернулись} — поставили приложение (pwa / twa / ios) в день
            → открыли на следующий; за7 {с, по, новых, вернулись} — то же по дням установки с … по … (у всех день X+1 прошёл).
      Поля 02.12.2026 (035):
        автоматы: {с, заходов, устройств, поВидам {webdriver|headless|bot|preview|empty: заходов}, сегодня} — отсеянные
          автоматические заходы за период (заход — сеанс в день); с — с какого дня отсев действует (ОТСЕВ_С);
        откудаОткрыли: {с, сегодня, '7', приложения7} — по ВХОДЫ (сегодня; 7 дней по сегодня) и по приложениям встроенных
          браузеров (7 дней): [{ключ, люди, новые, вернулись, сеансы}]; люди — устройства с сеансом в окне, новые — сеанс
          в первый день устройства, вернулись — устройство открывало AI Ustaz хотя бы в 2 разных дня (сырые 90 дней).
    .csv(дней, сейчас_мс, вид='days'|'full', с_дня=None, по_дня=None) -> str — выгрузка суточных итогов (/api/admin/stats.csv)
    .дозаполнить_группы() -> int — группа источника для сеансов до миграции 030 (из прежнего столбца ref)
  группа_источника(строка) -> str — домен или группа → группа (ГРУППЫ_ИСТОЧНИКОВ или домен второго уровня)
  метка_utm(строка) -> str — UTM-метка в нашем виде ('' — нет)
  вид_автомата(user_agent) -> str — '' (человек) | 'empty' | 'preview' | 'headless' | 'bot' (035)
  приложение_ua(user_agent) -> str — '' (обычный браузер) | приложение встроенного браузера из ПРИЛОЖЕНИЯ_ВХОДА (035)
    .убрать_старое(сейчас_мс) -> dict — сырые события старше 90 дней (итоги остаются)
  register(app, *, статистика, хранилище, ключ_лимита, место_запроса=None, часы, источники) — маршрут POST /api/stats/e;
    место_запроса(запрос) -> geo.Место (app.py: IP из X-Real-IP своего nginx → geo.ЧитательГео.найти)
"""
from __future__ import annotations

import hashlib
import json
import re
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Callable

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from geo import НЕТ_МЕСТА, Место

ПОЯС = timezone(timedelta(hours=5))          # сутки — по Алматы (CLAUDE.md)
ХРАНИТЬ_ДНЕЙ = 90
МАКС_ТЕЛО = 8 * 1024
МАКС_СОБЫТИЙ = 60
МАКС_ПУЛЬС = 60                              # секунд в одном пульсе (клиент шлёт 30)
МАКС_СЕКУНД_ЗА_ЗАПРОС = 90                   # клиент шлёт пачку раз в 30 с; копить больше — не верим
ID = re.compile(r'^[A-Za-z0-9_-]{16,32}$')
ЭКРАН = re.compile(r'^[a-z0-9/-]{0,40}$')
ИСТОЧНИК_ПЕРЕХОДА = re.compile(r'^[a-z0-9.-]{0,40}$')
ВЕРСИЯ = re.compile(r'^[A-Za-z0-9._-]{0,20}$')
# Все 8 языков интерфейса (025, 28.11.2026). В старый столбец lang (007) проходят только первые 4 — остальные в lang_tag (028).
ЯЗЫКИ = ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur')
ЯЗЫКИ_007 = ('ru', 'kk', 'uz', 'en')
ИСТОЧНИКИ = ('web', 'pwa', 'twa')
# Источник в отчётах: iPhone-приложение — отдельно (app_shell 030), остальное — source (028).
_ИСТОЧНИК_SQL = "CASE WHEN app_shell = 'ios' THEN 'ios' ELSE source END"
МАКС_ПЕРИОД_ДНЕЙ = 366
# «Откуда пришли» (владелец 29.11.2026): группы источника. Порядок проверки хостов важен только для читаемости — шаблоны
# не пересекаются. 'app' — другое приложение Android (реферер android-app://…), 'other' — адрес без домена (IP и т. п.).
ГРУППЫ_ИСТОЧНИКОВ = ('direct', 'google', 'yandex', 'bing', 'instagram', 'facebook', 'whatsapp', 'telegram', 'tiktok',
                     'youtube', 'vk', 'batr.kz', 'app', 'other')
_ХОСТЫ_ГРУПП: tuple[tuple[str, re.Pattern], ...] = (
    ('google', re.compile(r'(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$')),
    ('yandex', re.compile(r'(^|\.)(yandex\.[a-z]{2,3}(\.[a-z]{2})?|ya\.ru|dzen\.ru)$')),
    ('bing', re.compile(r'(^|\.)bing\.com$')),
    ('instagram', re.compile(r'(^|\.)(instagram\.com|ig\.me)$')),
    ('facebook', re.compile(r'(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$')),
    ('whatsapp', re.compile(r'(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$')),
    ('telegram', re.compile(r'(^|\.)(t\.me|telegram\.org|telegram\.me)$')),
    ('tiktok', re.compile(r'(^|\.)tiktok\.com$')),
    ('youtube', re.compile(r'(^|\.)(youtube\.com|youtu\.be)$')),
    ('vk', re.compile(r'(^|\.)(vk\.com|vk\.ru|vk\.me|vkontakte\.ru)$')),
    ('batr.kz', re.compile(r'(^|\.)batr\.kz$')),
)
_СВОЙ_ХОСТ = re.compile(r'(^|\.)aiustaz\.pro$')
_ХОСТ = re.compile(r'^[a-z0-9-]+(\.[a-z0-9-]+)+$')
# Домены второго уровня у национальных зон (bbc.co.uk, kaspi.com.kz → берём три части).
_ВТОРОЙ_УРОВЕНЬ = frozenset({'com', 'co', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'go', 'mil', 'nic'})
МАКС_UTM = 64
# «Пришли и остались» (владелец 29.11.2026: «Важно сколько зашло и сколько людей потом пользуются постоянно!»): окна
# возврата в днях после первого дня устройства (день 0, по Алматы). D1 — на следующий день; D7 — хотя бы раз на второй
# неделе (дни 7–13); D30 — хотя бы раз в неделю после 30 дней (дни 30–36). Устройство учитывается, только когда его окно
# целиком прошло (последний день окна < сегодня), иначе — «ещё рано».
ОКНА_ВОЗВРАТА = {'d1': (1, 1), 'd7': (7, 13), 'd30': (30, 36)}
ПОСТОЯННЫЙ_ДНЕЙ = 4          # постоянный пользователь — активен за последние 30 дней в ≥ 4 разных дня
НЕДЕЛЬ_КОГОРТ = 8
ДЕЙСТВИЯ = ('check', 'pages')
ОНЛАЙН_МС = 5 * 60_000
# Разделы приложения для «Что смотрят» (пути экранов — app/src/engine/routes.ts ПУТИ); остальное — 'other'.
РАЗДЕЛЫ: tuple[tuple[str, tuple[str, ...]], ...] = (
    ('home', ('',)),
    ('quran', ('quran', 'quran/sura', 'quran/check')),
    ('hadith', ('hadith', 'hadith/list', 'hadith/item')),
    ('dhikr', ('dhikr', 'dua', 'dhikr/item')),
    ('tajweed', ('course', 'lesson', 'lesson0', 'how', 'makharij', 'makharij/letter')),
    ('namaz', ('namaz', 'namaz/section')),
    ('prayer', ('prayer', 'prayer-city', 'notifications')),
    ('zakat', ('zakat',)),
    ('qibla', ('qibla',)),
    ('ask', ('ask',)),
    ('install', ('install',)),
    # Викторина и конкурс приглашений (владелец 29.11.2026: «Должны быть соревнования… вопросы по исламу»).
    ('game', ('quiz', 'quiz/leaders', 'invite')),
)
_РАЗДЕЛ_SQL = 'CASE ' + ' '.join(f"WHEN screen IN ({', '.join(repr(э) for э in экраны)}) THEN '{к}'" for к, экраны in РАЗДЕЛЫ) \
    + " ELSE 'other' END"
_ЯЗЫК_SQL = 'COALESCE(lang_tag, lang)'
_ГРУППА_SQL = "COALESCE(ref_group, 'direct')"
УСТРОЙСТВА = ('phone', 'tablet', 'desktop')
СИСТЕМЫ = ('android', 'ios', 'windows', 'mac', 'linux', 'other')

# ───── Автоматы и «откуда открыли» (владелец 02.12.2026: «Реально 100 человек пользуются?» → «Да»; миграция 035) ─────
ОТСЕВ_С = date(2026, 12, 2)    # раньше строку браузера не смотрели — прошлые заходы пересчитать нельзя
ВИДЫ_АВТОМАТА = ('webdriver', 'headless', 'bot', 'preview', 'empty')
# Предпросмотры ссылок мессенджеров и соцсетей: сервер приложения забирает страницу, чтобы показать карточку ссылки.
# WhatsApp: предпросмотр — «WhatsApp/2.23… A» без Mozilla; встроенный браузер — обычная строка с «WhatsApp» внутри.
_UA_ПРЕДПРОСМОТР = re.compile(
    r'^WhatsApp/|facebookexternalhit|facebookcatalog|meta-externalagent|TelegramBot|Twitterbot|Slackbot|Discordbot|'
    r'LinkedInBot|SkypeUriPreview|vkShare|Pinterestbot|redditbot|Embedly|Iframely|Viber/|Google-PageRenderer|Snap URL Preview',
    re.I)
# Безголовые и управляемые браузеры: наши проверки (Playwright, puppeteer), Lighthouse / PageSpeed, Selenium.
_UA_БЕЗГОЛОВЫЙ = re.compile(r'HeadlessChrome|Headless|Playwright|puppeteer|PhantomJS|Lighthouse|PageSpeed|PTST/|Selenium|'
                            r'webdriver|jsdom|Cypress', re.I)
# Поисковики, сканеры, мониторинг, HTTP-библиотеки. «bot» — как слово/имя (Googlebot/, YandexBot, bingbot), но не
# CUBOT (марка телефонов Android).
_UA_БОТ = re.compile(r'(?<!cu)bot(?![a-z])|crawl|spider|slurp|scrap|archiver|uptime|pingdom|statuscake|monitoring|'
                     r'Google-InspectionTool|AdsBot|Mediapartners|^curl/|^Wget|python-requests|python-urllib|aiohttp|httpx|'
                     r'Go-http-client|node-fetch|undici|axios/|^okhttp/|^Java/|libwww|HttpClient', re.I)
# «Откуда открыли»: browser — браузер; inapp — встроенный браузер приложения (мессенджер, соцсеть); pwa — значок с сайта;
# twa — Google Play; ios — App Store (iPhone-приложение).
ВХОДЫ = ('browser', 'inapp', 'pwa', 'twa', 'ios')
# «Устройства» и «Много пользуются» (владелец 03.12.2026, «Да, делай все три»).
УСТРОЙСТВ_В_СПИСКЕ = 100
ПОРОГИ_МИНУТ = (1, 10, 30)   # корзины за сутки: < 1 мин, 1–10, 10–30, 30+
УСЕРДНЫЙ_МИНУТ = 10          # «много пользуются»: ≥ 10 минут в день…
УСЕРДНЫЙ_ДНЕЙ = 4            # …хотя бы 4 дня из 7 полных


def метка_устройства(sid: str) -> str:
    """Метка устройства для админки: первые 8 знаков sha256 от sid (сам sid наружу не выходит)."""
    return hashlib.sha256(('aiustaz-device:' + sid).encode()).hexdigest()[:8]

ПРИЛОЖЕНИЯ_ВХОДА = ('whatsapp', 'instagram', 'facebook', 'telegram', 'tiktok', 'line', 'snapchat', 'other')
_UA_ПРИЛОЖЕНИЯ: tuple[tuple[str, re.Pattern], ...] = (
    ('instagram', re.compile(r'\bInstagram\b', re.I)),
    ('facebook', re.compile(r'FBAN/|FBAV/|FB_IAB|FBIOS|FB4A|\[FB|MessengerForiOS|MessengerLite|FBMD/')),
    ('whatsapp', re.compile(r'WhatsApp', re.I)),
    ('telegram', re.compile(r'Telegram', re.I)),
    ('tiktok', re.compile(r'musical_ly|BytedanceWebview|TikTok|trill_\d|ByteLocale', re.I)),
    ('line', re.compile(r'\bLine/\d')),
    ('snapchat', re.compile(r'Snapchat', re.I)),
)
_UA_WEBVIEW = re.compile(r'Android.*; wv\)')
_ВХОД_SQL = ("CASE WHEN app_shell = 'ios' THEN 'ios' WHEN source IN ('pwa', 'twa') THEN source "
             "WHEN inapp <> '' THEN 'inapp' ELSE 'browser' END")


class ОшибкаСтатистики(ValueError):
    def __init__(self, код: str) -> None:
        super().__init__(код)
        self.код = код


@dataclass(frozen=True)
class Событие:
    вид: str              # 'o' | 'v' | 'b' | 'i' | 'a'
    экран: str = ''
    номер: int | None = None
    секунд: int = 0


@dataclass
class Пакет:
    sid: str
    сеанс: str
    язык: str
    устройство: str
    система: str
    установлено: bool
    откуда: str
    версия: str
    события: list[Событие] = field(default_factory=list)
    источник: str = ''    # 'web' | 'pwa' | 'twa' | '' (старый клиент)
    группа: str = 'direct'                 # группа источника (группа_источника)
    utm: tuple[str, str, str] = ('', '', '')  # utm_source, utm_medium, utm_campaign
    оболочка: str = ''    # 'ios' — iPhone-приложение (src 'ios'), иначе ''
    webdriver: bool = False   # wd: 1 — navigator.webdriver (035)
    автомат: str = ''     # вид из ВИДЫ_АВТОМАТА — не человек (ставит register по wd и строке браузера), '' — человек
    приложение: str = ''  # встроенный браузер из ПРИЛОЖЕНИЯ_ВХОДА (по строке браузера), '' — обычный браузер

    @property
    def просмотров(self) -> int:
        return sum(1 for с in self.события if с.вид == 'v')

    @property
    def секунд(self) -> int:
        return min(МАКС_СЕКУНД_ЗА_ЗАПРОС, sum(с.секунд for с in self.события if с.вид == 'b'))


def день_алматы(мс: int) -> date:
    return datetime.fromtimestamp(мс / 1000, tz=ПОЯС).date()


def _строка(данные: dict, ключ: str, шаблон: re.Pattern, по_умолчанию: str = '') -> str:
    з = данные.get(ключ, по_умолчанию)
    if not isinstance(з, str) or not шаблон.match(з):
        raise ОшибкаСтатистики(ключ)
    return з


def _откуда(з: object) -> str:
    """Источник перехода в прежнем столбце ref (007): метка как пришла (группа или домен), свой домен и пусто → ''."""
    if not isinstance(з, str):
        return ''
    з = з.strip().lower()[:40]
    if з.startswith('www.'):
        з = з[4:]
    if з in ('aiustaz.pro', 'direct') or not ИСТОЧНИК_ПЕРЕХОДА.match(з):
        return ''
    return з


def группа_источника(з: object) -> str:
    """Группа источника (как app/src/stats/referrer.ts группаХоста): instagram.com, l.instagram.com → 'instagram';
    www.google.kz → 'google'; свой домен и пусто → 'direct'; другой сайт → домен второго уровня (news.example.com →
    example.com, kaspi.com.kz → kaspi.com.kz); готовая группа ('google', 'app', …) — как есть."""
    if not isinstance(з, str):
        return 'direct'
    х = з.strip().lower().rstrip('.')
    if х.startswith('www.'):
        х = х[4:]
    if not х:
        return 'direct'
    if х in ГРУППЫ_ИСТОЧНИКОВ:
        return х
    if len(х) > 253 or not _ХОСТ.match(х):
        return 'other'
    if _СВОЙ_ХОСТ.search(х):
        return 'direct'
    for группа, шаблон in _ХОСТЫ_ГРУПП:
        if шаблон.search(х):
            return группа
    части = х.split('.')
    if all(ч.isdigit() for ч in части):
        return 'other'          # IP-адрес: не домен
    if len(части) >= 3 and len(части[-1]) == 2 and части[-2] in _ВТОРОЙ_УРОВЕНЬ:
        return '.'.join(части[-3:])[:40]
    return '.'.join(части[-2:])[:40]


def метка_utm(з: object) -> str:
    """UTM-метка: нижний регистр, пробелы → «_», только [a-z0-9_.-], не длиннее 64 (как app/src/stats/referrer.ts)."""
    if not isinstance(з, str):
        return ''
    т = re.sub(r'\s+', '_', з.strip().lower())
    return re.sub(r'[^a-z0-9_.-]', '', т)[:МАКС_UTM]


def вид_автомата(ua: object) -> str:
    """Автомат по строке браузера (владелец 02.12.2026: «отсеять ботов и наши автоматические проверки»): '' — похоже на
    человека; 'empty' — строки нет (браузер всегда её шлёт); 'preview' — предпросмотр ссылки мессенджера или соцсети;
    'headless' — безголовый или управляемый браузер; 'bot' — поисковик, сканер, мониторинг, HTTP-библиотека.
    Встроенные браузеры приложений (Instagram, FBAN/FBAV, WhatsApp внутри обычной строки) — люди, не автоматы."""
    if not isinstance(ua, str) or not ua.strip():
        return 'empty'
    if _UA_ПРЕДПРОСМОТР.search(ua):
        return 'preview'
    if _UA_БЕЗГОЛОВЫЙ.search(ua):
        return 'headless'
    if _UA_БОТ.search(ua):
        return 'bot'
    return ''


def приложение_ua(ua: object) -> str:
    """Встроенный браузер приложения по строке браузера: 'instagram', 'facebook' (FBAN/FBAV, Messenger), 'whatsapp',
    'telegram', 'tiktok', 'line', 'snapchat'; 'other' — WebView другого приложения Android («; wv)»); '' — обычный браузер.
    У встроенного браузера своё хранилище, часто очищаемое: почти каждое открытие ссылки — «новое устройство»."""
    if not isinstance(ua, str):
        return ''
    for имя, шаблон in _UA_ПРИЛОЖЕНИЯ:
        if шаблон.search(ua):
            return имя
    return 'other' if _UA_WEBVIEW.search(ua) else ''


def отметить_по_ua(п: Пакет, ua: object) -> Пакет:
    """Вывод из строки браузера и флага wd — в пакет (саму строку не сохраняем): автомат или встроенный браузер."""
    п.автомат = вид_автомата(ua) or ('webdriver' if п.webdriver else '')
    п.приложение = '' if п.автомат else приложение_ua(ua)
    return п


def разобрать(данные: object) -> Пакет:
    if not isinstance(данные, dict) or данные.get('v') != 1:
        raise ОшибкаСтатистики('body')
    лишние = set(данные) - {'v', 'sid', 'sess', 'lang', 'dev', 'os', 'st', 'src', 'ref', 'ver', 'ev', 'utm', 'wd'}
    if лишние:
        raise ОшибкаСтатистики('extra')
    sid = _строка(данные, 'sid', ID)
    сеанс = _строка(данные, 'sess', ID)
    язык = данные.get('lang')
    язык = язык if язык in ЯЗЫКИ else '-'
    устройство = данные.get('dev')
    устройство = устройство if устройство in УСТРОЙСТВА else '-'
    система = данные.get('os')
    система = система if система in СИСТЕМЫ else 'other'
    версия = _строка(данные, 'ver', ВЕРСИЯ, '')
    события_сырые = данные.get('ev')
    if not isinstance(события_сырые, list) or not 1 <= len(события_сырые) <= МАКС_СОБЫТИЙ:
        raise ОшибкаСтатистики('ev')
    события: list[Событие] = []
    for с in события_сырые:
        if not isinstance(с, dict) or set(с) - {'t', 's', 'n', 'd'}:
            raise ОшибкаСтатистики('ev')
        вид = с.get('t')
        if вид not in ('o', 'v', 'b', 'i', 'a'):
            raise ОшибкаСтатистики('ev')
        экран = с.get('s', '')
        if not isinstance(экран, str) or not ЭКРАН.match(экран):
            raise ОшибкаСтатистики('screen')
        if вид == 'a' and экран not in ДЕЙСТВИЯ:
            raise ОшибкаСтатистики('action')
        if вид == 'i':
            экран = ''
        номер = с.get('n')
        if номер is not None and (not isinstance(номер, int) or isinstance(номер, bool) or not 0 <= номер <= 100000):
            raise ОшибкаСтатистики('n')
        секунд = с.get('d', 0)
        if not isinstance(секунд, int) or isinstance(секунд, bool) or not 0 <= секунд <= МАКС_ПУЛЬС:
            raise ОшибкаСтатистики('d')
        события.append(Событие(вид, экран, номер if вид == 'v' else None, секунд if вид == 'b' else 0))
    источник = данные.get('src', '')
    оболочка = ''
    if источник == 'ios':
        источник, оболочка = 'web', 'ios'
    источник = источник if источник in ИСТОЧНИКИ else ''
    метки = данные.get('utm', {})
    if not isinstance(метки, dict) or set(метки) - {'s', 'm', 'c'} or any(
            not isinstance(з, str) or len(з) > 200 for з in метки.values()):
        raise ОшибкаСтатистики('utm')
    utm = (метка_utm(метки.get('s', '')), метка_utm(метки.get('m', '')), метка_utm(метки.get('c', '')))
    сырое_ref = данные.get('ref')
    return Пакет(sid, сеанс, язык, устройство, система, данные.get('st') in (1, True), _откуда(сырое_ref),
                 версия, события, источник, группа_источника(сырое_ref if isinstance(сырое_ref, str) else ''), utm, оболочка,
                 webdriver=данные.get('wd') in (1, True))


def _вр(мс: int) -> datetime:
    return datetime.fromtimestamp(мс / 1000, tz=timezone.utc)


def когорты_возврата(с, сегодня: date, группа_sql: str, от: date, до: date) -> dict[str, dict]:
    """Новые устройства с первым днём от … до (по Алматы), сгруппированные группа_sql ('TRUE' — одной группой «всё»):
    {ключ: {пришло, d1|d7|d30: {срокПрошёл, вернулись}}}. срокПрошёл — у кого окно возврата целиком позади (последний
    день окна < сегодня); вернулись — из них были активны хотя бы в один день окна. Сырые дни (stats_active) — 90 дней."""
    поля = []
    for к, (а, б) in ОКНА_ВОЗВРАТА.items():
        поля.append(f'count(*) FILTER (WHERE d.first_day + {б} < %(сегодня)s)')
        поля.append(f"""count(*) FILTER (WHERE d.first_day + {б} < %(сегодня)s AND EXISTS (SELECT 1 FROM stats_active a
                         WHERE a.sid = d.sid AND a.day >= d.first_day + {а} AND a.day <= d.first_day + {б}))""")
    строки = с.execute(
        f"""SELECT {группа_sql}, count(*), {', '.join(поля)} FROM stats_devices d
            WHERE d.first_day >= %(от)s AND d.first_day <= %(до)s GROUP BY 1""",
        {'сегодня': сегодня, 'от': от, 'до': до}).fetchall()
    итог: dict[str, dict] = {}
    for р in строки:
        ключ = 'всё' if р[0] is True else (р[0].isoformat() if isinstance(р[0], date) else str(р[0]))
        з: dict = {'пришло': int(р[1])}
        for i, к in enumerate(ОКНА_ВОЗВРАТА):
            з[к] = {'срокПрошёл': int(р[2 + 2 * i]), 'вернулись': int(р[3 + 2 * i])}
        итог[ключ] = з
    return итог


def медиана(числа: list[int]) -> int:
    if not числа:
        return 0
    с = sorted(числа)
    п = len(с) // 2
    return с[п] if len(с) % 2 else (с[п - 1] + с[п]) // 2


class ХранилищеСтатистики:
    """Статистика в той же базе mugalim (db.Хранилище даёт соединение со стражем boot.py)."""

    def __init__(self, хранилище, гео=None) -> None:
        self._х = хранилище
        self._гео = гео

    def _с(self):
        return self._х.соединение()

    # ───────────── приём ─────────────
    def принять(self, п: Пакет, сейчас: int, место: Место = НЕТ_МЕСТА) -> None:
        день = день_алматы(сейчас)
        момент = _вр(сейчас)
        язык_007 = п.язык if п.язык in ЯЗЫКИ_007 else '-'
        язык_тег = п.язык if п.язык in ЯЗЫКИ else None
        if п.автомат in ВИДЫ_АВТОМАТА:
            # Автомат (035): в «людей» не пишем ничего — ни устройства, ни дня, ни сеанса, ни установки; только отметку.
            with self._с() as с:
                с.execute(
                    """INSERT INTO stats_auto (day, sess, sid, kind) VALUES (%s, %s, %s, %s)
                       ON CONFLICT (day, sess) DO UPDATE SET hits = stats_auto.hits + 1""",
                    (день, п.сеанс, п.sid, п.автомат))
            return
        вход = п.приложение if п.приложение in ПРИЛОЖЕНИЯ_ВХОДА else ''
        with self._с() as с:
            с.execute(
                """INSERT INTO stats_devices (sid, first_day, last_day) VALUES (%s, %s, %s)
                   ON CONFLICT (sid) DO UPDATE SET last_day = GREATEST(stats_devices.last_day, EXCLUDED.last_day)""",
                (п.sid, день, день),
            )
            с.execute('INSERT INTO stats_active (day, sid) VALUES (%s, %s) ON CONFLICT DO NOTHING', (день, п.sid))
            # Сеанс чужого устройства не трогаем (тот же id сеанса с другим sid — подделка или сбой клиента).
            # Место и источник — первые непустые за сеанс (IP мог смениться: Wi-Fi → мобильная сеть).
            с.execute(
                """INSERT INTO stats_sessions (id, sid, day, started_at, last_at, seconds, views, lang, device, os, standalone, ref, ver,
                                               lang_tag, source, country, city, city_ru,
                                               ref_group, utm_source, utm_medium, utm_campaign, app_shell, inapp)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (id) DO UPDATE SET
                     last_at = EXCLUDED.last_at,
                     seconds = LEAST(stats_sessions.seconds + EXCLUDED.seconds,
                                     GREATEST(0, EXTRACT(EPOCH FROM (EXCLUDED.last_at - stats_sessions.started_at))::int + 60)),
                     views = stats_sessions.views + EXCLUDED.views,
                     standalone = stats_sessions.standalone OR EXCLUDED.standalone,
                     lang = CASE WHEN EXCLUDED.lang <> '-' THEN EXCLUDED.lang ELSE stats_sessions.lang END,
                     lang_tag = COALESCE(EXCLUDED.lang_tag, stats_sessions.lang_tag),
                     source = CASE WHEN stats_sessions.source = '' THEN EXCLUDED.source ELSE stats_sessions.source END,
                     ver = CASE WHEN stats_sessions.ver = '' THEN EXCLUDED.ver ELSE stats_sessions.ver END,
                     city = CASE WHEN stats_sessions.country = '' THEN EXCLUDED.city ELSE stats_sessions.city END,
                     city_ru = CASE WHEN stats_sessions.country = '' THEN EXCLUDED.city_ru ELSE stats_sessions.city_ru END,
                     country = CASE WHEN stats_sessions.country = '' THEN EXCLUDED.country ELSE stats_sessions.country END,
                     ref_group = CASE WHEN COALESCE(stats_sessions.ref_group, 'direct') = 'direct' THEN EXCLUDED.ref_group
                                      ELSE stats_sessions.ref_group END,
                     utm_medium = CASE WHEN stats_sessions.utm_source || stats_sessions.utm_medium || stats_sessions.utm_campaign = ''
                                       THEN EXCLUDED.utm_medium ELSE stats_sessions.utm_medium END,
                     utm_campaign = CASE WHEN stats_sessions.utm_source || stats_sessions.utm_medium || stats_sessions.utm_campaign = ''
                                         THEN EXCLUDED.utm_campaign ELSE stats_sessions.utm_campaign END,
                     utm_source = CASE WHEN stats_sessions.utm_source || stats_sessions.utm_medium || stats_sessions.utm_campaign = ''
                                       THEN EXCLUDED.utm_source ELSE stats_sessions.utm_source END,
                     app_shell = CASE WHEN stats_sessions.app_shell = '' THEN EXCLUDED.app_shell ELSE stats_sessions.app_shell END,
                     inapp = CASE WHEN stats_sessions.inapp = '' THEN EXCLUDED.inapp ELSE stats_sessions.inapp END
                   WHERE stats_sessions.sid = EXCLUDED.sid""",
                (п.сеанс, п.sid, день, момент, момент, п.секунд, п.просмотров, язык_007, п.устройство, п.система,
                 п.установлено, п.откуда, п.версия, язык_тег, п.источник, место.страна, место.город, место.город_ru,
                 п.группа, *п.utm, п.оболочка, вход),
            )
            просмотры = [(момент, день, п.sid, п.сеанс, с_.экран, с_.номер) for с_ in п.события if с_.вид == 'v']
            if просмотры:
                with с.cursor() as к:
                    к.executemany('INSERT INTO stats_views (at, day, sid, sess, screen, num) VALUES (%s, %s, %s, %s, %s, %s)',
                                  просмотры)
            время: dict[str, int] = {}
            осталось = п.секунд
            for с_ in п.события:
                if с_.вид == 'b' and с_.секунд and осталось > 0:
                    взять = min(с_.секунд, осталось)
                    осталось -= взять
                    время[с_.экран] = время.get(с_.экран, 0) + взять
            for экран, секунд in время.items():
                с.execute(
                    """INSERT INTO stats_screen_time (day, screen, seconds) VALUES (%s, %s, %s)
                       ON CONFLICT (day, screen) DO UPDATE SET seconds = stats_screen_time.seconds + EXCLUDED.seconds""",
                    (день, экран, секунд),
                )
            # Установки: первое открытие как приложение (pwa / twa) или событие браузера appinstalled (pwa).
            виды = {п.источник} & {'pwa', 'twa'}
            if any(с_.вид == 'i' for с_ in п.события):
                виды.add('pwa')
            for вид in sorted(виды):
                с.execute('INSERT INTO stats_installs (sid, kind, day) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING',
                          (п.sid, вид, день))
            # iPhone-приложение (владелец 02.12.2026: «установки с Apple») — первое открытие в оболочке ios-app/ (034).
            if п.оболочка == 'ios':
                с.execute('INSERT INTO stats_installs_ios (sid, day) VALUES (%s, %s) ON CONFLICT DO NOTHING', (п.sid, день))
            действия: dict[str, int] = {}
            for с_ in п.события:
                if с_.вид == 'a':
                    действия[с_.экран] = действия.get(с_.экран, 0) + 1
            for действие, раз in действия.items():
                с.execute(
                    """INSERT INTO stats_actions (day, action, hits) VALUES (%s, %s, %s)
                       ON CONFLICT (day, action) DO UPDATE SET hits = stats_actions.hits + EXCLUDED.hits""",
                    (день, действие, min(раз, 20)),
                )

    # ───────────── итоги ─────────────
    def подвести_день(self, день: date) -> int:
        строки: list[tuple[str, str, int]] = []
        with self._с() as с:
            def одно(sql: str, *п) -> int:
                return int(с.execute(sql, п).fetchone()[0] or 0)

            посетители = одно('SELECT count(*) FROM stats_active WHERE day = %s', день)
            новые = одно('SELECT count(*) FROM stats_devices WHERE first_day = %s', день)
            строки.append(('visitors', '', посетители))
            строки.append(('new', '', новые))
            строки.append(('returning', '', max(0, посетители - новые)))
            строки.append(('sessions', '', одно('SELECT count(*) FROM stats_sessions WHERE day = %s', день)))
            строки.append(('seconds', '', одно('SELECT COALESCE(sum(seconds), 0) FROM stats_sessions WHERE day = %s', день)))
            строки.append(('views', '', одно('SELECT count(*) FROM stats_views WHERE day = %s', день)))
            строки.append(('installed', '', одно('SELECT count(DISTINCT sid) FROM stats_sessions WHERE day = %s AND standalone', день)))
            for экран, раз in с.execute('SELECT screen, count(*) FROM stats_views WHERE day = %s GROUP BY screen', (день,)).fetchall():
                строки.append(('screen_views', экран, int(раз)))
            for экран, сек in с.execute('SELECT screen, seconds FROM stats_screen_time WHERE day = %s', (день,)).fetchall():
                строки.append(('screen_seconds', экран, int(сек)))
            for поле, метрика in ((_ЯЗЫК_SQL, 'lang'), ('device', 'device'), ('os', 'os'), ('ref', 'ref'), (_ИСТОЧНИК_SQL, 'source'),
                                  ('ver', 'ver'), ('country', 'country'), (_ГРУППА_SQL, 'ref_group'), (_ВХОД_SQL, 'entry')):
                for ключ, раз in с.execute(
                    f'SELECT {поле}, count(DISTINCT sid) FROM stats_sessions WHERE day = %s GROUP BY 1', (день,)
                ).fetchall():
                    строки.append((метрика, ключ, int(раз)))
            for ключ, раз in с.execute(
                f'SELECT {_ИСТОЧНИК_SQL}, count(*) FROM stats_sessions WHERE day = %s GROUP BY 1', (день,)).fetchall():
                строки.append(('source_sessions', ключ, int(раз)))
            # «Откуда открыли» (035): приложения встроенных браузеров; отсеянные автоматы — заходов (сеансов) по видам.
            for ключ, раз in с.execute(
                "SELECT inapp, count(DISTINCT sid) FROM stats_sessions WHERE day = %s AND inapp <> '' GROUP BY 1", (день,)).fetchall():
                строки.append(('inapp', ключ, int(раз)))
            for ключ, раз in с.execute('SELECT kind, count(*) FROM stats_auto WHERE day = %s GROUP BY 1', (день,)).fetchall():
                строки.append(('auto', ключ, int(раз)))
            # Кампании (UTM): «источник|канал|кампания», не больше 100 в день.
            for и_, к_, км, раз in с.execute(
                """SELECT utm_source, utm_medium, utm_campaign, count(DISTINCT sid) FROM stats_sessions
                   WHERE day = %s AND utm_source || utm_medium || utm_campaign <> ''
                   GROUP BY 1, 2, 3 ORDER BY 4 DESC, 1, 2, 3 LIMIT 100""", (день,)).fetchall():
                строки.append(('utm', f'{и_}|{к_}|{км}', int(раз)))
            # Города: «KZ|Almaty» — не больше 300 в день (длинный хвост в итоги не тащим; сырые сеансы — 90 дней).
            for страна, город, раз in с.execute(
                """SELECT country, city, count(DISTINCT sid) FROM stats_sessions WHERE day = %s AND country <> ''
                   GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2 LIMIT 300""", (день,)).fetchall():
                строки.append(('city', f'{страна}|{город}', int(раз)))
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs WHERE day = %s GROUP BY 1', (день,)).fetchall():
                строки.append(('install', вид, int(раз)))
            установок_ios = одно('SELECT count(*) FROM stats_installs_ios WHERE day = %s', день)
            if установок_ios:
                строки.append(('install', 'ios', установок_ios))
            for действие, раз in с.execute('SELECT action, hits FROM stats_actions WHERE day = %s', (день,)).fetchall():
                строки.append(('action', действие, int(раз)))
            for час, раз in с.execute(
                "SELECT EXTRACT(HOUR FROM started_at AT TIME ZONE INTERVAL '+05:00')::int, count(*) FROM stats_sessions WHERE day = %s GROUP BY 1",
                (день,),
            ).fetchall():
                строки.append(('hour', f'{int(час):02d}', int(раз)))
            с.execute('DELETE FROM stats_daily WHERE day = %s', (день,))
            with с.cursor() as к:
                к.executemany('INSERT INTO stats_daily (day, metric, key, value) VALUES (%s, %s, %s, %s)',
                              [(день, м, к_, з) for м, к_, з in строки])
        return len(строки)

    def дозаполнить_группы(self) -> int:
        """Сеансы до миграции 030: группа источника из прежнего столбца ref (домен) — тем же группа_источника."""
        всего = 0
        with self._с() as с:
            for (ref,) in с.execute('SELECT DISTINCT ref FROM stats_sessions WHERE ref_group IS NULL').fetchall():
                всего += с.execute('UPDATE stats_sessions SET ref_group = %s WHERE ref_group IS NULL AND ref = %s',
                                   (группа_источника(ref), ref)).rowcount
        return всего

    def подвести_недостающие(self, сейчас: int) -> int:
        сегодня = день_алматы(сейчас)
        self.дозаполнить_группы()
        with self._с() as с:
            дни = {р[0] for р in с.execute(
                """SELECT DISTINCT a.day FROM stats_active a
                   WHERE NOT EXISTS (SELECT 1 FROM stats_daily d WHERE d.day = a.day AND d.metric = 'visitors')"""
            ).fetchall()}
        дни |= {сегодня, сегодня - timedelta(days=1)}
        for д in sorted(дни):
            self.подвести_день(д)
        return len(дни)

    def убрать_старое(self, сейчас: int) -> dict:
        граница = день_алматы(сейчас) - timedelta(days=ХРАНИТЬ_ДНЕЙ)
        self.подвести_недостающие(сейчас)  # итоги — до удаления сырых
        with self._с() as с:
            просмотры = с.execute('DELETE FROM stats_views WHERE day < %s', (граница,)).rowcount
            сеансы = с.execute('DELETE FROM stats_sessions WHERE day < %s', (граница,)).rowcount
            активность = с.execute('DELETE FROM stats_active WHERE day < %s', (граница,)).rowcount
            время = с.execute('DELETE FROM stats_screen_time WHERE day < %s', (граница,)).rowcount
            автоматы = с.execute('DELETE FROM stats_auto WHERE day < %s', (граница,)).rowcount
        return {'просмотры': просмотры, 'сеансы': сеансы, 'активность': активность, 'время': время, 'автоматы': автоматы}

    # ───────────── сводка для админки ─────────────
    def сводка(self, дней: int, сейчас: int, с_дня: date | None = None, по_дня: date | None = None) -> dict:
        """Период — последние дней (по сегодня) или даты с_дня … по_дня (по Алматы; admin.py проверяет ≤ 366 дней и «не
        позже сегодня»). Карточки «сегодня / вчера / 7 / 30» и удержание — всегда от сегодня; остальное — за период."""
        сегодня = день_алматы(сейчас)
        вчера = сегодня - timedelta(days=1)
        if с_дня is None or по_дня is None:
            дней = max(1, min(int(дней), ХРАНИТЬ_ДНЕЙ))
            по_дня = сегодня
            с_дня = сегодня - timedelta(days=дней - 1)
        по_дня = min(по_дня, сегодня)
        с_дня = max(min(с_дня, по_дня), по_дня - timedelta(days=МАКС_ПЕРИОД_ДНЕЙ - 1))
        дней = (по_дня - с_дня).days + 1
        self.подвести_недостающие(сейчас)
        начало_периода = datetime(с_дня.year, с_дня.month, с_дня.day, tzinfo=ПОЯС)
        после_периода = начало_периода + timedelta(days=дней)
        with self._с() as с:
            def одно(sql: str, *п) -> int:
                return int(с.execute(sql, п).fetchone()[0] or 0)

            def карточка(от: date, до: date) -> dict:
                посетители = одно('SELECT count(DISTINCT sid) FROM stats_active WHERE day >= %s AND day <= %s', от, до)
                новые = одно('SELECT count(*) FROM stats_devices WHERE first_day >= %s AND first_day <= %s', от, до)
                сеансы, секунд = с.execute(
                    'SELECT count(*), COALESCE(sum(seconds), 0) FROM stats_sessions WHERE day >= %s AND day <= %s', (от, до)).fetchone()
                return {
                    'посетители': посетители, 'новые': новые, 'вернувшиеся': вернувшиеся(от, до),
                    'сеансы': int(сеансы), 'среднее': (int(секунд) // int(сеансы)) if сеансы else 0,
                    'просмотры': одно('SELECT count(*) FROM stats_views WHERE day >= %s AND day <= %s', от, до),
                }

            def вернувшиеся(от: date, до: date) -> int:
                # Вернувшееся за период — устройство, которое в периоде открывало AI Ustaz не в свой первый день (по
                # Алматы): пришло раньше периода или вернулось на другой день. Новое, вернувшееся на другой день, — и
                # новое, и вернувшееся. Для одного дня это «посетители − новые» (как в суточных итогах).
                return одно("""SELECT count(DISTINCT a.sid) FROM stats_active a JOIN stats_devices d ON d.sid = a.sid
                               WHERE a.day >= %s AND a.day <= %s AND a.day > d.first_day""", от, до)

            карточки = {
                'сегодня': карточка(сегодня, сегодня), 'вчера': карточка(вчера, вчера),
                '7': карточка(сегодня - timedelta(days=6), сегодня), '30': карточка(сегодня - timedelta(days=29), сегодня),
                'период': карточка(с_дня, по_дня),
            }
            начало_сбора = с.execute('SELECT min(first_day) FROM stats_devices').fetchone()[0] or сегодня
            онлайн = одно('SELECT count(DISTINCT sid) FROM stats_sessions WHERE day >= %s AND last_at >= %s',
                          вчера, _вр(сейчас - ОНЛАЙН_МС))
            # «Откуда пришли» и «Кампании (UTM)» (владелец 29.11.2026, вместо Google Analytics): уникальные устройства по
            # сырым сеансам периода; новые — сеанс в первый день устройства, вернулись — сеанс не в первый день.
            def по_источникам(поле: str, столбцов: int = 1, где: str = 'TRUE', предел: int = 50) -> list[tuple]:
                return с.execute(
                    f"""SELECT {поле}, count(DISTINCT s.sid), count(DISTINCT s.sid) FILTER (WHERE s.day = d.first_day),
                               count(DISTINCT s.sid) FILTER (WHERE s.day > d.first_day), count(*)
                        FROM stats_sessions s JOIN stats_devices d ON d.sid = s.sid
                        WHERE s.day >= %s AND s.day <= %s AND {где}
                        GROUP BY {', '.join(str(i + 1) for i in range(столбцов))}
                        ORDER BY {столбцов + 1} DESC, 1 LIMIT {int(предел)}""", (с_дня, по_дня)).fetchall()

            откуда_группы = [{'ключ': р[0], 'посетители': int(р[1]), 'новые': int(р[2]), 'вернулись': int(р[3]), 'сеансы': int(р[4])}
                             for р in по_источникам("COALESCE(s.ref_group, 'direct')")]
            кампании = [{'источник': р[0], 'канал': р[1], 'кампания': р[2], 'посетители': int(р[3]), 'новые': int(р[4]),
                         'вернулись': int(р[5]), 'сеансы': int(р[6])}
                        for р in по_источникам('s.utm_source, s.utm_medium, s.utm_campaign', 3,
                                               "s.utm_source || s.utm_medium || s.utm_campaign <> ''")]
            откуда_открыли = self._откуда_открыли(с, сегодня)
            автоматы_по_видам = {к: 0 for к in ВИДЫ_АВТОМАТА}
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_auto WHERE day >= %s AND day <= %s GROUP BY 1',
                                      (с_дня, по_дня)).fetchall():
                автоматы_по_видам[вид] = int(раз)
            автоматы = {'с': ОТСЕВ_С.isoformat(), 'заходов': sum(автоматы_по_видам.values()), 'поВидам': автоматы_по_видам,
                        'устройств': одно('SELECT count(DISTINCT sid) FROM stats_auto WHERE day >= %s AND day <= %s', с_дня, по_дня),
                        'сегодня': одно('SELECT count(*) FROM stats_auto WHERE day = %s', сегодня)}
            секунды = [int(р[0]) for р in с.execute(
                'SELECT seconds FROM stats_sessions WHERE day >= %s AND day <= %s', (с_дня, по_дня)).fetchall()]
            по_устройствам_дням = [int(р[0]) for р in с.execute(
                'SELECT sum(seconds) FROM stats_sessions WHERE day >= %s AND day <= %s GROUP BY sid, day', (с_дня, по_дня)).fetchall()]
            # Ряд по дням — из суточных итогов (лёгкий запрос).
            итоги: dict[str, dict[str, int]] = {}
            for день, метрика, ключ, значение in с.execute(
                """SELECT day, metric, key, value FROM stats_daily WHERE day >= %s AND day <= %s
                   AND ((metric IN ('visitors', 'new', 'returning', 'sessions', 'seconds', 'views', 'installed') AND key = '')
                        OR metric IN ('install', 'source_sessions', 'action'))""",
                (с_дня, по_дня),
            ).fetchall():
                итоги.setdefault(день.isoformat(), {})[метрика if not ключ else f'{метрика}:{ключ}'] = int(значение)
            ряд = []
            for i in range(дней):
                д = (с_дня + timedelta(days=i)).isoformat()
                з = итоги.get(д, {})
                ряд.append({'день': д, 'посетители': з.get('visitors', 0), 'новые': з.get('new', 0),
                            'вернувшиеся': з.get('returning', max(0, з.get('visitors', 0) - з.get('new', 0))),
                            'сеансы': з.get('sessions', 0), 'просмотры': з.get('views', 0),
                            'секунд': з.get('seconds', 0), 'установлено': з.get('installed', 0),
                            'pwa': з.get('install:pwa', 0), 'twa': з.get('install:twa', 0), 'ios': з.get('install:ios', 0),
                            'сайт': з.get('source_sessions:web', 0), 'сСайта': з.get('source_sessions:pwa', 0),
                            'play': з.get('source_sessions:twa', 0), 'iphone': з.get('source_sessions:ios', 0),
                            'проверок': з.get('action:check', 0)})
            экраны = [
                {'экран': р[0], 'просмотры': int(р[1]), 'посетители': int(р[2]), 'секунд': int(р[3] or 0),
                 'среднее': int(р[3] or 0) // int(р[1]) if р[1] else 0}
                for р in с.execute(
                    """SELECT v.screen, count(*), count(DISTINCT v.sid),
                              (SELECT sum(t.seconds) FROM stats_screen_time t WHERE t.screen = v.screen AND t.day >= %s AND t.day <= %s)
                       FROM stats_views v WHERE v.day >= %s AND v.day <= %s GROUP BY v.screen ORDER BY count(*) DESC LIMIT 40""",
                    (с_дня, по_дня, с_дня, по_дня),
                ).fetchall()
            ]
            время_разделов = {р[0]: int(р[1] or 0) for р in с.execute(
                f'SELECT {_РАЗДЕЛ_SQL}, sum(seconds) FROM stats_screen_time WHERE day >= %s AND day <= %s GROUP BY 1',
                (с_дня, по_дня)).fetchall()}
            разделы = [
                {'ключ': р[0], 'просмотры': int(р[1]), 'посетители': int(р[2]), 'секунд': время_разделов.get(р[0], 0)}
                for р in с.execute(
                    f"""SELECT {_РАЗДЕЛ_SQL}, count(*), count(DISTINCT sid) FROM stats_views
                        WHERE day >= %s AND day <= %s GROUP BY 1 ORDER BY 2 DESC""", (с_дня, по_дня)).fetchall()
            ]
            номера = {}
            for экран in ('quran/sura', 'hadith/item', 'lesson', 'dhikr/item', 'namaz/section', 'makharij/letter'):
                номера[экран] = [
                    {'номер': int(р[0]), 'просмотры': int(р[1]), 'посетители': int(р[2])}
                    for р in с.execute(
                        """SELECT num, count(*), count(DISTINCT sid) FROM stats_views
                           WHERE screen = %s AND num IS NOT NULL AND day >= %s AND day <= %s
                           GROUP BY num ORDER BY count(*) DESC, num LIMIT 15""",
                        (экран, с_дня, по_дня),
                    ).fetchall()
                ]

            def разрез(поле: str, предел: int = 50) -> list[dict]:
                return [{'ключ': р[0], 'посетители': int(р[1]), 'сеансы': int(р[2])} for р in с.execute(
                    f"""SELECT {поле}, count(DISTINCT sid), count(*) FROM stats_sessions WHERE day >= %s AND day <= %s
                        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT {int(предел)}""",
                    (с_дня, по_дня)).fetchall()]

            установлено = одно('SELECT count(DISTINCT sid) FROM stats_sessions WHERE standalone AND day >= %s AND day <= %s',
                               с_дня, по_дня)
            установки = {к: 0 for к in ('pwa', 'twa')}
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs WHERE day >= %s AND day <= %s GROUP BY 1',
                                      (с_дня, по_дня)).fetchall():
                установки[вид] = int(раз)
            установки['ios'] = одно('SELECT count(*) FROM stats_installs_ios WHERE day >= %s AND day <= %s', с_дня, по_дня)
            установки_всего = {к: 0 for к in ('pwa', 'twa')}
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs GROUP BY 1').fetchall():
                установки_всего[вид] = int(раз)
            установки_всего['ios'] = одно('SELECT count(*) FROM stats_installs_ios')
            часы = {f'{int(р[0]):02d}': int(р[1]) for р in с.execute(
                """SELECT EXTRACT(HOUR FROM started_at AT TIME ZONE INTERVAL '+05:00')::int, count(*) FROM stats_sessions
                   WHERE day >= %s AND day <= %s GROUP BY 1""", (с_дня, по_дня)).fetchall()}
            # Страны и города — по сырым сеансам периода (≤ 90 дней): уникальные устройства, без двойного счёта по дням.
            всего_сеансов, с_местом = с.execute(
                "SELECT count(*), count(*) FILTER (WHERE country <> '') FROM stats_sessions WHERE day >= %s AND day <= %s",
                (с_дня, по_дня)).fetchone()
            страны = [{'код': р[0], 'посетители': int(р[1]), 'сеансы': int(р[2])} for р in с.execute(
                """SELECT country, count(DISTINCT sid), count(*) FROM stats_sessions WHERE day >= %s AND day <= %s
                   GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 80""", (с_дня, по_дня)).fetchall()]
            города = [{'страна': р[0], 'город': р[1], 'городRu': р[2], 'посетители': int(р[3]), 'сеансы': int(р[4])}
                      for р in с.execute(
                """SELECT country, city, max(city_ru), count(DISTINCT sid), count(*) FROM stats_sessions
                   WHERE day >= %s AND day <= %s AND country <> '' GROUP BY 1, 2 ORDER BY 4 DESC, 1, 2 LIMIT 100""",
                (с_дня, по_дня)).fetchall()]
            действия = {к: 0 for к in ДЕЙСТВИЯ}
            for действие, раз in с.execute(
                    'SELECT action, sum(hits) FROM stats_actions WHERE day >= %s AND day <= %s GROUP BY 1', (с_дня, по_дня)).fetchall():
                действия[действие] = int(раз)
            # Чат AI Ustaz — из журнала ответов server/ask.py (ask_log: дата и вид ответа, без текста вопроса; 90 дней).
            чат = {'вопросов': 0, 'ответ': 0, 'нет-в-базе': 0, 'к-имаму': 0, 'вне-темы': 0, 'жалоб': 0}
            for вид, раз in с.execute('SELECT kind, count(*) FROM ask_log WHERE at >= %s AND at < %s GROUP BY 1',
                                      (начало_периода, после_периода)).fetchall():
                чат['вопросов'] += int(раз)
                if вид in чат:
                    чат[вид] = int(раз)
            чат['жалоб'] = одно('SELECT count(*) FROM ask_reports WHERE at >= %s AND at < %s', начало_периода, после_периода)

            # Удержание: устройства, впервые пришедшие за последние 90 дней (пока сырые дни есть), у которых прошло N дней;
            # вернулись — был хотя бы один день активности в следующие N дней.
            def удержание(через: int) -> dict:
                от = сегодня - timedelta(days=ХРАНИТЬ_ДНЕЙ - 1)
                до = сегодня - timedelta(days=через)
                if до < от:
                    return {'когорта': 0, 'вернулись': 0}
                когорта = одно('SELECT count(*) FROM stats_devices WHERE first_day >= %s AND first_day <= %s', от, до)
                вернулись = одно(
                    """SELECT count(*) FROM stats_devices d WHERE d.first_day >= %s AND d.first_day <= %s AND EXISTS (
                         SELECT 1 FROM stats_active a WHERE a.sid = d.sid AND a.day > d.first_day AND a.day <= d.first_day + %s)""",
                    от, до, через)
                return {'когорта': когорта, 'вернулись': вернулись}

            def пришли_остались(от: date, до: date) -> dict:
                return когорты_возврата(с, сегодня, 'TRUE', от, до).get('всё', {'пришло': 0, **{к: {'срокПрошёл': 0, 'вернулись': 0}
                                                                                                   for к in ОКНА_ВОЗВРАТА}})

            пришли = пришли_остались(с_дня, по_дня)
            понедельник = сегодня - timedelta(days=сегодня.weekday())
            с_недели = понедельник - timedelta(weeks=НЕДЕЛЬ_КОГОРТ - 1)
            по_неделям = когорты_возврата(с, сегодня, "date_trunc('week', d.first_day)::date", с_недели, сегодня)
            когорты = []
            for i in range(НЕДЕЛЬ_КОГОРТ):
                пн = с_недели + timedelta(weeks=i)
                з = по_неделям.get(пн.isoformat(), {'пришло': 0, **{к: {'срокПрошёл': 0, 'вернулись': 0} for к in ОКНА_ВОЗВРАТА}})
                когорты.append({'неделя': пн.isoformat(), 'по': min(пн + timedelta(days=6), сегодня).isoformat(), **з})
            активные = {
                'день': одно('SELECT count(*) FROM stats_active WHERE day = %s', сегодня),
                'вчера': одно('SELECT count(*) FROM stats_active WHERE day = %s', вчера),
                'неделя': одно('SELECT count(DISTINCT sid) FROM stats_active WHERE day >= %s AND day <= %s', сегодня - timedelta(days=6), сегодня),
                'месяц': одно('SELECT count(DISTINCT sid) FROM stats_active WHERE day >= %s AND day <= %s', сегодня - timedelta(days=29), сегодня),
                'постоянные': одно("""SELECT count(*) FROM (SELECT sid FROM stats_active WHERE day >= %s AND day <= %s
                                       GROUP BY sid HAVING count(*) >= %s) п""", сегодня - timedelta(days=29), сегодня, ПОСТОЯННЫЙ_ДНЕЙ),
                'постоянныйДней': ПОСТОЯННЫЙ_ДНЕЙ,
            }
            # Регулярность (DAU/MAU) — среднее число активных в день за последние 30 дней (или с начала сбора) / MAU.
            дней_месяца = max(1, min(30, (сегодня - min(начало_сбора, сегодня)).days + 1))
            сумма_дней = одно('SELECT count(*) FROM stats_active WHERE day >= %s AND day <= %s', сегодня - timedelta(days=дней_месяца - 1), сегодня)
            активные['среднееЗаДень'] = round(сумма_дней / дней_месяца, 1)
            активные['регулярность'] = round(100 * сумма_дней / дней_месяца / активные['месяц']) if активные['месяц'] else 0
            активные.update(self._активные_люди(с, сегодня, min(начало_сбора, сегодня)))
            активные['липкость'] = активные['регулярность']
            уведомления = одно('SELECT count(*) FROM push_subscriptions WHERE schedule_end > %s', _вр(сейчас))
            гео = self._гео.состояние() if self._гео is not None else {'есть': False, 'месяц': '', 'тип': ''}
            return {
                'дней': дней, 'с': с_дня.isoformat(), 'по': по_дня.isoformat(), 'сейчас': сейчас,
                'сегодня': сегодня.isoformat(), 'началоСбора': min(начало_сбора, сегодня).isoformat(),
                'сырыеС': (сегодня - timedelta(days=ХРАНИТЬ_ДНЕЙ - 1)).isoformat(),
                'откудаГруппы': откуда_группы, 'кампании': кампании,
                'автоматы': автоматы, 'откудаОткрыли': откуда_открыли,
                'пришлиОстались': пришли, 'когорты': когорты, 'активные': активные,
                'окнаВозврата': {к: list(з) for к, з in ОКНА_ВОЗВРАТА.items()},
                'онлайн': онлайн, 'карточки': карточки,
                'время': {'сеансов': len(секунды), 'среднее': (sum(секунды) // len(секунды)) if секунды else 0,
                          'медиана': медиана(секунды),
                          'наПосетителяВДень': (sum(по_устройствам_дням) // len(по_устройствам_дням)) if по_устройствам_дням else 0},
                'ряд': ряд, 'экраны': экраны, 'разделы': разделы, 'номера': номера,
                'языки': разрез(_ЯЗЫК_SQL), 'устройства': разрез('device'), 'системы': разрез('os'), 'откуда': разрез('ref'),
                'версии': разрез('ver', 15), 'источники': разрез(_ИСТОЧНИК_SQL),
                'установлено': установлено, 'установки': установки, 'установкиВсего': установки_всего,
                'страны': страны, 'города': города,
                'гео': {'есть': bool(гео.get('есть')), 'месяц': гео.get('месяц', ''),
                        'определено': int(с_местом or 0), 'сеансов': int(всего_сеансов or 0)},
                'действия': действия, 'чат': чат, 'часы': часы,
                'удержание': {'d1': удержание(1), 'd7': удержание(7), 'd30': удержание(30)},
                'уведомления': {'подписок': уведомления},
            }

    @staticmethod
    def _активные_люди(с, сегодня: date, начало_сбора: date) -> dict:
        """«Активные пользователи» (владелец 02.12.2026: «Сколько активных людей, то есть каждый день пользуется?»).
        Окно «7 из 7» и «4+ из 7» и среднее DAU — 7 ПОЛНЫХ дней (вчера и 6 до него): сегодняшний день ещё идёт, и утром
        «каждый день» иначе выходил бы почти 0. Активное устройство в день — строка stats_active (открыло AI Ustaz)."""
        вчера = сегодня - timedelta(days=1)
        с7 = сегодня - timedelta(days=7)
        дней7 = max(0, (вчера - max(с7, начало_сбора)).days + 1)
        сумма7, каждый, постоянные7 = с.execute(
            """SELECT COALESCE(sum(n), 0), count(*) FILTER (WHERE n >= 7), count(*) FILTER (WHERE n >= %s)
               FROM (SELECT count(*) AS n FROM stats_active WHERE day >= %s AND day <= %s GROUP BY sid) у""",
            (ПОСТОЯННЫЙ_ДНЕЙ, с7, вчера)).fetchone()

        def возврат(пришли: date, вернулись: date) -> dict:
            новых, вернулось = с.execute(
                """SELECT count(*), count(*) FILTER (WHERE EXISTS (SELECT 1 FROM stats_active a WHERE a.sid = d.sid AND a.day = %s))
                   FROM stats_devices d WHERE d.first_day = %s""", (вернулись, пришли)).fetchone()
            return {'день': пришли.isoformat(), 'новых': int(новых), 'вернулись': int(вернулось)}

        по_дням = {р[0]: int(р[1]) for р in с.execute(
            'SELECT day, count(*) FROM stats_active WHERE day >= %s AND day <= %s GROUP BY 1',
            (сегодня - timedelta(days=29), сегодня)).fetchall()}

        # Честный D1 (035): только установленные (pwa / twa / ios) — у них номер устройства стабильный. День установки —
        # первое открытие приложения на устройстве (любого вида); вернулись — открыли AI Ustaz на следующий день.
        def возврат_установленных(от: date, до: date) -> tuple[int, int]:
            новых, вернулось = с.execute(
                """WITH у AS (SELECT sid, min(day) AS day FROM (SELECT sid, day FROM stats_installs
                                                              UNION ALL SELECT sid, day FROM stats_installs_ios) в GROUP BY sid)
                   SELECT count(*), count(*) FILTER (WHERE EXISTS (
                       SELECT 1 FROM stats_active a WHERE a.sid = у.sid AND a.day = у.day + 1))
                   FROM у WHERE у.day >= %s AND у.day <= %s""", (от, до)).fetchone()
            return int(новых), int(вернулось)

        def д1у(пришли: date) -> dict:
            н, в = возврат_установленных(пришли, пришли)
            return {'день': пришли.isoformat(), 'новых': н, 'вернулись': в}

        с_у, по_у = сегодня - timedelta(days=8), сегодня - timedelta(days=2)   # у всех день X+1 уже прошёл
        н7, в7 = возврат_установленных(с_у, по_у)
        return {
            'd1Установленные': {'сегодня': д1у(вчера), 'вчера': д1у(вчера - timedelta(days=1)),
                                'за7': {'с': с_у.isoformat(), 'по': по_у.isoformat(), 'новых': н7, 'вернулись': в7}},
            'окно7': {'с': с7.isoformat(), 'по': вчера.isoformat(), 'дней': дней7},
            'среднее7': round(int(сумма7) / дней7, 1) if дней7 else 0,
            'каждыйДень': int(каждый), 'постоянные7': int(постоянные7),
            'd1': {'сегодня': возврат(вчера, сегодня), 'вчера': возврат(вчера - timedelta(days=1), вчера)},
            'd7': {'сегодня': возврат(сегодня - timedelta(days=7), сегодня), 'вчера': возврат(сегодня - timedelta(days=8), вчера)},
            'поДням': [{'день': (сегодня - timedelta(days=29 - i)).isoformat(),
                        'активные': по_дням.get(сегодня - timedelta(days=29 - i), 0)} for i in range(30)],
        }

    @staticmethod
    def _откуда_открыли(с, сегодня: date) -> dict:
        """«Откуда открыли» (владелец 02.12.2026, «Да»): сегодня и 7 дней по сегодня — по ВХОДЫ; приложения встроенных
        браузеров — за 7 дней. Люди — устройства с сеансом в окне (одно устройство может открыть по-разному — тогда оно в
        нескольких строках); новые — сеанс в первый день устройства; вернулись — открывали AI Ustaz хотя бы в 2 разных дня."""
        def строки(поле: str, от: date, где: str = 'TRUE') -> list[dict]:
            return [{'ключ': р[0], 'люди': int(р[1]), 'новые': int(р[2]), 'вернулись': int(р[3]), 'сеансы': int(р[4])}
                    for р in с.execute(
                f"""WITH дни AS (SELECT sid, count(*) AS n FROM stats_active GROUP BY sid)
                    SELECT {поле}, count(DISTINCT s.sid), count(DISTINCT s.sid) FILTER (WHERE s.day = d.first_day),
                           count(DISTINCT s.sid) FILTER (WHERE дни.n >= 2), count(*)
                    FROM stats_sessions s JOIN stats_devices d ON d.sid = s.sid LEFT JOIN дни ON дни.sid = s.sid
                    WHERE s.day >= %s AND s.day <= %s AND {где}
                    GROUP BY 1 ORDER BY 2 DESC, 1""", (от, сегодня)).fetchall()]

        def по_входам(от: date) -> list[dict]:
            есть = {р['ключ']: р for р in строки(_ВХОД_SQL, от)}
            return [есть.get(к, {'ключ': к, 'люди': 0, 'новые': 0, 'вернулись': 0, 'сеансы': 0}) for к in ВХОДЫ]

        с7 = сегодня - timedelta(days=6)
        return {'с': ОТСЕВ_С.isoformat(), 'сегодня': по_входам(сегодня), '7': по_входам(с7),
                'приложения7': строки('s.inapp', с7, "s.inapp <> ''")}

    # ───────────── выгрузка CSV ─────────────
    def csv(self, дней: int, сейчас: int, вид: str = 'days', с_дня: date | None = None, по_дня: date | None = None) -> str:
        """Суточные итоги за дней (1–3650; итоги хранятся без срока) или за даты с_дня … по_дня. days — таблица по дням
        (по-русски), full — все разрезы строками «день, метрика, ключ, значение». Разделитель «;» и BOM — чтобы Excel
        открыл кириллицу и столбцы."""
        сегодня = день_алматы(сейчас)
        self.подвести_недостающие(сейчас)
        if с_дня is None or по_дня is None:
            дней = max(1, min(int(дней), 3650))
            по_дня = сегодня
            с_дня = сегодня - timedelta(days=дней - 1)
        else:
            по_дня = min(по_дня, сегодня)
            с_дня = min(с_дня, по_дня)
            дней = (по_дня - с_дня).days + 1
        with self._с() as с:
            строки = с.execute('SELECT day, metric, key, value FROM stats_daily WHERE day >= %s AND day <= %s ORDER BY 1, 2, 3',
                               (с_дня, по_дня)).fetchall()

        def ячейка(з: object) -> str:
            т = str(з)
            if т[:1] in ('=', '+', '@', '\t') or (т[:1] == '-' and len(т) > 1):   # формулы Excel из данных не исполняем
                т = "'" + т
            return '"' + т.replace('"', '""') + '"' if any(х in т for х in ';"\n\r') else т

        if вид == 'full':
            тело = ['день;метрика;ключ;значение'] + [';'.join(ячейка(х) for х in (д.isoformat(), м, к, з)) for д, м, к, з in строки]
            return '﻿' + '\r\n'.join(тело) + '\r\n'
        столбцы = (('visitors', '', 'Устройств'), ('new', '', 'Новых'), ('returning', '', 'Вернувшихся'),
                   ('sessions', '', 'Сеансов'), ('seconds', '', 'Время, с'), ('views', '', 'Просмотров'),
                   ('source_sessions', 'web', 'Сеансов: сайт'), ('source_sessions', 'pwa', 'Сеансов: с сайта (PWA)'),
                   ('source_sessions', 'twa', 'Сеансов: Google Play'), ('source_sessions', 'ios', 'Сеансов: iPhone'),
                   ('install', 'pwa', 'Установок с сайта (PWA)'),
                   ('install', 'twa', 'Установок из Google Play'), ('install', 'ios', 'Установок из App Store (iPhone)'),
                   ('installed', '', 'Открывали как приложение'),
                   ('action', 'check', 'Проверок голосом'), ('action', 'pages', 'Открытий «Страницами»'))
        по_дням: dict[date, dict[tuple[str, str], int]] = {}
        for д, м, к, з in строки:
            по_дням.setdefault(д, {})[(м, к)] = int(з)
        тело = ['День;' + ';'.join(с_[2] for с_ in столбцы)]
        for i in range(дней):
            д = с_дня + timedelta(days=i)
            з = по_дням.get(д, {})
            тело.append(д.isoformat() + ';' + ';'.join(str(з.get((м, к), 0)) for м, к, _ in столбцы))
        return '﻿' + '\r\n'.join(тело) + '\r\n'

    # ───── «Устройства» и «Много пользуются» (владелец 03.12.2026: «Мне нужна информация по пользователям… кто
    # пользовался, сколько пользовался, какие разделы смотрел, сколько у нас активных клиентов, которые много пользуются
    # в день» → «Да, делай все три»). IP не храним и не показываем (политика п. 8); устройство — анонимно: в админку идёт
    # только метка_устройства (хэш sid), сам sid наружу не выходит; со статистикой аккаунты не связываем. ─────
    def устройства(self, сейчас: int, дней: int = 30, предел: int = УСТРОЙСТВ_В_СПИСКЕ) -> dict:
        """Самые активные устройства за дней по сегодня: дни, время, сеансы, просмотры, разделы, место, как открыли."""
        дней = max(1, min(int(дней), ХРАНИТЬ_ДНЕЙ))
        сегодня = день_алматы(сейчас)
        от = сегодня - timedelta(days=дней - 1)
        def последнее(выражение: str) -> str:
            return f'(array_agg({выражение} ORDER BY last_at DESC))[1]'
        with self._с() as с:
            всего = int(с.execute('SELECT count(DISTINCT sid) FROM stats_sessions WHERE day >= %s AND day <= %s',
                                  (от, сегодня)).fetchone()[0] or 0)
            строки = с.execute(
                f"""SELECT sid, count(DISTINCT day), COALESCE(sum(seconds), 0), COALESCE(sum(views), 0), count(*),
                           max(last_at), COALESCE(sum(seconds) FILTER (WHERE day = %s), 0),
                           {последнее("COALESCE(NULLIF(city_ru, ''), city)")}, {последнее('country')},
                           {последнее(_ВХОД_SQL)}, {последнее('inapp')}, {последнее('os')}, {последнее('device')},
                           {последнее(_ЯЗЫК_SQL)}
                    FROM stats_sessions WHERE day >= %s AND day <= %s GROUP BY sid
                    ORDER BY 2 DESC, 3 DESC, 6 DESC LIMIT %s""", (сегодня, от, сегодня, int(предел))).fetchall()
            sids = [р[0] for р in строки]
            первые = {р[0]: р[1] for р in с.execute(
                'SELECT sid, first_day FROM stats_devices WHERE sid = ANY(%s)', (sids,)).fetchall()} if sids else {}
            разделы: dict[str, dict[str, int]] = {}
            if sids:
                for sid, раздел, n in с.execute(
                        f"""SELECT sid, {_РАЗДЕЛ_SQL}, count(*) FROM stats_views
                            WHERE day >= %s AND day <= %s AND sid = ANY(%s) GROUP BY 1, 2""", (от, сегодня, sids)).fetchall():
                    разделы.setdefault(sid, {})[раздел] = int(n)
        список = []
        for р in строки:
            sid = р[0]
            первый = первые.get(sid)
            список.append({
                'метка': метка_устройства(sid), 'дней': int(р[1]), 'секунд': int(р[2]), 'просмотры': int(р[3]),
                'сеансы': int(р[4]), 'был': int(р[5].timestamp() * 1000) if р[5] else None, 'сегодняСекунд': int(р[6]),
                'город': р[7] or '', 'страна': р[8] or '', 'вход': р[9] or 'browser', 'приложение': р[10] or '',
                'система': р[11] or '', 'устройство': р[12] or '', 'язык': р[13] or '',
                'первыйДень': первый.isoformat() if первый else None,
                'разделы': [{'ключ': к, 'просмотры': n} for к, n in
                            sorted(разделы.get(sid, {}).items(), key=lambda п: (-п[1], п[0]))],
            })
        return {'с': от.isoformat(), 'по': сегодня.isoformat(), 'дней': дней, 'всего': всего, 'показано': len(список),
                'устройства': список}

    def много_пользуются(self, сейчас: int, дней: int = 30) -> dict:
        """Сколько людей в день и сколько времени: корзины по минутам за сутки (ПОРОГИ_МИНУТ), по дням за дней по
        сегодня; «усердные» — ≥ УСЕРДНЫЙ_МИНУТ в день хотя бы УСЕРДНЫЙ_ДНЕЙ дней из 7 полных."""
        дней = max(7, min(int(дней), ХРАНИТЬ_ДНЕЙ))
        сегодня = день_алматы(сейчас)
        от = сегодня - timedelta(days=дней - 1)
        п1, п2, п3 = (м * 60 for м in ПОРОГИ_МИНУТ)
        окно_с, окно_по = сегодня - timedelta(days=7), сегодня - timedelta(days=1)
        with self._с() as с:
            по_дням = {р[0]: р[1:] for р in с.execute(
                """SELECT day, count(*), count(*) FILTER (WHERE с < %s), count(*) FILTER (WHERE с >= %s AND с < %s),
                          count(*) FILTER (WHERE с >= %s AND с < %s), count(*) FILTER (WHERE с >= %s),
                          COALESCE(sum(с), 0),
                          COALESCE(percentile_disc(0.5) WITHIN GROUP (ORDER BY с), 0)
                   FROM (SELECT day, sid, sum(seconds) AS с FROM stats_sessions WHERE day >= %s AND day <= %s
                         GROUP BY day, sid) t GROUP BY day""",
                (п1, п1, п2, п2, п3, п3, от, сегодня)).fetchall()}
            усердные = int(с.execute(
                """SELECT count(*) FROM (SELECT sid FROM (SELECT day, sid, sum(seconds) AS с FROM stats_sessions
                       WHERE day >= %s AND day <= %s GROUP BY day, sid) t WHERE с >= %s GROUP BY sid HAVING count(*) >= %s) u""",
                (окно_с, окно_по, УСЕРДНЫЙ_МИНУТ * 60, УСЕРДНЫЙ_ДНЕЙ)).fetchone()[0] or 0)
        ряд = []
        for i in range(дней):
            д = от + timedelta(days=i)
            люди, до1, до10, до30, от30, секунд, медиана_ = (int(х or 0) for х in по_дням.get(д, (0,) * 7))
            ряд.append({'день': д.isoformat(), 'люди': люди, 'м0': до1, 'м1': до10, 'м10': до30, 'м30': от30,
                        'среднее': секунд // люди if люди else 0, 'медиана': медиана_})
        полные = [р for р in ряд if окно_с.isoformat() <= р['день'] <= окно_по.isoformat()]
        def среднее(поле: str) -> float:
            return round(sum(р[поле] for р in полные) / len(полные), 1) if полные else 0
        return {'пороги': list(ПОРОГИ_МИНУТ), 'ряд': ряд, 'сегодня': ряд[-1], 'вчера': ряд[-2],
                'среднее7': {'люди': среднее('люди'), 'от10': round(среднее('м10') + среднее('м30'), 1),
                             'от30': среднее('м30')},
                'окно7': {'с': окно_с.isoformat(), 'по': окно_по.isoformat()},
                'усердные7': усердные, 'усердныйМинут': УСЕРДНЫЙ_МИНУТ, 'усердныйДней': УСЕРДНЫЙ_ДНЕЙ}


def register(app, *, статистика: ХранилищеСтатистики | None, хранилище, ключ_лимита: Callable[[Request], str],
             место_запроса: Callable[[Request], Место] | None = None,
             часы: Callable[[], float] = time.time, источники: str = 'https://aiustaz.pro,https://www.aiustaz.pro') -> None:
    разрешённые = {и.strip().rstrip('/') for и in источники.split(',') if и.strip()}

    def ошибка(код: int, что: str) -> JSONResponse:
        return JSONResponse({'ошибка': что}, status_code=код, headers={'Cache-Control': 'no-store'})

    @app.post('/api/stats/e')
    async def событие(запрос: Request):
        сейчас = int(часы() * 1000)
        источник = запрос.headers.get('origin')
        if источник is not None and источник.rstrip('/') not in разрешённые:
            return ошибка(403, 'origin')
        if not await run_in_threadpool(хранилище.учесть, 'stats:' + ключ_лимита(запрос), 60, 60, сейчас):
            return ошибка(429, 'rate')
        длина = запрос.headers.get('content-length')
        if длина is not None and (not длина.isdigit() or int(длина) > МАКС_ТЕЛО):
            return ошибка(413, 'size')
        сырое = await запрос.body()
        if len(сырое) > МАКС_ТЕЛО:
            return ошибка(413, 'size')
        try:
            пакет = разобрать(json.loads(сырое))
        except (ValueError, UnicodeDecodeError) as е:
            return ошибка(400, getattr(е, 'код', 'json'))
        if not await run_in_threadpool(хранилище.учесть, 'statsd:' + пакет.sid, 60, 30, сейчас):
            return ошибка(429, 'rate')
        # Автомат или встроенный браузер — по строке браузера в памяти (035); сама строка дальше не идёт.
        отметить_по_ua(пакет, запрос.headers.get('user-agent'))
        if статистика is not None:
            # Место — по IP этого запроса, в памяти; сам IP дальше не идёт (в базу — только страна и город).
            место = НЕТ_МЕСТА
            if место_запроса is not None:
                try:
                    место = место_запроса(запрос)
                except Exception:  # noqa: BLE001 — без места статистика всё равно принимается
                    место = НЕТ_МЕСТА
            await run_in_threadpool(статистика.принять, пакет, сейчас, место)
        return Response(status_code=204, headers={'Cache-Control': 'no-store'})
