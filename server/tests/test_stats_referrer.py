"""«Откуда пришли», кампании (UTM), iPhone в «как открыли», период «с … по …», «вернувшиеся» за период и раздел
«Интеграции» (коды подтверждения сайта) — server/stats.py, server/admin.py, server/site_verify.py, миграция 030.

Владелец 29.11.2026: Google Analytics / gtag не ставим; «Ок делай 3 пункта» — откуда пришли в нашей статистике, Search
Console через DNS (сам), раздел «Интеграции». Добавка: «нужно добавить вчера, этот месяц и выбор периода»; «вернувшихся»
за 7 и 30 дней было 0 — исправлено (устройства, открывавшие AI Ustaz в периоде не в свой первый день).
Чистые функции — без базы; приём, сводка и API — на своей временной базе mugalim_test_* (MUGALIM_TEST_PG).
"""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import admin
import site_verify
import stats
from conftest import СЕЙЧАС

SID, SID2, SID3, SID4 = 'A' * 22, 'B' * 22, 'C' * 22, 'D' * 22
ВЛАДЕЛЕЦ = 'owner@example.org'
СВОЙ = {'origin': 'https://aiustaz.pro', 'x-aiustaz-admin': '1'}
ДЕНЬ_МС = 86_400_000


def пакет(**над) -> dict:
    д = {'v': 1, 'sid': SID, 'sess': 'S' * 20, 'lang': 'ru', 'dev': 'phone', 'os': 'android', 'st': 0, 'src': 'web',
         'ref': '', 'ver': 'db95110', 'ev': [{'t': 'o'}, {'t': 'v', 's': ''}]}
    д.update(над)
    return д


# ───────────── без базы ─────────────
@pytest.mark.parametrize('вход, группа', [
    ('', 'direct'), ('direct', 'direct'), ('aiustaz.pro', 'direct'), ('www.aiustaz.pro', 'direct'),
    ('google.com', 'google'), ('www.google.kz', 'google'), ('news.google.co.uk', 'google'), ('google', 'google'),
    ('yandex.ru', 'yandex'), ('ya.ru', 'yandex'), ('yandex.com.tr', 'yandex'), ('bing.com', 'bing'), ('cn.bing.com', 'bing'),
    ('l.instagram.com', 'instagram'), ('instagram.com', 'instagram'), ('l.facebook.com', 'facebook'), ('m.facebook.com', 'facebook'),
    ('wa.me', 'whatsapp'), ('web.whatsapp.com', 'whatsapp'), ('t.me', 'telegram'), ('web.telegram.org', 'telegram'),
    ('vm.tiktok.com', 'tiktok'), ('youtu.be', 'youtube'), ('m.youtube.com', 'youtube'), ('vk.com', 'vk'), ('m.vk.com', 'vk'),
    ('batr.kz', 'batr.kz'), ('shop.batr.kz', 'batr.kz'), ('batr.kz', 'batr.kz'),
    ('news.example.com', 'example.com'), ('kaspi.com.kz', 'kaspi.com.kz'), ('www.bbc.co.uk', 'bbc.co.uk'),
    ('nur.kz', 'nur.kz'), ('192.168.0.1', 'other'), ('localhost', 'other'), ('app', 'app'), ('ЮНИКОД.рф', 'other'),
    ('notgoogle.com', 'notgoogle.com'), ('google.com.evil.io', 'evil.io'),
])
def test_группа_источника(вход, группа):
    assert stats.группа_источника(вход) == группа


def test_метка_utm():
    assert stats.метка_utm('Instagram') == 'instagram'
    assert stats.метка_utm('  Black Friday 2026! ') == 'black_friday_2026'
    assert stats.метка_utm('рамадан-2027') == '-2027'
    assert stats.метка_utm('a' * 100) == 'a' * 64
    assert stats.метка_utm(None) == '' and stats.метка_utm(5) == ''


