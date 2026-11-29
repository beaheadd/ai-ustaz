"""Конкурс приглашений (server/referral.py, миграция 029).

Владелец 29.11.2026: «Мы разыгрываем призы между теми, кто привлечёт к нашему приложению наибольшее количество людей…
у каждого будет своя ссылка». Уточнения: призы по местам, без случайного розыгрыша; приглашённый — новое устройство,
впервые открывшее AI Ustaz по ссылке и вернувшееся на другой день по Алматы; в списке — ник аккаунта 16+.
Без базы: период (месяц по Алматы / даты), «другой день», настройки из админки, код. На временной базе: визит → возврат
на другой день → засчитано; тот же день, повтор, чужой токен, своя ссылка, дисквалификация, лимит в сутки; список
лидеров (только ник), админка (почта, настройки), выгрузка, удаление аккаунта, уборка.
"""
from __future__ import annotations

import json
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import account
import admin
import quiz
import referral
from conftest import СЕЙЧАС

СВОЙ = {'origin': 'https://aiustaz.pro', 'x-aiustaz-account': '1'}
АДМИН = {'origin': 'https://aiustaz.pro', 'x-aiustaz-admin': '1'}
ВЛАДЕЛЕЦ = 'owner@example.org'
ДЕНЬ = 86_400_000


def test_период():
    assert referral.период(None, date(2026, 11, 29)) == (date(2026, 11, 1), date(2026, 11, 30))
    assert referral.период({'вид': 'месяц'}, date(2028, 2, 10)) == (date(2028, 2, 1), date(2028, 2, 29))
    assert referral.период({'вид': 'даты', 'с': '2026-12-01', 'по': '2027-01-15'}, date(2026, 11, 29)) == (date(2026, 12, 1), date(2027, 1, 15))
    assert referral.период({'вид': 'даты', 'с': 'мусор'}, date(2026, 11, 29)) == (date(2026, 11, 1), date(2026, 11, 30))


def test_другой_день():
    assert referral.засчитать_можно(date(2026, 11, 20), date(2026, 11, 20)) == 'same_day'
    assert referral.засчитать_можно(date(2026, 11, 20), date(2026, 11, 21)) is None
    assert referral.засчитать_можно(date(2026, 11, 20), date(2026, 12, 20)) is None
    assert referral.засчитать_можно(date(2026, 11, 20), date(2026, 12, 21)) == 'late'


def test_настройки_и_код():
    з = referral.разобрать_настройки({'вид': 'даты', 'с': '2026-12-01', 'по': '2026-12-31', 'мест': 10,
                                       'призы': {'ru': ' 1 место — <b>книга</b> ', 'kk': ''}})
    assert з == {'вид': 'даты', 'с': '2026-12-01', 'по': '2026-12-31', 'мест': 10, 'призы': {'ru': '1 место — bкнига/b'}}
    for плохое, код in (({'вид': 'жребий'}, 'kind'), ({'мест': 5}, 'places'), ({'вид': 'даты', 'с': '2026-12-31', 'по': '2026-12-01'}, 'dates'),
                        ({'призы': {'xx': 'a'}}, 'prizes'), ({'призы': {'ru': 'a' * 601}}, 'prizes')):
        with pytest.raises(ValueError) as е:
            referral.разобрать_настройки(плохое)
        assert str(е.value) == код
    к = referral.новый_код()
    assert referral.КОД.fullmatch(к) and not set(к) & set('ilo01')
    assert referral.ссылка('abc234') == 'https://aiustaz.pro/?r=abc234'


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
    приглашения = referral.ХранилищеПриглашений(х)

    def отправить(почта, тема, текст):
        письма.append((почта, текст.split('Код входа: ')[1][:4]))
        return True
    account.register(app, аккаунты=аккаунты, хранилище=х, отправить_письмо=отправить, секрет='с', ключ_лимита=ключ,
                     часы=часы, безопасная_кука=False, дополнения=(игра.выгрузка, приглашения.выгрузка))
    кто = account.определитель_аккаунта(аккаунты, часы)
    quiz.register(app, игра=игра, банк=None, хранилище=х, аккаунт_запроса=кто, ключ_лимита=ключ, часы=часы)
    referral.register(app, приглашения=приглашения, хранилище=х, аккаунт_запроса=кто, доступ=доступ, админы=админы,
                      ключ_лимита=ключ, часы=часы, макс_в_день=3)
    return {'app': app, 'х': х, 'часы': часы, 'письма': письма, 'приглашения': приглашения}


