"""Полная статистика и страна/город по IP (server/geo.py, server/stats.py, миграция 028) — владелец 30.11.2026:
«Мне нужна полная информация… сколько людей зашли, сколько скачали приложение с сайта, сколько пользуются, что смотрят…
из каких городов, стран люди заходят. GeoIP — поставить».

GeoIP — на маленькой тестовой mmdb (tests/mmdb_writer.py, выдуманные сети) и подменой скачивания; без сети.
Разбор и geo — без базы; приём, сводка, CSV и «IP не храним» — на своей временной базе mugalim_test_*.
"""
from __future__ import annotations

import gzip
import json
import os
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import admin
import geo
import stats
from conftest import СЕЙЧАС
from mmdb_writer import ТЕСТОВЫЕ_СЕТИ, место as запись_места, записать_mmdb

maxminddb = pytest.importorskip('maxminddb')

SID = 'A' * 22
SID2 = 'B' * 22
SID3 = 'C' * 22
ВЛАДЕЛЕЦ = 'owner@example.org'
СВОЙ = {'origin': 'https://aiustaz.pro', 'x-aiustaz-admin': '1'}
ДЕНЬ_МС = 86_400_000


def пакет(**над) -> dict:
    д = {'v': 1, 'sid': SID, 'sess': 'S' * 20, 'lang': 'kk', 'dev': 'phone', 'os': 'android', 'st': 1, 'src': 'pwa',
         'ref': '', 'ver': 'db95110', 'ev': [{'t': 'o'}, {'t': 'v', 's': 'quran/sura', 'n': 2}, {'t': 'b', 's': 'quran/sura', 'd': 30}]}
    д.update(над)
    return д


@pytest.fixture
def база_мест(tmp_path) -> Path:
    путь = tmp_path / 'geo' / geo.ИМЯ_БАЗЫ
    путь.parent.mkdir()
    записать_mmdb(путь, ТЕСТОВЫЕ_СЕТИ)
    return путь


# ───────────── geo без базы данных ─────────────
def test_место_из_записи():
    assert geo.место_из_записи(запись_места('KZ', 'Almaty', 'Алматы')) == geo.Место('KZ', 'Almaty', 'Алматы')
    assert geo.место_из_записи(запись_места('TR')) == geo.Место('TR', '', '')
    assert geo.место_из_записи(запись_места('DE', 'Berlin', 'Berlin')) == geo.Место('DE', 'Berlin', '')
    for плохая in (None, {}, 5, {'country': {'iso_code': 'kz'}}, {'country': {'iso_code': 'ZZ'}}, {'country': 'KZ'}):
        assert geo.место_из_записи(плохая) == geo.НЕТ_МЕСТА
    # Управляющие символы и разметка из базы не проходят, длина ≤ 80.
    м = geo.место_из_записи({'country': {'iso_code': 'KZ'}, 'city': {'names': {'en': 'Al<b>maty\n' + 'x' * 200}}})
    assert '<' not in м.город and '\n' not in м.город and len(м.город) == 80


