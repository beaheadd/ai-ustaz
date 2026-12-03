"""Викторина «Вопросы по исламу», ник и список лидеров (server/quiz.py, server/nick.py, миграция 029).

Владелец 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее количество
вопросов, он набирает очки. И такой будет список лидеров»; в списке — ник, только с аккаунтом 16+; играть — только со
входом (владелец 03.12.2026: «Обязательно нужен вход»; без аккаунта quiz/start — 401 login). Без базы: очки, выбор вопросов, банк (проверенное и черновики с плашкой), ник. На своей
временной базе (MUGALIM_TEST_PG): раунд по одному вопросу, время по серверу, один раунд за раз, лимит в сутки, лидеры
недели и всего времени, скрытый ник и дисквалификация, выгрузка и удаление аккаунта.
Общий раунд (владелец 01.12.2026: «Здесь темы выбирать не нужно, должна быть общая тема, то есть мы должны задавать
вопросы из разных тем»): все вопросы банка, не больше 2 одной темы, рейтинг; раунд по теме — для старых клиентов.
"""
from __future__ import annotations

import json
import random

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import account
import admin
import nick
import quiz
from conftest import СЕЙЧАС

СВОЙ = {'origin': 'https://aiustaz.pro', 'x-aiustaz-account': '1'}
АДМИН = {'origin': 'https://aiustaz.pro', 'x-aiustaz-admin': '1'}
ВЛАДЕЛЕЦ = 'owner@example.org'


# ───────────── без базы ─────────────
def test_очки():
    """Гибкие очки (владелец 29.11.2026): база по уровню × скорость × серия; неверно или позже срока — 0."""
    о = lambda *а: quiz.очки(*а)['очки']  # noqa: E731
    # первая секунда — ×1,0: лёгкий 50, средний 100, сложный 200
    assert (о(True, 0, 1), о(True, 1000, 2), о(True, 1000, 3)) == (50, 100, 200)
    # конец времени — ×0,3: 10 / 15 / 20 с
    assert (о(True, 10_000, 1), о(True, 15_000, 2), о(True, 20_000, 3)) == (15, 30, 60)
    # середина: средний, 8 с из 15 → 1 − 0,7 × 7000/14000 = 0,65 → 65
    assert о(True, 8000, 2) == 65 and quiz.очки(True, 8000, 2)['скорость'] == 0.65
    # после конца — ×0,3 до допуска 3 с, дальше «время вышло» — 0
    assert о(True, 13_000, 1) == 15 and о(True, 13_001, 1) == 0 and quiz.очки(True, 13_001, 1)['вовремя'] is False
    assert о(True, 23_000, 3) == 60 and о(True, 23_001, 3) == 0
    assert о(False, 100, 3) == 0, 'неверно — 0, минусов нет'
    # серия: +10 % за каждый предыдущий подряд верный, максимум +50 %
    assert [о(True, 500, 2, п) for п in range(8)] == [100, 110, 120, 130, 140, 150, 150, 150]
    assert quiz.очки(True, 500, 3, 9)['серия'] == 1.5
    # округление до целого: лёгкий, 3 с → 1 − 0,7 × 2000/9000 = 0,8444 → 42,2 → 42; × серия 1,1 → 46,4 → 46
    assert о(True, 3000, 1) == 42 and о(True, 3000, 1, 1) == 46
    # быстрее — не меньше; монотонно по времени для каждого уровня
    for у, с_ in quiz.СЕКУНД_УРОВНЯ.items():
        assert all(о(True, а, у) >= о(True, а + 250, у) for а in range(0, (с_ + 3) * 1000, 250))
    # максимум раунда 3/4/3, всё верно в первую секунду
    подряд, всего = 0, 0
    for у in quiz.СОСТАВ_РАУНДА:
        всего += о(True, 500, у, подряд)
        подряд += 1
    assert всего == 1635


def test_уровни_по_ответам():
    assert quiz.уровень_по_ответам(3, 29, 29) == 3, 'меньше 30 показов — начальная оценка'
    assert quiz.уровень_по_ответам(3, 30, 23) == 1, '≥ 75 % (23/30 = 76,7 %) — лёгкий'
    assert quiz.уровень_по_ответам(1, 40, 30) == 1 and quiz.уровень_по_ответам(1, 40, 29) == 2, '75 % ровно — лёгкий, ниже — средний'
    assert quiz.уровень_по_ответам(2, 100, 40) == 2 and quiz.уровень_по_ответам(2, 100, 39) == 3, '40 % — средний, < 40 % — сложный'
    б = quiz.загрузить_банк()
    assert quiz.уровень_вопроса(б.вопросы['q.sura-name.1']) == 1 and quiz.уровень_вопроса(б.вопросы['q.sura-number.112']) == 1
    assert quiz.уровень_вопроса(б.вопросы['q.sura-name.40']) == 2 and quiz.уровень_вопроса(б.вопросы['q.sura-next.1']) == 2
    assert quiz.уровень_вопроса(б.вопросы['q.sura-ayahs.36']) == 2 and quiz.уровень_вопроса(б.вопросы['q.sura-ayahs.40']) == 3
    assert quiz.уровень_вопроса(б.вопросы['q.sura-juz.45']) == 3 and quiz.уровень_вопроса(б.вопросы['q.total-suras']) == 1


