"""Тестовый сервер админки: настоящий API (server/app.py-модули) на ВРЕМЕННОЙ базе mugalim_test_* с выдуманными данными.

Для admin/e2e-admin.mjs (снимки и проверки страниц). Прод-данные не трогает (CLAUDE.md): база создаётся на сервере из
MUGALIM_TEST_PG и удаляется при выходе. Письма не отправляются: код входа отдаёт GET /__test/code (только здесь).
Отдаёт: /api/… (stats, admin, content_admin, feedback, quiz, referral — «Игры», site_verify — «Интеграции» и файлы
/google….html, /yandex_….html, /BingSiteAuth.xml), /admin/ (server/admin_static), / (app/dist — файлы Корана и хадисов, корень).
Запуск: MUGALIM_TEST_PG=postgresql://postgres@127.0.0.1:55432/postgres python3 admin/test_server.py <порт>
"""
from __future__ import annotations

import atexit
import os
import pathlib
import random
import secrets
import sys
import time

КОРЕНЬ = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(КОРЕНЬ / 'server'))

import psycopg  # noqa: E402
import uvicorn  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402
from psycopg.conninfo import conninfo_to_dict, make_conninfo  # noqa: E402

import account  # noqa: E402
import admin  # noqa: E402
import content_admin  # noqa: E402
import feedback  # noqa: E402
import geo  # noqa: E402
import quiz  # noqa: E402
import referral  # noqa: E402
import site_verify  # noqa: E402
import stats  # noqa: E402
from db import Хранилище  # noqa: E402

ВЛАДЕЛЕЦ = 'owner@example.org'
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; "
       "media-src 'self' https://cdn.islamic.network; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'")


def временная_база() -> str:
    сервер = os.environ.get('MUGALIM_TEST_PG', '').strip()
    if not сервер:
        sys.exit('нужен MUGALIM_TEST_PG (временный PostgreSQL), прод-базу не трогаем')
    имя = 'mugalim_test_' + secrets.token_hex(4)
    with psycopg.connect(сервер, autocommit=True) as с:
        с.execute(f'CREATE DATABASE {имя}')

    def убрать() -> None:
        with psycopg.connect(сервер, autocommit=True) as с:
            с.execute(f'DROP DATABASE IF EXISTS {имя} WITH (FORCE)')

    atexit.register(убрать)
    ч = conninfo_to_dict(сервер)
    ч['dbname'] = имя
    return make_conninfo(**ч)


# Выдуманные места (как из базы DB-IP; владелец 30.11.2026: «из каких городов, стран люди заходят»): вес — доля устройств.
МЕСТА = [(geo.Место('KZ', 'Almaty', 'Алматы'), 30), (geo.Место('KZ', 'Astana', 'Астана'), 18), (geo.Место('KZ', 'Shymkent', 'Шымкент'), 10),
         (geo.Место('KZ', 'Karaganda', 'Караганда'), 4), (geo.Место('KZ', 'Aktobe', 'Актобе'), 3), (geo.Место('UZ', 'Tashkent', 'Ташкент'), 8),
         (geo.Место('UZ', 'Samarkand', 'Самарканд'), 3), (geo.Место('RU', 'Moscow', 'Москва'), 5), (geo.Место('KG', 'Bishkek', 'Бишкек'), 3),
         (geo.Место('TR', 'Istanbul', 'Стамбул'), 3), (geo.Место('AE', 'Dubai', 'Дубай'), 2), (geo.Место('DE', 'Berlin', 'Берлин'), 1),
         (geo.Место('ID', 'Jakarta', 'Джакарта'), 1), (geo.НЕТ_МЕСТА, 4)]


class ТестовоеГео:
    def состояние(self) -> dict:
        return {'есть': True, 'месяц': '2026-11', 'тип': 'DBIP-City-Lite'}