def войти(с, клиент: TestClient, почта: str) -> None:
    assert клиент.post('/api/account/start', json={'email': почта}, headers=СВОЙ).status_code == 200
    код = next(к for п, к in reversed(с['письма']) if п == почта)
    assert клиент.post('/api/account/verify', json={'email': почта, 'code': код, 'age16': True}, headers=СВОЙ).status_code == 200


def устройство(n: int) -> str:
    return f'dev{n:04d}' + 'x' * 16


def test_визит_возврат_засчитано(среда):
    а = TestClient(среда['app'])
    войти(среда, а, 'a@example.org')
    мой = а.get('/api/account/ref/me').json()
    код = мой['код']
    assert мой['ссылка'] == 'https://aiustaz.pro/?r=' + код and мой['засчитано'] == 0 and мой['ждут'] == 0
    assert а.get('/api/account/ref/me').json()['код'] == код, 'код постоянный'
    assert мой['конкурс']['с'] == '2026-11-01' and мой['конкурс']['по'] == '2026-11-30' and мой['конкурс']['мест'] == 3
    assert TestClient(среда['app']).get('/api/account/ref/me').status_code == 401
    # Новое устройство (без аккаунта) открыло по ссылке
    гость = TestClient(среда['app'])
    о = гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(1)}, headers=СВОЙ).json()
    assert о['ок'] is True and referral.ТОКЕН.fullmatch(о['токен'])
    токен = о['токен']
    # Повторный визит с того же устройства — не пишется
    assert гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(1)}, headers=СВОЙ).json() == {'ок': False, 'причина': 'seen'}
    # В тот же день «вернулся» — ещё не засчитано
    assert гость.post('/api/account/ref/return', json={'dev': устройство(1), 'токен': токен}, headers=СВОЙ).json() == {'ок': True, 'засчитано': False, 'причина': 'same_day'}
    assert а.get('/api/account/ref/me').json()['ждут'] == 1
    # Чужой токен — нет
    среда['часы'].мс += ДЕНЬ
    assert гость.post('/api/account/ref/return', json={'dev': устройство(1), 'токен': 'x' * 32}, headers=СВОЙ).json()['причина'] == 'unknown'
    # На другой день — засчитано, один раз
    assert гость.post('/api/account/ref/return', json={'dev': устройство(1), 'токен': токен}, headers=СВОЙ).json() == {'ок': True, 'засчитано': True}
    assert гость.post('/api/account/ref/return', json={'dev': устройство(1), 'токен': токен}, headers=СВОЙ).json()['причина'] == 'already'
    м = а.get('/api/account/ref/me').json()
    assert (м['засчитано'], м['всего'], м['ждут']) == (1, 1, 0)
    # Неизвестный код и мусор
    assert гость.post('/api/account/ref/visit', json={'code': 'zzzzzz', 'dev': устройство(2)}, headers=СВОЙ).json() == {'ок': False, 'причина': 'code'}
    assert гость.post('/api/account/ref/visit', json={'code': 'a@b', 'dev': устройство(2)}, headers=СВОЙ).json()['причина'] == 'code'
    assert гость.post('/api/account/ref/visit', json={'code': код, 'dev': 'x'}, headers=СВОЙ).status_code == 400
    assert гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(2)}, headers={'origin': 'https://evil.example', 'x-aiustaz-account': '1'}).status_code == 403
    # В базе — только хэш устройства, без IP
    with среда['х'].соединение() as с:
        строки = с.execute('SELECT device, token_hash FROM ref_visits').fetchall()
    assert all(len(р[0]) == 32 and 'dev' not in р[0] and len(р[1]) == 64 for р in строки)


