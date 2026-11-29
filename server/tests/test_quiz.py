"""Викторина «Вопросы по исламу», ник и список лидеров (server/quiz.py, server/nick.py, миграция 029).

Владелец 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее количество
вопросов, он набирает очки. И такой будет список лидеров»; в списке — ник, только с аккаунтом 16+; без аккаунта играть
можно, но без места. Без базы: очки, выбор вопросов, банк (только проверенное, черновики не в игре), ник. На своей
временной базе (MUGALIM_TEST_PG): раунд по одному вопросу, время по серверу, один раунд за раз, лимит в сутки, лидеры
недели и всего времени, скрытый ник и дисквалификация, выгрузка и удаление аккаунта.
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
    assert quiz.очки(True, 0) == 200 and quiz.очки(True, 500) == 200
    assert quiz.очки(True, 8000) == 100 + (100 * (15000 - 7500)) // 15000 == 150
    assert quiz.очки(True, 15500) == 100 and quiz.очки(True, 18000) == 100
    assert quiz.очки(True, 18001) == 0, 'позже 15 + 3 с — время вышло'
    assert quiz.очки(False, 100) == 0
    # быстрее — больше; монотонно
    assert all(quiz.очки(True, а) >= quiz.очки(True, а + 250) for а in range(0, 18000, 250))


def test_банк_только_проверенное():
    б = quiz.загрузить_банк()
    assert len(б.живые) >= 500
    for ид in б.живые:
        в = б.вопросы[ид]
        assert в['черновик'] is False and в['источник'].startswith('tanzil'), ид
        assert set(в['т']) == set(quiz.ЯЗЫКИ), ид
    черновики = [в for в in б.вопросы.values() if в['черновик']]
    assert черновики and all(в['id'] not in б.живые for в in черновики), 'намаз и ручные — черновики, не в игре'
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
    assert len(в) == 10 and len(set(в)) == 10
    виды: dict[str, int] = {}
    for ид in в:
        виды[б.вид(ид)] = виды.get(б.вид(ид), 0) + 1
    assert max(виды.values()) <= quiz.МАКС_ВИДА
    недавние = set(в)
    второй = quiz.выбрать_вопросы(б, недавние, сл)
    assert not недавние & set(второй), 'вопросы трёх последних раундов не повторяются'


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
    б = quiz.загрузить_банк()
    for в in б.вопросы.values():
        if в['т'].get('ru', {}).get('q') == раунд_вопрос['q']:
            return раунд_вопрос['o'].index(в['т']['ru']['o'][0])
    raise AssertionError('вопрос не нашли в банке')


def сыграть(с, клиент: TestClient, *, верных: int = 10, мс: int = 1000, dev: str | None = 'устройство-тест-0001'.encode().hex()[:24]) -> dict:
    о = клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': dev}, headers=СВОЙ)
    assert о.status_code == 200, о.text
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
        if р['далее'] is not None:
            assert р['далее'] == i + 1 and р['итог'] is None
            с['часы'].мс += 5000  # разбор ответа — время следующего вопроса ещё не идёт
            вопрос = клиент.post('/api/account/quiz/next', json={'раунд': токен}, headers=СВОЙ).json()['вопрос']
            assert вопрос['прошло_мс'] == 0
        итог = р['итог']
    return итог


def test_раунд_без_аккаунта(среда):
    клиент = TestClient(среда['app'])
    итог = сыграть(среда, клиент, верных=7, мс=1000)
    assert итог == {'счёт': 7 * quiz.очки(True, 1000), 'верных': 7, 'из': 10, 'рейтинг': False}
    assert клиент.get('/api/account/quiz/leaders?period=week').json()['топ'] == [], 'без аккаунта — не в рейтинге'
    # Нужен номер устройства (лимит без аккаунта) и заголовок аккаунта
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru'}, headers=СВОЙ).status_code == 400
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'x' * 20}, headers={'origin': 'https://aiustaz.pro'}).status_code == 403
    assert клиент.post('/api/account/quiz/start', json={'lang': 'ru', 'dev': 'x' * 20}, headers={**СВОЙ, 'origin': 'https://evil.example'}).status_code == 403
    with среда['х'].соединение() as с:
        р = с.execute('SELECT device, user_id FROM quiz_rounds').fetchone()
    assert р[1] is None and len(р[0]) == 32 and 'устройство' not in р[0], 'номер устройства — только хэшем'


def test_время_по_серверу_и_порядок(среда):
    клиент = TestClient(среда['app'])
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
    assert банк['в_игре'] >= 500 and банк['черновики'] and банк['секунд'] == 15
    # Мои данные: ник и итоги викторины; удаление — всё каскадом
    в_данные = а.get('/api/account/export', headers=СВОЙ).json()
    assert в_данные['игры']['ник'] == 'Абдулла 2' and в_данные['игры']['викторина']['раундов'] == 1
    assert а.post('/api/account/delete', json={'confirm': True}, headers=СВОЙ).status_code == 200
    with среда['х'].соединение() as с:
        assert с.execute('SELECT count(*) FROM game_profiles WHERE user_id = %s', (ид_а,)).fetchone()[0] == 0
        assert с.execute('SELECT count(*) FROM quiz_rounds WHERE user_id = %s', (ид_а,)).fetchone()[0] == 0


def test_уборка(среда):
    клиент = TestClient(среда['app'])
    сыграть(среда, клиент, верных=3)
    среда['часы'].мс += 8 * 86_400_000
    assert среда['игра'].убрать_старое(среда['часы'].мс)['раунды без аккаунта'] == 1