def заполнить(х: Хранилище, статистика: stats.ХранилищеСтатистики, сейчас: int) -> None:
    """30 дней выдуманных посещений: рост, вечерние часы, разные экраны, языки, источники, места и установки."""
    с = random.Random(7)
    экраны = [('', None), ('quran', None), ('quran/sura', 1), ('quran/sura', 36), ('quran/sura', 67), ('quran/sura', 2),
              ('dhikr', None), ('dhikr/item', 3), ('prayer', None), ('hadith', None), ('hadith/item', 1751), ('qibla', None),
              ('namaz', None), ('namaz/section', 2), ('dua', None), ('more', None), ('lesson', 1), ('makharij', None),
              ('zakat', None), ('ask', None), ('course', None)]
    устройства = [secrets.token_urlsafe(15) for _ in range(140)]
    место_устройства = {sid: с.choices([м for м, _ in МЕСТА], [в for _, в in МЕСТА])[0] for sid in устройства}
    источник_устройства = {sid: с.choice(['web'] * 6 + ['pwa'] * 2 + ['twa'] * 2) for sid in устройства}
    полночь = сейчас - (сейчас + 5 * 3_600_000) % 86_400_000  # начало сегодняшнего дня по Алматы
    for день in range(29, -1, -1):
        активных = int(6 + (29 - день) * 1.6 + с.randint(0, 6))
        for sid in с.sample(устройства[: min(len(устройства), 20 + (29 - день) * 4)], k=min(активных, 20 + (29 - день) * 4)):
            for _ in range(с.choice([1, 1, 1, 2])):
                час = с.choice([5, 6, 7, 12, 13, 17, 18, 19, 20, 21, 21, 22, 23])
                момент = полночь - день * 86_400_000 + час * 3_600_000 + с.randint(0, 3_000_000)
                if момент > сейчас:
                    continue
                src = источник_устройства[sid] if день < 12 else 'web'   # Google Play и PWA — последние дни
                действия = [stats.Событие('a', 'check')] * с.choice([0, 0, 0, 1, 2]) + [stats.Событие('a', 'pages')] * с.choice([0, 0, 1])
                ref = с.choice(['', '', '', 'instagram', 'whatsapp', 'facebook', 'google', 'telegram', 'yandex', 'batr.kz', 'nur.kz'])
                # Кампании (UTM) — часть переходов из Instagram и Telegram (владелец 29.11.2026: «Откуда пришли»).
                utm = (('instagram', 'social', 'ramadan') if ref == 'instagram' and с.random() < 0.6 else
                       ('telegram', 'channel', 'quiz') if ref == 'telegram' and с.random() < 0.5 else ('', '', ''))
                пакет = stats.Пакет(sid, secrets.token_urlsafe(15), с.choice(['kk', 'kk', 'ru', 'ru', 'ru', 'uz', 'en', 'ar', 'tr', 'id', 'ur']),
                                    с.choice(['phone'] * 8 + ['desktop', 'tablet']), с.choice(['android'] * 6 + ['ios'] * 3 + ['windows']),
                                    src != 'web', ref,
                                    с.choice(['db95110', 'e3d79e2', 'fb8cceb']) if день < 10 else 'db95110',
                                    [stats.Событие('o')] + [stats.Событие('v', *с.choice(экраны)) for _ in range(с.randint(1, 5))]
                                    + [stats.Событие('b', с.choice(экраны)[0], секунд=30)] + действия, src,
                                    stats.группа_источника(ref), utm, 'ios' if src == 'web' and с.random() < 0.08 else '')
                статистика.принять(пакет, момент, место_устройства[sid])
                for _ in range(с.randint(0, 8)):
                    момент += 30_000
                    if момент > сейчас:
                        break
                    статистика.принять(stats.Пакет(sid, пакет.сеанс, пакет.язык, пакет.устройство, пакет.система, пакет.установлено, '',
                                                   пакет.версия, [stats.Событие('b', с.choice(экраны)[0], секунд=30)], src), момент,
                                       место_устройства[sid])
    # «Каждый день» (владелец 02.12.2026: «Сколько активных людей, то есть каждый день пользуется?»): несколько устройств
    # открывают AI Ustaz каждый день последних 8 дней, одно из них — iPhone-приложение (установка из App Store).
    for н, sid in enumerate(устройства[4:9]):
        for день in range(8, -1, -1):
            момент = min(полночь - день * 86_400_000 + 9 * 3_600_000 + н * 60_000, сейчас - 60_000)
            статистика.принять(stats.Пакет(sid, secrets.token_urlsafe(15), 'ru', 'phone', 'ios' if н == 0 else 'android', н == 0, '',
                                           'fb8cceb', [stats.Событие('o'), stats.Событие('v', '', None)], 'web', 'direct',
                                           ('', '', ''), 'ios' if н == 0 else ''), момент, место_устройства[sid])
    # Владелец 02.12.2026 («Реально 100 человек пользуются?» → «Да»): открытия ссылки во встроенных браузерах мессенджеров
    # (каждое — «новое устройство») и автоматы (боты, предпросмотры ссылок, наши проверки) — в людей не попадают.
    for день in range(6, -1, -1):
        for н, приложение in enumerate(['whatsapp', 'whatsapp', 'instagram', 'instagram', 'instagram', 'telegram', 'facebook', 'tiktok']
                                       [: 4 + с.randint(0, 4)]):
            момент = min(полночь - день * 86_400_000 + (13 + н) * 3_600_000, сейчас - 90_000)
            статистика.принять(stats.Пакет(secrets.token_urlsafe(15), secrets.token_urlsafe(15), 'kk', 'phone', 'android', False, приложение,
                                           'fb8cceb', [stats.Событие('o'), stats.Событие('v', 'quran/sura', 36)], 'web', приложение,
                                           приложение=приложение), момент, место_устройства[устройства[н]])
        for вид in ['bot'] * с.randint(3, 9) + ['preview'] * с.randint(1, 4) + ['headless'] * 2 + ['webdriver']:
            момент = min(полночь - день * 86_400_000 + с.randint(0, 23) * 3_600_000, сейчас - 60_000)
            статистика.принять(stats.Пакет(secrets.token_urlsafe(15), secrets.token_urlsafe(15), 'ru', 'desktop', 'linux', False, '',
                                           'fb8cceb', [stats.Событие('o'), stats.Событие('v', '', None)], 'web', автомат=вид), момент)
    # Сейчас онлайн: несколько устройств за последние минуты.
    for sid in устройства[:4]:
        статистика.принять(stats.Пакет(sid, secrets.token_urlsafe(15), 'kk', 'phone', 'android', True, '', 'fb8cceb',
                                       [stats.Событие('o'), stats.Событие('v', 'quran/sura', 18)], 'twa'),
                           сейчас - с.randint(10_000, 200_000), место_устройства[sid])
    # Чат AI Ustaz: журнал ответов без текста вопроса (server/ask.py).
    for вид in ['ответ'] * 23 + ['нет-в-базе'] * 6 + ['к-имаму'] * 3 + ['вне-темы'] * 2:
        х.ask_записать(вид, 'поиск', None, 2 if вид == 'ответ' else 0)
    админы = admin.ХранилищеАдминов(х)
    админы.обеспечить_владельцев([ВЛАДЕЛЕЦ])
    админы.добавить('brat@example.org', 'admin', 'Брат Ахмад', 1)
    админы.добавить('ustaz@example.org', 'viewer', 'Устаз Мурат', 1)
    с_ = content_admin.ХранилищеСодержимого(х)
    с_.задать_чтецов(['husary', 'husary-mujawwad', 'abdulbasit', 'ayyub', 'suwayd'], 'husary', ВЛАДЕЛЕЦ)
    с_.отметить_хадис(1751, None, 'Устаз Мурат', '2026-11-27', ВЛАДЕЛЕЦ)
    с_.отметить_хадис(2750, True, None, '2026-11-27', ВЛАДЕЛЕЦ)
    админы.записать({'id': 1, 'email': ВЛАДЕЛЕЦ}, 'чтецы изменены', '', {'версия': 1})
    админы.записать({'id': 1, 'email': ВЛАДЕЛЕЦ}, 'хадис: проверено устазом: Устаз Мурат', '1751')
    # «Сообщить об ошибке» (владелец 28.11.2026): выдуманные сообщения из приложения.
    сообщения = feedback.ХранилищеСообщений(х)
    for минут, д in ((300, {'cat': 'quran', 'quote': 'Мадд таби‘и — 2 счёта', 'route': '#/quran/sura?n=2&a=255', 'ref': '2:255',
                            'text': 'Здесь мадд муттасыль, должно быть 4 счёта, а написано 2 счёта.', 'contact': '@kari_test'}),
                     (120, {'cat': 'translation', 'quote': 'Деяния оцениваются по намерениям', 'route': '#/hadith/item?n=1751',
                            'ref': 'hadith:1751', 'text': 'В казахском переводе пропущено слово «тек».'}),
                     (45, {'cat': 'prayer', 'route': '#/prayer', 'text': 'Аср в Шымкенте на 2 минуты раньше, чем у ДУМК.'}),
                     (5, {'cat': 'ui', 'route': '#/more', 'text': 'Кнопка «Обновить» перекрывает заголовок на iPhone SE.'})):
        з = feedback.разобрать({'ver': 'e3d79e2', 'lang': 'ru', 'theme': 'light', 'dev': 'phone', **д})
        сообщения.добавить(з, сейчас - минут * 60_000)
    # Викторина и конкурс приглашений (владелец 29.11.2026): три выдуманных аккаунта, ники, раунды недели, приглашения.
    день = quiz.день_алматы(сейчас)
    with х.соединение() as с:
        for ид, почта, ник, очки, приглашено in ((1, 'brat1@example.org', 'Абдулла', 1840, 4), (2, 'brat2@example.org', 'Brat_95', 1510, 2),
                                                 (3, 'brat3@example.org', None, 900, 1)):
            с.execute("INSERT INTO account_users (id, email, age16, consent) VALUES (%s, %s, TRUE, 'account-1')", (ид, почта))
            с.execute('INSERT INTO game_profiles (user_id, nick, nick_key, ref_code) VALUES (%s, %s, %s, %s)',
                      (ид, ник, ник.lower() if ник else None, f'code{ид + 1}ab'))
            с.execute("""INSERT INTO quiz_rounds (id, user_id, lang, day, week, started_at, questions, answers, current, asked_at, score,
                         correct, status, finished_at) VALUES (%s, %s, 'ru', %s, %s, now(), '[]', %s::jsonb, 10, now(), %s, %s, 'done', now())""",
                      (f'{ид:064x}', ид, день, quiz.неделя(день), '[' + ','.join('{"c":0,"ms":2100,"pts":150}' for _ in range(10)) + ']', очки, 9))
            for н in range(приглашено):
                с.execute("""INSERT INTO ref_visits (device, inviter, token_hash, first_day, visited_at, counted_day, counted_at)
                             VALUES (%s, %s, %s, %s, now(), %s, now())""", (f'{ид:02d}{н:030x}', ид, 'f' * 64, день, день))
        # «Аккаунты» (владелец 03.12.2026): Google-вход, прогресс (уроки, дни занятий), сеанс с классом устройства.
        с.execute("UPDATE account_users SET google_sub = 'g-1' WHERE id = 1")
        с.execute("UPDATE account_users SET last_at = now() - make_interval(days => id::int), created_at = now() - make_interval(days => 3 + id::int) WHERE id IN (2, 3)")
        с.execute("""INSERT INTO account_docs (user_id, key, version, updated_at, data) VALUES (1, 'progress', 3, now(), %s::jsonb)""",
                  ('{"эпоха":1,"уроки":{"1":{"п":true,"л":1,"р":2,"д":"2026-11-28"},"2":{"п":true,"л":0.9,"р":1,"д":"2026-11-30"}},'
                   '"дни":["2026-11-28","2026-11-29","2026-11-30"],"флаги":{}}',))
        с.execute("""INSERT INTO account_sessions (id, user_id, created_at, last_at, expires_at, device, method)
                     VALUES ('s1', 1, now() - interval '3 days', now() - interval '2 hours', now() + interval '170 days', 'Android · Chrome', 'google')""")
        с.execute("SELECT setval('account_users_id_seq', 10)")