def test_своя_ссылка_лимиты_дисквалификация(среда):
    а = TestClient(среда['app'])
    войти(среда, а, 'a@example.org')
    код = а.get('/api/account/ref/me').json()['код']
    # Своя ссылка на своём устройстве (кука аккаунта пригласившего) — не засчитываем
    assert а.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(9)}, headers=СВОЙ).json() == {'ок': False, 'причина': 'self'}
    # Визит с чужого устройства, а «вернулся» — уже вошедшим в аккаунт пригласившего
    гость = TestClient(среда['app'])
    т = гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(8)}, headers=СВОЙ).json()['токен']
    среда['часы'].мс += ДЕНЬ
    assert а.post('/api/account/ref/return', json={'dev': устройство(8), 'токен': т}, headers=СВОЙ).json()['причина'] == 'self'
    # Не больше 10 визитов в час с IP
    токены = {}
    for n in range(10, 20):
        о = гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(n)}, headers=СВОЙ)
        assert о.status_code == 200
        токены[n] = о.json()['токен']
    assert гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(30)}, headers=СВОЙ).status_code == 429
    # Засчитанных в сутки — не больше 3 (макс_в_день теста); остальные — на следующий день
    среда['часы'].мс += ДЕНЬ
    итоги = [гость.post('/api/account/ref/return', json={'dev': устройство(n), 'токен': т_}, headers={**СВОЙ, 'x-test-ip': 'r'}).json()
             for n, т_ in токены.items()]
    assert sum(1 for и in итоги if и['засчитано']) == 3 and sum(1 for и in итоги if и.get('причина') == 'day_cap') == 7
    # Позже 30 дней — не засчитываем
    среда['часы'].мс += 31 * ДЕНЬ
    assert гость.post('/api/account/ref/return', json={'dev': устройство(19), 'токен': токены[19]}, headers={**СВОЙ, 'x-test-ip': 'r2'}).json()['причина'] in ('late', 'already')
    # Дисквалифицирован — визиты по его коду не пишутся
    б = TestClient(среда['app'])
    войти(среда, б, 'b@example.org')
    код_б = б.get('/api/account/ref/me').json()['код']
    with среда['х'].соединение() as с:
        с.execute("UPDATE game_profiles SET banned = TRUE WHERE ref_code = %s", (код_б,))
    assert гость.post('/api/account/ref/visit', json={'code': код_б, 'dev': устройство(40)}, headers={**СВОЙ, 'x-test-ip': 'v2'}).json()['причина'] == 'banned'