def test_банк_только_проверенное():
    б = quiz.загрузить_банк()
    assert len(б.живые) >= 500
    for ид in б.живые:
        в = б.вопросы[ид]
        assert в['черновик'] is False and в['источник'].startswith('tanzil'), ид
        assert set(в['т']) == set(quiz.ЯЗЫКИ), ид
    черновики = [в for в in б.вопросы.values() if в['черновик']]
    assert черновики and all(в['id'] not in б.живые for в in черновики), 'намаз и ручные — черновики, не проверенные'
    assert set(б.живые) < set(б.общие) and {в['id'] for в in черновики if {'ru', 'en'} <= set(в['т'])} <= set(б.общие), \
        'общий раунд — проверенные и черновики (с плашкой)'
    assert {в['вид'] for в in черновики} >= {'namaz-rakat', 'manual'}
    # Верные ответы по Tanzil: Фатиха — 7 аятов, аль-Бакара — 2-я, 286 аятов, ан-Нас — 114-я.
    assert б.вопросы['q.sura-ayahs.1']['т']['ru']['o'][0] == '7'
    assert б.вопросы['q.sura-ayahs.2']['т']['ru']['o'][0] == '286'
    assert б.вопросы['q.sura-number.114']['т']['en']['o'][0] == '114'
    assert б.вопросы['q.sura-name.2']['т']['ru']['o'][0] == {'t': 'аль-Бакара', 'ar': 'البقرة'}
    assert б.вопросы['q.sura-next.112']['т']['kk']['o'][0] == {'ar': 'الفلق'}
    assert б.вопросы['q.sura-juz.18']['т']['ru']['o'][0] == '15-й джуз'


def test_выбор_вопросов():
    б = quiz.загрузить_банк()
    сл = random.Random(1)
    в = quiz.выбрать_вопросы(б, set(), сл)
    ид = [п[0] for п in в]
    assert len(в) == 10 and len(set(ид)) == 10
    assert [п[1] for п in в] == [1, 1, 1, 2, 2, 2, 2, 3, 3, 3], 'раунд 3/4/3 — от лёгких к сложным'
    assert all(quiz.уровень_вопроса(б.вопросы[и]) == у for и, у in в)
    виды: dict[str, int] = {}
    for и in ид:
        виды[б.вид(и)] = виды.get(б.вид(и), 0) + 1
    assert max(виды.values()) <= quiz.МАКС_ВИДА
    недавние = set(ид)
    второй = quiz.выбрать_вопросы(б, недавние, сл)
    assert not недавние & {п[0] for п in второй}, 'вопросы трёх последних раундов не повторяются'
    # Уровень по ответам игроков важнее начальной оценки: все лёгкие «стали» сложными — лёгких нет, берём соседний (средний).
    все_лёгкие = {и: 3 for и in б.общие if quiz.уровень_вопроса(б.вопросы[и]) == 1}
    третий = quiz.выбрать_вопросы(б, set(), random.Random(2), все_лёгкие)
    assert [п[1] for п in третий] == [2, 2, 2, 2, 2, 2, 2, 3, 3, 3], 'нет лёгких — соседний уровень, порядок от лёгких к сложным'
    assert all(п[0] not in все_лёгкие or п[1] == 3 for п in третий)


def test_общий_раунд_из_разных_тем():
    """Владелец 01.12.2026: «должна быть общая тема… вопросы из разных тем» — в общем раунде ≥ 4 тем, не больше
    МАКС_ТЕМЫ (2) одной темы, нарастание 3/4/3 сохраняется; черновики — в игре."""
    б = quiz.загрузить_банк()
    assert quiz.МАКС_ТЕМЫ == 2
    черновиков = 0
    for зерно in range(50):
        в = quiz.выбрать_вопросы(б, set(), random.Random(зерно))
        assert [у for _, у in в] == [1, 1, 1, 2, 2, 2, 2, 3, 3, 3]
        темы: dict[str, int] = {}
        for и, _ in в:
            темы[б.тема_вопроса(и)] = темы.get(б.тема_вопроса(и), 0) + 1
        assert len(темы) >= 4 and max(темы.values()) <= quiz.МАКС_ТЕМЫ, темы
        черновиков += sum(1 for и, _ in в if б.вопросы[и]['черновик'])
    assert черновиков, 'черновики тоже попадают в общий раунд'
    # Пул одной темы — ограничение тем не мешает собрать 10 вопросов
    пул, _ = б.пул('names')
    assert len(quiz.выбрать_вопросы(б, set(), random.Random(1), пул=пул)) == 10


def test_вопрос_наружу_без_ответа():
    б = quiz.загрузить_банк()
    в = б.вопросы['q.sura-ayahs.2']
    н = quiz.вопрос_наружу(в, 'kk', [2, 0, 3, 1])
    assert н['o'][1] == '286' and 'n' in н and н['ar'] == 'البقرة'
    assert set(н) <= {'q', 'o', 'n', 'ar'}, 'какой верный — не говорим'
    # нет языка — en
    черновик = next(x for x in б.вопросы.values() if x['вид'] == 'namaz-rakat')
    assert quiz.вопрос_наружу(черновик, 'ar', [0, 1, 2, 3])['q'] == черновик['т']['en']['q']