def test_разбор_ref_utm_ios():
    п = stats.разобрать(пакет(ref='google', utm={'s': 'Instagram', 'm': 'social', 'c': 'test'}))
    assert п.группа == 'google' and п.utm == ('instagram', 'social', 'test') and п.откуда == 'google'
    # Старый клиент присылал домен — сервер сам сводит к группе.
    assert stats.разобрать(пакет(ref='l.instagram.com')).группа == 'instagram'
    assert stats.разобрать(пакет(ref='batr.kz')).откуда == 'batr.kz'
    assert stats.разобрать(пакет()).группа == 'direct' and stats.разобрать(пакет()).utm == ('', '', '')
    ios = stats.разобрать(пакет(src='ios'))
    assert ios.источник == 'web' and ios.оболочка == 'ios'
    for плохой in (пакет(utm='instagram'), пакет(utm={'s': 'x', 'term': 'y'}), пакет(utm={'s': 5}), пакет(utm={'s': 'x' * 201}),
                   пакет(url='https://www.google.com/search?q=1')):
        with pytest.raises(stats.ОшибкаСтатистики):
            stats.разобрать(плохой)


@pytest.mark.parametrize('система, вход, код', [
    ('google', 'google1a2b3c4d5e6f7a8b.html', '1a2b3c4d5e6f7a8b'),
    ('google', 'https://aiustaz.pro/google1A2B3C4D5E6F7A8B.html', '1a2b3c4d5e6f7a8b'),
    ('google', '1a2b3c4d5e6f7a8b', '1a2b3c4d5e6f7a8b'),
    ('google', '', ''), ('google', None, ''),
    ('yandex', 'yandex_0123456789abcdef.html', '0123456789abcdef'),
    ('yandex', '<meta name="yandex-verification" content="0123456789abcdef" />', '0123456789abcdef'),
    ('yandex', '<body>Verification: 0123456789abcdef</body>', '0123456789abcdef'),
    ('bing', '<?xml version="1.0"?><users><user>0123456789ABCDEF0123456789abcdef</user></users>', '0123456789ABCDEF0123456789ABCDEF'),
    ('bing', '<meta name="msvalidate.01" content="0123456789ABCDEF0123456789ABCDEF" />', '0123456789ABCDEF0123456789ABCDEF'),
])
def test_разобрать_код(система, вход, код):
    assert site_verify.разобрать_код(система, вход) == код


@pytest.mark.parametrize('система, вход', [
    ('google', '<meta name="google-site-verification" content="AbC-dEf_123456789012345678901234567890123" />'),
    ('google', 'google<script>.html'), ('yandex', 'abc'), ('bing', 'zzz'), ('google', 5), ('google', 'a' * 501),
])
def test_разобрать_код_плохой(система, вход):
    with pytest.raises(ValueError):
        site_verify.разобрать_код(система, вход)


# ───────────── на временной базе ─────────────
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
    приложение = FastAPI()
    ключ = lambda запрос: 'ip:тест'  # noqa: E731
    статистика = stats.ХранилищеСтатистики(х)
    stats.register(приложение, статистика=статистика, хранилище=х, ключ_лимита=ключ, часы=часы)
    админы = admin.ХранилищеАдминов(х)
    админы.обеспечить_владельцев([ВЛАДЕЛЕЦ])
    админы.добавить('viewer@example.org', 'viewer', 'Смотрит', 1)
    доступ = admin.register(приложение, админы=админы, хранилище=х, статистика=статистика,
                            отправить_код=lambda п, к: письма.append((п, к)) or True, секрет='с', ключ_лимита=ключ,
                            владельцы=frozenset({ВЛАДЕЛЕЦ}), часы=часы, безопасная_кука=False)
    site_verify.register(приложение, интеграции=site_verify.ХранилищеИнтеграций(х), доступ=доступ, админы=админы)

    def войти(почта: str) -> TestClient:
        к = TestClient(приложение, base_url='http://aiustaz.pro')
        assert к.post('/api/admin/login/code', json={'email': почта}, headers=СВОЙ).status_code == 200
        assert к.post('/api/admin/login/verify', json={'email': почта, 'code': письма[-1][1]}, headers=СВОЙ).status_code == 200
        return к

    return войти, х, часы, приложение


