"""Викторина «Вопросы по исламу» со списком лидеров и ник для списков (AI Ustaz).

Решение владельца 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее
количество вопросов, он набирает очки. И такой будет список лидеров». Уточнения: в списках лидеров — никнейм, только с
аккаунтом 16+ (без настоящего имени и почты); без аккаунта играть можно, но без места в рейтинге. Это осознанное
исключение из CLAUDE.md правило 9 только для викторины ЗНАНИЙ — рейтингов поклонения нет.

Вопросы — только из проверенного банка server/quiz_bank.json (собирает tools/quiz/build_quiz.py из метаданных Tanzil,
копии Tanzil Uthmani v1.1, «Учимся намазу» и content/quiz/manual.json). В рантайме ничего не генерируется, LLM нет.
Черновики (раздел намаза и ручные вопросы, пока их не проверил устаз — правило 11) в раунды не попадают.

Раунд: 10 вопросов по 4 варианта, на вопрос — СЕКУНД (15) секунд. Вопросы — по одному: сервер выдаёт следующий только
после ответа на текущий и по запросу приложения (…/next), правильный ответ — только после ответа. Время — по часам сервера: от выдачи вопроса (asked_at)
до прихода ответа.
Очки за вопрос: неверно или позже СЕКУНД + ДОПУСК_С — 0; верно — 100 + ⌊100 × (T − t) / T⌋, где T = СЕКУНД × 1000 мс,
  t = min(T, max(0, мс_по_серверу − 500)) (полсекунды — на сеть и отрисовку). Ответ за ≤ 0,5 с — 200, на 15-й секунде —
  100. За раунд — до 2000.
Защита от накрутки: время по серверу; вопросы по одному; раунд — по токену (в базе — sha256), один активный раунд на
  аккаунт или устройство (новый раунд бросает прежний: брошенный в рейтинг не идёт); лимит раундов в сутки по Алматы —
  РАУНДОВ_В_ДЕНЬ на аккаунт (10) и РАУНДОВ_УСТРОЙСТВА без аккаунта (20); 30 раундов в час с IP (хэш, в push_limits);
  вопрос из трёх последних раундов не повторяется; раунд без ответа 10 минут — просрочен.
Списки лидеров: неделя (пн–вс по Алматы) и всё время — сумма очков завершённых раундов аккаунта; только аккаунты с
  ником, не скрытым модератором и без дисквалификации; топ-50 и своё место. Порядок: очки ↓, верных ↓, кто раньше набрал.
Ник: 3–20 знаков (server/nick.py), можно сменить; уникален без учёта регистра. Модератор скрывает ник (до смены) и
  дисквалифицирует (не в списках) — админка → «Игры»; каждое действие — в журнал admin_audit.

Все маршруты для приложения — под /api/account/… (кука аккаунта aiustaz_account живёт на Path=/api/account, nginx-
локация /api/account/ уже есть); изменения — POST с X-Aiustaz-Account: 1 и своим Origin. Ответы no-store.
Контракт API:
  POST /api/account/quiz/start  {lang, dev?}          -> {раунд, вопрос: {i, из, q, n?, ar?, o: [4], секунд}, рейтинг,
                                                          осталось}   (429 rate | day_limit, 503 bank)
  POST /api/account/quiz/answer {раунд, i, выбор}     -> {верно, правильный, очки, мс, счёт, верных, далее: i | null, итог | null}
                                                          (выбор −1 — время вышло; 404 round, 409 order, 410 expired)
  POST /api/account/quiz/next   {раунд}              -> {вопрос: {i, из, q, n?, ar?, o, секунд, прошло_мс, счёт, верных}} —
                                                          следующий вопрос; время пошло только сейчас (пока человек смотрит
                                                          разбор, оно не идёт); повторный вызов — тот же вопрос, время не
                                                          сбрасывается (прошло_мс)
  GET  /api/account/quiz/leaders?period=week|all     -> {период, с?, по?, топ: [{место, ник, очки, верных, я}], я | null}
  GET  /api/account/game/me                          -> {ник, ник_скрыт, дисквалифицирован}   (401 login)
  POST /api/account/game/nick {nick}                 -> {ок, ник}   (400 nick_len | nick_chars | nick_contact |
                                                          nick_reserved | nick_bad, 409 nick_taken, 429 rate)
  Админка (admin.доступ): GET /api/admin/game/quiz?period=week|all (viewer+; почта — admin+), GET /api/admin/game/bank
  (viewer+), POST /api/admin/game/user {user_id, nick_hidden?, banned?} (admin+) -> {ок}.
Хранится (миграция 029): game_profiles (ник, скрыт, дисквалифицирован, код приглашения), quiz_rounds (вопросы, ответы с
  временем, очки; без аккаунта — только sha256 номера устройства; удаляются через 7 дней). IP не храним.
Контракт модуля:
  загрузить_банк(путь) -> Банк;  очки(верно, мс, секунд) -> int;  выбрать_вопросы(банк, недавние, сл, n) -> list[str]
  вопрос_наружу(вопрос, язык, порядок) -> dict;  день_алматы(мс) -> date;  неделя(день) -> date;  ключ_устройства(dev)
  ХранилищеИгры(хранилище); register(app, *, игра, банк, хранилище, аккаунт_запроса, доступ, админы, ключ_лимита, часы,
           источники, секунд, раундов_в_день, раундов_устройства)
"""
from __future__ import annotations