def test_лидеры_админка_выгрузка(среда):
    а, б = TestClient(среда['app']), TestClient(среда['app'])
    войти(среда, а, 'a@example.org')
    войти(среда, б, 'b@example.org')
    коды = {к: к_.get('/api/account/ref/me').json()['код'] for к, к_ in (('а', а), ('б', б))}
    гость = TestClient(среда['app'])

    def пригласить(код: str, n: int, ip: str) -> str:
        return гость.post('/api/account/ref/visit', json={'code': код, 'dev': устройство(n)}, headers={**СВОЙ, 'x-test-ip': ip}).json()['токен']
    т = {n: пригласить(коды['а'], n, 'a') for n in range(1, 3)}
    т.update({n: пригласить(коды['б'], n, 'b') for n in range(3, 4)})
    среда['часы'].мс += ДЕНЬ
    for n, т_ in т.items():
        assert гость.post('/api/account/ref/return', json={'dev': устройство(n), 'токен': т_}, headers=СВОЙ).json()['засчитано']
    # Без ника — не в списке; с ником — по местам
    assert а.get('/api/account/ref/leaders').json()['топ'] == []
    а.post('/api/account/game/nick', json={'nick': 'Абдулла'}, headers=СВОЙ)
    б.post('/api/account/game/nick', json={'nick': 'Brat_95'}, headers=СВОЙ)
    л = гость.get('/api/account/ref/leaders').json()
    assert [(з['место'], з['ник'], з['приглашено']) for з in л['топ']] == [(1, 'Абдулла', 2), (2, 'Brat_95', 1)]
    assert 'example.org' not in json.dumps(л) and л['я'] is None
    assert б.get('/api/account/ref/leaders').json()['я'] == {'место': 2, 'приглашено': 1, 'ник': 'Brat_95'}
    # Админка: настройки периода и призов, таблица с почтой
    адм = TestClient(среда['app'])
    assert адм.post('/api/admin/login/code', json={'email': ВЛАДЕЛЕЦ}, headers=АДМИН).status_code == 200
    код = next(к for п, к in reversed(среда['письма']) if п == ВЛАДЕЛЕЦ)
    assert адм.post('/api/admin/login/verify', json={'email': ВЛАДЕЛЕЦ, 'code': код}, headers=АДМИН).status_code == 200
    assert адм.get('/api/admin/game/settings').json()['настройки'] == {'вид': 'месяц', 'мест': 3, 'призы': {}}
    о = адм.post('/api/admin/game/settings', json={'вид': 'даты', 'с': '2026-11-15', 'по': '2026-12-15', 'мест': 10,
                                                    'призы': {'ru': '1 место — …', 'en': '1st place — …'}}, headers=АДМИН).json()
    assert о['ок'] and о['конкурс']['мест'] == 10 and о['конкурс']['идёт']
    assert адм.post('/api/admin/game/settings', json={'мест': 7}, headers=АДМИН).json() == {'ошибка': 'places'}
    к = гость.get('/api/account/ref/contest').json()['конкурс']
    assert (к['с'], к['по'], к['мест'], к['призы']['ru']) == ('2026-11-15', '2026-12-15', 10, '1 место — …')
    т_адм = адм.get('/api/admin/game/ref').json()
    assert {з['почта'] for з in т_адм['топ']} == {'a@example.org', 'b@example.org'} and т_адм['топ'][0]['больше_всего_за_день'] == 2
    assert any(з['действие'] == 'игры: конкурс' for з in адм.get('/api/admin/audit').json()['записи'])
    # Период, в который приглашения не попали, — пустой список
    адм.post('/api/admin/game/settings', json={'вид': 'даты', 'с': '2027-01-01', 'по': '2027-01-31'}, headers=АДМИН)
    assert гость.get('/api/account/ref/leaders').json()['топ'] == []
    # Мои данные и удаление
    д = а.get('/api/account/export', headers=СВОЙ).json()['игры']
    assert д['кодПриглашения'] == коды['а'] and д['приглашеноЗасчитано'] == 2
    а.post('/api/account/delete', json={'confirm': True}, headers=СВОЙ)
    with среда['х'].соединение() as с:
        assert с.execute('SELECT count(*) FROM ref_visits').fetchone()[0] == 1, 'приглашения удалённого аккаунта удалены'


def test_уборка(среда):
    а = TestClient(среда['app'])
    войти(среда, а, 'a@example.org')
    код = а.get('/api/account/ref/me').json()['код']
    TestClient(среда['app']).post('/api/account/ref/visit', json={'code': код, 'dev': устройство(1)}, headers=СВОЙ)
    assert среда['приглашения'].убрать_старое(среда['часы'].мс + 10 * ДЕНЬ)['незасчитанные переходы'] == 0
    assert среда['приглашения'].убрать_старое(среда['часы'].мс + 40 * ДЕНЬ)['незасчитанные переходы'] == 1