def test_сутки_и_неделя_по_алматы():
    from datetime import date
    assert quiz.день_алматы(СЕЙЧАС) == date(2026, 11, 20)  # пятница
    assert quiz.неделя(date(2026, 11, 20)) == date(2026, 11, 16) and quiz.неделя(date(2026, 11, 22)) == date(2026, 11, 16)
    assert quiz.неделя(date(2026, 11, 23)) == date(2026, 11, 23)
    # 23.11 00:30 по Алматы = 22.11 19:30 UTC — уже новая неделя
    assert quiz.неделя(quiz.день_алматы(1795375800000)) == date(2026, 11, 23)


def test_ник():
    for хороший in ('Абдулла', 'brat_95', 'Айгерим', 'Shoxrux', 'Muhammad Ali', 'Мандарин', 'Sikandar', 'Нұрлан  2026'):
        assert nick.проверить_ник(хороший)
    assert nick.проверить_ник('  Нұрлан   2026 ') == 'Нұрлан 2026'
    плохие = {'ab': 'nick_len', 'x' * 21: 'nick_len', 'a@b.kz': 'nick_contact', 'Ali 87011234567': 'nick_contact',
              'www.site.kz': 'nick_contact', '<b>Ali</b>': 'nick_chars', '12345': 'nick_chars', 'admin': 'nick_reserved',
              'AI Ustaz': 'nick_reserved', 'Устаз Али': 'nick_reserved', 'сука': 'nick_bad', 'SuKa': 'nick_bad',
              'f_u_c_k': 'nick_bad', 'хуйло': 'nick_bad', 'блядь': 'nick_bad', 'Bitch99': 'nick_bad'}
    for н, код in плохие.items():
        with pytest.raises(nick.ОшибкаНика) as е:
            nick.проверить_ник(н)
        assert е.value.код == код, (н, е.value.код)
    assert nick.ключ_ника('Ali') == nick.ключ_ника('ALI') == nick.ключ_ника('Аli')  # кириллическая «А» — тот же ник


# ───────────── на базе ─────────────
class Часы:
    def __init__(self, мс: int) -> None:
        self.мс = мс

    def __call__(self) -> float:
        return self.мс / 1000


@pytest.fixture
def среда(pg_адрес):
    from db import Хранилище

    х = Хранилище(pg_адрес)
    х.применить_миграции()
    часы = Часы(СЕЙЧАС)
    письма: list[tuple[str, str]] = []
    app = FastAPI()
    ключ = lambda запрос: 'ip:' + (запрос.headers.get('x-test-ip') or 'тест')  # noqa: E731
    админы = admin.ХранилищеАдминов(х)
    админы.обеспечить_владельцев([ВЛАДЕЛЕЦ])
    доступ = admin.register(app, админы=админы, хранилище=х, статистика=None, отправить_код=lambda п, к: письма.append((п, к)) or True,
                            секрет='с', ключ_лимита=ключ, владельцы=frozenset({ВЛАДЕЛЕЦ}), часы=часы, безопасная_кука=False)
    аккаунты = account.ХранилищеАккаунтов(х)
    игра = quiz.ХранилищеИгры(х)

    def отправить(почта, тема, текст):
        письма.append((почта, текст.split('Код входа: ')[1][:4]))
        return True
    account.register(app, аккаунты=аккаунты, хранилище=х, отправить_письмо=отправить, секрет='с', ключ_лимита=ключ,
                     часы=часы, безопасная_кука=False, дополнения=(игра.выгрузка,))
    quiz.register(app, игра=игра, банк=quiz.загрузить_банк(), хранилище=х, аккаунт_запроса=account.определитель_аккаунта(аккаунты, часы),
                  доступ=доступ, админы=админы, ключ_лимита=ключ, часы=часы, случайность=random.Random(7))
    return {'app': app, 'х': х, 'часы': часы, 'письма': письма, 'игра': игра}


def войти(с, клиент: TestClient, почта: str) -> None:
    assert клиент.post('/api/account/start', json={'email': почта}, headers=СВОЙ).status_code == 200
    код = next(к for п, к in reversed(с['письма']) if п == почта)
    assert клиент.post('/api/account/verify', json={'email': почта, 'code': код, 'age16': True}, headers=СВОЙ).status_code == 200


def правильный_ответ(с, клиент_ответ: dict, раунд_вопрос: dict) -> int:
    """Узнать верный вариант по банку (как знал бы человек): ищем в показанных вариантах o[0] банка."""
    return ответ_по_банку(раунд_вопрос)


def сыграть(с, клиент: TestClient, *, верных: int = 10, мс: int = 1000, dev: str | None = 'устройство-тест-0001'.encode().hex()[:24]) -> dict:
    о = клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': dev}, headers=СВОЙ)
    assert о.status_code == 200, о.text
    с['_подряд'] = 0
    с['_уровни'] = []
    д = о.json()
    токен, вопрос = д['раунд'], д['вопрос']
    итог = None
    for i in range(10):
        assert вопрос['i'] == i and len(вопрос['o']) == 4 and 'правильный' not in вопрос
        верный = правильный_ответ(с, д, вопрос)
        выбор = верный if i < верных else (верный + 1) % 4
        с['часы'].мс += мс
        о = клиент.post('/api/account/quiz/answer', json={'раунд': токен, 'i': i, 'выбор': выбор}, headers=СВОЙ)
        assert о.status_code == 200, о.text
        р = о.json()
        assert р['правильный'] == верный and р['верно'] == (i < верных) and р['мс'] == мс
        assert вопрос['уровень'] == р['уровень'] and вопрос['секунд'] == quiz.СЕКУНД_УРОВНЯ[р['уровень']]
        assert р['очки'] == quiz.очки(i < верных, мс, р['уровень'], с.setdefault('_подряд', 0))['очки']
        с['_подряд'] = с['_подряд'] + 1 if i < верных else 0
        с.setdefault('_уровни', []).append(р['уровень'])
        if р['далее'] is not None:
            assert р['далее'] == i + 1 and р['итог'] is None
            с['часы'].мс += 5000  # разбор ответа — время следующего вопроса ещё не идёт
            вопрос = клиент.post('/api/account/quiz/next', json={'раунд': токен}, headers=СВОЙ).json()['вопрос']
            assert вопрос['прошло_мс'] == 0
        итог = р['итог']
    return итог