import hashlib
import json
import logging
import pathlib
import random
import re
import secrets
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Callable

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

import nick as ники

журнал = logging.getLogger('mugalim.quiz')

ПОЯС = timezone(timedelta(hours=5))          # сутки и неделя — по Алматы (CLAUDE.md)
ПУТЬ_БАНКА = pathlib.Path(__file__).resolve().parent / 'quiz_bank.json'
ЯЗЫКИ = ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur')
ВОПРОСОВ = 10
СЕКУНД = 15
ДОПУСК_С = 3                                 # ответ, пришедший позже СЕКУНД + ДОПУСК_С, — «время вышло»
СЕТЬ_МС = 500
ПРОСРОЧКА_С = 600                            # раунд без ответа 10 минут — брошен
РАУНДОВ_В_ДЕНЬ = 10
РАУНДОВ_УСТРОЙСТВА = 20
РАУНДОВ_С_IP_В_ЧАС = 30
НЕ_ПОВТОРЯТЬ_РАУНДОВ = 3
МАКС_ВИДА = 3                                # не больше 3 вопросов одного вида в раунде
ТОП = 50
ХРАНИТЬ_БЕЗ_АККАУНТА_ДНЕЙ = 7
УСТРОЙСТВО = re.compile(r'^[A-Za-z0-9_-]{16,40}$')
ТОКЕН = re.compile(r'^[A-Za-z0-9_-]{20,64}$')
ЗАГОЛОВОК = 'x-aiustaz-account'


# ───────────────────────── чистые функции ─────────────────────────
class ОшибкаБанка(Exception):
    pass


@dataclass(frozen=True)
class Банк:
    вопросы: dict            # id → вопрос
    живые: tuple             # id вопросов для игры (без черновиков)
    sha256: str

    def вид(self, ид: str) -> str:
        return self.вопросы[ид]['вид']


def загрузить_банк(путь: pathlib.Path = ПУТЬ_БАНКА) -> Банк:
    сырые = pathlib.Path(путь).read_bytes()
    д = json.loads(сырые)
    if д.get('формат') != 1 or not isinstance(д.get('вопросы'), list):
        raise ОшибкаБанка('формат банка')
    вопросы: dict[str, dict] = {}
    for в in д['вопросы']:
        т = в.get('т') or {}
        for я, з in т.items():
            if len(з.get('o') or []) != 4:
                raise ОшибкаБанка(f'{в.get("id")}: не 4 варианта ({я})')
        вопросы[в['id']] = в
    живые = tuple(ид for ид, в in вопросы.items() if в.get('черновик') is False and all(я in в['т'] for я in ('ru', 'en')))
    if len(живые) < ВОПРОСОВ:
        raise ОшибкаБанка('в банке меньше 10 вопросов для игры')
    return Банк(вопросы, живые, hashlib.sha256(сырые).hexdigest())


def очки(верно: bool, мс: int, секунд: int = СЕКУНД) -> int:
    """100 + бонус за скорость до 100 (см. шапку); неверно или позже срока — 0."""
    if not верно or мс > (секунд + ДОПУСК_С) * 1000:
        return 0
    т_всего = секунд * 1000
    т = min(т_всего, max(0, мс - СЕТЬ_МС))
    return 100 + (100 * (т_всего - т)) // т_всего