def отправить(клиент, **над):
    р = клиент.post('/api/stats/e', json=пакет(**над), headers={'origin': 'https://aiustaz.pro'})
    assert р.status_code == 204, р.text


def test_откуда_пришли_и_кампании(среда):
    войти, х, часы, приложение = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    # Позавчера: устройство 1 пришло из Instagram по ссылке кампании.
    часы.мс = СЕЙЧАС - 2 * ДЕНЬ_МС
    отправить(клиент, sess='P' * 20, ref='instagram', utm={'s': 'instagram', 'm': 'social', 'c': 'ramadan'})
    отправить(клиент, sess='P' * 20, ev=[{'t': 'v', 's': 'quran'}])   # следующий пакет — без ref и utm
    # Сегодня: устройство 1 вернулось напрямую; устройство 2 — из Google; устройство 3 — iPhone-приложение;
    # устройство 4 — старый клиент прислал домен.
    часы.мс = СЕЙЧАС
    отправить(клиент, sess='Q' * 20)
    отправить(клиент, sid=SID2, sess='R' * 20, ref='google', utm={'s': 'instagram', 'c': 'test'})
    отправить(клиент, sid=SID3, sess='T' * 20, src='ios', os='ios')
    отправить(клиент, sid=SID4, sess='U' * 20, ref='l.facebook.com')
    with х.соединение() as с:
        сеансы = {р[0]: р[1:] for р in с.execute(
            'SELECT id, ref_group, utm_source, utm_medium, utm_campaign, source, app_shell FROM stats_sessions').fetchall()}
    assert сеансы['P' * 20] == ('instagram', 'instagram', 'social', 'ramadan', 'web', '')
    assert сеансы['Q' * 20] == ('direct', '', '', '', 'web', '')
    assert сеансы['R' * 20] == ('google', 'instagram', '', 'test', 'web', '')
    assert сеансы['T' * 20] == ('direct', '', '', '', 'web', 'ios')
    assert сеансы['U' * 20][0] == 'facebook'

    с_ = клиент.get('/api/admin/stats?days=7').json()
    группы = {г['ключ']: г for г in с_['откудаГруппы']}
    assert группы['instagram'] == {'ключ': 'instagram', 'посетители': 1, 'новые': 1, 'вернулись': 0, 'сеансы': 1}
    assert группы['direct'] == {'ключ': 'direct', 'посетители': 2, 'новые': 1, 'вернулись': 1, 'сеансы': 2}
    assert группы['google']['новые'] == 1 and группы['facebook']['посетители'] == 1
    кампании = {(к['источник'], к['канал'], к['кампания']): к for к in с_['кампании']}
    assert set(кампании) == {('instagram', 'social', 'ramadan'), ('instagram', '', 'test')}
    assert кампании[('instagram', '', 'test')]['посетители'] == 1
    assert {и['ключ']: и['сеансы'] for и in с_['источники']} == {'web': 4, 'ios': 1}
    assert с_['ряд'][-1]['iphone'] == 1
    # Только сегодня — кампании ramadan нет.
    сегодня = клиент.get('/api/admin/stats?days=1').json()
    assert {к['кампания'] for к in сегодня['кампании']} == {'test'}
    # Суточные итоги: группы и кампании.
    with х.соединение() as с:
        итоги = {(р[0], р[1]): р[2] for р in с.execute(
            "SELECT metric, key, value FROM stats_daily WHERE day = %s AND metric IN ('ref_group', 'utm', 'source_sessions')",
            (stats.день_алматы(СЕЙЧАС),)).fetchall()}
    assert итоги[('ref_group', 'google')] == 1 and итоги[('utm', 'instagram||test')] == 1 and итоги[('source_sessions', 'ios')] == 1
    # Полный адрес реферера и параметры поиска нигде не хранятся.
    with х.соединение() as с:
        текст = ' '.join(str(р) for р in с.execute('SELECT * FROM stats_sessions').fetchall())
    assert 'search' not in текст and 'http' not in текст