def test_читатель(база_мест, tmp_path):
    ч = geo.ЧитательГео(база_мест, проверять_раз_в_с=0)
    assert ч.найти('2.132.10.20') == geo.Место('KZ', 'Almaty', 'Алматы')
    assert ч.найти('::ffff:95.56.1.1') == geo.Место('KZ', 'Astana', 'Астана')
    assert ч.найти('2a00:1450:4001::5').страна == 'DE'
    assert ч.найти('5.2.3.4') == geo.Место('TR', '', '')
    for нечего in ('1.1.1.1', '10.0.0.1', '127.0.0.1', '192.168.1.1', '::1', '', '-', 'мусор', '1.2.3.4, 5.6.7.8', None):
        assert ч.найти(нечего) == geo.НЕТ_МЕСТА
    assert ч.состояние() == {'есть': True, 'месяц': '2026-11', 'тип': 'DBIP-City-Lite'}
    # Файл заменили (jobs скачал новый месяц) — читатель берёт новый без перезапуска.
    новая = tmp_path / 'new.mmdb'
    записать_mmdb(новая, [('8.8.8.0/24', запись_места('US')), ('2.132.0.0/16', запись_места('KZ', 'Shymkent', 'Шымкент'))])
    os.replace(новая, база_мест)
    assert ч.найти('2.132.10.20').город == 'Shymkent'
    # Нет файла / битый файл — без места, без исключений.
    база_мест.unlink()
    assert ч.найти('2.132.10.20') == geo.НЕТ_МЕСТА and ч.состояние()['есть'] is False
    база_мест.write_bytes(b'not a database')
    assert ч.найти('2.132.10.20') == geo.НЕТ_МЕСТА
    # Без проверки чаще раза в 300 с файл не перечитывается.
    часы = [0.0]
    ч2 = geo.ЧитательГео(tmp_path / 'нет.mmdb', часы=lambda: часы[0])
    assert ч2.найти('2.132.1.1') == geo.НЕТ_МЕСТА
    записать_mmdb(tmp_path / 'нет.mmdb', ТЕСТОВЫЕ_СЕТИ)
    assert ч2.найти('2.132.1.1') == geo.НЕТ_МЕСТА
    часы[0] = 301.0
    assert ч2.найти('2.132.1.1').страна == 'KZ'


def _скачивание(tmp_path, ответы: dict[str, bytes | int]):
    """Подмена скачивания: адрес → байты gzip или код ошибки HTTP; журнал адресов."""
    журнал: list[str] = []

    def скачать(адрес: str, куда: Path) -> int:
        журнал.append(адрес)
        о = ответы.get(адрес, 404)
        if isinstance(о, int):
            raise geo.ОшибкаГео('нет' if о == 404 else 'http', str(о))
        куда.write_bytes(о)
        return len(о)

    return скачать, журнал


def _gz(tmp_path, сети=ТЕСТОВЫЕ_СЕТИ, **над) -> bytes:
    п = tmp_path / ('src-%d.mmdb' % len(list(tmp_path.iterdir())))
    записать_mmdb(п, сети, **над)
    return gzip.compress(п.read_bytes())


def test_обновление_базы(tmp_path):
    папка = tmp_path / 'geo'
    ноябрь, декабрь = geo.адрес_базы(2026, 11), geo.адрес_базы(2026, 12)
    assert ноябрь == 'https://download.db-ip.com/free/dbip-city-lite-2026-11.mmdb.gz'
    # 20.11.2026 — база этого месяца: скачать, проверить, положить атомарно; сведения — месяц и sha256.
    скачать, журнал = _скачивание(tmp_path, {ноябрь: _gz(tmp_path)})
    итог = geo.обновить_если_нужно(папка, СЕЙЧАС, скачать)
    assert итог['итог'] == 'обновлено' and итог['месяц'] == '2026-11' and журнал == [ноябрь]
    сведения = json.loads((папка / geo.ИМЯ_СВЕДЕНИЙ).read_text('utf-8'))
    assert сведения['месяц'] == '2026-11' and len(сведения['sha256']) == 64 and 'DB-IP' in сведения['лицензия']
    assert geo.ЧитательГео(папка / geo.ИМЯ_БАЗЫ).найти('2.132.0.9').город == 'Almaty'
    assert sorted(п.name for п in папка.iterdir() if п.name.startswith('.download')) == []
    # Повтор в том же месяце — ничего не качаем.
    assert geo.обновить_если_нужно(папка, СЕЙЧАС + ДЕНЬ_МС, скачать)['итог'] == 'есть' and len(журнал) == 1
    # 1 декабря базы декабря ещё нет (404) — остаётся ноябрьская; повтор — не раньше чем через 6 ч.
    первое = СЕЙЧАС + 11 * ДЕНЬ_МС + 2 * 3_600_000
    итог = geo.обновить_если_нужно(папка, первое, скачать)
    assert итог['итог'] == 'есть' and итог['месяц'] == '2026-11' and журнал[-1] == декабрь
    assert geo.обновить_если_нужно(папка, первое + 3_600_000, скачать)['итог'] == 'рано'
    # Вышла — но битая (не gzip; не та база; контроль 8.8.8.8 не США): прежняя база на месте и работает.
    for плохое in (b'not gzip', _gz(tmp_path, тип='GeoLite2-ASN'), _gz(tmp_path, [('8.8.8.0/24', запись_места('KZ'))]),
                   gzip.compress(b'\x00' * 2000)):
        скачать, журнал = _скачивание(tmp_path, {декабрь: плохое})
        итог = geo.обновить_если_нужно(папка, первое + 7 * 3_600_000, скачать, повтор_через_с=0)
        assert итог['итог'] == 'есть' and итог['месяц'] == '2026-11', итог
        assert geo.ЧитательГео(папка / geo.ИМЯ_БАЗЫ).найти('2.132.0.9').город == 'Almaty'
    # Слишком большая распакованная — отказ (защита диска).
    скачать, _ = _скачивание(tmp_path, {декабрь: _gz(tmp_path)})
    assert geo.обновить_если_нужно(папка, первое + 8 * 3_600_000, скачать, повтор_через_с=0, распаковать_макс=100)['итог'] == 'есть'
    # Нормальная декабрьская — заменяет.
    итог = geo.обновить_если_нужно(папка, первое + 9 * 3_600_000, скачать, повтор_через_с=0)
    assert итог['итог'] == 'обновлено' and итог['месяц'] == '2026-12'
    # Совсем без базы и без сети — «ошибка», ничего не падает.
    скачать, _ = _скачивание(tmp_path, {})
    итог = geo.обновить_если_нужно(tmp_path / 'пусто', СЕЙЧАС, скачать)
    assert итог['итог'] == 'ошибка' and len(итог['ошибки']) == 2


