"""Конкурс приглашений AI Ustaz: своя ссылка у аккаунта, учёт приглашённых, список лидеров, призы по местам.

Решение владельца 29.11.2026: «Мы разыгрываем призы между теми, кто привлечёт к нашему приложению наибольшее количество
людей. То есть мы будем считать по переходу. Как партнёрская программа в Батре, у каждого будет своя ссылка, и по этой
ссылке, если перейдут люди, он автоматом участвует в розыгрыше». Уточнения: призы — ПО МЕСТАМ (топ-3 / топ-10), без
случайного розыгрыша; приглашённый засчитывается, если это НОВОЕ устройство, впервые открывшее AI Ustaz по ссылке, и
ВЕРНУВШЕЕСЯ на другой день (по Алматы) — простые переходы не считаются; в списке — ник аккаунта 16+.
Условия — app/public/contest.html (черновик для владельца и юриста); политика — app/public/privacy.html.

Как считаем:
  1. Ссылка https://aiustaz.pro/?r=<код> — код (6 знаков, без почты) выдаётся аккаунту при первом запросе.
  2. Приложение при ПЕРВОМ открытии на устройстве (на нём AI Ustaz ещё не открывали) с ?r= присылает «визит»: код и
     случайный анонимный номер устройства (dev). Сервер хранит sha256 номера, код пригласившего, день по Алматы и sha256
     выданного токена. Устройство уже было — визит не пишется. Свою ссылку не засчитываем: визит с кукой аккаунта
     пригласившего — отказ «self» (и при возвращении — тоже).
  3. На ДРУГОЙ день (по Алматы, в течение 30 дней) приложение присылает «вернулся» (dev + токен) → приглашение засчитано
     (counted_day). Простой переход без возвращения не считается.
  Без IP: лимиты — по хэшу IP на час (push_limits). Не больше 10 визитов в час с IP, не больше МАКС_В_ДЕНЬ засчитанных в
  сутки на одного пригласившего (остальные ждут следующего дня, не пропадают). Дисквалифицированный (админка) — не в
  списке и визиты по его коду не пишутся.
Период конкурса и призы — из админки (game_settings 'contest'): по умолчанию — календарный месяц по Алматы; призы —
  текст владельца на языках, мест — 3 или 10. Список лидеров — по засчитанным в периоде.

Контракт API (под /api/account/ — кука аккаунта; изменения — X-Aiustaz-Account: 1 и свой Origin; ответы no-store):
  POST /api/account/ref/visit  {code, dev}   -> {ок: true, токен} | {ок: false, причина: code|seen|self|banned}  (429 rate)
  POST /api/account/ref/return {dev, токен}  -> {ок: true, засчитано: bool, причина?: same_day|already|unknown|late|self|day_cap}
  GET  /api/account/ref/me                   -> {код, ссылка, засчитано, всего, ждут, конкурс}   (401 login)
  GET  /api/account/ref/leaders              -> {конкурс, топ: [{место, ник, приглашено, я}], я | null}
  GET  /api/account/ref/contest              -> {конкурс: {с, по, мест, призы: {язык: текст}, дней_осталось, условия}}
  Админка: GET /api/admin/game/ref (viewer+; почта — admin+), GET /api/admin/game/settings (viewer+),
           POST /api/admin/game/settings {вид: 'месяц'|'даты', с?, по?, мест: 3|10, призы: {язык: текст}} (admin+).
Контракт модуля: новый_код(сл) -> str; период(настройки, сегодня) -> (с, по); засчитать_можно(первый, сегодня) -> str|None;
  ХранилищеПриглашений(хранилище); register(app, *, приглашения, игра, хранилище, аккаунт_запроса, доступ, админы,
  ключ_лимита, часы, источники, адрес_сайта, макс_в_день).
"""
from __future__ import annotations

import calendar
import json
import logging
import random
import re
import secrets
import time
from datetime import date, timedelta
from typing import Callable

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from quiz import (ЯЗЫКИ, ТОП, _вр, день_алматы, ключ_устройства, ответ, ошибка, тело_запроса, хэш_токена)

журнал = logging.getLogger('mugalim.referral')