def test_раунд_только_со_входом(среда):
    """Владелец 03.12.2026: «Обязательно нужен вход»: без аккаунта раунд не начинается — 401 login (приложение показывает
    «нужен вход» и «Зайти»); списки лидеров смотреть можно без входа."""
    клиент = TestClient(среда['app'])
    for тело in ({'lang': 'ru', 'dev': 'x' * 20}, {'lang': 'ru'}, {'lang': 'ru', 'dev': 'tema' * 6, 'topic': 'quran'}):
        о = клиент.post('/api/account/quiz/start', json=тело, headers=СВОЙ)
        assert о.status_code == 401 and о.json() == {'ошибка': 'login'}, о.text
    # Чужая кука (не сеанс) — тоже вход нужен
    клиент.cookies.set('aiustaz_account', 'x' * 43)
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).json() == {'ошибка': 'login'}
    клиент.cookies.clear()
    with среда['х'].соединение() as с:
        assert с.execute('SELECT count(*) FROM quiz_rounds').fetchone()[0] == 0, 'без входа раунд не создан'
    assert клиент.get('/api/account/quiz/leaders?period=week').status_code == 200, 'лидеры — без входа'
    # Заголовок аккаунта и свой Origin — как раньше
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'x' * 20}, headers={'origin': 'https://aiustaz.pro'}).status_code == 403
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'x' * 20}, headers={**СВОЙ, 'origin': 'https://evil.example'}).status_code == 403
    войти(среда, клиент, 'vhod@example.org')
    итог = сыграть(среда, клиент, верных=7, мс=1000)
    with среда['х'].соединение() as с:
        р = с.execute('SELECT topic, rated, questions, device, user_id FROM quiz_rounds').fetchone()
    б = quiz.загрузить_банк()
    темы = [б.тема_вопроса(в['q']) for в in р[2]]
    assert р[0] is None and р[1] is True, 'общий раунд — без темы, рейтинговый'
    assert р[3] is None and р[4] is not None, 'раунд аккаунта — номер устройства не хранится'
    assert len(set(темы)) >= 4 and max(темы.count(т) for т in темы) <= quiz.МАКС_ТЕМЫ, темы
    assert среда['_уровни'] == [1, 1, 1, 2, 2, 2, 2, 3, 3, 3], 'раунд 3/4/3 от лёгких к сложным'
    # 7 верных подряд в первую секунду: 50 + 55 + 60 + 130 + 140 + 150 + 150 = 735, дальше неверно — 0
    assert итог['счёт'] == 735 and итог['верных'] == 7 and итог['из'] == 10 and итог['рейтинг'] is True
    assert итог['ник'] is False and итог['место_недели'] is None, 'без ника — без места'
    assert итог['по_уровням'] == {'1': {'из': 3, 'верных': 3, 'очки': 165}, '2': {'из': 4, 'верных': 4, 'очки': 570},
                                  '3': {'из': 3, 'верных': 0, 'очки': 0}}
    with среда['х'].соединение() as с:
        стат = с.execute('SELECT sum(shown), sum(correct), count(*) FROM quiz_question_stats').fetchone()
    assert tuple(стат) == (10, 7, 10), 'счётчики вопросов: 10 показов, 7 верных'
    # Вышли — снова 401
    assert клиент.post('/api/account/logout', headers=СВОЙ).status_code == 200
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).json() == {'ошибка': 'login'}