def test_один_скачивающий(tmp_path):
    import fcntl

    папка = tmp_path / 'geo'
    папка.mkdir()
    with open(папка / '.lock', 'a+') as замок:
        fcntl.flock(замок, fcntl.LOCK_EX)
        скачать, журнал = _скачивание(tmp_path, {})
        assert geo.обновить_если_нужно(папка, СЕЙЧАС, скачать)['итог'] == 'занято' and журнал == []


def test_разбор_новых_полей():
    п = stats.разобрать(пакет(lang='ar', src='twa', ev=[{'t': 'o'}, {'t': 'i'}, {'t': 'a', 's': 'check'}, {'t': 'a', 's': 'pages'}]))
    assert п.язык == 'ar' and п.источник == 'twa' and [с.вид for с in п.события] == ['o', 'i', 'a', 'a']
    assert [с.экран for с in п.события if с.вид == 'a'] == ['check', 'pages']
    for язык in ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur'):
        assert stats.разобрать(пакет(lang=язык)).язык == язык  # раньше ar/tr/id/ur терялись ('-')
    assert stats.разобрать(пакет(src='магазин')).источник == '' and stats.разобрать(пакет()).источник == 'pwa'
    без = пакет()
    del без['src']
    assert stats.разобрать(без).источник == ''  # старый клиент
    for плохой in (пакет(ev=[{'t': 'a', 's': 'buy'}]), пакет(ev=[{'t': 'a'}]), пакет(city='Almaty'), пакет(ip='1.2.3.4'),
                   пакет(country='KZ')):
        with pytest.raises(stats.ОшибкаСтатистики):
            stats.разобрать(плохой)


def test_ip_клиента():
    import app

    class З:
        def __init__(self, заголовки, хост='127.0.0.1'):
            self.headers = заголовки
            self.client = type('К', (), {'host': хост})()

    assert app.ip_клиента(З({'x-real-ip': '2.132.0.5'})) == '2.132.0.5'
    # X-Forwarded-For не читаем: его может прислать кто угодно (X-Real-IP перезаписывает свой nginx).
    assert app.ip_клиента(З({'x-forwarded-for': '2.132.0.5'})) == '127.0.0.1'
    assert app.хэш_ip(З({'x-real-ip': '2.132.0.5'})) != app.хэш_ip(З({'x-real-ip': '2.132.0.6'}))