def выбрать_вопросы(банк: Банк, недавние: set[str], сл: random.Random, n: int = ВОПРОСОВ) -> list[str]:
    """n разных вопросов игры: сначала не из недавних раундов, не больше МАКС_ВИДА одного вида."""
    свежие = [ид for ид in банк.живые if ид not in недавние]
    сл.shuffle(свежие)
    остальные = [ид for ид in банк.живые if ид in недавние]
    сл.shuffle(остальные)
    выбор: list[str] = []
    видов: dict[str, int] = {}
    for ид in свежие + остальные:
        в = банк.вид(ид)
        if видов.get(в, 0) >= МАКС_ВИДА:
            continue
        выбор.append(ид)
        видов[в] = видов.get(в, 0) + 1
        if len(выбор) == n:
            return выбор
    for ид in свежие + остальные:  # видов мало — добираем без ограничения
        if ид not in выбор:
            выбор.append(ид)
            if len(выбор) == n:
                break
    return выбор


def порядок(сл: random.Random) -> list[int]:
    п = [0, 1, 2, 3]
    сл.shuffle(п)
    return п


def язык_вопроса(вопрос: dict, язык: str) -> str:
    т = вопрос['т']
    return язык if язык in т else ('en' if 'en' in т else 'ru')


def вопрос_наружу(вопрос: dict, язык: str, порядок_вариантов: list[int]) -> dict:
    """Текст вопроса на языке (нет языка — en) и варианты в порядке раунда; какой верный — не говорим."""
    з = вопрос['т'][язык_вопроса(вопрос, язык)]
    итог = {'q': з['q'], 'o': [з['o'][и] for и in порядок_вариантов]}
    if з.get('n'):
        итог['n'] = з['n']
    if з.get('ar'):
        итог['ar'] = з['ar']
    return итог


def день_алматы(мс: int) -> date:
    return datetime.fromtimestamp(мс / 1000, tz=ПОЯС).date()


def неделя(день: date) -> date:
    return день - timedelta(days=день.weekday())


def ключ_устройства(dev: object) -> str | None:
    """Анонимный номер устройства (случайный, с устройства) → sha256[:32]; мусор — None."""
    if not isinstance(dev, str) or not УСТРОЙСТВО.fullmatch(dev):
        return None
    return hashlib.sha256(('dev:' + dev).encode()).hexdigest()[:32]


def хэш_токена(т: str) -> str:
    return hashlib.sha256(т.encode()).hexdigest()


def _вр(мс: int) -> datetime:
    return datetime.fromtimestamp(мс / 1000, tz=timezone.utc)


def _мс(в: datetime | None) -> int | None:
    return int(в.timestamp() * 1000) if в else None


# ───────────────────────── хранилище ─────────────────────────
class НикЗанят(Exception):
    pass