АЛФАВИТ = 'abcdefghjkmnpqrstuvwxyz23456789'   # без i, l, o, 0, 1 — не спутать при наборе
ДЛИНА_КОДА = 6
КОД = re.compile(r'^[a-z2-9]{6,10}$')
ТОКЕН = re.compile(r'^[A-Za-z0-9_-]{20,64}$')
ОКНО_ДНЕЙ = 30                                 # вернуться — в течение 30 дней после первого открытия
МАКС_В_ДЕНЬ = 50                               # засчитанных в сутки на одного пригласившего
ВИЗИТОВ_С_IP_В_ЧАС = 10
АДРЕС_САЙТА = 'https://aiustaz.pro/'
МЕСТ = (3, 10)
МАКС_ПРИЗ = 600


# ───────────────────────── чистые функции ─────────────────────────
def новый_код(сл: random.Random | None = None) -> str:
    с = сл or random.SystemRandom()
    return ''.join(с.choice(АЛФАВИТ) for _ in range(ДЛИНА_КОДА))


def ссылка(код: str, адрес: str = АДРЕС_САЙТА) -> str:
    return адрес.rstrip('/') + '/?r=' + код


def период(настройки: dict | None, сегодня: date) -> tuple[date, date]:
    """Период конкурса: «даты» из админки (с ≤ по) — как есть; иначе — календарный месяц по Алматы."""
    н = настройки or {}
    if н.get('вид') == 'даты':
        try:
            с, по = date.fromisoformat(н['с']), date.fromisoformat(н['по'])
            if с <= по:
                return с, по
        except (KeyError, TypeError, ValueError):
            pass
    последний = calendar.monthrange(сегодня.year, сегодня.month)[1]
    return сегодня.replace(day=1), сегодня.replace(day=последний)


def засчитать_можно(первый: date, сегодня: date) -> str | None:
    """None — можно засчитать; иначе причина: same_day (тот же день по Алматы) или late (позже 30 дней)."""
    if сегодня <= первый:
        return 'same_day'
    if (сегодня - первый).days > ОКНО_ДНЕЙ:
        return 'late'
    return None


def разобрать_настройки(д: dict) -> dict:
    """Настройки конкурса из админки → проверенный dict; ошибка — ValueError(код)."""
    вид = д.get('вид', 'месяц')
    if вид not in ('месяц', 'даты'):
        raise ValueError('kind')
    итог: dict = {'вид': вид}
    if вид == 'даты':
        try:
            с, по = date.fromisoformat(str(д.get('с'))), date.fromisoformat(str(д.get('по')))
        except ValueError as е:
            raise ValueError('dates') from е
        if с > по or (по - с).days > 366:
            raise ValueError('dates')
        итог.update({'с': с.isoformat(), 'по': по.isoformat()})
    мест = д.get('мест', 3)
    if мест not in МЕСТ:
        raise ValueError('places')
    итог['мест'] = мест
    призы = д.get('призы') or {}
    if not isinstance(призы, dict) or set(призы) - set(ЯЗЫКИ):
        raise ValueError('prizes')
    чистые = {}
    for я, т in призы.items():
        if not isinstance(т, str) or len(т) > МАКС_ПРИЗ:
            raise ValueError('prizes')
        т = re.sub(r'[\x00-\x08\x0b-\x1f\x7f<>]', '', т).strip()
        if т:
            чистые[я] = т
    итог['призы'] = чистые
    return итог