def test_время_по_серверу_и_порядок(среда):
    клиент = TestClient(среда['app'])
    войти(среда, клиент, 'vremya@example.org')
    д = клиент.post('/api/account/quiz/start', json={'lang': 'en', 'dev': 'a' * 20}, headers=СВОЙ).json()
    т = д['раунд']
    # Вперёд нельзя: только текущий вопрос
    о = клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 3, 'выбор': 0}, headers=СВОЙ)
    assert о.status_code == 409 and о.json()['i'] == 0
    # Опоздал (16 + 3 с) — 0 очков, «время вышло», хотя выбрал верно
    среда['часы'].мс += 18_500
    верный = None
    о = клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 0, 'выбор': 0}, headers=СВОЙ).json()
    assert о['очки'] == 0 and о['верно'] is False and о['мс'] == 18_500
    верный = о['правильный']
    # Повтор того же ответа — 409 (уже отвечен); на следующий — только после …/next
    assert клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 0, 'выбор': верный}, headers=СВОЙ).status_code == 409
    assert клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 1, 'выбор': 0}, headers=СВОЙ).status_code == 409
    в1 = клиент.post('/api/account/quiz/next', json={'раунд': т}, headers=СВОЙ).json()['вопрос']
    assert в1['i'] == 1 and в1['прошло_мс'] == 0 and len(в1['o']) == 4
    # Повторный …/next — тот же вопрос, время не сбрасывается
    среда['часы'].мс += 4000
    в1б = клиент.post('/api/account/quiz/next', json={'раунд': т}, headers=СВОЙ).json()['вопрос']
    assert в1б['i'] == 1 and в1б['q'] == в1['q'] and в1б['o'] == в1['o'] and в1б['прошло_мс'] == 4000
    # Мусор
    assert клиент.post('/api/account/quiz/answer', json={'раунд': 'плохой', 'i': 1, 'выбор': 0}, headers=СВОЙ).status_code == 400
    assert клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 1, 'выбор': 4}, headers=СВОЙ).status_code == 400
    assert клиент.post('/api/account/quiz/answer', json={'раунд': 'x' * 30, 'i': 1, 'выбор': 0}, headers=СВОЙ).status_code == 404
    # Новый раунд бросает прежний (один раунд за раз)
    д2 = клиент.post('/api/account/quiz/start', json={'lang': 'en', 'dev': 'a' * 20}, headers=СВОЙ).json()
    assert клиент.post('/api/account/quiz/answer', json={'раунд': т, 'i': 1, 'выбор': 0}, headers=СВОЙ).status_code == 410
    # Раунд без ответа 10 минут — просрочен
    среда['часы'].мс += 601_000
    assert клиент.post('/api/account/quiz/answer', json={'раунд': д2['раунд'], 'i': 0, 'выбор': 0}, headers=СВОЙ).status_code == 410


def test_лимит_в_сутки(среда):
    клиент = TestClient(среда['app'])
    войти(среда, клиент, 'brat@example.org')
    for _ in range(quiz.РАУНДОВ_В_ДЕНЬ):
        assert клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).status_code == 200
    о = клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ)
    assert о.status_code == 429 and о.json() == {'ошибка': 'day_limit', 'предел': quiz.РАУНДОВ_В_ДЕНЬ}
    # Следующие сутки по Алматы — снова можно
    среда['часы'].мс += 86_400_000
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).status_code == 200


def test_лидеры_ник_модерация(среда):
    а, б, в = TestClient(среда['app']), TestClient(среда['app']), TestClient(среда['app'])
    войти(среда, а, 'a@example.org')
    войти(среда, б, 'b@example.org')
    войти(среда, в, 'v@example.org')
    итог = сыграть(среда, а, верных=10, мс=600)
    assert итог['рейтинг'] is True and итог['ник'] is False and итог['место_недели'] is None, 'без ника — без места'
    сыграть(среда, б, верных=6, мс=4000)
    сыграть(среда, в, верных=9, мс=2000)
    # Ник
    assert а.post('/api/account/game/nick', json={'nick': 'сука'}, headers=СВОЙ).json() == {'ошибка': 'nick_bad'}
    assert а.post('/api/account/game/nick', json={'nick': 'Абдулла'}, headers=СВОЙ).json() == {'ок': True, 'ник': 'Абдулла'}
    assert б.post('/api/account/game/nick', json={'nick': 'абдулла'}, headers=СВОЙ).status_code == 409, 'ник уникален без регистра'
    assert б.post('/api/account/game/nick', json={'nick': 'Brat_95'}, headers=СВОЙ).status_code == 200
    assert TestClient(среда['app']).post('/api/account/game/nick', json={'nick': 'Аноним'}, headers=СВОЙ).status_code == 401
    assert а.get('/api/account/game/me').json() == {'ник': 'Абдулла', 'ник_скрыт': False, 'дисквалифицирован': False}
    л = а.get('/api/account/quiz/leaders?period=week').json()
    assert [(з['место'], з['ник']) for з in л['топ']] == [(1, 'Абдулла'), (2, 'Brat_95')], 'В — без ника, в списке нет'
    assert л['топ'][0]['я'] is True and л['я']['место'] == 1 and л['с'] == '2026-11-16' and л['по'] == '2026-11-22'
    assert 'почта' not in json.dumps(л) and 'example.org' not in json.dumps(л), 'в списке — только ник'
    лв = в.get('/api/account/quiz/leaders?period=week').json()
    assert лв['я']['место'] is None and лв['я']['очки'] > 0
    # Следующая неделя: неделя пуста, «всё время» — прежнее
    среда['часы'].мс += 3 * 86_400_000
    assert а.get('/api/account/quiz/leaders?period=week').json()['топ'] == []
    assert [з['ник'] for з in а.get('/api/account/quiz/leaders?period=all').json()['топ']] == ['Абдулла', 'Brat_95']
    # Админка: вход владельца, таблица с почтой, скрыть ник, дисквалифицировать
    адм = TestClient(среда['app'])
    assert адм.post('/api/admin/login/code', json={'email': ВЛАДЕЛЕЦ}, headers=АДМИН).status_code == 200
    код = next(к for п, к in reversed(среда['письма']) if п == ВЛАДЕЛЕЦ)
    assert адм.post('/api/admin/login/verify', json={'email': ВЛАДЕЛЕЦ, 'code': код}, headers=АДМИН).status_code == 200
    т = адм.get('/api/admin/game/quiz?period=all').json()['топ']
    assert {з['почта'] for з in т} == {'a@example.org', 'b@example.org', 'v@example.org'} and all(з['среднее_мс'] for з in т)
    ид_а = next(з['user_id'] for з in т if з['почта'] == 'a@example.org')
    ид_б = next(з['user_id'] for з in т if з['почта'] == 'b@example.org')
    assert адм.post('/api/admin/game/user', json={'user_id': ид_а, 'nick_hidden': True}, headers={'origin': 'https://aiustaz.pro'}).status_code == 403
    assert адм.post('/api/admin/game/user', json={'user_id': ид_а, 'nick_hidden': True}, headers=АДМИН).json() == {'ок': True}
    assert адм.post('/api/admin/game/user', json={'user_id': ид_б, 'banned': True}, headers=АДМИН).json() == {'ок': True}
    assert а.get('/api/account/quiz/leaders?period=all').json()['топ'] == []
    assert а.get('/api/account/game/me').json()['ник_скрыт'] is True
    # Новый ник снимает «скрыт»; дисквалификацию — только админ
    а.post('/api/account/game/nick', json={'nick': 'Абдулла 2'}, headers=СВОЙ)
    assert [з['ник'] for з in а.get('/api/account/quiz/leaders?period=all').json()['топ']] == ['Абдулла 2']
    журнал = адм.get('/api/admin/audit').json()['записи']
    assert sum(1 for з in журнал if з['действие'] == 'игры: модерация') == 2
    банк = адм.get('/api/admin/game/bank').json()
    assert банк['в_игре'] >= 900 and банк['проверено'] >= 500 and банк['черновики'] and банк['уровни']['секунд'] == {'1': 10, '2': 15, '3': 20}
    assert sum(банк['уровни']['начальные'].values()) == банк['в_игре']
    # Мои данные: ник и итоги викторины; удаление — всё каскадом
    в_данные = а.get('/api/account/export', headers=СВОЙ).json()
    assert в_данные['игры']['ник'] == 'Абдулла 2' and в_данные['игры']['викторина']['раундов'] == 1
    assert а.post('/api/account/delete', json={'confirm': True}, headers=СВОЙ).status_code == 200
    with среда['х'].соединение() as с:
        assert с.execute('SELECT count(*) FROM game_profiles WHERE user_id = %s', (ид_а,)).fetchone()[0] == 0
        assert с.execute('SELECT count(*) FROM quiz_rounds WHERE user_id = %s', (ид_а,)).fetchone()[0] == 0