class ХранилищеИгры:
    def __init__(self, хранилище) -> None:
        self._х = хранилище

    def _с(self):
        return self._х.соединение()

    # ───────────── профиль ─────────────
    def профиль(self, ид: int) -> dict:
        with self._с() as с:
            р = с.execute('SELECT nick, nick_hidden, banned, ref_code FROM game_profiles WHERE user_id = %s', (ид,)).fetchone()
        if not р:
            return {'ник': None, 'скрыт': False, 'дисквалифицирован': False, 'код': None}
        return {'ник': р[0], 'скрыт': р[1], 'дисквалифицирован': р[2], 'код': р[3]}

    def задать_ник(self, ид: int, ник: str, сейчас: int) -> None:
        ключ = ники.ключ_ника(ник)
        import psycopg

        try:
            with self._с() as с:
                с.execute("""INSERT INTO game_profiles (user_id, nick, nick_key, nick_at) VALUES (%s, %s, %s, %s)
                             ON CONFLICT (user_id) DO UPDATE SET nick = EXCLUDED.nick, nick_key = EXCLUDED.nick_key,
                               nick_at = EXCLUDED.nick_at, nick_hidden = FALSE""", (ид, ник, ключ, _вр(сейчас)))
        except psycopg.errors.UniqueViolation as е:
            raise НикЗанят() from е

    def пометить(self, ид: int, *, скрыт: bool | None = None, дисквалифицирован: bool | None = None) -> bool:
        with self._с() as с:
            if not с.execute('SELECT 1 FROM account_users WHERE id = %s', (ид,)).fetchone():
                return False
            с.execute('INSERT INTO game_profiles (user_id) VALUES (%s) ON CONFLICT (user_id) DO NOTHING', (ид,))
            if скрыт is not None:
                с.execute('UPDATE game_profiles SET nick_hidden = %s WHERE user_id = %s', (скрыт, ид))
            if дисквалифицирован is not None:
                с.execute('UPDATE game_profiles SET banned = %s WHERE user_id = %s', (дисквалифицирован, ид))
        return True

    # ───────────── раунды ─────────────
    def раундов_за_день(self, ид: int | None, устройство: str | None, день: date) -> int:
        with self._с() as с:
            if ид is not None:
                return с.execute('SELECT count(*) FROM quiz_rounds WHERE user_id = %s AND day = %s', (ид, день)).fetchone()[0]
            return с.execute('SELECT count(*) FROM quiz_rounds WHERE device = %s AND day = %s AND user_id IS NULL',
                             (устройство, день)).fetchone()[0]

    def недавние_вопросы(self, ид: int | None, устройство: str | None, раундов: int = НЕ_ПОВТОРЯТЬ_РАУНДОВ) -> set[str]:
        with self._с() as с:
            if ид is not None:
                строки = с.execute('SELECT questions FROM quiz_rounds WHERE user_id = %s ORDER BY started_at DESC LIMIT %s',
                                   (ид, раундов)).fetchall()
            elif устройство:
                строки = с.execute('SELECT questions FROM quiz_rounds WHERE device = %s ORDER BY started_at DESC LIMIT %s',
                                   (устройство, раундов)).fetchall()
            else:
                return set()
        return {в['q'] for р in строки for в in р[0]}

    def начать(self, ид_раунда: str, ид: int | None, устройство: str | None, язык: str, вопросы: list[dict], сейчас: int) -> None:
        день = день_алматы(сейчас)
        with self._с() as с:
            # Один раунд за раз: прежний активный — брошен (в рейтинг не идёт).
            if ид is not None:
                с.execute("UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s WHERE user_id = %s AND status = 'active'",
                          (_вр(сейчас), ид))
            elif устройство:
                с.execute("""UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s
                             WHERE device = %s AND user_id IS NULL AND status = 'active'""", (_вр(сейчас), устройство))
            с.execute("""INSERT INTO quiz_rounds (id, user_id, device, lang, day, week, started_at, questions, asked_at)
                         VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)""",
                      (ид_раунда, ид, устройство if ид is None else None, язык, день, неделя(день), _вр(сейчас),
                       json.dumps(вопросы), _вр(сейчас)))

    def ответить(self, ид_раунда: str, i: int, выбор: int, сейчас: int, банк: Банк, секунд: int) -> dict:
        """Ответ на текущий вопрос — одной транзакцией (FOR UPDATE). Итог — dict ответа или {'ошибка': код}."""
        with self._с() as с:
            р = с.execute("""SELECT user_id, lang, questions, answers, current, asked_at, score, correct, status, week, issued
                             FROM quiz_rounds WHERE id = %s FOR UPDATE""", (ид_раунда,)).fetchone()
            if not р:
                return {'ошибка': 'round'}
            ид, язык, вопросы, ответы, текущий, спрошен, счёт, верных, статус, нед, выдан = р
            if статус != 'active':
                return {'ошибка': 'expired' if статус == 'abandoned' else 'order'}
            мс = сейчас - _мс(спрошен)
            if мс > ПРОСРОЧКА_С * 1000:
                с.execute("UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s WHERE id = %s", (_вр(сейчас), ид_раунда))
                return {'ошибка': 'expired'}
            if i != текущий or not выдан:
                return {'ошибка': 'order', 'i': текущий}
            в = вопросы[i]
            п = в['p']
            правильный = п.index(0)          # где стоит верный вариант (o[0] банка) в порядке раунда
            вовремя = мс <= (секунд + ДОПУСК_С) * 1000
            верно = вовремя and выбор == правильный
            о = очки(верно, мс, секунд)
            ответы = list(ответы) + [{'c': выбор if вовремя else -1, 'ms': int(мс), 'pts': о}]
            счёт += о
            верных += 1 if верно else 0
            далее = None
            итог = None
            if i + 1 < len(вопросы):
                # Следующий вопрос — только по запросу (POST …/next): время разбора ответа не считается.
                с.execute("""UPDATE quiz_rounds SET answers = %s::jsonb, current = %s, issued = FALSE, asked_at = %s, score = %s,
                             correct = %s WHERE id = %s""", (json.dumps(ответы), i + 1, _вр(сейчас), счёт, верных, ид_раунда))
                далее = i + 1
            else:
                с.execute("""UPDATE quiz_rounds SET answers = %s::jsonb, current = %s, score = %s, correct = %s,
                             status = 'done', finished_at = %s WHERE id = %s""",
                          (json.dumps(ответы), i + 1, счёт, верных, _вр(сейчас), ид_раунда))
                итог = {'счёт': счёт, 'верных': верных, 'из': len(вопросы), 'рейтинг': ид is not None}
            return {'верно': верно, 'правильный': правильный, 'очки': о, 'мс': int(мс), 'счёт': счёт, 'верных': верных,
                    'далее': далее, 'итог': итог, '_ид': ид, '_неделя': нед}

    def следующий(self, ид_раунда: str, сейчас: int, банк: Банк, секунд: int) -> dict:
        """Выдать текущий вопрос: впервые — время пошло (asked_at); повторно — тот же вопрос, время не сбрасывается."""
        with self._с() as с:
            р = с.execute("""SELECT lang, questions, current, asked_at, status, issued, score, correct
                             FROM quiz_rounds WHERE id = %s FOR UPDATE""", (ид_раунда,)).fetchone()
            if not р:
                return {'ошибка': 'round'}
            язык, вопросы, текущий, спрошен, статус, выдан, счёт, верных = р
            if статус != 'active':
                return {'ошибка': 'expired' if статус == 'abandoned' else 'order'}
            if сейчас - _мс(спрошен) > ПРОСРОЧКА_С * 1000:
                с.execute("UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s WHERE id = %s", (_вр(сейчас), ид_раунда))
                return {'ошибка': 'expired'}
            прошло = 0
            if not выдан:
                с.execute('UPDATE quiz_rounds SET issued = TRUE, asked_at = %s WHERE id = %s', (_вр(сейчас), ид_раунда))
            else:
                прошло = сейчас - _мс(спрошен)
            в = вопросы[текущий]
            return {'i': текущий, 'из': len(вопросы), **вопрос_наружу(банк.вопросы[в['q']], язык, в['p']), 'секунд': секунд,
                    'прошло_мс': int(прошло), 'счёт': счёт, 'верных': верных}

    # ───────────── лидеры ─────────────
    _ЛИДЕРЫ = """
        WITH s AS (
            SELECT r.user_id, SUM(r.score)::bigint AS score, SUM(r.correct)::bigint AS correct, MAX(r.finished_at) AS last,
                   COUNT(*) AS rounds, AVG((SELECT AVG((a->>'ms')::int) FROM jsonb_array_elements(r.answers) a)) AS avg_ms
            FROM quiz_rounds r
            WHERE r.status = 'done' AND r.user_id IS NOT NULL {условие}
            GROUP BY r.user_id),
        м AS (
            SELECT s.*, p.nick, p.nick_hidden, p.banned, u.email,
                   CASE WHEN p.nick IS NOT NULL AND NOT p.nick_hidden AND NOT p.banned AND s.score > 0
                        THEN ROW_NUMBER() OVER (PARTITION BY (p.nick IS NOT NULL AND NOT p.nick_hidden AND NOT p.banned AND s.score > 0)
                                                ORDER BY s.score DESC, s.correct DESC, s.last ASC) END AS place
            FROM s JOIN account_users u ON u.id = s.user_id LEFT JOIN game_profiles p ON p.user_id = s.user_id)
        SELECT place, nick, score, correct, user_id, nick_hidden, banned, email, rounds, avg_ms FROM м"""

    def лидеры(self, период: str, сейчас: int, предел: int = ТОП, я: int | None = None, для_админки: bool = False) -> dict:
        н = неделя(день_алматы(сейчас))
        условие, параметры = ('AND r.week = %s', (н,)) if период == 'week' else ('', ())
        запрос = self._ЛИДЕРЫ.format(условие=условие)
        with self._с() as с:
            if для_админки:
                строки = с.execute(запрос + ' ORDER BY score DESC, correct DESC LIMIT %s', (*параметры, предел)).fetchall()
            else:
                строки = с.execute(запрос + ' WHERE place IS NOT NULL ORDER BY place LIMIT %s', (*параметры, предел)).fetchall()
            моя = None
            if я is not None:
                моя = с.execute(запрос + ' WHERE user_id = %s', (*параметры, я)).fetchone()
        def строка(р) -> dict:
            з = {'место': р[0], 'ник': р[1], 'очки': int(р[2]), 'верных': int(р[3]), 'я': я is not None and р[4] == я}
            if для_админки:
                з.update({'user_id': р[4], 'скрыт': bool(р[5]), 'дисквалифицирован': bool(р[6]), 'почта': р[7],
                          'раундов': int(р[8]), 'среднее_мс': int(р[9]) if р[9] is not None else None})
            return з
        итог = {'период': период, 'топ': [строка(р) for р in строки]}
        if период == 'week':
            итог['с'] = н.isoformat()
            итог['по'] = (н + timedelta(days=6)).isoformat()
        итог['я'] = None
        if моя is not None:
            итог['я'] = {'место': моя[0], 'очки': int(моя[2]), 'верных': int(моя[3]), 'ник': моя[1] if not моя[5] else None}
        return итог

    def место_недели(self, ид: int, сейчас: int) -> int | None:
        return (self.лидеры('week', сейчас, 1, я=ид).get('я') or {}).get('место')

    def выгрузка(self, ид: int) -> dict:
        with self._с() as с:
            р = с.execute("""SELECT count(*), COALESCE(SUM(score), 0), COALESCE(SUM(correct), 0) FROM quiz_rounds
                             WHERE user_id = %s AND status = 'done'""", (ид,)).fetchone()
        п = self.профиль(ид)
        return {'ник': п['ник'], 'никСкрыт': п['скрыт'], 'дисквалифицирован': п['дисквалифицирован'],
                'викторина': {'раундов': р[0], 'очков': int(р[1]), 'верных': int(р[2])}}

    def убрать_старое(self, сейчас: int) -> dict:
        до = _вр(сейчас - ХРАНИТЬ_БЕЗ_АККАУНТА_ДНЕЙ * 86_400_000)
        with self._с() as с:
            без = с.execute('DELETE FROM quiz_rounds WHERE user_id IS NULL AND started_at < %s', (до,)).rowcount
            брошены = с.execute("DELETE FROM quiz_rounds WHERE status <> 'done' AND started_at < %s", (до,)).rowcount
        return {'раунды без аккаунта': без, 'брошенные': брошены}