# ───────────────────────── хранилище ─────────────────────────
class ХранилищеПриглашений:
    def __init__(self, хранилище) -> None:
        self._х = хранилище

    def _с(self):
        return self._х.соединение()

    def код(self, ид: int) -> str:
        """Код аккаунта; нет — создать (случайный, уникальный)."""
        with self._с() as с:
            р = с.execute('SELECT ref_code FROM game_profiles WHERE user_id = %s', (ид,)).fetchone()
            if р and р[0]:
                return р[0]
            с.execute('INSERT INTO game_profiles (user_id) VALUES (%s) ON CONFLICT (user_id) DO NOTHING', (ид,))
            for _ in range(20):
                к = новый_код()
                if с.execute('SELECT 1 FROM game_profiles WHERE ref_code = %s', (к,)).fetchone():
                    continue
                р = с.execute('UPDATE game_profiles SET ref_code = %s WHERE user_id = %s AND ref_code IS NULL RETURNING ref_code',
                              (к, ид)).fetchone()
                if р:
                    return р[0]
                return с.execute('SELECT ref_code FROM game_profiles WHERE user_id = %s', (ид,)).fetchone()[0]
        raise RuntimeError('не удалось выдать код')

    def по_коду(self, код: str) -> tuple[int, bool] | None:
        with self._с() as с:
            р = с.execute('SELECT user_id, banned FROM game_profiles WHERE ref_code = %s', (код,)).fetchone()
        return (р[0], р[1]) if р else None

    def визит(self, устройство: str, пригласил: int, токен_хэш: str, сейчас: int) -> bool:
        """True — записали (устройство новое); False — устройство уже было."""
        with self._с() as с:
            р = с.execute("""INSERT INTO ref_visits (device, inviter, token_hash, first_day, visited_at)
                             VALUES (%s, %s, %s, %s, %s) ON CONFLICT (device) DO NOTHING RETURNING device""",
                          (устройство, пригласил, токен_хэш, день_алматы(сейчас), _вр(сейчас))).fetchone()
        return bool(р)

    def вернулся(self, устройство: str, токен_хэш: str, сейчас: int, я: int | None, макс_в_день: int) -> tuple[bool, str | None]:
        сегодня = день_алматы(сейчас)
        with self._с() as с:
            р = с.execute('SELECT inviter, token_hash, first_day, counted_day FROM ref_visits WHERE device = %s FOR UPDATE',
                          (устройство,)).fetchone()
            if not р or not secrets.compare_digest(р[1], токен_хэш):
                return False, 'unknown'
            пригласил, _, первый, засчитан = р
            if засчитан is not None:
                return False, 'already'
            if я is not None and я == пригласил:
                return False, 'self'
            причина = засчитать_можно(первый, сегодня)
            if причина:
                return False, причина
            за_день = с.execute('SELECT count(*) FROM ref_visits WHERE inviter = %s AND counted_day = %s',
                                (пригласил, сегодня)).fetchone()[0]
            if за_день >= макс_в_день:
                return False, 'day_cap'
            с.execute('UPDATE ref_visits SET counted_day = %s, counted_at = %s WHERE device = %s', (сегодня, _вр(сейчас), устройство))
        return True, None

    def счёт(self, ид: int, с_: date, по: date) -> dict:
        with self._с() as с:
            р = с.execute("""SELECT count(*) FILTER (WHERE counted_day BETWEEN %s AND %s),
                                    count(*) FILTER (WHERE counted_day IS NOT NULL),
                                    count(*) FILTER (WHERE counted_day IS NULL)
                             FROM ref_visits WHERE inviter = %s""", (с_, по, ид)).fetchone()
        return {'засчитано': р[0], 'всего': р[1], 'ждут': р[2]}

    _ЛИДЕРЫ = """
        WITH s AS (
            SELECT inviter AS user_id, count(*) AS n, MAX(counted_at) AS last, MAX(per_day) AS max_day
            FROM (SELECT inviter, counted_at, count(*) OVER (PARTITION BY inviter, counted_day) AS per_day
                  FROM ref_visits WHERE counted_day BETWEEN %s AND %s) v
            GROUP BY inviter),
        м AS (
            SELECT s.*, p.nick, p.nick_hidden, p.banned, u.email,
                   CASE WHEN p.nick IS NOT NULL AND NOT p.nick_hidden AND NOT p.banned
                        THEN ROW_NUMBER() OVER (PARTITION BY (p.nick IS NOT NULL AND NOT p.nick_hidden AND NOT p.banned)
                                                ORDER BY s.n DESC, s.last ASC) END AS place
            FROM s JOIN account_users u ON u.id = s.user_id LEFT JOIN game_profiles p ON p.user_id = s.user_id)
        SELECT place, nick, n, user_id, nick_hidden, banned, email, max_day FROM м"""

    def лидеры(self, с_: date, по: date, предел: int = ТОП, я: int | None = None, для_админки: bool = False) -> dict:
        with self._с() as с:
            if для_админки:
                строки = с.execute(self._ЛИДЕРЫ + ' ORDER BY n DESC, last ASC LIMIT %s', (с_, по, предел)).fetchall()
            else:
                строки = с.execute(self._ЛИДЕРЫ + ' WHERE place IS NOT NULL ORDER BY place LIMIT %s', (с_, по, предел)).fetchall()
            моя = с.execute(self._ЛИДЕРЫ + ' WHERE user_id = %s', (с_, по, я)).fetchone() if я is not None else None

        def строка(р) -> dict:
            з = {'место': р[0], 'ник': р[1], 'приглашено': int(р[2]), 'я': я is not None and р[3] == я}
            if для_админки:
                з.update({'user_id': р[3], 'скрыт': bool(р[4]), 'дисквалифицирован': bool(р[5]), 'почта': р[6],
                          'больше_всего_за_день': int(р[7])})
            return з
        return {'топ': [строка(р) for р in строки],
                'я': {'место': моя[0], 'приглашено': int(моя[2]), 'ник': моя[1] if not моя[4] else None} if моя else None}

    def настройки(self) -> dict | None:
        with self._с() as с:
            р = с.execute("SELECT value FROM game_settings WHERE key = 'contest'").fetchone()
        return р[0] if р else None

    def задать_настройки(self, з: dict) -> None:
        with self._с() as с:
            с.execute("""INSERT INTO game_settings (key, value, updated_at) VALUES ('contest', %s::jsonb, now())
                         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()""",
                      (json.dumps(з, ensure_ascii=False),))

    def выгрузка(self, ид: int) -> dict:
        with self._с() as с:
            р = с.execute("""SELECT count(*) FILTER (WHERE counted_day IS NOT NULL), count(*) FILTER (WHERE counted_day IS NULL)
                             FROM ref_visits WHERE inviter = %s""", (ид,)).fetchone()
            к = с.execute('SELECT ref_code FROM game_profiles WHERE user_id = %s', (ид,)).fetchone()
        return {'кодПриглашения': к[0] if к else None, 'приглашеноЗасчитано': р[0], 'приглашенийЖдут': р[1]}

    def убрать_старое(self, сейчас: int) -> dict:
        до = день_алматы(сейчас) - timedelta(days=ОКНО_ДНЕЙ + 1)
        with self._с() as с:
            н = с.execute('DELETE FROM ref_visits WHERE counted_day IS NULL AND first_day < %s', (до,)).rowcount
        return {'незасчитанные переходы': н}