# ───────────── на временной базе ─────────────
class Часы:
    def __init__(self, мс: int) -> None:
        self.мс = мс

    def __call__(self) -> float:
        return self.мс / 1000


@pytest.fixture
def среда(pg_адрес, база_мест):
    import app as модуль_app
    from db import Хранилище

    х = Хранилище(pg_адрес)
    х.применить_миграции()
    часы = Часы(СЕЙЧАС)
    письма: list[tuple[str, str]] = []
    приложение = FastAPI()
    ключ = lambda запрос: 'ip:тест'  # noqa: E731
    читатель = geo.ЧитательГео(база_мест)
    статистика = stats.ХранилищеСтатистики(х, гео=читатель)
    stats.register(приложение, статистика=статистика, хранилище=х, ключ_лимита=ключ, часы=часы,
                   место_запроса=lambda з: читатель.найти(модуль_app.ip_клиента(з)))
    админы = admin.ХранилищеАдминов(х)
    админы.обеспечить_владельцев([ВЛАДЕЛЕЦ])
    admin.register(приложение, админы=админы, хранилище=х, статистика=статистика,
                   отправить_код=lambda п, к: письма.append((п, к)) or True, секрет='с', ключ_лимита=ключ,
                   владельцы=frozenset({ВЛАДЕЛЕЦ}), часы=часы, безопасная_кука=False)
    клиент = TestClient(приложение, base_url='http://aiustaz.pro')
    assert клиент.post('/api/admin/login/code', json={'email': ВЛАДЕЛЕЦ}, headers=СВОЙ).status_code == 200
    assert клиент.post('/api/admin/login/verify', json={'email': ВЛАДЕЛЕЦ, 'code': письма[-1][1]}, headers=СВОЙ).status_code == 200
    return клиент, х, часы


def отправить(клиент, ip: str | None, **над):
    з = {'origin': 'https://aiustaz.pro'}
    if ip:
        з['x-real-ip'] = ip
    р = клиент.post('/api/stats/e', json=пакет(**над), headers=з)
    assert р.status_code == 204, р.text