# ───────────────────────── маршруты ─────────────────────────
def ответ(данные: dict, код: int = 200) -> JSONResponse:
    return JSONResponse(данные, status_code=код, headers={'Cache-Control': 'no-store'})


def ошибка(код: int, что: str, **ещё) -> JSONResponse:
    return ответ({'ошибка': что, **ещё}, код)


async def тело_запроса(запрос: Request, разрешённые: set[str], предел: int = 4096, заголовок: bool = True) -> dict | JSONResponse:
    """Изменение: свой Origin (или без него), X-Aiustaz-Account: 1, JSON-объект ≤ предел байт."""
    источник = запрос.headers.get('origin')
    if источник is not None and источник.rstrip('/') not in разрешённые:
        return ошибка(403, 'origin')
    if заголовок and запрос.headers.get(ЗАГОЛОВОК) != '1':
        return ошибка(403, 'header')
    длина = запрос.headers.get('content-length')
    if длина is not None and (not длина.isdigit() or int(длина) > предел):
        return ошибка(413, 'size')
    сырое = await запрос.body()
    if len(сырое) > предел:
        return ошибка(413, 'size')
    try:
        д = json.loads(сырое or b'{}')
    except (ValueError, UnicodeDecodeError):
        return ошибка(400, 'json')
    return д if isinstance(д, dict) else ошибка(400, 'body')