def main() -> None:
    порт = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
    х = Хранилище(временная_база())
    х.применить_миграции()
    сейчас = int(time.time() * 1000)
    статистика = stats.ХранилищеСтатистики(х, гео=ТестовоеГео())
    заполнить(х, статистика, сейчас)
    коды: list[str] = []
    app = FastAPI()

    @app.middleware('http')
    async def заголовки(запрос, далее):
        ответ = await далее(запрос)
        if запрос.url.path.startswith('/admin'):
            ответ.headers['Content-Security-Policy'] = CSP
            ответ.headers['Cache-Control'] = 'no-cache'
        return ответ

    ключ = lambda запрос: 'ip:тест'  # noqa: E731
    stats.register(app, статистика=статистика, хранилище=х, ключ_лимита=ключ, источники=f'http://127.0.0.1:{порт}')
    админы = admin.ХранилищеАдминов(х)
    доступ = admin.register(app, админы=админы, хранилище=х, статистика=статистика,
                            отправить_код=lambda почта, код: коды.append(код) or True, секрет='тест', ключ_лимита=ключ,
                            владельцы=frozenset({ВЛАДЕЛЕЦ}), источники=f'http://127.0.0.1:{порт}', безопасная_кука=False)
    content_admin.register(app, содержимое=content_admin.ХранилищеСодержимого(х), доступ=доступ, админы=админы)
    feedback.register(app, сообщения=feedback.ХранилищеСообщений(х), хранилище=х, доступ=доступ, админы=админы,
                      ключ_лимита=ключ, источники=f'http://127.0.0.1:{порт}')
    кто = account.определитель_аккаунта(account.ХранилищеАккаунтов(х))
    account.register_admin(app, аккаунты=account.ХранилищеАккаунтов(х), доступ=доступ, админы=админы)
    quiz.register(app, игра=quiz.ХранилищеИгры(х), банк=quiz.загрузить_банк(), хранилище=х, аккаунт_запроса=кто, доступ=доступ,
                  админы=админы, ключ_лимита=ключ, источники=f'http://127.0.0.1:{порт}')
    referral.register(app, приглашения=referral.ХранилищеПриглашений(х), хранилище=х, аккаунт_запроса=кто, доступ=доступ,
                      админы=админы, ключ_лимита=ключ, источники=f'http://127.0.0.1:{порт}')

    site_verify.register(app, интеграции=site_verify.ХранилищеИнтеграций(х), доступ=доступ, админы=админы,
                         источники=f'http://127.0.0.1:{порт}')

    @app.get('/__test/code')
    async def код():
        return JSONResponse({'code': коды[-1] if коды else None})

    app.mount('/admin', StaticFiles(directory=КОРЕНЬ / 'server' / 'admin_static', html=True), name='admin')
    # Сборка приложения — от корня (aiustaz.pro, 29.11.2026); монтируется последней, после /api/ и /admin.
    app.mount('/', StaticFiles(directory=os.environ.get('DIST', КОРЕНЬ / 'app' / 'dist')), name='aiustaz')
    uvicorn.run(app, host='127.0.0.1', port=порт, log_level='warning')


if __name__ == '__main__':
    main()
