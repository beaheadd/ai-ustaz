"""Своя статистика посещений AI Ustaz: приём событий от приложения и итоги для админки.

Владелец 27.11.2026: «На админ панели первая страница должно быть показ статистики. Сколько человек зашло, сколько
человек пользовались, какие страницы смотрели, сколько времени находились на сайте… начнем уже фиксировать людей».
Владелец 30.11.2026 (закрытое тестирование Google Play, TWA pro.aiustaz.app): «Мне нужна полная информация. Актуальная,
полная: сколько людей зашли, сколько скачали приложение с сайта, сколько пользуются, что смотрят. Всё это — в админ
панели. Потом определение по IP… чтобы мы знали, из каких городов, стран люди заходят» → страна и город по IP
(server/geo.py, своя база DB-IP на сервере), источник открытия (сайт / с сайта (PWA) / Google Play (TWA)), установки,
действия (проверка голосом, «Страницами»), 8 языков, онлайн, вчера, удержание D30, разделы, чат, CSV (миграция 028).
Дизайн и приватность — docs/дизайн/12-админка-и-статистика.md. CLAUDE.md: без рекламы и рекламного трекинга, без
сторонней аналитики, данные пользователей не продаём и не передаём; база — на сервере в РК.

Что приходит (POST /api/stats/e, только с aiustaz.pro; клиент — app/src/stats/stats.ts):
  {v: 1, sid, sess, lang, dev, os, st: 0|1, src?: 'web'|'pwa'|'twa', ref, ver,
   ev: [{t: 'o'|'v'|'b'|'i'|'a', s?: 'quran/sura', n?: 2, d?: 30}]}
  sid — случайный анонимный id устройства (localStorage), sess — id сеанса (новый после 30 мин тишины);
  t: 'o' — открытие, 'v' — просмотр экрана s (путь экрана латиницей из routes.ts, n — номер суры/хадиса/урока),
  'b' — пульс раз в 30 с, пока страница видна: d секунд (≤ 60) на экране s; 'i' — браузер сообщил «установлено»
  (appinstalled); 'a' — действие s из ДЕЙСТВИЯ (check — проверка чтения голосом, pages — сура «Страницами»).
  src — как открыли: web (вкладка браузера), pwa (с экрана телефона, start_url ?source=pwa), twa (Google Play).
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
    .сводка(дней, сейчас_мс) -> dict — для первой страницы админки (admin.py)
    .csv(дней, сейчас_мс, вид='days'|'full') -> str — выгрузка суточных итогов (admin.py, /api/admin/stats.csv)
    .убрать_старое(сейчас_мс) -> dict — сырые события старше 90 дней (итоги остаются)
  register(app, *, статистика, хранилище, ключ_лимита, место_запроса=None, часы, источники) — маршрут POST /api/stats/e;
    место_запроса(запрос) -> geo.Место (app.py: IP из X-Real-IP своего nginx → geo.ЧитательГео.найти)
"""
from __future__ import annotations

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
УСТРОЙСТВА = ('phone', 'tablet', 'desktop')
СИСТЕМЫ = ('android', 'ios', 'windows', 'mac', 'linux', 'other')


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
    """Источник перехода — только метка домена (instagram.com → instagram.com, свой домен и пусто → '')."""
    if not isinstance(з, str):
        return ''
    з = з.strip().lower()[:40]
    if з.startswith('www.'):
        з = з[4:]
    if з in ('aiustaz.pro', 'batr.kz') or not ИСТОЧНИК_ПЕРЕХОДА.match(з):
        return ''
    return з


def разобрать(данные: object) -> Пакет:
    if not isinstance(данные, dict) or данные.get('v') != 1:
        raise ОшибкаСтатистики('body')
    лишние = set(данные) - {'v', 'sid', 'sess', 'lang', 'dev', 'os', 'st', 'src', 'ref', 'ver', 'ev'}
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
    источник = источник if источник in ИСТОЧНИКИ else ''
    return Пакет(sid, сеанс, язык, устройство, система, данные.get('st') in (1, True), _откуда(данные.get('ref')),
                 версия, события, источник)