def register(app, *, игра: ХранилищеИгры, банк: Банк | None, хранилище, аккаунт_запроса: Callable[[Request], dict | None],
             доступ=None, админы=None, ключ_лимита: Callable[[Request], str], часы: Callable[[], float] = time.time,
             источники: str = 'https://aiustaz.pro,https://www.aiustaz.pro', секунд: int = СЕКУНД,
             раундов_в_день: int = РАУНДОВ_В_ДЕНЬ, раундов_устройства: int = РАУНДОВ_УСТРОЙСТВА,
             случайность: random.Random | None = None) -> None:
    разрешённые = {и.strip().rstrip('/') for и in источники.split(',') if и.strip()}
    сл = случайность or random.SystemRandom()

    def сейчас() -> int:
        return int(часы() * 1000)

    async def лимит(ключ: str, окно: int, предел: int) -> bool:
        return await run_in_threadpool(хранилище.учесть, ключ, окно, предел, сейчас())

    async def кто(запрос: Request) -> dict | None:
        return await run_in_threadpool(аккаунт_запроса, запрос)

    @app.post('/api/account/quiz/start')
    async def начать(запрос: Request):
        if банк is None:
            return ошибка(503, 'bank')
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        язык = д.get('lang') if д.get('lang') in ЯЗЫКИ else 'ru'
        устройство = ключ_устройства(д.get('dev'))
        if not await лимит('quizs:' + ключ_лимита(запрос), 3600, РАУНДОВ_С_IP_В_ЧАС):
            return ошибка(429, 'rate')
        я = await кто(запрос)
        ид = я['id'] if я else None
        if ид is None and устройство is None:
            return ошибка(400, 'dev')
        т = сейчас()
        было = await run_in_threadpool(игра.раундов_за_день, ид, устройство, день_алматы(т))
        предел = раундов_в_день if ид is not None else раундов_устройства
        if было >= предел:
            return ошибка(429, 'day_limit', предел=предел)
        недавние = await run_in_threadpool(игра.недавние_вопросы, ид, устройство)
        выбор = выбрать_вопросы(банк, недавние, сл)
        вопросы = [{'q': в, 'p': порядок(сл)} for в in выбор]
        токен = secrets.token_urlsafe(24)
        await run_in_threadpool(игра.начать, хэш_токена(токен), ид, устройство, язык, вопросы, т)
        первый = вопросы[0]
        return ответ({'раунд': токен, 'рейтинг': ид is not None, 'осталось': предел - было - 1,
                      'вопрос': {'i': 0, 'из': len(вопросы), **вопрос_наружу(банк.вопросы[первый['q']], язык, первый['p']),
                                 'секунд': секунд}})

    @app.post('/api/account/quiz/answer')
    async def ответить(запрос: Request):
        if банк is None:
            return ошибка(503, 'bank')
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        токен, i, выбор = д.get('раунд'), д.get('i'), д.get('выбор')
        if not isinstance(токен, str) or not ТОКЕН.fullmatch(токен):
            return ошибка(400, 'round')
        if not isinstance(i, int) or isinstance(i, bool) or not 0 <= i < ВОПРОСОВ:
            return ошибка(400, 'i')
        if not isinstance(выбор, int) or isinstance(выбор, bool) or not -1 <= выбор <= 3:
            return ошибка(400, 'choice')
        if not await лимит('quiza:' + ключ_лимита(запрос), 60, 120):
            return ошибка(429, 'rate')
        т = сейчас()
        итог = await run_in_threadpool(игра.ответить, хэш_токена(токен), i, выбор, т, банк, секунд)
        if 'ошибка' in итог:
            код = итог['ошибка']
            return ошибка({'round': 404, 'order': 409, 'expired': 410}[код], код, **({'i': итог['i']} if 'i' in итог else {}))
        ид = итог.pop('_ид')
        итог.pop('_неделя')
        if итог['итог'] and ид is not None:
            профиль = await run_in_threadpool(игра.профиль, ид)
            итог['итог']['ник'] = bool(профиль['ник']) and not профиль['скрыт']
            итог['итог']['место_недели'] = await run_in_threadpool(игра.место_недели, ид, т)
        return ответ(итог)

    @app.post('/api/account/quiz/next')
    async def следующий(запрос: Request):
        if банк is None:
            return ошибка(503, 'bank')
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        токен = д.get('раунд')
        if not isinstance(токен, str) or not ТОКЕН.fullmatch(токен):
            return ошибка(400, 'round')
        if not await лимит('quiza:' + ключ_лимита(запрос), 60, 120):
            return ошибка(429, 'rate')
        итог = await run_in_threadpool(игра.следующий, хэш_токена(токен), сейчас(), банк, секунд)
        if 'ошибка' in итог:
            return ошибка({'round': 404, 'order': 409, 'expired': 410}[итог['ошибка']], итог['ошибка'])
        return ответ({'вопрос': итог})

    @app.get('/api/account/quiz/leaders')
    async def лидеры(запрос: Request):
        период = запрос.query_params.get('period', 'week')
        if период not in ('week', 'all'):
            return ошибка(400, 'period')
        if not await лимит('quizl:' + ключ_лимита(запрос), 60, 60):
            return ошибка(429, 'rate')
        я = await кто(запрос)
        return ответ(await run_in_threadpool(игра.лидеры, период, сейчас(), ТОП, я['id'] if я else None))

    @app.get('/api/account/game/me')
    async def профиль(запрос: Request):
        я = await кто(запрос)
        if not я:
            return ошибка(401, 'login')
        п = await run_in_threadpool(игра.профиль, я['id'])
        return ответ({'ник': п['ник'], 'ник_скрыт': п['скрыт'], 'дисквалифицирован': п['дисквалифицирован']})

    @app.post('/api/account/game/nick')
    async def задать_ник(запрос: Request):
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        я = await кто(запрос)
        if not я:
            return ошибка(401, 'login')
        if not await лимит('nick:' + str(я['id']), 3600, 10):
            return ошибка(429, 'rate')
        try:
            ник = ники.проверить_ник(д.get('nick'))
        except ники.ОшибкаНика as е:
            return ошибка(400, е.код)
        try:
            await run_in_threadpool(игра.задать_ник, я['id'], ник, сейчас())
        except НикЗанят:
            return ошибка(409, 'nick_taken')
        return ответ({'ок': True, 'ник': ник})

    # ───────────── админка ─────────────
    if доступ is None:
        return

    @app.get('/api/admin/game/quiz')
    async def админ_лидеры(запрос: Request):
        кто_админ, отказ = await доступ(запрос, 'viewer')
        if отказ:
            return отказ
        период = запрос.query_params.get('period', 'week')
        if период not in ('week', 'all'):
            return ошибка(400, 'period')
        д = await run_in_threadpool(lambda: игра.лидеры(период, сейчас(), 200, None, True))
        if кто_админ['роль'] not in ('admin', 'owner'):
            for з in д['топ']:
                з['почта'] = None
        return ответ(д)

    @app.get('/api/admin/game/bank')
    async def админ_банк(запрос: Request):
        _, отказ = await доступ(запрос, 'viewer')
        if отказ:
            return отказ
        if банк is None:
            return ответ({'есть': False})
        виды: dict[str, dict] = {}
        for в in банк.вопросы.values():
            з = виды.setdefault(в['вид'], {'всего': 0, 'черновиков': 0})
            з['всего'] += 1
            з['черновиков'] += 1 if в.get('черновик') else 0
        черновики = [{'id': в['id'], 'вид': в['вид'], 'источник': в.get('источник'), 'q': в['т'].get('ru', {}).get('q'),
                      'o': в['т'].get('ru', {}).get('o')} for в in банк.вопросы.values() if в.get('черновик')]
        return ответ({'есть': True, 'всего': len(банк.вопросы), 'в_игре': len(банк.живые), 'виды': виды,
                      'черновики': черновики[:200], 'sha256': банк.sha256, 'секунд': секунд, 'раундов_в_день': раундов_в_день})

    @app.post('/api/admin/game/user')
    async def админ_пометить(запрос: Request):
        кто_админ, отказ = await доступ(запрос, 'admin', True)
        if отказ:
            return отказ
        д = await тело_запроса(запрос, разрешённые, заголовок=False)
        if isinstance(д, JSONResponse):
            return д
        ид = д.get('user_id')
        скрыт, бан = д.get('nick_hidden'), д.get('banned')
        if not isinstance(ид, int) or isinstance(ид, bool) or ид < 1:
            return ошибка(400, 'user_id')
        if (скрыт is not None and not isinstance(скрыт, bool)) or (бан is not None and not isinstance(бан, bool)) or (скрыт is None and бан is None):
            return ошибка(400, 'body')
        if not await run_in_threadpool(lambda: игра.пометить(ид, скрыт=скрыт, дисквалифицирован=бан)):
            return ошибка(404, 'user')
        if админы is not None:
            await run_in_threadpool(админы.записать, кто_админ, 'игры: модерация', f'аккаунт #{ид}',
                                    {к: з for к, з in (('ник скрыт', скрыт), ('дисквалифицирован', бан)) if з is not None})
        return ответ({'ок': True})
