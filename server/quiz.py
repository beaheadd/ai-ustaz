"""Викторина «Вопросы по исламу» со списком лидеров и ник для списков (AI Ustaz).

Решение владельца 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее
количество вопросов, он набирает очки. И такой будет список лидеров». Уточнения: в списках лидеров — никнейм, только с
аккаунтом 16+ (без настоящего имени и почты). Это осознанное исключение из CLAUDE.md правило 9 только для викторины
ЗНАНИЙ — рейтингов поклонения нет.
Только со входом (владелец 03.12.2026: «Обязательно нужен вход. Если нужен вход, ты здесь поставь, что нужен вход. Кнопку
поставь „Зайти“»): quiz/start без аккаунта — 401 {"ошибка": "login"}; раунды без аккаунта больше не создаются (до
03.12.2026 играть без входа было можно — «без места в рейтинге»; их старые записи уборка удаляет через 7 дней, начатый
до выкатки раунд по токену доигрывается). Списки лидеров смотреть можно без входа.

Вопросы — только из проверенного банка server/quiz_bank.json (собирает tools/quiz/build_quiz.py из метаданных Tanzil,
копии Tanzil Uthmani v1.1, «Учимся намазу» и content/quiz/manual.json). В рантайме ничего не генерируется, LLM нет.
Черновики (вопросы, которые ещё не проверил устаз — правило 11) отдаются с полем «черновик: true» — приложение
  показывает у вопроса плашку «Черновик — вопрос проверяет устаз».
Темы (владелец 01.12.2026: «Соревнования есть — Мусабака. Туда нужно добавить побольше данных: 99 имён Аллаха, потом
  информацию про мечети… А то там только Коран»): у вопроса банка — «тема» (quran, names, mosques, namaz, farz, umra, zakat,
  alphabet, other).
Общий раунд (владелец 01.12.2026, экран «Состязание»: «Здесь темы выбирать не нужно, должна быть общая тема, то есть мы
  должны задавать вопросы из разных тем»): приложение темы не выбирает — раунд без темы берёт ВСЕ вопросы банка с ru и en
  (проверенные и черновики с плашкой), вперемешку по темам: не больше МАКС_ТЕМЫ (2) вопросов одной темы (не хватает —
  ограничение ослабляем, как с видами), нарастание 3/4/3 сохраняется; раунд рейтинговый (quiz_rounds.rated = TRUE).
  Раунд по теме (topic=…, старые клиенты; миграция 033) работает как раньше: проверенных в теме ≥ 10 — из них (рейтинг);
  иначе, если всего в теме ≥ 10, — ТРЕНИРОВКА по черновикам, в списки лидеров не идёт (rated = FALSE). После ответа —
  подпись источника вопроса («ист») и адреса источников («ссылки», у мечетей).

Раунд: 10 вопросов по 4 варианта с нарастанием — 3 лёгких, 4 средних, 3 сложных (СОСТАВ_РАУНДА; не хватает уровня —
соседний). Вопросы — по одному: сервер выдаёт следующий только после ответа на текущий и по запросу приложения (…/next),
правильный ответ — только после ответа. Время — по часам сервера: от выдачи вопроса (asked_at) до прихода ответа.
Гибкие очки (владелец 29.11.2026: «нужно сделать гибкий, не 100, а в зависимости от времени давать очки и от сложности
вопроса давать очки, придумай такую систему») — ОДНО место правила: очки() ниже.
  очки = округл(база × скорость × серия); база: лёгкий 50, средний 100, сложный 200; время: 10 / 15 / 20 с;
  скорость: ×1,0 в первую секунду, дальше линейно до ×0,3 к концу времени; серия: +10 % за каждый предыдущий подряд верный
  ответ раунда, максимум +50 %. Неверно или позже времени + ДОПУСК_С (3 с) — 0, минусов нет. Максимум раунда (3/4/3, все
  верно в первую секунду): 50+55+60 + 130+140+150+150 + 300+300+300 = 1635.
Уровень вопроса: начальная оценка банка («сложность», tools/quiz/build_quiz.py — тип вопроса и известность суры), после
  ПОКАЗОВ_ДЛЯ_УРОВНЯ (30) показов — по доле верных ответов всех игроков (≥ 75 % — лёгкий, 40–75 % — средний, < 40 % —
  сложный): счётчики — quiz_question_stats (миграция 031), уровень на лету, кэш 10 минут. Уровень вопроса раунда
  записывается при старте — очки раунда не меняются, если уровень пересчитался. Очки старых раундов не пересчитываем.
Защита от накрутки: время по серверу; вопросы по одному; раунд — по токену (в базе — sha256), один активный раунд на
  аккаунт (новый раунд бросает прежний: брошенный в рейтинг не идёт); лимит раундов в сутки по Алматы — РАУНДОВ_В_ДЕНЬ
  на аккаунт (10; РАУНДОВ_УСТРОЙСТВА — для раундов без аккаунта до 03.12.2026, параметр оставлен для app.py);
  30 раундов в час с IP (хэш, в push_limits);
  вопрос из трёх последних раундов не повторяется; раунд без ответа 10 минут — просрочен.
Списки лидеров: неделя (пн–вс по Алматы) и всё время — сумма очков завершённых раундов аккаунта; только аккаунты с
  ником, не скрытым модератором и без дисквалификации; топ-50 и своё место. Порядок: очки ↓, верных ↓, кто раньше набрал.
Ник: 3–20 знаков (server/nick.py), можно сменить; уникален без учёта регистра. Модератор скрывает ник (до смены) и
  дисквалифицирует (не в списках) — админка → «Игры»; каждое действие — в журнал admin_audit.

Все маршруты для приложения — под /api/account/… (кука аккаунта aiustaz_account живёт на Path=/api/account, nginx-
локация /api/account/ уже есть); изменения — POST с X-Aiustaz-Account: 1 и своим Origin. Ответы no-store.
Контракт API:
  GET  /api/account/quiz/topics                      -> {темы: [{id, всего, в_игре, рейтинг, можно}]} — темы банка по порядку
                                                          (рейтинг — проверенных ≥ 10; можно — всего ≥ 10; приложение с
                                                          01.12.2026 не спрашивает — для старых клиентов)
  POST /api/account/quiz/start  {lang, dev?, topic?}  -> {раунд, тема, тренировка, вопрос: {i, из, q, n?, ar?, o: [4], уровень,
                                                          база, секунд, серия, черновик?}, рейтинг,
                                                          осталось}   (401 login — без входа, 03.12.2026; 400 topic,
                                                          429 rate | day_limit, 503 bank)
  POST /api/account/quiz/answer {раунд, i, выбор}     -> {верно, правильный, очки, база, скорость, серия, уровень, мс, счёт,
                                                          верных, ист?, ссылки?, далее: i | null,
                                                          итог: {…, по_уровням, тренировка} | null}
                                                          (выбор −1 — время вышло; 404 round, 409 order, 410 expired)
  POST /api/account/quiz/next   {раунд}              -> {вопрос: {i, из, q, n?, ar?, o, уровень, база, секунд, серия,
                                                          прошло_мс, счёт, верных}} —
                                                          следующий вопрос; время пошло только сейчас (пока человек смотрит
                                                          разбор, оно не идёт); повторный вызов — тот же вопрос, время не
                                                          сбрасывается (прошло_мс)
  GET  /api/account/quiz/leaders?period=week|all     -> {период, с?, по?, топ: [{место, ник, очки, верных, я}], я | null}
  GET  /api/account/game/me                          -> {ник, ник_скрыт, дисквалифицирован}   (401 login)
  POST /api/account/game/nick {nick}                 -> {ок, ник}   (400 nick_len | nick_chars | nick_contact |
                                                          nick_reserved | nick_bad, 409 nick_taken, 429 rate)
  Админка (admin.доступ): GET /api/admin/game/quiz?period=week|all (viewer+; почта — admin+), GET /api/admin/game/bank
  (viewer+), POST /api/admin/game/user {user_id, nick_hidden?, banned?} (admin+) -> {ок}.
Хранится (миграции 029, 031, 033 — тема раунда и рейтинговый ли он): quiz_question_stats (по вопросу: показов, верных — без людей), game_profiles (ник, скрыт, дисквалифицирован, код приглашения), quiz_rounds (вопросы, ответы с
  временем, очки; без аккаунта — только sha256 номера устройства; удаляются через 7 дней). IP не храним.
Контракт модуля:
  загрузить_банк(путь) -> Банк;  очки(верно, мс, уровень, подряд) -> {очки, база, скорость, серия, вовремя};
  уровень_по_ответам(начальный, показов, верных) -> 1…3;  выбрать_вопросы(банк, недавние, сл, уровни, пул?) -> [(id, уровень)]
  вопрос_наружу(вопрос, язык, порядок) -> dict;  день_алматы(мс) -> date;  неделя(день) -> date;  ключ_устройства(dev)
  ХранилищеИгры(хранилище); register(app, *, игра, банк, хранилище, аккаунт_запроса, доступ, админы, ключ_лимита, часы,
           источники, раундов_в_день, раундов_устройства)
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
# Гибкие очки (владелец 29.11.2026: «нужно сделать гибкий, не 100, а в зависимости от времени давать очки и от сложности
# вопроса давать очки») — ВСЁ правило очков здесь и в очки() ниже; приложение лишь показывает «цену» по тем же числам.
ЛЁГКИЙ, СРЕДНИЙ, СЛОЖНЫЙ = 1, 2, 3
БАЗА = {ЛЁГКИЙ: 50, СРЕДНИЙ: 100, СЛОЖНЫЙ: 200}       # очков за верный ответ по уровню
СЕКУНД_УРОВНЯ = {ЛЁГКИЙ: 10, СРЕДНИЙ: 15, СЛОЖНЫЙ: 20}  # время на вопрос по уровню
ПОЛНАЯ_СКОРОСТЬ_МС = 1000                    # ответ в первую секунду — ×1,0 (и запас на сеть и отрисовку)
МИН_СКОРОСТЬ = 0.3                           # к концу времени множитель скорости — ×0,3
ШАГ_СЕРИИ = 0.1                              # каждый следующий подряд верный ответ раунда — +10 %
МАКС_СЕРИИ = 0.5                             # не больше +50 %
СОСТАВ_РАУНДА = (ЛЁГКИЙ,) * 3 + (СРЕДНИЙ,) * 4 + (СЛОЖНЫЙ,) * 3   # от лёгких к сложным
ПОКАЗОВ_ДЛЯ_УРОВНЯ = 30                      # после 30 показов уровень — по доле верных ответов игроков
ЛЁГКИЙ_ОТ = 0.75                             # ≥ 75 % верных — лёгкий
СЛОЖНЫЙ_ДО = 0.40                            # < 40 % — сложный, между — средний
КЭШ_УРОВНЕЙ_С = 600                          # уровни по ответам перечитываются из базы не чаще раза в 10 минут
СЕКУНД = СЕКУНД_УРОВНЯ[СРЕДНИЙ]              # вопрос без уровня (раунды до гибких очков)
ДОПУСК_С = 3                                 # ответ, пришедший позже времени вопроса + ДОПУСК_С, — «время вышло»
ПРОСРОЧКА_С = 600                            # раунд без ответа 10 минут — брошен
РАУНДОВ_В_ДЕНЬ = 10
РАУНДОВ_УСТРОЙСТВА = 20
РАУНДОВ_С_IP_В_ЧАС = 30
НЕ_ПОВТОРЯТЬ_РАУНДОВ = 3
МАКС_ВИДА = 3                                # не больше 3 вопросов одного вида в раунде
МАКС_ТЕМЫ = 2                                # общий раунд: не больше 2 вопросов одной темы (владелец 01.12.2026)
ТОП = 50
ХРАНИТЬ_БЕЗ_АККАУНТА_ДНЕЙ = 7
УСТРОЙСТВО = re.compile(r'^[A-Za-z0-9_-]{16,40}$')
ТОКЕН = re.compile(r'^[A-Za-z0-9_-]{20,64}$')
ТЕМА = re.compile(r'^[a-z]{2,20}$')
ЗАГОЛОВОК = 'x-aiustaz-account'


# ───────────────────────── чистые функции ─────────────────────────
class ОшибкаБанка(Exception):
    pass


@dataclass(frozen=True)
class Банк:
    вопросы: dict            # id → вопрос
    живые: tuple             # id проверенных вопросов (без черновиков)
    sha256: str
    темы: tuple = ()         # ((тема, живые id, все id), …) — в порядке банка
    общие: tuple = ()        # id всех вопросов с ru и en (проверенные и черновики) — общий раунд

    def тема(self, имя: str) -> tuple | None:
        return next((т for т in self.темы if т[0] == имя), None)

    def пул(self, имя: str | None) -> tuple[tuple, bool] | None:
        """Вопросы раунда и тренировка ли: без темы — общий раунд, все вопросы с ru и en (черновики — с плашкой, рейтинг;
        владелец 01.12.2026); тема с ≥ 10 проверенными — они; иначе тема с ≥ 10 вопросами — все (с черновиками,
        тренировка без рейтинга); иначе None."""
        if имя is None:
            return (self.общие or self.живые), False
        т = self.тема(имя)
        if т is None:
            return None
        if len(т[1]) >= ВОПРОСОВ:
            return т[1], False
        if len(т[2]) >= ВОПРОСОВ:
            return т[2], True
        return None

    def вид(self, ид: str) -> str:
        return self.вопросы[ид]['вид']

    def тема_вопроса(self, ид: str) -> str:
        return self.вопросы[ид].get('тема') or 'other'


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
    порядок_тем: list[str] = [т for т in (д.get('темы') or {}) if isinstance(т, str) and ТЕМА.fullmatch(т)]  # порядок сборщика
    for в in вопросы.values():
        т = в.get('тема') or 'other'
        if not ТЕМА.fullmatch(т):
            raise ОшибкаБанка(f'{в.get("id")}: тема «{т}»')
        if т not in порядок_тем:
            порядок_тем.append(т)
    с_языками = [ид for ид, в in вопросы.items() if all(я in в['т'] for я in ('ru', 'en'))]
    темы = tuple((т, tuple(ид for ид in живые if (вопросы[ид].get('тема') or 'other') == т),
                  tuple(ид for ид in с_языками if (вопросы[ид].get('тема') or 'other') == т)) for т in порядок_тем)
    темы = tuple(т for т in темы if т[2])
    return Банк(вопросы, живые, hashlib.sha256(сырые).hexdigest(), темы, tuple(с_языками))


def уровень_вопроса(вопрос: dict) -> int:
    """Начальная оценка из банка (tools/quiz/build_quiz.py); нет поля — средний."""
    у = вопрос.get('сложность')
    return у if у in (ЛЁГКИЙ, СРЕДНИЙ, СЛОЖНЫЙ) else СРЕДНИЙ


def уровень_по_ответам(начальный: int, показов: int, верных: int) -> int:
    """Самонастройка: показов ≥ ПОКАЗОВ_ДЛЯ_УРОВНЯ — по доле верных (≥ 75 % лёгкий, 40–75 % средний, < 40 % сложный),
    иначе — начальная оценка."""
    if показов < ПОКАЗОВ_ДЛЯ_УРОВНЯ:
        return начальный
    доля = верных / показов
    return ЛЁГКИЙ if доля >= ЛЁГКИЙ_ОТ else (СЛОЖНЫЙ if доля < СЛОЖНЫЙ_ДО else СРЕДНИЙ)


def множитель_скорости(мс: int, секунд: int) -> float:
    """×1,0 в первую секунду, дальше линейно до ×0,3 к концу времени вопроса (и после — в пределах допуска)."""
    всего = секунд * 1000
    if мс <= ПОЛНАЯ_СКОРОСТЬ_МС:
        return 1.0
    if мс >= всего:
        return МИН_СКОРОСТЬ
    return 1.0 - (1.0 - МИН_СКОРОСТЬ) * (мс - ПОЛНАЯ_СКОРОСТЬ_МС) / (всего - ПОЛНАЯ_СКОРОСТЬ_МС)


def множитель_серии(подряд: int) -> float:
    """подряд — сколько верных ответов раунда шли подряд ДО этого: 0 → ×1,0; 1 → ×1,1; … 5 и больше → ×1,5."""
    return 1.0 + min(ШАГ_СЕРИИ * max(0, подряд), МАКС_СЕРИИ)


def очки(верно: bool, мс: int, уровень: int = СРЕДНИЙ, подряд: int = 0) -> dict:
    """Очки за ответ — ЕДИНСТВЕННОЕ место правила (владелец 29.11.2026: «гибкий… в зависимости от времени… и от
    сложности»): база (лёгкий 50, средний 100, сложный 200) × скорость (×1,0 в первую секунду → ×0,3 к концу 10 / 15 / 20 с)
    × серия (+10 % за каждый предыдущий подряд верный ответ раунда, максимум +50 %), округление до целого. Неверно или
    позже времени + ДОПУСК_С — 0 (минусов нет). Итог: {очки, база, скорость, серия, вовремя}."""
    секунд = СЕКУНД_УРОВНЯ.get(уровень, СЕКУНД)
    база = БАЗА.get(уровень, БАЗА[СРЕДНИЙ])
    вовремя = мс <= (секунд + ДОПУСК_С) * 1000
    скорость = множитель_скорости(мс, секунд)
    серия = множитель_серии(подряд)
    if not верно or not вовремя:
        return {'очки': 0, 'база': база, 'скорость': round(скорость, 2), 'серия': round(серия, 1), 'вовремя': вовремя}
    return {'очки': int(база * скорость * серия + 0.5 + 1e-9), 'база': база, 'скорость': round(скорость, 2),
            'серия': round(серия, 1), 'вовремя': True}


def выбрать_вопросы(банк: Банк, недавние: set[str], сл: random.Random, уровни: dict[str, int] | None = None,
                    состав: tuple[int, ...] = СОСТАВ_РАУНДА, пул: tuple | None = None) -> list[tuple[str, int]]:
    """Раунд с нарастанием: по составу (3 лёгких, 4 средних, 3 сложных) — [(id, уровень)] от лёгких к сложным. Внутри
    уровня — сначала не из недавних раундов, не больше МАКС_ВИДА одного вида; не хватает уровня — берём соседний.
    уровни — уровень по ответам игроков (id → 1…3); нет — начальная оценка банка. пул — вопросы темы (нет — общий раунд:
    все вопросы банка, не больше МАКС_ТЕМЫ одной темы — владелец 01.12.2026: «вопросы из разных тем»). Не хватает
    вопросов при ограничениях — сначала снимаем ограничение видов, потом тем."""
    уровни = уровни or {}
    общий = пул is None
    пул = (банк.общие or банк.живые) if общий else пул
    def ур(ид: str) -> int:
        return уровни.get(ид) or уровень_вопроса(банк.вопросы[ид])
    свежие = [ид for ид in пул if ид not in недавние]
    сл.shuffle(свежие)
    старые = [ид for ид in пул if ид in недавние]
    сл.shuffle(старые)
    порядок_пула = свежие + старые
    СОСЕДИ = {ЛЁГКИЙ: (ЛЁГКИЙ, СРЕДНИЙ, СЛОЖНЫЙ), СРЕДНИЙ: (СРЕДНИЙ, ЛЁГКИЙ, СЛОЖНЫЙ), СЛОЖНЫЙ: (СЛОЖНЫЙ, СРЕДНИЙ, ЛЁГКИЙ)}
    выбор: list[tuple[str, int]] = []
    взяты: set[str] = set()
    видов: dict[str, int] = {}
    тем: dict[str, int] = {}
    # (ограничить виды, ограничить темы): сначала оба, потом только темы, потом ничего
    ступени = ((True, общий), (False, общий), (False, False)) if общий else ((True, False), (False, False))
    for нужен in состав:
        найден = None
        for по_видам, по_темам in ступени:
            for у in СОСЕДИ[нужен]:
                найден = next((ид for ид in порядок_пула if ид not in взяты and ур(ид) == у
                               and (not по_видам or видов.get(банк.вид(ид), 0) < МАКС_ВИДА)
                               and (not по_темам or тем.get(банк.тема_вопроса(ид), 0) < МАКС_ТЕМЫ)), None)
                if найден:
                    break
            if найден:
                break
        if not найден:
            break
        взяты.add(найден)
        видов[банк.вид(найден)] = видов.get(банк.вид(найден), 0) + 1
        тем[банк.тема_вопроса(найден)] = тем.get(банк.тема_вопроса(найден), 0) + 1
        выбор.append((найден, ур(найден)))
    выбор.sort(key=lambda п: п[1])  # от лёгких к сложным (sort устойчивый — порядок внутри уровня сохраняется)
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


def уровень_раунда(в: dict, банк: Банк) -> int:
    """Уровень вопроса раунда: записан при старте ('l'); у раундов до гибких очков — начальная оценка банка."""
    у = в.get('l')
    if у in (ЛЁГКИЙ, СРЕДНИЙ, СЛОЖНЫЙ):
        return у
    б = банк.вопросы.get(в['q'])
    return уровень_вопроса(б) if б else СРЕДНИЙ


def серия_до(ответы: list[dict]) -> int:
    """Сколько последних ответов раунда подряд верные (очки > 0)."""
    н = 0
    for о in reversed(ответы):
        if (о.get('pts') or 0) <= 0:
            break
        н += 1
    return н


def вопрос_раунда(вопросы: list[dict], i: int, язык: str, банк: Банк, подряд: int) -> dict:
    """Вопрос i для приложения: текст и варианты (без верного), уровень, база, время, множитель серии при верном ответе;
    черновик: true — вопрос ещё не проверил устаз (приложение показывает плашку «Черновик»)."""
    в = вопросы[i]
    у = уровень_раунда(в, банк)
    б = банк.вопросы[в['q']]
    итог = {'i': i, 'из': len(вопросы), **вопрос_наружу(б, язык, в['p']), 'уровень': у, 'база': БАЗА[у],
            'секунд': СЕКУНД_УРОВНЯ[у], 'серия': round(множитель_серии(подряд), 1)}
    if б.get('черновик'):
        итог['черновик'] = True
    return итог


def источник_вопроса(вопрос: dict, язык: str) -> dict:
    """После ответа: подпись источника на языке (нет языка — en, ru) и адреса источников (у мечетей)."""
    итог = {}
    ист = вопрос.get('ист') or {}
    подпись = ист.get(язык) or ист.get('en') or ист.get('ru')
    if подпись:
        итог['ист'] = подпись
    if вопрос.get('ссылки'):
        итог['ссылки'] = list(вопрос['ссылки'])
    return итог


def итог_по_уровням(вопросы: list[dict], ответы: list[dict], банк: Банк) -> dict[str, dict]:
    """{'1': {из, верных, очки}, '2': …, '3': …} — итог раунда по уровням."""
    итог = {str(у): {'из': 0, 'верных': 0, 'очки': 0} for у in (ЛЁГКИЙ, СРЕДНИЙ, СЛОЖНЫЙ)}
    for в, о in zip(вопросы, ответы):
        з = итог[str(уровень_раунда(в, банк))]
        з['из'] += 1
        з['верных'] += 1 if (о.get('pts') or 0) > 0 else 0
        з['очки'] += о.get('pts') or 0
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

    def начать(self, ид_раунда: str, ид: int | None, устройство: str | None, язык: str, вопросы: list[dict], сейчас: int,
               тема: str | None = None, рейтинговый: bool = True) -> None:
        день = день_алматы(сейчас)
        with self._с() as с:
            # Один раунд за раз: прежний активный — брошен (в рейтинг не идёт).
            if ид is not None:
                с.execute("UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s WHERE user_id = %s AND status = 'active'",
                          (_вр(сейчас), ид))
            elif устройство:
                с.execute("""UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s
                             WHERE device = %s AND user_id IS NULL AND status = 'active'""", (_вр(сейчас), устройство))
            с.execute("""INSERT INTO quiz_rounds (id, user_id, device, lang, day, week, started_at, questions, asked_at, topic, rated)
                         VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)""",
                      (ид_раунда, ид, устройство if ид is None else None, язык, день, неделя(день), _вр(сейчас),
                       json.dumps(вопросы), _вр(сейчас), тема, рейтинговый))

    def ответить(self, ид_раунда: str, i: int, выбор: int, сейчас: int, банк: Банк) -> dict:
        """Ответ на текущий вопрос — одной транзакцией (FOR UPDATE). Итог — dict ответа или {'ошибка': код}.
        Очки — quiz.очки() по уровню вопроса (записан в раунд при старте), времени по серверу и серии подряд верных.
        Счётчики вопроса (quiz_question_stats) — та же транзакция: из них уровень по ответам игроков."""
        with self._с() as с:
            р = с.execute("""SELECT user_id, lang, questions, answers, current, asked_at, score, correct, status, week, issued, rated
                             FROM quiz_rounds WHERE id = %s FOR UPDATE""", (ид_раунда,)).fetchone()
            if not р:
                return {'ошибка': 'round'}
            ид, язык, вопросы, ответы, текущий, спрошен, счёт, верных, статус, нед, выдан, рейтинговый = р
            if статус != 'active':
                return {'ошибка': 'expired' if статус == 'abandoned' else 'order'}
            мс = сейчас - _мс(спрошен)
            if мс > ПРОСРОЧКА_С * 1000:
                с.execute("UPDATE quiz_rounds SET status = 'abandoned', finished_at = %s WHERE id = %s", (_вр(сейчас), ид_раунда))
                return {'ошибка': 'expired'}
            if i != текущий or not выдан:
                return {'ошибка': 'order', 'i': текущий}
            в = вопросы[i]
            уровень = уровень_раунда(в, банк)
            правильный = в['p'].index(0)          # где стоит верный вариант (o[0] банка) в порядке раунда
            о = очки(выбор == правильный, int(мс), уровень, серия_до(ответы))
            верно = о['очки'] > 0
            ответы = list(ответы) + [{'c': выбор if о['вовремя'] else -1, 'ms': int(мс), 'pts': о['очки'], 'l': уровень}]
            счёт += о['очки']
            верных += 1 if верно else 0
            с.execute("""INSERT INTO quiz_question_stats (question_id, shown, correct, updated_at) VALUES (%s, 1, %s, %s)
                         ON CONFLICT (question_id) DO UPDATE SET shown = quiz_question_stats.shown + 1,
                           correct = quiz_question_stats.correct + EXCLUDED.correct, updated_at = EXCLUDED.updated_at""",
                      (в['q'], 1 if верно else 0, _вр(сейчас)))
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
                итог = {'счёт': счёт, 'верных': верных, 'из': len(вопросы), 'рейтинг': ид is not None and рейтинговый,
                        'тренировка': not рейтинговый, 'по_уровням': итог_по_уровням(вопросы, ответы, банк)}
            б = банк.вопросы.get(в['q']) or {}
            return {'верно': верно, 'правильный': правильный, 'очки': о['очки'], 'база': о['база'], 'скорость': о['скорость'],
                    'серия': о['серия'], 'уровень': уровень, 'мс': int(мс), 'счёт': счёт, 'верных': верных,
                    **источник_вопроса(б, язык), 'далее': далее, 'итог': итог, '_ид': ид, '_неделя': нед, '_рейтинг': рейтинговый}

    def следующий(self, ид_раунда: str, сейчас: int, банк: Банк) -> dict:
        """Выдать текущий вопрос: впервые — время пошло (asked_at); повторно — тот же вопрос, время не сбрасывается."""
        with self._с() as с:
            р = с.execute("""SELECT lang, questions, current, asked_at, status, issued, score, correct, answers
                             FROM quiz_rounds WHERE id = %s FOR UPDATE""", (ид_раунда,)).fetchone()
            if not р:
                return {'ошибка': 'round'}
            язык, вопросы, текущий, спрошен, статус, выдан, счёт, верных, ответы = р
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
            return {**вопрос_раунда(вопросы, текущий, язык, банк, серия_до(ответы)), 'прошло_мс': int(прошло), 'счёт': счёт,
                    'верных': верных}

    # ───────────── уровни по ответам игроков ─────────────
    def статистика_вопросов(self, мин_показов: int = ПОКАЗОВ_ДЛЯ_УРОВНЯ) -> dict[str, tuple[int, int]]:
        """id вопроса → (показов, верных) — только с показов ≥ мин (остальные — по начальной оценке)."""
        with self._с() as с:
            строки = с.execute('SELECT question_id, shown, correct FROM quiz_question_stats WHERE shown >= %s',
                               (мин_показов,)).fetchall()
        return {р[0]: (р[1], р[2]) for р in строки}

    # ───────────── лидеры ─────────────
    _ЛИДЕРЫ = """
        WITH s AS (
            SELECT r.user_id, SUM(r.score)::bigint AS score, SUM(r.correct)::bigint AS correct, MAX(r.finished_at) AS last,
                   COUNT(*) AS rounds, AVG((SELECT AVG((a->>'ms')::int) FROM jsonb_array_elements(r.answers) a)) AS avg_ms
            FROM quiz_rounds r
            WHERE r.status = 'done' AND r.user_id IS NOT NULL AND r.rated {условие}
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
            тренировок = с.execute("""SELECT count(*) FROM quiz_rounds WHERE user_id = %s AND status = 'done' AND NOT rated""",
                                   (ид,)).fetchone()[0]
        п = self.профиль(ид)
        return {'ник': п['ник'], 'никСкрыт': п['скрыт'], 'дисквалифицирован': п['дисквалифицирован'],
                'викторина': {'раундов': р[0], 'очков': int(р[1]), 'верных': int(р[2]), 'тренировок': тренировок}}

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
             источники: str = 'https://aiustaz.pro,https://www.aiustaz.pro',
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

    # Уровни по ответам игроков (≥ ПОКАЗОВ_ДЛЯ_УРОВНЯ показов) — из базы, перечитываются не чаще раза в КЭШ_УРОВНЕЙ_С (это
    # только кэш производных данных: сами счётчики — в quiz_question_stats).
    кэш: dict = {'до': 0, 'уровни': {}}

    def уровни_игроков() -> dict[str, int]:
        т = сейчас()
        if т >= кэш['до']:
            стат = игра.статистика_вопросов()
            кэш['уровни'] = {ид: уровень_по_ответам(уровень_вопроса(банк.вопросы[ид]), п, в)
                             for ид, (п, в) in стат.items() if банк is not None and ид in банк.вопросы}
            кэш['до'] = т + КЭШ_УРОВНЕЙ_С * 1000
        return кэш['уровни']

    @app.post('/api/account/quiz/start')
    async def начать(запрос: Request):
        if банк is None:
            return ошибка(503, 'bank')
        д = await тело_запроса(запрос, разрешённые)
        if isinstance(д, JSONResponse):
            return д
        язык = д.get('lang') if д.get('lang') in ЯЗЫКИ else 'ru'
        устройство = ключ_устройства(д.get('dev'))
        тема = д.get('topic')
        if тема in (None, '', 'all'):
            тема = None
        elif not isinstance(тема, str) or not ТЕМА.fullmatch(тема):
            return ошибка(400, 'topic')
        выбор_пула = банк.пул(тема)
        if выбор_пула is None:
            return ошибка(400, 'topic')
        пул, тренировка = выбор_пула
        # Только со входом (владелец 03.12.2026: «Обязательно нужен вход»): без аккаунта — 401 login, приложение
        # показывает «Чтобы участвовать в состязании, нужен вход» и «Зайти». Раунды без аккаунта не создаются.
        я = await кто(запрос)
        if я is None:
            return ошибка(401, 'login')
        if not await лимит('quizs:' + ключ_лимита(запрос), 3600, РАУНДОВ_С_IP_В_ЧАС):
            return ошибка(429, 'rate')
        ид = я['id']
        т = сейчас()
        было = await run_in_threadpool(игра.раундов_за_день, ид, устройство, день_алматы(т))
        предел = раундов_в_день
        if было >= предел:
            return ошибка(429, 'day_limit', предел=предел)
        недавние = await run_in_threadpool(игра.недавние_вопросы, ид, устройство)
        уровни = await run_in_threadpool(уровни_игроков)
        выбор = выбрать_вопросы(банк, недавние, сл, уровни, пул=None if тема is None else пул)
        вопросы = [{'q': в, 'p': порядок(сл), 'l': у} for в, у in выбор]
        токен = secrets.token_urlsafe(24)
        await run_in_threadpool(игра.начать, хэш_токена(токен), ид, устройство, язык, вопросы, т, тема, not тренировка)
        return ответ({'раунд': токен, 'рейтинг': not тренировка, 'тема': тема, 'тренировка': тренировка,
                      'осталось': предел - было - 1, 'вопрос': вопрос_раунда(вопросы, 0, язык, банк, 0)})

    @app.get('/api/account/quiz/topics')
    async def темы(запрос: Request):
        if банк is None:
            return ошибка(503, 'bank')
        if not await лимит('quizt:' + ключ_лимита(запрос), 60, 60):
            return ошибка(429, 'rate')
        return ответ({'темы': [{'id': т, 'всего': len(все), 'в_игре': len(живые), 'рейтинг': len(живые) >= ВОПРОСОВ,
                                'можно': len(живые) >= ВОПРОСОВ or len(все) >= ВОПРОСОВ} for т, живые, все in банк.темы]})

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
        итог = await run_in_threadpool(игра.ответить, хэш_токена(токен), i, выбор, т, банк)
        if 'ошибка' in итог:
            код = итог['ошибка']
            return ошибка({'round': 404, 'order': 409, 'expired': 410}[код], код, **({'i': итог['i']} if 'i' in итог else {}))
        ид = итог.pop('_ид')
        итог.pop('_неделя')
        рейтинговый = итог.pop('_рейтинг')
        if итог['итог'] and ид is not None and рейтинговый:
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
        итог = await run_in_threadpool(игра.следующий, хэш_токена(токен), сейчас(), банк)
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
        черновики = [{'id': в['id'], 'вид': в['вид'], 'тема': в.get('тема'), 'источник': в.get('источник'), 'q': в['т'].get('ru', {}).get('q'),
                      'o': в['т'].get('ru', {}).get('o')} for в in банк.вопросы.values() if в.get('черновик')]
        уровни = await run_in_threadpool(уровни_игроков)
        темы_банка = {т: {'всего': len(все), 'в_игре': len(живые)} for т, живые, все in банк.темы}
        в_игре = банк.общие or банк.живые   # общий раунд — все вопросы с ru и en (владелец 01.12.2026)
        начальные = {str(у): sum(1 for ид in в_игре if уровень_вопроса(банк.вопросы[ид]) == у) for у in (1, 2, 3)}
        сейчас_ = {str(у): sum(1 for ид in в_игре if (уровни.get(ид) or уровень_вопроса(банк.вопросы[ид])) == у) for у in (1, 2, 3)}
        return ответ({'есть': True, 'всего': len(банк.вопросы), 'в_игре': len(в_игре), 'проверено': len(банк.живые), 'виды': виды,
                      'черновики': черновики[:500], 'темы': темы_банка, 'sha256': банк.sha256, 'раундов_в_день': раундов_в_день,
                      'уровни': {'начальные': начальные, 'сейчас': сейчас_, 'по_ответам': len(уровни),
                                 'база': БАЗА, 'секунд': СЕКУНД_УРОВНЯ, 'показов_для_уровня': ПОКАЗОВ_ДЛЯ_УРОВНЯ}})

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