def test_группы_старых_сеансов(среда):
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    отправить(клиент, ref='instagram.com')
    with х.соединение() as с:   # как до миграции 030: группы нет, только домен
        с.execute("UPDATE stats_sessions SET ref_group = NULL, ref = 'l.instagram.com'")
    с_ = клиент.get('/api/admin/stats?days=1').json()
    assert [г['ключ'] for г in с_['откудаГруппы']] == ['instagram']
    with х.соединение() as с:
        assert с.execute('SELECT ref_group FROM stats_sessions').fetchone()[0] == 'instagram'


def test_вернувшиеся_за_период(среда):
    """Ошибка со скриншота владельца: «Вернувшихся» сегодня 4, вчера 8, а за 7 и 30 дней — 0."""
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    # Устройство 1 — новое 5 дней назад, вернулось вчера и сегодня; устройство 2 — новое сегодня; устройство 3 — новое
    # 3 дня назад и больше не приходило; устройство 4 — пришло 40 дней назад, снова — 2 дня назад.
    for sid, дни in ((SID, (5, 1, 0)), (SID2, (0,)), (SID3, (3,)), (SID4, (40, 2))):
        for д in дни:
            часы.мс = СЕЙЧАС - д * ДЕНЬ_МС
            отправить(клиент, sid=sid, sess=(sid[0] + str(д)) * 10)
    часы.мс = СЕЙЧАС
    к = клиент.get('/api/admin/stats?days=7').json()['карточки']
    assert к['сегодня'] == {**к['сегодня'], 'посетители': 2, 'новые': 1, 'вернувшиеся': 1}
    assert к['вчера']['вернувшиеся'] == 1
    # 7 дней: активны 1, 2, 3, 4; новые 1, 2, 3; вернулись (был не первый день) — 1 и 4.
    assert (к['7']['посетители'], к['7']['новые'], к['7']['вернувшиеся']) == (4, 3, 2)
    assert (к['30']['посетители'], к['30']['новые'], к['30']['вернувшиеся']) == (4, 3, 2)
    # Период «с … по …»: только вчера и позавчера — устройство 1 (вчера) и 4 (позавчера), оба вернувшиеся.
    from datetime import timedelta
    сегодня = stats.день_алматы(СЕЙЧАС)
    п = клиент.get(f'/api/admin/stats?from={(сегодня - timedelta(days=2)).isoformat()}&to={(сегодня - timedelta(days=1)).isoformat()}').json()
    assert (п['с'], п['по'], п['дней']) == ((сегодня - timedelta(days=2)).isoformat(), (сегодня - timedelta(days=1)).isoformat(), 2)
    assert (п['карточки']['период']['посетители'], п['карточки']['период']['новые'], п['карточки']['период']['вернувшиеся']) == (2, 0, 2)
    assert len(п['ряд']) == 2 and п['началоСбора'] == (сегодня - timedelta(days=40)).isoformat()
    # Таблица по дням согласована с карточками одного дня.
    assert клиент.get('/api/admin/stats?days=7').json()['ряд'][-1]['вернувшиеся'] == 1


def test_период_проверка(среда):
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    from datetime import timedelta
    сегодня = stats.день_алматы(СЕЙЧАС)
    первое = сегодня.replace(day=1)
    р = клиент.get(f'/api/admin/stats?from={первое.isoformat()}&to={сегодня.isoformat()}')
    assert р.status_code == 200 and р.json()['дней'] == (сегодня - первое).days + 1
    assert клиент.get(f'/api/admin/stats?from={(сегодня - timedelta(days=365)).isoformat()}&to={сегодня.isoformat()}').status_code == 200
    for плохой in (f'from={(сегодня - timedelta(days=366)).isoformat()}&to={сегодня.isoformat()}',   # 367 дней
                   f'from={сегодня.isoformat()}&to={(сегодня + timedelta(days=1)).isoformat()}',     # завтра
                   f'from={сегодня.isoformat()}&to={(сегодня - timedelta(days=1)).isoformat()}',     # с > по
                   f'from={сегодня.isoformat()}', 'from=2026-13-01&to=2026-13-02', 'from=1.1.2026&to=2.1.2026',
                   "from=2026-11-01'&to=2026-11-02"):
        assert клиент.get('/api/admin/stats?' + плохой).status_code == 400, плохой
    assert клиент.get('/api/admin/stats?days=14').status_code == 400
    csv = клиент.get(f'/api/admin/stats.csv?what=days&from={(сегодня - timedelta(days=2)).isoformat()}&to={сегодня.isoformat()}')
    assert csv.status_code == 200 and csv.content.decode('utf-8').count('\r\n') == 4