def test_уровень_по_ответам_в_раунде(среда):
    """Самонастройка: у сложного по банку вопроса 30 показов и 90 % верных — он «лёгкий»; все лёгкие по банку набрали
    10 % верных — «сложные». Лёгкий в банке теперь один — он и открывает раунд."""
    б = quiz.загрузить_банк()
    сложный = next(и for и in б.общие if quiz.уровень_вопроса(б.вопросы[и]) == 3)
    лёгкие = [и for и in б.общие if quiz.уровень_вопроса(б.вопросы[и]) == 1]
    with среда['х'].соединение() as с:
        с.execute('INSERT INTO quiz_question_stats (question_id, shown, correct) VALUES (%s, 30, 27)', (сложный,))
        for и in лёгкие:
            с.execute('INSERT INTO quiz_question_stats (question_id, shown, correct) VALUES (%s, 40, 4)', (и,))
        с.execute("INSERT INTO quiz_question_stats (question_id, shown, correct) VALUES ('q.sura-ayahs.40', 29, 29)")
    стат = среда['игра'].статистика_вопросов()
    assert стат[сложный] == (30, 27) and 'q.sura-ayahs.40' not in стат, 'меньше 30 показов — не учитываем'
    клиент = TestClient(среда['app'])
    войти(среда, клиент, 'uroven@example.org')
    д = клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'dev0001' + 'x' * 16}, headers=СВОЙ).json()
    with среда['х'].соединение() as с:
        вопросы = с.execute('SELECT questions FROM quiz_rounds').fetchone()[0]
    assert вопросы[0]['q'] == сложный and вопросы[0]['l'] == 1 and д['вопрос']['уровень'] == 1 and д['вопрос']['секунд'] == 10
    assert [в['l'] for в in вопросы] == [1, 2, 2, 2, 2, 2, 2, 3, 3, 3], 'лёгкий один — остальные лёгкие места берёт средний'
    assert all(в['q'] not in лёгкие or в['l'] == 3 for в in вопросы)


def test_уборка(среда):
    # Раунды без аккаунта (до 03.12.2026) удаляются через 7 дней; раунд аккаунта — остаётся.
    среда['игра'].начать('a' * 64, None, 'd' * 32, 'ru', [], среда['часы'].мс)
    клиент = TestClient(среда['app'])
    войти(среда, клиент, 'uborka@example.org')
    сыграть(среда, клиент, верных=3)
    среда['часы'].мс += 8 * 86_400_000
    assert среда['игра'].убрать_старое(среда['часы'].мс)['раунды без аккаунта'] == 1