def test_полная_статистика(среда):
    клиент, х, часы = среда
    # Вчера: устройство 1 открыло приложение с сайта (PWA) из Алматы.
    часы.мс = СЕЙЧАС - ДЕНЬ_МС
    отправить(клиент, '2.132.0.10', sess='Y' * 20)
    # Сегодня: устройство 1 вернулось (Wi-Fi → мобильная сеть, IP другой — место сеанса не меняется),
    # устройство 2 — Google Play из Ташкента на арабском, проверка голосом, «Страницами»;
    # устройство 3 — сайт в браузере, IP не определяется (частный); браузер сообщил «установлено».
    часы.мс = СЕЙЧАС
    отправить(клиент, '2.132.0.11', sess='T' * 20, lang='ru')
    отправить(клиент, '95.56.0.1', sess='T' * 20, lang='ru', ev=[{'t': 'v', 's': 'hadith/item', 'n': 1751}])
    отправить(клиент, '84.54.64.7', sid=SID2, sess='U' * 20, lang='ar', src='twa', st=1,
              ev=[{'t': 'o'}, {'t': 'v', 's': 'quran/sura', 'n': 36}, {'t': 'a', 's': 'check'}, {'t': 'a', 's': 'pages'},
                  {'t': 'a', 's': 'check'}, {'t': 'v', 's': 'ask'}, {'t': 'b', 's': 'ask', 'd': 40}])
    отправить(клиент, '10.1.2.3', sid=SID3, sess='W' * 20, lang='tr', src='web', st=0,
              ev=[{'t': 'o'}, {'t': 'v', 's': 'zakat'}, {'t': 'i'}])
    отправить(клиент, None, sid=SID3, sess='W' * 20, lang='tr', src='web', st=0, ev=[{'t': 'v', 's': 'qibla'}])
    # Чат: два вопроса (журнал ответов без текста вопроса — server/ask.py).
    х.ask_записать('ответ', 'поиск', None, 2)
    х.ask_записать('нет-в-базе', 'поиск', None, 0)

    with х.соединение() as с:
        сеансы = {р[0]: р[1:] for р in с.execute(
            'SELECT id, lang, lang_tag, source, country, city, city_ru FROM stats_sessions').fetchall()}
        assert сеансы['T' * 20] == ('ru', 'ru', 'pwa', 'KZ', 'Almaty', 'Алматы')
        assert сеансы['U' * 20] == ('-', 'ar', 'twa', 'UZ', 'Tashkent', 'Ташкент')
        assert сеансы['W' * 20] == ('-', 'tr', 'web', '', '', '')
        assert dict(с.execute('SELECT kind, count(*) FROM stats_installs GROUP BY 1').fetchall()) == {'pwa': 2, 'twa': 1}
        assert dict(с.execute('SELECT action, hits FROM stats_actions').fetchall()) == {'check': 2, 'pages': 1}
        # IP нигде не сохранён: ни столбцов, ни значений.
        for таблица in ('stats_sessions', 'stats_views', 'stats_devices', 'stats_active', 'stats_installs', 'stats_actions',
                        'stats_screen_time', 'stats_daily', 'push_limits'):
            текст = ' '.join(str(р) for р in с.execute(f'SELECT * FROM {таблица}').fetchall())
            for ip in ('2.132.0.10', '2.132.0.11', '95.56.0.1', '84.54.64.7', '10.1.2.3'):
                assert ip not in текст, (таблица, ip)

    с_ = клиент.get('/api/admin/stats?days=7').json()
    assert с_['онлайн'] == 3
    assert с_['карточки']['сегодня']['посетители'] == 3 and с_['карточки']['сегодня']['новые'] == 2
    assert с_['карточки']['сегодня']['вернувшиеся'] == 1
    assert с_['карточки']['вчера'] == {'посетители': 1, 'новые': 1, 'вернувшиеся': 0, 'сеансы': 1, 'среднее': 30, 'просмотры': 1}
    assert с_['установки'] == {'pwa': 2, 'twa': 1} and с_['установкиВсего'] == {'pwa': 2, 'twa': 1}
    assert {и['ключ']: и['сеансы'] for и in с_['источники']} == {'pwa': 2, 'twa': 1, 'web': 1}
    assert {з['ключ'] for з in с_['языки']} == {'kk', 'ru', 'ar', 'tr'}
    assert {з['код']: з['посетители'] for з in с_['страны']} == {'KZ': 1, 'UZ': 1, '': 1}
    assert {(г['страна'], г['город'], г['городRu']) for г in с_['города']} == {('KZ', 'Almaty', 'Алматы'), ('UZ', 'Tashkent', 'Ташкент')}
    assert с_['гео'] == {'есть': True, 'месяц': '2026-11', 'определено': 3, 'сеансов': 4}
    assert с_['действия'] == {'check': 2, 'pages': 1}
    assert с_['чат']['вопросов'] == 2 and с_['чат']['ответ'] == 1 and с_['чат']['нет-в-базе'] == 1
    разделы = {р['ключ']: р for р in с_['разделы']}
    assert разделы['quran']['просмотры'] == 3 and разделы['quran']['посетители'] == 2
    assert разделы['ask']['секунд'] == 40 and разделы['zakat']['посетители'] == 1 and 'qibla' in разделы
    assert {э['экран']: э['среднее'] for э in с_['экраны']}['ask'] == 40
    assert {з['ключ'] for з in с_['версии']} == {'db95110'}
    assert с_['удержание']['d1'] == {'когорта': 1, 'вернулись': 1} and с_['удержание']['d30'] == {'когорта': 0, 'вернулись': 0}
    сегодня = с_['ряд'][-1]
    assert (сегодня['pwa'], сегодня['twa'], сегодня['проверок'], сегодня['сСайта'], сегодня['play'], сегодня['сайт']) == (1, 1, 2, 1, 1, 1)
    assert с_['ряд'][-2]['pwa'] == 1 and с_['ряд'][-2]['посетители'] == 1

    # Суточные итоги: страны, города, источники, установки, действия, 8 языков.
    with х.соединение() as с:
        итоги = {(р[0], р[1]): р[2] for р in с.execute(
            'SELECT metric, key, value FROM stats_daily WHERE day = %s', (stats.день_алматы(СЕЙЧАС),)).fetchall()}
    assert итоги[('country', 'KZ')] == 1 and итоги[('country', 'UZ')] == 1 and итоги[('country', '')] == 1
    assert итоги[('city', 'UZ|Tashkent')] == 1 and итоги[('install', 'twa')] == 1 and итоги[('action', 'check')] == 2
    assert итоги[('lang', 'ar')] == 1 and итоги[('lang', 'tr')] == 1 and итоги[('returning', '')] == 1

    # CSV: по дням (BOM, «;», по-русски) и все разрезы; только для вошедших; формулы Excel не исполняются.
    р = клиент.get('/api/admin/stats.csv?days=7&what=days')
    assert р.status_code == 200 and р.headers['content-type'].startswith('text/csv')
    assert 'attachment' in р.headers['content-disposition'] and р.headers['cache-control'] == 'no-store'
    текст = р.content.decode('utf-8')
    assert текст.startswith('﻿День;Устройств;Новых;Вернувшихся') and текст.count('\r\n') == 8
    последняя = текст.strip().split('\r\n')[-1].split(';')
    assert последняя[0] == '2026-11-20' and последняя[1] == '3'
    полный = клиент.get('/api/admin/stats.csv?days=3650&what=full').content.decode('utf-8')
    assert '2026-11-20;city;KZ|Almaty;1' in полный and '2026-11-20;lang;ar;1' in полный
    assert клиент.get('/api/admin/stats.csv?days=0').status_code == 400
    assert клиент.get('/api/admin/stats.csv?what=x').status_code == 400
    assert TestClient(клиент.app, base_url='http://aiustaz.pro').get('/api/admin/stats.csv').status_code == 401