def test_интеграции(среда):
    войти, х, часы, приложение = среда
    гость = TestClient(приложение, base_url='http://aiustaz.pro')
    # Пока кодов нет — все файлы 404.
    for путь in ('/google1a2b3c4d5e6f7a8b.html', '/yandex_0123456789abcdef.html', '/BingSiteAuth.xml'):
        assert гость.get(путь).status_code == 404
    assert гость.get('/api/admin/integrations').status_code == 401
    смотрит = войти('viewer@example.org')
    assert смотрит.get('/api/admin/integrations').json()['google'] == ''
    assert смотрит.post('/api/admin/integrations', json={'google': '1a2b3c4d5e6f7a8b'}, headers=СВОЙ).status_code == 403
    клиент = войти(ВЛАДЕЛЕЦ)
    assert клиент.post('/api/admin/integrations', json={'google': '1a2b3c4d5e6f7a8b'}).status_code == 403   # без заголовка
    assert клиент.post('/api/admin/integrations', json={'google': 'не код'}, headers=СВОЙ).json() == {'ошибка': 'google'}
    assert клиент.post('/api/admin/integrations', json={'facebook': 'x'}, headers=СВОЙ).status_code == 400
    р = клиент.post('/api/admin/integrations', headers=СВОЙ, json={
        'google': 'google1a2b3c4d5e6f7a8b.html', 'yandex': 'yandex_0123456789abcdef.html',
        'bing': '<users><user>0123456789ABCDEF0123456789ABCDEF</user></users>'})
    assert р.status_code == 200 and р.json()['google'] == '1a2b3c4d5e6f7a8b' and р.json()['изменено'] == ['bing', 'google', 'yandex']
    г = гость.get('/google1a2b3c4d5e6f7a8b.html')
    assert г.status_code == 200 and г.text == 'google-site-verification: google1a2b3c4d5e6f7a8b.html'
    assert г.headers['content-type'].startswith('text/html') and г.headers['cache-control'] == 'no-cache'
    assert гость.get('/google0000000000000000.html').status_code == 404          # чужой код
    я = гость.get('/yandex_0123456789abcdef.html')
    assert я.status_code == 200 and 'Verification: 0123456789abcdef' in я.text
    б = гость.get('/BingSiteAuth.xml')
    assert б.status_code == 200 and б.text.startswith('<?xml version="1.0"?>') and '<user>0123456789ABCDEF0123456789ABCDEF</user>' in б.text
    assert б.headers['content-type'].startswith('application/xml')
    сохр = клиент.get('/api/admin/integrations').json()
    assert сохр['кем'] == ВЛАДЕЛЕЦ and сохр['обновлено']
    # Журнал: было → стало; повтор без изменений не пишется.
    клиент.post('/api/admin/integrations', headers=СВОЙ, json={'google': '1a2b3c4d5e6f7a8b'})
    записи = [з for з in клиент.get('/api/admin/audit').json()['записи'] if з['действие'].startswith('интеграции')]
    assert len(записи) == 1 and записи[0]['подробно']['google'] == {'было': '', 'стало': '1a2b3c4d5e6f7a8b'}
    # Убрать код Google — файл снова 404, остальные на месте.
    assert клиент.post('/api/admin/integrations', headers=СВОЙ, json={'google': ''}).json()['google'] == ''
    assert гость.get('/google1a2b3c4d5e6f7a8b.html').status_code == 404 and гость.get('/BingSiteAuth.xml').status_code == 200