# ───────────── темы (владелец 01.12.2026: «добавить побольше данных: 99 имён Аллаха, потом информацию про мечети») ─────────────
def test_темы_банка():
    """Темы банка: Коран — проверенный (рейтинг); 99 имён, мечети, намаз, 40 парыз, умра, закят, алфавит — черновики,
    только тренировка по теме; «прочее» (1 вопрос) — не играется. Ответы — дословно из данных приложения."""
    б = quiz.загрузить_банк()
    темы = {т: (живые, все) for т, живые, все in б.темы}
    assert list(темы)[:2] == ['quran', 'names'] and set(темы) == {'quran', 'names', 'mosques', 'namaz', 'farz', 'umra', 'zakat', 'alphabet', 'other'}
    assert len(темы['quran'][0]) >= 500 and set(темы['quran'][0]) == set(б.живые)
    for т, (мин, макс) in {'names': (60, 200), 'mosques': (30, 50), 'namaz': (15, 30), 'farz': (15, 30), 'umra': (15, 30),
                           'zakat': (10, 30), 'alphabet': (15, 30)}.items():
        живые, все = темы[т]
        assert not живые and мин <= len(все) <= макс, (т, len(все))
        assert all(б.вопросы[и]['черновик'] is True and set(б.вопросы[и]['т']) >= {'ru', 'kk', 'uz', 'en'} for и in все), т
        assert all(б.вопросы[и].get('ист', {}).get('ru') for и in все), т + ': подпись источника'
        assert {б.вопросы[и]['сложность'] for и in все} <= {1, 2, 3} and len({б.вопросы[и]['сложность'] for и in все}) >= 2, т
    assert б.пул(None) == (б.общие, False), 'общий раунд — все вопросы с ru и en, рейтинг'
    assert б.пул('quran') == (темы['quran'][0], False)
    assert б.пул('names') == (темы['names'][1], True), 'черновики — тренировка'
    assert б.пул('other') is None and б.пул('nope') is None, 'меньше 10 вопросов / нет темы — нельзя'
    # Мечети: у каждого вопроса — проверяемые источники (https) и подпись
    for и in темы['mosques'][1]:
        в = б.вопросы[и]
        assert в['ссылки'] and all(с.startswith('https://') for с in в['ссылки']) and в['ист']['ru'], и
    assert б.вопросы['m.mosque.haram-kaaba']['т']['ru']['o'][0] == 'Масджид аль\u2011Харам', 'неразрывный дефис в названии'
    assert б.вопросы['m.mosque.hazret-year']['т']['ru']['o'][0] == '2012'
    # 99 имён: значение — дословно из content/names/names.json, арабское имя — из собранного раздела (ат-Тирмизи)
    имена = json.loads((quiz.ПУТЬ_БАНКА.parent.parent / 'content' / 'names' / 'names.json').read_text(encoding='utf-8'))['имена']
    по_номеру = {и['номер']: и for и in имена}
    собранные = list((quiz.ПУТЬ_БАНКА.parent.parent / 'app' / 'public' / 'names').glob('names.*.json'))
    арабские = {и['номер']: и['ar'] for и in json.loads(собранные[0].read_text(encoding='utf-8'))['имена']}
    в = б.вопросы['q.names-meaning.2']
    assert в['т']['ru']['o'][0] == по_номеру[2]['значение']['ru'] and в['т']['ru']['ar'] == арабские[2]
    assert по_номеру[3]['значение']['ru'] not in в['т']['ru']['o'], 'Ар-Рахим — близкое по смыслу, не отвлекатель для Ар-Рахмана'
    в = б.вопросы['q.names-by-meaning.15']
    assert в['т']['en']['o'][0] == {'t': по_номеру[15]['произношение']['en'], 'ar': арабские[15]}
    assert not {о['t'] for о in в['т']['ru']['o'][1:]} & {по_номеру[н]['произношение']['ru'] for н in (35, 82, 80)}, 'прощающие имена — не отвлекатели'
    assert 'q.names-meaning.1' not in б.вопросы, '«Аллах» — значение содержит само имя'
    # Закят и умра — числа из нашей базы
    assert б.вопросы['q.zakat.share']['т']['ru']['o'][0].startswith('2,5 %')
    assert б.вопросы['q.umra-fact.tawaf-circuits']['т']['ru']['o'][0] == '7'


def test_выбор_по_теме():
    б = quiz.загрузить_банк()
    пул, тренировка = б.пул('mosques')
    в = quiz.выбрать_вопросы(б, set(), random.Random(3), пул=пул)
    assert len(в) == 10 and all(б.вопросы[и]['тема'] == 'mosques' for и, _ in в) and тренировка
    assert [у for _, у in в] == sorted(у for _, у in в), 'от лёгких к сложным'


def ответ_по_банку(вопрос: dict) -> int:
    """Верный вариант по банку (как знал бы человек): тот же текст вопроса и тот же набор вариантов."""
    б = quiz.загрузить_банк()
    ключ = lambda о: json.dumps(о, ensure_ascii=False, sort_keys=True)  # noqa: E731
    показано = sorted(ключ(о) for о in вопрос['o'])
    for в in б.вопросы.values():
        т = в['т'].get('ru')
        if т and т['q'] == вопрос['q'] and sorted(ключ(о) for о in т['o']) == показано:
            return [ключ(о) for о in вопрос['o']].index(ключ(т['o'][0]))
    raise AssertionError('вопрос не нашли в банке')