def _вр(мс: int) -> datetime:
    return datetime.fromtimestamp(мс / 1000, tz=timezone.utc)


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
                                               lang_tag, source, country, city, city_ru)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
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
                     country = CASE WHEN stats_sessions.country = '' THEN EXCLUDED.country ELSE stats_sessions.country END
                   WHERE stats_sessions.sid = EXCLUDED.sid""",
                (п.сеанс, п.sid, день, момент, момент, п.секунд, п.просмотров, язык_007, п.устройство, п.система,
                 п.установлено, п.откуда, п.версия, язык_тег, п.источник, место.страна, место.город, место.город_ru),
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
            for поле, метрика in ((_ЯЗЫК_SQL, 'lang'), ('device', 'device'), ('os', 'os'), ('ref', 'ref'), ('source', 'source'),
                                  ('ver', 'ver'), ('country', 'country')):
                for ключ, раз in с.execute(
                    f'SELECT {поле}, count(DISTINCT sid) FROM stats_sessions WHERE day = %s GROUP BY 1', (день,)
                ).fetchall():
                    строки.append((метрика, ключ, int(раз)))
            for ключ, раз in с.execute(
                'SELECT source, count(*) FROM stats_sessions WHERE day = %s GROUP BY 1', (день,)).fetchall():
                строки.append(('source_sessions', ключ, int(раз)))
            # Города: «KZ|Almaty» — не больше 300 в день (длинный хвост в итоги не тащим; сырые сеансы — 90 дней).
            for страна, город, раз in с.execute(
                """SELECT country, city, count(DISTINCT sid) FROM stats_sessions WHERE day = %s AND country <> ''
                   GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2 LIMIT 300""", (день,)).fetchall():
                строки.append(('city', f'{страна}|{город}', int(раз)))
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs WHERE day = %s GROUP BY 1', (день,)).fetchall():
                строки.append(('install', вид, int(раз)))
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

    def подвести_недостающие(self, сейчас: int) -> int:
        сегодня = день_алматы(сейчас)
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
        return {'просмотры': просмотры, 'сеансы': сеансы, 'активность': активность, 'время': время}

    # ───────────── сводка для админки ─────────────
    def сводка(self, дней: int, сейчас: int) -> dict:
        дней = max(1, min(int(дней), ХРАНИТЬ_ДНЕЙ))
        сегодня = день_алматы(сейчас)
        вчера = сегодня - timedelta(days=1)
        self.подвести_недостающие(сейчас)
        с_дня = сегодня - timedelta(days=дней - 1)
        начало_периода = datetime(с_дня.year, с_дня.month, с_дня.day, tzinfo=ПОЯС)
        with self._с() as с:
            def одно(sql: str, *п) -> int:
                return int(с.execute(sql, п).fetchone()[0] or 0)

            def карточка(от: date, до: date) -> dict:
                посетители = одно('SELECT count(DISTINCT sid) FROM stats_active WHERE day >= %s AND day <= %s', от, до)
                новые = одно('SELECT count(*) FROM stats_devices WHERE first_day >= %s AND first_day <= %s', от, до)
                сеансы, секунд = с.execute(
                    'SELECT count(*), COALESCE(sum(seconds), 0) FROM stats_sessions WHERE day >= %s AND day <= %s', (от, до)).fetchone()
                return {
                    'посетители': посетители, 'новые': новые, 'вернувшиеся': max(0, посетители - новые),
                    'сеансы': int(сеансы), 'среднее': (int(секунд) // int(сеансы)) if сеансы else 0,
                    'просмотры': одно('SELECT count(*) FROM stats_views WHERE day >= %s AND day <= %s', от, до),
                }

            карточки = {
                'сегодня': карточка(сегодня, сегодня), 'вчера': карточка(вчера, вчера),
                '7': карточка(сегодня - timedelta(days=6), сегодня), '30': карточка(сегодня - timedelta(days=29), сегодня),
            }
            онлайн = одно('SELECT count(DISTINCT sid) FROM stats_sessions WHERE day >= %s AND last_at >= %s',
                          вчера, _вр(сейчас - ОНЛАЙН_МС))
            секунды = [int(р[0]) for р in с.execute(
                'SELECT seconds FROM stats_sessions WHERE day >= %s AND day <= %s', (с_дня, сегодня)).fetchall()]
            по_устройствам_дням = [int(р[0]) for р in с.execute(
                'SELECT sum(seconds) FROM stats_sessions WHERE day >= %s AND day <= %s GROUP BY sid, day', (с_дня, сегодня)).fetchall()]
            # Ряд по дням — из суточных итогов (лёгкий запрос).
            итоги: dict[str, dict[str, int]] = {}
            for день, метрика, ключ, значение in с.execute(
                """SELECT day, metric, key, value FROM stats_daily WHERE day >= %s AND day <= %s
                   AND ((metric IN ('visitors', 'new', 'returning', 'sessions', 'seconds', 'views', 'installed') AND key = '')
                        OR metric IN ('install', 'source_sessions', 'action'))""",
                (с_дня, сегодня),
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
                            'pwa': з.get('install:pwa', 0), 'twa': з.get('install:twa', 0),
                            'сайт': з.get('source_sessions:web', 0), 'сСайта': з.get('source_sessions:pwa', 0),
                            'play': з.get('source_sessions:twa', 0), 'проверок': з.get('action:check', 0)})
            экраны = [
                {'экран': р[0], 'просмотры': int(р[1]), 'посетители': int(р[2]), 'секунд': int(р[3] or 0),
                 'среднее': int(р[3] or 0) // int(р[1]) if р[1] else 0}
                for р in с.execute(
                    """SELECT v.screen, count(*), count(DISTINCT v.sid),
                              (SELECT sum(t.seconds) FROM stats_screen_time t WHERE t.screen = v.screen AND t.day >= %s AND t.day <= %s)
                       FROM stats_views v WHERE v.day >= %s AND v.day <= %s GROUP BY v.screen ORDER BY count(*) DESC LIMIT 40""",
                    (с_дня, сегодня, с_дня, сегодня),
                ).fetchall()
            ]
            время_разделов = {р[0]: int(р[1] or 0) for р in с.execute(
                f'SELECT {_РАЗДЕЛ_SQL}, sum(seconds) FROM stats_screen_time WHERE day >= %s AND day <= %s GROUP BY 1',
                (с_дня, сегодня)).fetchall()}
            разделы = [
                {'ключ': р[0], 'просмотры': int(р[1]), 'посетители': int(р[2]), 'секунд': время_разделов.get(р[0], 0)}
                for р in с.execute(
                    f"""SELECT {_РАЗДЕЛ_SQL}, count(*), count(DISTINCT sid) FROM stats_views
                        WHERE day >= %s AND day <= %s GROUP BY 1 ORDER BY 2 DESC""", (с_дня, сегодня)).fetchall()
            ]
            номера = {}
            for экран in ('quran/sura', 'hadith/item', 'lesson', 'dhikr/item', 'namaz/section', 'makharij/letter'):
                номера[экран] = [
                    {'номер': int(р[0]), 'просмотры': int(р[1]), 'посетители': int(р[2])}
                    for р in с.execute(
                        """SELECT num, count(*), count(DISTINCT sid) FROM stats_views
                           WHERE screen = %s AND num IS NOT NULL AND day >= %s AND day <= %s
                           GROUP BY num ORDER BY count(*) DESC, num LIMIT 15""",
                        (экран, с_дня, сегодня),
                    ).fetchall()
                ]

            def разрез(поле: str, предел: int = 50) -> list[dict]:
                return [{'ключ': р[0], 'посетители': int(р[1]), 'сеансы': int(р[2])} for р in с.execute(
                    f"""SELECT {поле}, count(DISTINCT sid), count(*) FROM stats_sessions WHERE day >= %s AND day <= %s
                        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT {int(предел)}""",
                    (с_дня, сегодня)).fetchall()]

            установлено = одно('SELECT count(DISTINCT sid) FROM stats_sessions WHERE standalone AND day >= %s AND day <= %s',
                               с_дня, сегодня)
            установки = {к: 0 for к in ('pwa', 'twa')}
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs WHERE day >= %s AND day <= %s GROUP BY 1',
                                      (с_дня, сегодня)).fetchall():
                установки[вид] = int(раз)
            установки_всего = {к: 0 for к in ('pwa', 'twa')}
            for вид, раз in с.execute('SELECT kind, count(*) FROM stats_installs GROUP BY 1').fetchall():
                установки_всего[вид] = int(раз)
            часы = {f'{int(р[0]):02d}': int(р[1]) for р in с.execute(
                """SELECT EXTRACT(HOUR FROM started_at AT TIME ZONE INTERVAL '+05:00')::int, count(*) FROM stats_sessions
                   WHERE day >= %s AND day <= %s GROUP BY 1""", (с_дня, сегодня)).fetchall()}
            # Страны и города — по сырым сеансам периода (≤ 90 дней): уникальные устройства, без двойного счёта по дням.
            всего_сеансов, с_местом = с.execute(
                "SELECT count(*), count(*) FILTER (WHERE country <> '') FROM stats_sessions WHERE day >= %s AND day <= %s",
                (с_дня, сегодня)).fetchone()
            страны = [{'код': р[0], 'посетители': int(р[1]), 'сеансы': int(р[2])} for р in с.execute(
                """SELECT country, count(DISTINCT sid), count(*) FROM stats_sessions WHERE day >= %s AND day <= %s
                   GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 80""", (с_дня, сегодня)).fetchall()]
            города = [{'страна': р[0], 'город': р[1], 'городRu': р[2], 'посетители': int(р[3]), 'сеансы': int(р[4])}
                      for р in с.execute(
                """SELECT country, city, max(city_ru), count(DISTINCT sid), count(*) FROM stats_sessions
                   WHERE day >= %s AND day <= %s AND country <> '' GROUP BY 1, 2 ORDER BY 4 DESC, 1, 2 LIMIT 100""",
                (с_дня, сегодня)).fetchall()]
            действия = {к: 0 for к in ДЕЙСТВИЯ}
            for действие, раз in с.execute(
                    'SELECT action, sum(hits) FROM stats_actions WHERE day >= %s AND day <= %s GROUP BY 1', (с_дня, сегодня)).fetchall():
                действия[действие] = int(раз)
            # Чат AI Ustaz — из журнала ответов server/ask.py (ask_log: дата и вид ответа, без текста вопроса; 90 дней).
            чат = {'вопросов': 0, 'ответ': 0, 'нет-в-базе': 0, 'к-имаму': 0, 'вне-темы': 0, 'жалоб': 0}
            for вид, раз in с.execute('SELECT kind, count(*) FROM ask_log WHERE at >= %s GROUP BY 1', (начало_периода,)).fetchall():
                чат['вопросов'] += int(раз)
                if вид in чат:
                    чат[вид] = int(раз)
            чат['жалоб'] = одно('SELECT count(*) FROM ask_reports WHERE at >= %s', начало_периода)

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

            уведомления = одно('SELECT count(*) FROM push_subscriptions WHERE schedule_end > %s', _вр(сейчас))
            гео = self._гео.состояние() if self._гео is not None else {'есть': False, 'месяц': '', 'тип': ''}
            return {
                'дней': дней, 'с': с_дня.isoformat(), 'по': сегодня.isoformat(), 'сейчас': сейчас,
                'онлайн': онлайн, 'карточки': карточки,
                'время': {'сеансов': len(секунды), 'среднее': (sum(секунды) // len(секунды)) if секунды else 0,
                          'медиана': медиана(секунды),
                          'наПосетителяВДень': (sum(по_устройствам_дням) // len(по_устройствам_дням)) if по_устройствам_дням else 0},
                'ряд': ряд, 'экраны': экраны, 'разделы': разделы, 'номера': номера,
                'языки': разрез(_ЯЗЫК_SQL), 'устройства': разрез('device'), 'системы': разрез('os'), 'откуда': разрез('ref'),
                'версии': разрез('ver', 15), 'источники': разрез('source'),
                'установлено': установлено, 'установки': установки, 'установкиВсего': установки_всего,
                'страны': страны, 'города': города,
                'гео': {'есть': bool(гео.get('есть')), 'месяц': гео.get('месяц', ''),
                        'определено': int(с_местом or 0), 'сеансов': int(всего_сеансов or 0)},
                'действия': действия, 'чат': чат, 'часы': часы,
                'удержание': {'d1': удержание(1), 'd7': удержание(7), 'd30': удержание(30)},
                'уведомления': {'подписок': уведомления},
            }

    # ───────────── выгрузка CSV ─────────────
    def csv(self, дней: int, сейчас: int, вид: str = 'days') -> str:
        """Суточные итоги за дней (1–3650; итоги хранятся без срока). days — таблица по дням (по-русски), full — все разрезы
        строками «день, метрика, ключ, значение». Разделитель «;» и BOM — чтобы Excel открыл кириллицу и столбцы."""
        дней = max(1, min(int(дней), 3650))
        сегодня = день_алматы(сейчас)
        self.подвести_недостающие(сейчас)
        с_дня = сегодня - timedelta(days=дней - 1)
        with self._с() as с:
            строки = с.execute('SELECT day, metric, key, value FROM stats_daily WHERE day >= %s AND day <= %s ORDER BY 1, 2, 3',
                               (с_дня, сегодня)).fetchall()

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
                   ('source_sessions', 'twa', 'Сеансов: Google Play'), ('install', 'pwa', 'Установок с сайта (PWA)'),
                   ('install', 'twa', 'Установок из Google Play'), ('installed', '', 'Открывали как приложение'),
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