def test_csv_без_формул(среда):
    клиент, х, часы = среда
    with х.соединение() as с:
        с.execute("INSERT INTO stats_daily (day, metric, key, value) VALUES ('2026-11-10', 'ref', '=HYPERLINK(1)', 1)")
    текст = клиент.get('/api/admin/stats.csv?days=30&what=full').content.decode('utf-8')
    assert "'=HYPERLINK(1)" in текст and ';=HYPERLINK' not in текст


def test_без_базы_мест(pg_адрес, tmp_path):
    """Нет файла базы — статистика принимается, страна «не определена», админка говорит, что базы нет."""
    from db import Хранилище

    х = Хранилище(pg_адрес)
    х.применить_миграции()
    приложение = FastAPI()
    читатель = geo.ЧитательГео(tmp_path / 'нет.mmdb')
    статистика = stats.ХранилищеСтатистики(х, гео=читатель)
    stats.register(приложение, статистика=статистика, хранилище=х, ключ_лимита=lambda з: 'ip:т', часы=lambda: СЕЙЧАС / 1000,
                   место_запроса=lambda з: читатель.найти('2.132.0.1'))
    р = TestClient(приложение).post('/api/stats/e', json=пакет(), headers={'origin': 'https://aiustaz.pro', 'x-real-ip': '2.132.0.1'})
    assert р.status_code == 204
    с_ = статистика.сводка(1, СЕЙЧАС)
    assert с_['страны'] == [{'код': '', 'посетители': 1, 'сеансы': 1}] and с_['гео']['есть'] is False
    # Место упало с исключением — событие всё равно принято.
    приложение2 = FastAPI()
    stats.register(приложение2, статистика=статистика, хранилище=х, ключ_лимита=lambda з: 'ip:т2', часы=lambda: СЕЙЧАС / 1000,
                   место_запроса=lambda з: 1 / 0)
    assert TestClient(приложение2).post('/api/stats/e', json=пакет(sess='Z' * 20), headers={'origin': 'https://aiustaz.pro'}).status_code == 204