def test_пришли_и_остались(среда):
    """Владелец 29.11.2026: «Важно сколько зашло и сколько людей потом пользуются постоянно!» — D1 / D7 (дни 7–13) /
    D30 (дни 30–36) после первого дня; срок окна не прошёл — «ещё рано» (срокПрошёл = 0); постоянные — ≥ 4 дня из 30."""
    from datetime import timedelta
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    сегодня = stats.день_алматы(СЕЙЧАС)
    # (sid, дни назад, когда был активен). Первый день — самый ранний.
    устройства = {
        'E' * 22: (40, 39, 33, 2),        # D1 да; D7 (дни 7–13 → 33…27 назад): да (33 = день 7); D30 (дни 30–36 → 10…4): нет
        'F' * 22: (40, 26, 9),            # D1 нет; D7 нет (26 = день 14 — уже вне окна); D30: да (9 = день 31)
        'G' * 22: (14, 13, 1, 0),         # D1 да; D7 (дни 7–13 → 7…1 назад): да (день 13); D30 — ещё рано; 4 дня → постоянный
        'H' * 22: (1, 0),                 # D1 — ещё рано (окно — сегодня, день не закончился)
        'I' * 22: (8, 7),                 # D1 да; D7 (дни 7–13 → 1…−5) — ещё рано (окно не закончилось)
        'J' * 22: (25, 20, 15, 10, 5),    # D1 нет; D7 да (день 10); 5 дней из последних 30 → постоянный
        'K' * 22: (35, 29, 20, 10),       # 35 — вне 30 дней; в 30 днях — 3 дня (29, 20, 10) → не постоянный
    }
    for sid, дни in устройства.items():
        for д in дни:
            часы.мс = СЕЙЧАС - д * ДЕНЬ_МС
            отправить(клиент, sid=sid, sess=(sid[0] + str(д).zfill(2)) * 10)
    часы.мс = СЕЙЧАС
    с_ = клиент.get(f'/api/admin/stats?from={(сегодня - timedelta(days=89)).isoformat()}&to={сегодня.isoformat()}').json()
    п = с_['пришлиОстались']
    assert п['пришло'] == 7
    # D1: срок прошёл у всех, кроме H (первый день — вчера); вернулись E, G, I.
    assert п['d1'] == {'срокПрошёл': 6, 'вернулись': 3}
    # D7 (последний день окна — день 13 < сегодня): E, F, G (14 дней назад: день 13 = вчера), J, K; I и H — ещё рано.
    # Вернулись на второй неделе: E (день 7), G (день 13), J (дни 10 — 20 дней назад); F (день 14) и K (дни 6 и 15) — нет.
    assert п['d7'] == {'срокПрошёл': 5, 'вернулись': 3}
    # D30 (день 36 < сегодня): только E и F (40 дней назад).
    assert п['d30'] == {'срокПрошёл': 2, 'вернулись': 1}
    # За период «только вчера» пришло H: везде ещё рано.
    вчера = (сегодня - timedelta(days=1)).isoformat()
    п1 = клиент.get(f'/api/admin/stats?from={вчера}&to={вчера}').json()['пришлиОстались']
    assert п1['пришло'] == 1 and all(п1[к]['срокПрошёл'] == 0 for к in ('d1', 'd7', 'd30'))
    а = с_['активные']
    assert а['день'] == 2 and а['вчера'] == 2          # сегодня: G, H; вчера: G, H (H — первый день), I не был
    assert а['постоянные'] == 2 and а['постоянныйДней'] == 4   # G (4 дня) и J (5); K — 3 дня (35 назад — вне 30)
    assert а['месяц'] == 7 and а['неделя'] == 4    # неделя: E(2), G(1,0), H(1,0), J(5)
    assert 0 < а['регулярность'] <= 100
    # Когорты по неделям: 8 недель, последняя — текущая (пн по Алматы), сумма «пришло» — новые за эти недели.
    к = с_['когорты']
    assert len(к) == 8 and к[-1]['неделя'] == (сегодня - timedelta(days=сегодня.weekday())).isoformat()
    assert sum(н['пришло'] for н in к) == 7 and all(set(н) >= {'неделя', 'по', 'пришло', 'd1', 'd7', 'd30'} for н in к)
    assert с_['окнаВозврата'] == {'d1': [1, 1], 'd7': [7, 13], 'd30': [30, 36]}