def сыграть_тему(с, клиент: TestClient, тема: str, dev: str | None = 'tema' * 6) -> tuple[dict, dict]:
    о = клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': dev, 'topic': тема}, headers=СВОЙ)
    assert о.status_code == 200, о.text
    д = о.json()
    вопрос, итог = д['вопрос'], None
    for i in range(10):
        с['часы'].мс += 1000
        р = клиент.post('/api/account/quiz/answer', json={'раунд': д['раунд'], 'i': i, 'выбор': ответ_по_банку(вопрос)}, headers=СВОЙ).json()
        assert р['верно'] is True, (тема, вопрос['q'])
        if тема != 'quran':
            assert вопрос.get('черновик') is True and р['ист'], 'тренировка: плашка «Черновик» и источник после ответа'
        if тема == 'mosques':
            assert р['ссылки'] and р['ссылки'][0].startswith('https://')
        if р['далее'] is not None:
            вопрос = клиент.post('/api/account/quiz/next', json={'раунд': д['раунд']}, headers=СВОЙ).json()['вопрос']
        итог = р['итог']
    return д, итог


def test_раунд_по_теме(среда):
    клиент = TestClient(среда['app'])
    войти(среда, клиент, 'temy@example.org')
    т = клиент.get('/api/account/quiz/topics').json()['темы']
    по_ид = {з['id']: з for з in т}
    assert по_ид['quran']['рейтинг'] is True and по_ид['names']['рейтинг'] is False and по_ид['names']['можно'] is True
    assert по_ид['other']['можно'] is False and по_ид['names']['всего'] >= 60 and по_ид['names']['в_игре'] == 0
    for тема in ('names', 'mosques', 'namaz', 'farz', 'umra', 'zakat', 'alphabet'):
        д, итог = сыграть_тему(среда, клиент, тема)
        assert д['тема'] == тема and д['тренировка'] is True and д['рейтинг'] is False
        assert итог['тренировка'] is True and итог['верных'] == 10
    # Нельзя: нет темы, мало вопросов, мусор
    for плохая in ('nope', 'other', 'NAMES', 'имена', 5):
        assert клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'tema' * 6, 'topic': плохая}, headers=СВОЙ).status_code == 400
    with среда['х'].соединение() as с:
        assert с.execute("SELECT count(*) FROM quiz_rounds WHERE NOT rated AND topic IS NOT NULL").fetchone()[0] == 7


def test_тренировка_не_в_рейтинге(среда):
    а = TestClient(среда['app'])
    войти(среда, а, 'tema@example.org')
    assert а.post('/api/account/game/nick', json={'nick': 'Талиб'}, headers=СВОЙ).status_code == 200
    д, итог = сыграть_тему(среда, а, 'names', dev=None)
    assert д['рейтинг'] is False and итог['рейтинг'] is False and 'место_недели' not in итог
    assert а.get('/api/account/quiz/leaders?period=week').json()['топ'] == [], 'тренировка по черновикам — не в списке лидеров'
    д, итог = сыграть_тему(среда, а, 'quran', dev=None)
    assert д['рейтинг'] is True and д['тренировка'] is False and итог['рейтинг'] is True and итог['место_недели'] == 1
    л = а.get('/api/account/quiz/leaders?period=week').json()
    assert [(з['ник'], з['очки']) for з in л['топ']] == [('Талиб', итог['счёт'])], 'в рейтинге — только раунд по проверенным'
    assert а.get('/api/account/export', headers=СВОЙ).json()['игры']['викторина']['тренировок'] == 1


def test_общий_раунд_рейтинговый_с_черновиками(среда):
    """Общий раунд (владелец 01.12.2026): без темы, вопросы разных тем, в рейтинге; вопрос-черновик — с полем черновик
    (плашка «Черновик — вопрос проверяет устаз», правило 11), проверенный — без него."""
    а = TestClient(среда['app'])
    войти(среда, а, 'obshiy@example.org')
    assert а.post('/api/account/game/nick', json={'nick': 'Общий'}, headers=СВОЙ).status_code == 200
    б = quiz.загрузить_банк()
    черновики = 0
    for раунд in range(4):
        о = а.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).json()
        assert о['тема'] is None and о['тренировка'] is False and о['рейтинг'] is True
        вопрос, итог = о['вопрос'], None
        for i in range(10):
            with среда['х'].соединение() as с:
                ид = с.execute('SELECT questions FROM quiz_rounds ORDER BY started_at DESC LIMIT 1').fetchone()[0][i]['q']
            assert bool(вопрос.get('черновик')) == bool(б.вопросы[ид]['черновик']), ид
            черновики += 1 if вопрос.get('черновик') else 0
            среда['часы'].мс += 1000
            р = а.post('/api/account/quiz/answer', json={'раунд': о['раунд'], 'i': i, 'выбор': ответ_по_банку(вопрос)}, headers=СВОЙ).json()
            assert р['верно'] is True
            if р['далее'] is not None:
                вопрос = а.post('/api/account/quiz/next', json={'раунд': о['раунд']}, headers=СВОЙ).json()['вопрос']
            итог = р['итог']
        assert итог['рейтинг'] is True and итог['тренировка'] is False and итог['место_недели'] == 1
        среда['часы'].мс += 60_000
    assert черновики, 'черновики в общем раунде — с плашкой'
    with среда['х'].соединение() as с:
        assert с.execute('SELECT count(*) FROM quiz_rounds WHERE rated AND topic IS NULL').fetchone()[0] == 4
    л = а.get('/api/account/quiz/leaders?period=week').json()
    assert [з['ник'] for з in л['топ']] == ['Общий']
