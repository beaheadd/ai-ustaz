"""Админка: «Устройства», «Много пользуются» и «Аккаунты» — server/stats.py, server/admin.py, server/account.py.

Владелец 03.12.2026: «Мне нужна информация по пользователям. IP-адрес, кто пользовался, сколько пользовался, какие разделы
смотрел, сколько у нас активных клиентов, которые много пользуются в день» → IP не храним (политика п. 8) — «Да, делай все
три»: 1) самые активные анонимные устройства (метка — хэш, без sid и IP); 2) люди по минутам в день и «усердные» (≥ 10 мин
в ≥ 4 днях из 7 полных); 3) аккаунты (почта, вход, прогресс) — только admin+, просмотр в журнале.
Своя временная база mugalim_test_* (MUGALIM_TEST_PG), синтетические данные; прод-данные не трогаем.
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import account
import admin
import stats
from conftest import СЕЙЧАС
from test_stats_referrer import ВЛАДЕЛЕЦ, СВОЙ, Часы

ПРОСМОТР = 'viewer@example.org'
СЕГОДНЯ = stats.день_алматы(СЕЙЧАС)


@pytest.fixture
def среда(pg_адрес):
    from db import Хранилище

    х = Хранилище(pg_адрес)
    х.применить_миграции()
    часы = Часы(СЕЙЧАС)
    письма: list[tuple[str, str]] = []
    приложение = FastAPI()
    ключ = lambda запрос: 'ip:тест'  # noqa: E731
    статистика = stats.ХранилищеСтатистики(х)
    админы = admin.ХранилищеАдминов(х)
    админы.обеспечить_владельцев([ВЛАДЕЛЕЦ])
    админы.добавить(ПРОСМОТР, 'viewer', 'Смотрит', 1)
    доступ = admin.register(приложение, админы=админы, хранилище=х, статистика=статистика,
                            отправить_код=lambda п, к: письма.append((п, к)) or True, секрет='с', ключ_лимита=ключ,
                            владельцы=frozenset({ВЛАДЕЛЕЦ}), часы=часы, безопасная_кука=False)
    account.register_admin(приложение, аккаунты=account.ХранилищеАккаунтов(х), доступ=доступ, админы=админы, часы=часы)

    def войти(почта: str) -> TestClient:
        к = TestClient(приложение, base_url='http://aiustaz.pro')
        assert к.post('/api/admin/login/code', json={'email': почта}, headers=СВОЙ).status_code == 200
        assert к.post('/api/admin/login/verify', json={'email': почта, 'code': письма[-1][1]}, headers=СВОЙ).status_code == 200
        return к

    return войти, х


def сеанс(с, sid: str, дней_назад: int, секунд: int, *, экраны: tuple[str, ...] = (), город: str = '', вход: str = 'web',
          оболочка: str = '', inapp: str = '') -> None:
    день = СЕГОДНЯ - timedelta(days=дней_назад)
    момент = datetime.fromtimestamp(СЕЙЧАС / 1000 - дней_назад * 86400, tz=stats.ПОЯС)
    ид = (sid[:10] + str(дней_назад).zfill(3) + str(секунд).zfill(6) + 'x' * 10)[:24]
    с.execute("""INSERT INTO stats_devices (sid, first_day, last_day) VALUES (%s, %s, %s)
                 ON CONFLICT (sid) DO UPDATE SET first_day = LEAST(stats_devices.first_day, EXCLUDED.first_day)""", (sid, день, день))
    с.execute('INSERT INTO stats_active (day, sid) VALUES (%s, %s) ON CONFLICT DO NOTHING', (день, sid))
    с.execute("""INSERT INTO stats_sessions (id, sid, day, started_at, last_at, seconds, views, lang, device, os, source, country,
                                             city, city_ru, app_shell, inapp)
                 VALUES (%s, %s, %s, %s, %s, %s, %s, 'ru', 'phone', 'android', %s, %s, %s, %s, %s, %s)""",
              (ид, sid, день, момент, момент, секунд, len(экраны), вход, 'KZ' if город else '', город, город, оболочка, inapp))
    for э in экраны:
        с.execute('INSERT INTO stats_views (at, day, sid, sess, screen) VALUES (%s, %s, %s, %s, %s)', (момент, день, sid, ид, э))


A, B, C, D = 'a' * 22, 'b' * 22, 'c' * 22, 'd' * 22


def заполнить(х) -> None:
    with х.соединение() as с:
        for д in range(1, 8):                        # A: 7 из 7 полных дней по 20 минут, Google Play, Таджвид
            сеанс(с, A, д, 20 * 60, экраны=('lesson', 'course'), город='Алматы', вход='twa')
        сеанс(с, A, 0, 35 * 60, экраны=('lesson', 'quran/sura', 'quran/sura'), город='Алматы', вход='twa')
        for д in (1, 3, 5):                          # B: 3 дня по 15 минут — не «усердный» (нужно 4)
            сеанс(с, B, д, 15 * 60, экраны=('quran',), город='Шымкент')
        сеанс(с, C, 0, 30)                           # C: полминуты сегодня
        сеанс(с, C, 0, 4 * 60, inapp='whatsapp')     # …и ещё 4 минуты — за день 4,5 мин (1–10)
        for д in (2, 4, 6, 7):                       # D: iPhone, 4 дня по 12 минут — «усердный»
            сеанс(с, D, д, 12 * 60, экраны=('hadith',), оболочка='ios')


def test_устройства(среда):
    войти, х = среда
    заполнить(х)
    к = войти(ПРОСМОТР)                               # viewer видит анонимные устройства
    о = к.get('/api/admin/devices?days=30').json()
    assert о['всего'] == 4 and о['показано'] == 4
    первые = [у['метка'] for у in о['устройства']]
    assert первые[0] == stats.метка_устройства(A) and len(первые[0]) == 8   # больше всего дней — первым
    assert first_without_sid(о)
    а = о['устройства'][0]
    assert а['дней'] == 8 and а['секунд'] == (7 * 20 + 35) * 60 and а['сегодняСекунд'] == 35 * 60
    assert а['город'] == 'Алматы' and а['вход'] == 'twa' and а['первыйДень'] == (СЕГОДНЯ - timedelta(days=7)).isoformat()
    assert а['разделы'][0] == {'ключ': 'tajweed', 'просмотры': 15} and {'ключ': 'quran', 'просмотры': 2} in а['разделы']
    по_метке = {у['метка']: у for у in о['устройства']}
    assert по_метке[stats.метка_устройства(D)]['вход'] == 'ios'
    assert по_метке[stats.метка_устройства(C)]['вход'] in ('inapp', 'browser') and по_метке[stats.метка_устройства(C)]['сеансы'] == 2
    # 7 дней: A — 7 (сегодня и 6 до), D — 4 (2, 4, 6; 7 дней назад — вне окна) → 3
    о7 = к.get('/api/admin/devices?days=7').json()
    assert {у['метка']: у['дней'] for у in о7['устройства']}[stats.метка_устройства(D)] == 3
    assert к.get('/api/admin/devices?days=5').status_code == 400


def first_without_sid(о: dict) -> bool:
    """Ни sid, ни IP в ответе нет."""
    текст = json.dumps(о, ensure_ascii=False)
    return all(sid not in текст for sid in (A, B, C, D)) and 'ip' not in {к.lower() for у in о['устройства'] for к in у}


def test_много_пользуются(среда):
    войти, х = среда
    заполнить(х)
    н = войти(ВЛАДЕЛЕЦ).get('/api/admin/devices?days=30').json()['нагрузка']
    assert н['пороги'] == [1, 10, 30] and len(н['ряд']) == 30
    сегодня = н['сегодня']
    assert сегодня['день'] == СЕГОДНЯ.isoformat()
    assert (сегодня['люди'], сегодня['м0'], сегодня['м1'], сегодня['м10'], сегодня['м30']) == (2, 0, 1, 0, 1)  # C 4,5 мин; A 35
    assert сегодня['среднее'] == (35 * 60 + 270) // 2
    ряд = {р['день']: р for р in н['ряд']}
    вчера = ряд[(СЕГОДНЯ - timedelta(days=1)).isoformat()]
    assert (вчера['люди'], вчера['м10']) == (2, 2)                                   # A 20 и B 15
    # «Усердные» за 7 полных дней: A (7 дней по 20) и D (4 дня по 12); B — только 3 дня.
    assert н['усердные7'] == 2 and н['усердныйМинут'] == 10 and н['усердныйДней'] == 4
    # В среднем за 7 полных дней людей с 10+ мин: A×7 + B×3 + D×4 = 14 / 7 = 2.
    assert н['среднее7']['от10'] == 2.0 and н['среднее7']['от30'] == 0


def test_аккаунты(среда):
    войти, х = среда
    with х.соединение() as с:
        ид = с.execute("""INSERT INTO account_users (email, google_sub, age16, consent, created_at, last_at)
                          VALUES ('brat@example.org', 'g-1', TRUE, 'v1', %s, %s) RETURNING id""",
                       (datetime.fromtimestamp(СЕЙЧАС / 1000 - 3 * 86400, tz=stats.ПОЯС),) * 2).fetchone()[0]
        с.execute("""INSERT INTO account_users (email, age16, consent, created_at, last_at)
                     VALUES ('old@example.org', TRUE, 'v1', %s, %s)""",
                  (datetime.fromtimestamp(СЕЙЧАС / 1000 - 40 * 86400, tz=stats.ПОЯС),) * 2)
        прогресс = {'эпоха': 1, 'уроки': {'1': {'п': True, 'л': 1, 'р': 2, 'д': '2026-11-18'},
                                          '2': {'п': True, 'л': 0.9, 'р': 1, 'д': '2026-11-19'},
                                          '3': {'п': False, 'л': 0.4, 'р': 3, 'д': '2026-11-19'}},
                    'дни': ['2026-11-18', '2026-11-19', '2026-11-19', 'плохо'], 'флаги': {}}
        с.execute("""INSERT INTO account_docs (user_id, key, version, updated_at, data) VALUES (%s, 'progress', 1, now(), %s)""",
                  (ид, json.dumps(прогресс, ensure_ascii=False)))
        с.execute("INSERT INTO account_sessions (id, user_id, created_at, last_at, expires_at, device, method) "
                  "VALUES ('h1', %s, %s, %s, %s, 'Android · Chrome', 'google')",
                  (ид, *(datetime.fromtimestamp(СЕЙЧАС / 1000 - с_ * 86400, tz=stats.ПОЯС) for с_ in (2, 1, -170))))
        с.execute("INSERT INTO game_profiles (user_id, nick) VALUES (%s, 'Брат')", (ид,))

    assert войти(ПРОСМОТР).get('/api/admin/accounts').status_code == 403     # почты — только admin+
    к = войти(ВЛАДЕЛЕЦ)
    о = к.get('/api/admin/accounts').json()
    assert (о['всего'], о['новых7'], о['активных7'], о['google'], о['apple'], о['показано']) == (2, 1, 1, 1, 0, 2)
    п = о['аккаунты'][0]                                                         # недавний — первым
    assert п['email'] == 'brat@example.org' and п['способы'] == ['email', 'google'] and п['устройство'] == 'Android · Chrome'
    assert (п['уроков'], п['днейЗанятий'], п['последнийДень'], п['ник'], п['входов']) == (2, 2, '2026-11-19', 'Брат', 1)
    assert п['был'] == int((СЕЙЧАС / 1000 - 86400)) * 1000
    assert о['аккаунты'][1]['уроков'] == 0 and о['аккаунты'][1]['последнийДень'] is None
    журнал = к.get('/api/admin/audit').json()
    assert any(з['действие'] == 'просмотр аккаунтов' for з in журнал['записи'])