# ───────────────────────── маршруты ─────────────────────────
def register(app, *, приглашения: ХранилищеПриглашений, хранилище, аккаунт_запроса: Callable[[Request], dict | None],
             доступ=None, админы=None, ключ_лимита: Callable[[Request], str], часы: Callable[[], float] = time.time,
             источники: str = 'https://aiustaz.pro,https://www.aiustaz.pro', адрес_сайта: str = АДРЕС_САЙТА,
             макс_в_день: int = МАКС_В_ДЕНЬ) -> None:
    разрешённые = {и.strip().rstrip('/') for и in источники.split(',') if и.strip()}

    def сейчас() -> int:
        return int(часы() * 1000)

    async def лимит(ключ: str, окно: int, предел: int) -> bool:
        return await run_in_threadpool(хранилище.учесть, ключ, окно, предел, сейчас())

    async def кто(запрос: Request) -> dict | None:
        return await run_in_threadpool(аккаунт_запроса, запрос)

    def конкурс(настройки: dict | None, т: int) -> dict:
        сегодня = день_алматы(т)
        с, по = период(настройки, сегодня)
        н = настройки or {}
        return {'с': с.isoformat(), 'по': по.isoformat(), 'вид': н.get('вид', 'месяц'), 'мест': н.get('мест', 3),
                'призы': н.get('призы') or {}, 'дней_осталось': max(0, (по - сегодня).days + 1) if сегодня <= по else 0,
                'идёт': с <= сегодня <= по, 'условия': '/contest.html'}

    @app.post('/api/account/ref/visit')
    async def визит(запрос: Request):
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        код, устройство = д.get('code'), ключ_устройства(д.get('dev'))
        if not isinstance(код, str) or not КОД.fullmatch(код.lower()):
            return ответ({'ок': False, 'причина': 'code'})
        if устройство is None:
            return ошибка(400, 'dev')
        if not await лимит('refv:' + ключ_лимита(запрос), 3600, ВИЗИТОВ_С_IP_В_ЧАС):
            return ошибка(429, 'rate')
        кто_он = await run_in_threadpool(приглашения.по_коду, код.lower())
        if кто_он is None:
            return ответ({'ок': False, 'причина': 'code'})
        пригласил, бан = кто_он
        if бан:
            return ответ({'ок': False, 'причина': 'banned'})
        я = await кто(запрос)
        if я and я['id'] == пригласил:
            return ответ({'ок': False, 'причина': 'self'})
        if not await лимит(f'refi:{пригласил}', 3600, 120):
            return ошибка(429, 'rate')
        токен = secrets.token_urlsafe(24)
        if not await run_in_threadpool(приглашения.визит, устройство, пригласил, хэш_токена(токен), сейчас()):
            return ответ({'ок': False, 'причина': 'seen'})
        return ответ({'ок': True, 'токен': токен})

    @app.post('/api/account/ref/return')
    async def вернулся(запрос: Request):
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        устройство, токен = ключ_устройства(д.get('dev')), д.get('токен')
        if устройство is None or not isinstance(токен, str) or not ТОКЕН.fullmatch(токен):
            return ошибка(400, 'body')
        if not await лимит('refr:' + ключ_лимита(запрос), 3600, 60):
            return ошибка(429, 'rate')
        я = await кто(запрос)
        засчитано, причина = await run_in_threadpool(приглашения.вернулся, устройство, хэш_токена(токен), сейчас(),
                                                     я['id'] if я else None, макс_в_день)
        return ответ({'ок': True, 'засчитано': засчитано, **({'причина': причина} if причина else {})})

    @app.get('/api/account/ref/contest')
    async def условия(запрос: Request):
        return ответ({'конкурс': конкурс(await run_in_threadpool(приглашения.настройки), сейчас())})

    @app.get('/api/account/ref/me')
    async def мой(запрос: Request):
        я = await кто(запрос)
        if not я:
            return ошибка(401, 'login')
        т = сейчас()
        к = конкурс(await run_in_threadpool(приглашения.настройки), т)
        код = await run_in_threadpool(приглашения.код, я['id'])
        счёт = await run_in_threadpool(приглашения.счёт, я['id'], date.fromisoformat(к['с']), date.fromisoformat(к['по']))
        return ответ({'код': код, 'ссылка': ссылка(код, адрес_сайта), **счёт, 'конкурс': к})

    @app.get('/api/account/ref/leaders')
    async def лидеры(запрос: Request):
        if not await лимит('refl:' + ключ_лимита(запрос), 60, 60):
            return ошибка(429, 'rate')
        я = await кто(запрос)
        к = конкурс(await run_in_threadpool(приглашения.настройки), сейчас())
        д = await run_in_threadpool(приглашения.лидеры, date.fromisoformat(к['с']), date.fromisoformat(к['по']), ТОП,
                                    я['id'] if я else None)
        return ответ({'конкурс': к, **д})

    if доступ is None:
        return

    @app.get('/api/admin/game/ref')
    async def админ_лидеры(запрос: Request):
        кто_админ, отказ = await доступ(запрос, 'viewer')
        if отказ:
            return отказ
        к = конкурс(await run_in_threadpool(приглашения.настройки), сейчас())
        д = await run_in_threadpool(lambda: приглашения.лидеры(date.fromisoformat(к['с']), date.fromisoformat(к['по']), 200, None, True))
        if кто_админ['роль'] not in ('admin', 'owner'):
            for з in д['топ']:
                з['почта'] = None
        return ответ({'конкурс': к, **д, 'макс_в_день': макс_в_день})

    @app.get('/api/admin/game/settings')
    async def админ_настройки(запрос: Request):
        _, отказ = await доступ(запрос, 'viewer')
        if отказ:
            return отказ
        н = await run_in_threadpool(приглашения.настройки)
        return ответ({'настройки': н or {'вид': 'месяц', 'мест': 3, 'призы': {}}, 'конкурс': конкурс(н, сейчас())})

    @app.post('/api/admin/game/settings')
    async def админ_задать(запрос: Request):
        кто_админ, отказ = await доступ(запрос, 'admin', True)
        if отказ:
            return отказ
        д = await тело_запроса(запрос, разрешённые, 16 * 1024, заголовок=False)
        if isinstance(д, JSONResponse):
            return д
        try:
            з = разобрать_настройки(д)
        except ValueError as е:
            return ошибка(400, str(е))
        await run_in_threadpool(приглашения.задать_настройки, з)
        if админы is not None:
            await run_in_threadpool(админы.записать, кто_админ, 'игры: конкурс', 'настройки',
                                    {'вид': з['вид'], 'с': з.get('с'), 'по': з.get('по'), 'мест': з['мест'], 'призы': sorted(з['призы'])})
        return ответ({'ок': True, 'настройки': з, 'конкурс': конкурс(з, сейчас())})
