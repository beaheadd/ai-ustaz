"""Боты и наши автоматические проверки — не люди; «откуда открыли»; честный D1 по установленным — server/stats.py, миграция 035.

Владелец 02.12.2026 (по админке: «Активные сегодня 60, за месяц 489, каждый день 0, вернулись на 2-й день 0%»): «Реально
100 человек пользуются?» → «1) отсеять ботов и наши автоматические проверки; 2) показывать, откуда открыли — браузер,
встроенный браузер мессенджера, установленное приложение» — «Да».
Чистые функции — без базы; приём и сводка — на своей временной базе mugalim_test_* (MUGALIM_TEST_PG), синтетика.
"""
from __future__ import annotations

import pathlib
from datetime import timedelta

import pytest

import stats
from conftest import СЕЙЧАС
from test_stats_referrer import ВЛАДЕЛЕЦ, ДЕНЬ_МС, пакет, среда  # noqa: F401 — среда: фикстура

ХРОМ = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
САФАРИ = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 '
          'Mobile/15E148 Safari/604.1')
ИНСТАГРАМ = ('Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
             'Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36 Instagram 309.1.0.41.113 Android (33/13; 450dpi; '
             '1080x2177; samsung; SM-A536B; a53x; s5e8825; ru_RU; 541635890)')
ФЕЙСБУК = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 '
           '[FBAN/FBIOS;FBAV/441.0.0.37.110;FBBV/543521330;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.1;FBSS/3;FBCR/;FBID/phone;FBLC/ru_RU;FBOP/80]')
ТЕЛЕГРАМ = ('Mozilla/5.0 (Linux; Android 13; SM-A515F Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
            'Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 Telegram-Android/10.5.0 (Samsung SM-A515F; Android 13; SDK 33; AVERAGE)')
ВАТСАП_ВНУТРИ = ('Mozilla/5.0 (Linux; Android 12; RMX3363 Build/RKQ1.211119.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
                 'Version/4.0 Chrome/118.0.0.0 Mobile Safari/537.36 WhatsApp/2.23.25.83')
ТИКТОК = ('Mozilla/5.0 (Linux; Android 11; M2006C3MG; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/110.0.5481.153 '
          'Mobile Safari/537.36 trill_310404 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/31.4.4 '
          'ByteLocale/ru ByteFullLocale/ru Region/KZ BytedanceWebview/d8a21c6')
ЛАЙН = ('Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 '
        'Safari Line/13.16.0')
СНЭП = ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 '
        'Snapchat/12.58.0.37 (like Safari/8616.1.21.10.3, panda)')
ВЕБВЬЮ = ('Mozilla/5.0 (Linux; Android 12; 2201117TY Build/SKQ1.211006.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
          'Version/4.0 Chrome/119.0.6045.193 Mobile Safari/537.36')
КУБОТ = ('Mozilla/5.0 (Linux; Android 10; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.6045.163 '
         'Mobile Safari/537.36')
АЙФОН_ПРИЛОЖЕНИЕ = ('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
                    'Mobile/15E148 AIUstazIOS/1')
БЕЗГОЛОВЫЙ = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/130.0.6723.31 '
              'Safari/537.36')
ГУГЛБОТ = ('Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Chrome/130.0.6723.69 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')


# ───────────── без базы ─────────────
@pytest.mark.parametrize('ua, вид', [
    (ХРОМ, ''), (САФАРИ, ''), (ИНСТАГРАМ, ''), (ФЕЙСБУК, ''), (ТЕЛЕГРАМ, ''), (ВАТСАП_ВНУТРИ, ''), (ТИКТОК, ''),
    (ЛАЙН, ''), (СНЭП, ''), (ВЕБВЬЮ, ''), (КУБОТ, ''), (АЙФОН_ПРИЛОЖЕНИЕ, ''), ('testclient', ''),
    (None, 'empty'), ('', 'empty'), ('   ', 'empty'),
    ('WhatsApp/2.23.20.0 A', 'preview'), ('WhatsApp/2.2343.4 i', 'preview'), ('TelegramBot (like TwitterBot)', 'preview'),
    ('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'preview'), ('Twitterbot/1.0', 'preview'),
    ('Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'preview'),
    ('Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'preview'),
    ('LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)', 'preview'),
    ('Mozilla/5.0 (compatible; vkShare; +http://vk.com/dev/Share)', 'preview'),
    (БЕЗГОЛОВЫЙ, 'headless'), ('Mozilla/5.0 Playwright/1.48', 'headless'),
    ('Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 '
     'Mobile Safari/537.36 Chrome-Lighthouse', 'headless'),
    ('Mozilla/5.0 puppeteer', 'headless'),
    (ГУГЛБОТ, 'bot'), ('Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)', 'bot'),
    ('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)', 'bot'),
    ('Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)', 'bot'),
    ('Mozilla/5.0 (compatible; SemrushBot/7~bl)', 'bot'), ('Mozilla/5.0 (compatible; Baiduspider/2.0)', 'bot'),
    ('curl/8.5.0', 'bot'), ('python-requests/2.32.3', 'bot'), ('Go-http-client/2.0', 'bot'), ('Wget/1.21.4', 'bot'),
    ('UptimeRobot/2.0', 'bot'),
])
def test_вид_автомата(ua, вид):
    assert stats.вид_автомата(ua) == вид


@pytest.mark.parametrize('ua, приложение', [
    (ХРОМ, ''), (САФАРИ, ''), (КУБОТ, ''), (АЙФОН_ПРИЛОЖЕНИЕ, ''), (None, ''),
    (ИНСТАГРАМ, 'instagram'), (ФЕЙСБУК, 'facebook'), (ТЕЛЕГРАМ, 'telegram'), (ВАТСАП_ВНУТРИ, 'whatsapp'),
    (ТИКТОК, 'tiktok'), (ЛАЙН, 'line'), (СНЭП, 'snapchat'), (ВЕБВЬЮ, 'other'),
    ('Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 '
     '[FBAN/MessengerForiOS;FBAV/440.0.0.33.116]', 'facebook'),
    ('Mozilla/5.0 (Linux; Android 13; SM-S911B; wv) AppleWebKit/537.36 Chrome/119 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.31.105;]',
     'facebook'),
])
def test_приложение_ua(ua, приложение):
    assert stats.приложение_ua(ua) == приложение


def test_разбор_wd():
    assert stats.разобрать(пакет(wd=1)).webdriver is True
    assert stats.разобрать(пакет(wd=True)).webdriver is True
    assert stats.разобрать(пакет()).webdriver is False and stats.разобрать(пакет(wd=0)).webdriver is False
    # Флаг клиента без «плохой» строки браузера — тоже автомат; строка автомата важнее флага.
    assert stats.отметить_по_ua(stats.разобрать(пакет(wd=1)), ХРОМ).автомат == 'webdriver'
    assert stats.отметить_по_ua(stats.разобрать(пакет(wd=1)), БЕЗГОЛОВЫЙ).автомат == 'headless'
    п = stats.отметить_по_ua(stats.разобрать(пакет()), ИНСТАГРАМ)
    assert п.автомат == '' and п.приложение == 'instagram'
    # Автомату встроенный браузер не ставим.
    assert stats.отметить_по_ua(stats.разобрать(пакет(wd=1)), ИНСТАГРАМ).приложение == ''


# ───────────── с базой ─────────────
def послать(клиент, ua: str | None, **над) -> None:
    заголовки = {'origin': 'https://aiustaz.pro'}
    if ua is not None:
        заголовки['user-agent'] = ua
    р = клиент.post('/api/stats/e', json=пакет(**над), headers=заголовки)
    assert р.status_code == 204, р.text


def счёт(х, таблица: str) -> int:
    with х.соединение() as с:
        return int(с.execute(f'SELECT count(*) FROM {таблица}').fetchone()[0])


def test_бот_и_webdriver_не_в_людях(среда):
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    часы.мс = СЕЙЧАС
    послать(клиент, ХРОМ, sid='A' * 22, sess='a' * 20)                                   # человек
    послать(клиент, ГУГЛБОТ, sid='B' * 22, sess='b' * 20, src='twa', ev=[{'t': 'o'}, {'t': 'i'}, {'t': 'v', 's': 'quran'}])
    послать(клиент, 'WhatsApp/2.23.20.0 A', sid='C' * 22, sess='c' * 20)                 # предпросмотр ссылки
    послать(клиент, БЕЗГОЛОВЫЙ, sid='D' * 22, sess='d' * 20, src='pwa', st=1)            # наша проверка (Playwright)
    послать(клиент, ХРОМ, sid='E' * 22, sess='e' * 20, wd=1, src='ios')                  # navigator.webdriver
    послать(клиент, ХРОМ, sid='E' * 22, sess='e' * 20, wd=1, ev=[{'t': 'b', 's': '', 'd': 30}])   # тот же сеанс, пульс
    # Ни устройства, ни активного дня, ни сеанса, ни просмотров, ни установок — только человек A.
    assert счёт(х, 'stats_devices') == 1 and счёт(х, 'stats_active') == 1 and счёт(х, 'stats_sessions') == 1
    assert счёт(х, 'stats_views') == 1 and счёт(х, 'stats_installs') == 0 and счёт(х, 'stats_installs_ios') == 0
    with х.соединение() as с:
        assert с.execute('SELECT kind, hits FROM stats_auto ORDER BY sess').fetchall() == \
            [('bot', 1), ('preview', 1), ('headless', 1), ('webdriver', 2)]
    с_ = клиент.get('/api/admin/stats?days=1').json()
    assert с_['активные']['день'] == 1 and с_['активные']['неделя'] == 1 and с_['активные']['месяц'] == 1
    assert с_['карточки']['сегодня']['посетители'] == 1 and с_['карточки']['сегодня']['новые'] == 1
    assert с_['онлайн'] == 1 and с_['установкиВсего'] == {'pwa': 0, 'twa': 0, 'ios': 0}
    assert с_['ряд'][-1]['посетители'] == 1 and с_['активные']['поДням'][-1]['активные'] == 1
    assert с_['автоматы'] == {'с': '2026-12-02', 'заходов': 4, 'устройств': 4, 'сегодня': 4,
                              'поВидам': {'webdriver': 1, 'headless': 1, 'bot': 1, 'preview': 1, 'empty': 0}}
    with х.соединение() as с:
        авто = dict(с.execute("SELECT key, value FROM stats_daily WHERE metric = 'auto' AND day = %s",
                              (stats.день_алматы(СЕЙЧАС),)).fetchall())
    assert авто == {'bot': 1, 'preview': 1, 'headless': 1, 'webdriver': 1}
    # Вчерашний период — автоматов нет; через 91 день сырые отметки удаляются.
    вчера = (stats.день_алматы(СЕЙЧАС) - timedelta(days=1)).isoformat()
    assert клиент.get(f'/api/admin/stats?from={вчера}&to={вчера}').json()['автоматы']['заходов'] == 0
    assert stats.ХранилищеСтатистики(х).убрать_старое(СЕЙЧАС + 91 * ДЕНЬ_МС)['автоматы'] == 4


def test_откуда_открыли(среда):
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    # Вчера: K — браузер; L — Google Play. Сегодня: K вернулся (браузер), L — Google Play, три открытия ссылки из
    # Instagram и WhatsApp — каждое «новое устройство» (своё хранилище встроенного браузера), M — iPhone-приложение,
    # N — значок с сайта.
    часы.мс = СЕЙЧАС - ДЕНЬ_МС
    послать(клиент, ХРОМ, sid='K' * 22, sess='k' * 20)
    послать(клиент, ХРОМ, sid='L' * 22, sess='l' * 20, src='twa')
    часы.мс = СЕЙЧАС
    послать(клиент, ХРОМ, sid='K' * 22, sess='K' * 20)
    послать(клиент, ХРОМ, sid='L' * 22, sess='L' * 20, src='twa')
    послать(клиент, ИНСТАГРАМ, sid='P' * 22, sess='p' * 20)
    послать(клиент, ИНСТАГРАМ, sid='Q' * 22, sess='q' * 20)
    послать(клиент, ВАТСАП_ВНУТРИ, sid='R' * 22, sess='r' * 20)
    послать(клиент, АЙФОН_ПРИЛОЖЕНИЕ, sid='M' * 22, sess='m' * 20, src='ios', os='ios')
    послать(клиент, ХРОМ, sid='N' * 22, sess='n' * 20, src='pwa', st=1)
    with х.соединение() as с:
        assert dict(с.execute('SELECT id, inapp FROM stats_sessions').fetchall())['p' * 20] == 'instagram'
        assert с.execute("SELECT inapp FROM stats_sessions WHERE id = %s", ('r' * 20,)).fetchone()[0] == 'whatsapp'
    о = клиент.get('/api/admin/stats?days=7').json()['откудаОткрыли']
    assert о['с'] == '2026-12-02'
    сегодня = {р['ключ']: р for р in о['сегодня']}
    assert [р['ключ'] for р in о['сегодня']] == list(stats.ВХОДЫ)
    assert сегодня['browser'] == {'ключ': 'browser', 'люди': 1, 'новые': 0, 'вернулись': 1, 'сеансы': 1}
    assert сегодня['inapp'] == {'ключ': 'inapp', 'люди': 3, 'новые': 3, 'вернулись': 0, 'сеансы': 3}
    assert сегодня['twa']['люди'] == 1 and сегодня['twa']['вернулись'] == 1
    assert сегодня['ios']['люди'] == 1 and сегодня['pwa']['люди'] == 1 and сегодня['pwa']['новые'] == 1
    неделя = {р['ключ']: р for р in о['7']}
    assert неделя['browser']['сеансы'] == 2 and неделя['twa']['сеансы'] == 2
    assert {р['ключ']: р['люди'] for р in о['приложения7']} == {'instagram': 2, 'whatsapp': 1}
    with х.соединение() as с:
        вход = dict(с.execute("SELECT key, value FROM stats_daily WHERE metric = 'entry' AND day = %s",
                              (stats.день_алматы(СЕЙЧАС),)).fetchall())
    assert вход == {'browser': 1, 'inapp': 3, 'twa': 1, 'ios': 1, 'pwa': 1}


def test_d1_по_установленным(среда):
    """Поставили приложение (первое открытие pwa / twa / ios) в день X → открыли снова в день X+1."""
    войти, х, часы, _ = среда
    клиент = войти(ВЛАДЕЛЕЦ)
    сегодня = stats.день_алматы(СЕЙЧАС)
    # (sid, src, дни назад). S: сайт, потом Google Play позавчера, вернулся вчера — D1 да (позавчера → вчера).
    план = [('S' * 22, 'web', 5), ('S' * 22, 'twa', 2), ('S' * 22, 'twa', 1),
            ('T' * 22, 'pwa', 1), ('T' * 22, 'pwa', 0),          # поставил вчера → сегодня открыл
            ('U' * 22, 'ios', 1),                                # поставил вчера → сегодня не открывал
            ('V' * 22, 'twa', 4), ('V' * 22, 'twa', 2),          # поставил 4 дня назад, следующий день пропустил
            ('W' * 22, 'web', 1), ('W' * 22, 'web', 0)]          # сайт — в D1 установленных не входит
    for sid, src, д in план:
        часы.мс = СЕЙЧАС - д * ДЕНЬ_МС
        послать(клиент, ХРОМ, sid=sid, sess=(sid[0] + src[0] + str(д)) * 6 + 'zz', src=src)
    часы.мс = СЕЙЧАС
    # Бот, «поставивший» приложение, в установленных не считается.
    послать(клиент, БЕЗГОЛОВЫЙ, sid='Y' * 22, sess='y' * 20, src='twa')
    а = клиент.get('/api/admin/stats?days=7').json()['активные']
    д1 = а['d1Установленные']
    assert д1['сегодня'] == {'день': (сегодня - timedelta(days=1)).isoformat(), 'новых': 2, 'вернулись': 1}   # T да, U нет
    assert д1['вчера'] == {'день': (сегодня - timedelta(days=2)).isoformat(), 'новых': 1, 'вернулись': 1}     # S
    # 7 дней установки, у всех следующий день прошёл (8 … 2 дня назад): S (да) и V (нет).
    assert д1['за7'] == {'с': (сегодня - timedelta(days=8)).isoformat(), 'по': (сегодня - timedelta(days=2)).isoformat(),
                         'новых': 2, 'вернулись': 1}
    # Общий D1 (все новые вчера: T, U, W → сегодня T и W) — отдельно, как прежде.
    assert а['d1']['сегодня'] == {'день': (сегодня - timedelta(days=1)).isoformat(), 'новых': 3, 'вернулись': 2}


def test_миграция_035_повторно(среда):
    _, х, _, _ = среда
    sql = (pathlib.Path(stats.__file__).parent / 'migrations' / '035_stats_auto_inapp.sql').read_text(encoding='utf-8')
    with х.соединение() as с:
        с.execute(sql)
        with pytest.raises(Exception):
            с.execute("INSERT INTO stats_auto (day, sess, sid, kind) VALUES (now(), %s, %s, 'robot')", ('a' * 20, 'b' * 22))
