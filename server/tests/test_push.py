"""Логика уведомлений без сети и БД: проверка запроса, тексты, когда отправлять (server/push.py)."""
from __future__ import annotations

import re

import pytest

import push
from conftest import АДРЕС_FCM, AUTH, P256DH, СЕЙЧАС, момент, пункт, тело


def ошибка(данные, код):
    with pytest.raises(push.ОшибкаЗапроса) as е:
        push.разобрать_подписку(данные, СЕЙЧАС)
    assert е.value.код == код, е.value.код


# ───────────── запрос ─────────────

def test_хороший_запрос():
    з = push.разобрать_подписку(тело(), СЕЙЧАС)
    assert з.адрес == АДРЕС_FCM and з.p256dh == P256DH and з.auth == AUTH
    assert з.язык == 'ru' and з.город == 'Алматы'
    assert з.пункты == (push.Пункт(момент('2026-11-20', '14:39'), 'asr', '14:39', 0, 'maghrib', '16:28'),)
    assert з.конец == момент('2026-11-20', '14:39')
    assert len(з.хэш) == 32 and з.хэш == push.хэш_адреса(АДРЕС_FCM)


@pytest.mark.parametrize('адрес', [
    'https://fcm.googleapis.com/fcm/send/x',
    'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
    'https://web.push.apple.com/QGuQ',
    'https://wns2-par02p.notify.windows.com/w/?token=AwYAAAB',
    'https://db5p.notify.windows.com/w/?token=1',
])
def test_известные_сервисы(адрес):
    assert push.разобрать_подписку(тело(адрес=адрес), СЕЙЧАС).адрес == адрес


@pytest.mark.parametrize('адрес', [
    'http://fcm.googleapis.com/fcm/send/x',  # не https
    'https://fcm.googleapis.com.evil.kz/fcm/send/x',
    'https://evil.kz/fcm.googleapis.com/x',
    'https://user:pw@fcm.googleapis.com/fcm/send/x',
    'https://fcm.googleapis.com:8443/fcm/send/x',
    'https://127.0.0.1/x',
    'https://localhost/x',
    'https://notify.windows.com.evil.kz/x',
    'https://a.b.notify.windows.com/x',
    'https://fcm.googleapis.com/x y',
    'https://fcm.googleapis.com/fcm/send/x#frag',
    'https://fcm.googleapis.com/' + 'x' * 1100,
    'javascript:alert(1)',
    42,
    None,
])
def test_чужие_адреса(адрес):
    ошибка(тело(адрес=адрес), 'endpoint')


def test_ключи():
    д = тело()
    д['subscription']['keys']['p256dh'] = P256DH[:-4]
    ошибка(д, 'p256dh')
    д = тело()
    д['subscription']['keys']['p256dh'] = 'A' + P256DH[1:]  # не несжатая точка (первый байт не 0x04)
    ошибка(д, 'p256dh')
    д = тело()
    д['subscription']['keys']['auth'] = AUTH + 'AAAA'
    ошибка(д, 'auth')
    д = тело()
    д['subscription']['keys']['auth'] = 'не base64!'
    ошибка(д, 'auth')


def test_лишние_поля_не_принимаем():
    д = тело()
    д['lat'] = 43.25
    ошибка(д, 'fields')
    д = тело()
    д['subscription']['coords'] = [43.2, 76.9]
    ошибка(д, 'subscription')
    д = тело()
    д['items'][0]['lat'] = 43.25
    ошибка(д, 'item')


def test_язык_и_город():
    ошибка(тело(язык='de'), 'lang')
    ошибка(тело(город=''), 'city')
    ошибка(тело(город='Г' * 61), 'city')
    ошибка(тело(город='<script>'), 'city')
    assert push.разобрать_подписку(тело(город='Алматы‮\n'), СЕЙЧАС).город == 'Алматы'
    assert push.разобрать_подписку(тело(город='Усть-Каменогорск', язык='kk'), СЕЙЧАС).язык == 'kk'
    assert push.разобрать_подписку(тело(город='Samarqand', язык='uz'), СЕЙЧАС).язык == 'uz'


def test_пункты_проверка():
    ошибка(тело([dict(пункт('2026-11-20', '14:39'), at=момент('2026-11-20', '14:39') + 1)]), 'item.at')
    ошибка(тело([dict(пункт('2026-11-20', '14:39'), key='jumua')]), 'item.key')
    ошибка(тело([dict(пункт('2026-11-20', '14:39'), before=7)]), 'item.before')
    ошибка(тело([dict(пункт('2026-11-20', '14:39'), time='14:40')]), 'item.time')  # время не совпало с моментом
    ошибка(тело([dict(пункт('2026-11-20', '14:39'), next={'key': 'sunrise', 'time': '07:00'})]), 'item.next')
    ошибка(тело([пункт('2026-12-22', '14:39')]), 'items.range')  # дальше 31 дня
    ошибка(тело('не список'), 'items')
    ошибка(тело([пункт('2026-11-20', '08:00')]), 'items.empty')  # прошедший пункт отброшен — пусто


def test_напоминание_время_намаза():
    з = push.разобрать_подписку(тело([пункт('2026-11-20', '14:39', заранее=10)]), СЕЙЧАС)
    assert з.пункты[0].момент == момент('2026-11-20', '14:29') and з.пункты[0].время == '14:39' and з.пункты[0].заранее == 10


def test_прошедшие_отброшены_повторы_один_раз():
    з = push.разобрать_подписку(тело([пункт('2026-11-20', '06:12', 'fajr'), пункт('2026-11-20', '14:39'), пункт('2026-11-20', '14:39')]), СЕЙЧАС)
    assert [п.ключ for п in з.пункты] == ['asr']


def test_не_больше_12_в_сутки_и_372_всего():
    сутки = [пункт('2026-11-21', f'{ч:02d}:00', 'asr') for ч in range(10, 23)]  # 13 пунктов в один день
    ошибка(тело(сутки), 'items.per_day')
    ошибка(тело([пункт('2026-11-21', '14:39')] * (push.МАКС_ПУНКТОВ + 1)), 'items')


def test_полное_расписание_30_дней():
    from datetime import date, timedelta

    пункты = []
    for д in range(1, 31):
        день = (date(2026, 11, 20) + timedelta(days=д)).isoformat()
        for ключ, время in [('fajr', '06:12'), ('sunrise', '07:40'), ('dhuhr', '12:45'), ('asr', '15:20'), ('maghrib', '17:30'), ('isha', '19:00')]:
            пункты.append(пункт(день, время, ключ, след=None))
            пункты.append(пункт(день, время, ключ, заранее=30, след=None))
    з = push.разобрать_подписку(тело(пункты), СЕЙЧАС)
    assert len(з.пункты) == 360



def test_адрес_экрана_азан():
    """Владелец 02.12.2026: «…сразу на экране показывает, что говорит муэззин. Когда без звука — просто уведомление»."""
    п = push.Пункт(момент('2026-11-20', '16:28'), 'maghrib', '16:28', 0, 'isha', '17:59')
    assert push.уведомление(п, 'kk', 'Мекке', 'adhan')['url'] == '#/adhan?a=1&p=maghrib'
    for звук in ('phone', 'silent', 'takbir'):
        assert push.уведомление(п, 'kk', 'Мекке', звук)['url'] == '#/adhan?p=maghrib'
    # Напоминание заранее и восход — «Время намаза», как раньше.
    заранее = push.Пункт(момент('2026-11-20', '16:18'), 'maghrib', '16:28', 10)
    assert push.уведомление(заранее, 'ru', 'Алматы', 'adhan')['url'] == '#/prayer'
    восход = push.Пункт(момент('2026-11-20', '08:01'), 'sunrise', '08:01', 0)
    assert push.уведомление(восход, 'ru', 'Алматы', 'adhan')['url'] == '#/prayer'
    # Адрес — ровно тот, что пропускают worker и iPhone-приложение (app/src/notify/schedule.ts АДРЕС_АЗАНА).
    образец = re.compile(r'^#/adhan\?(?:a=1&)?p=(?:fajr|dhuhr|asr|maghrib|isha)$')
    for ключ in push.НАМАЗЫ:
        assert образец.match(push.адрес_экрана(push.Пункт(момент('2026-11-20', '12:00'), ключ, '12:00', 0), 'adhan'))


# ───────────── тексты ─────────────

def test_текст_намаза_ru():
    п = push.Пункт(момент('2026-11-20', '14:39'), 'asr', '14:39', 0, 'maghrib', '16:28')
    у = push.уведомление(п, 'ru', 'Алматы')
    assert у['title'] == 'Аср · 14:39'
    # Владелец 30.11.2026: одно живое уведомление — текст — следующий намаз и место.
    assert у['body'] == 'Далее: Магриб 16:28 · Алматы'
    # Владелец 02.12.2026: нажатие в момент намаза — экран «Азан» (без «Полного азана» — без автозапуска).
    assert у['tag'] == 'aiustaz-asr-2026-11-20' and у['url'] == '#/adhan?p=asr' and у['silent'] is False
    assert у['live'] == 'aiustaz-namaz' and у['renotify'] is True and у['sound'] == 'phone' and у['v'] == 2
    assert [к['action'] for к in у['actions']] == ['prayer', 'qibla'] and у['actions'][0]['title'] == 'Время намаза'


def test_текст_kk_и_джума():
    п = push.Пункт(момент('2026-11-20', '13:05'), 'dhuhr', '13:05', 0, 'asr', '15:20')  # пятница
    assert push.уведомление(п, 'ru', 'Алматы')['title'] == 'Джума · 13:05'
    у = push.уведомление(п, 'kk', 'Алматы')
    assert у['title'] == 'Жұма намазы · 13:05'
    assert у['body'] == 'Келесі: Екінті 15:20 · Алматы'
    п2 = push.Пункт(момент('2026-11-21', '13:05'), 'dhuhr', '13:05', 0, 'asr', '15:20')  # суббота
    assert push.уведомление(п2, 'ru', 'Алматы')['title'] == 'Зухр · 13:05'


def test_текст_uz():
    """uz (латиница, владелец 20.11.2026): Bomdod, Quyosh, Peshin, Asr, Shom, Xufton; пятница — Juma namozi."""
    п = push.Пункт(момент('2026-11-20', '13:05'), 'dhuhr', '13:05', 0, 'asr', '15:20')  # пятница
    у = push.уведомление(п, 'uz', 'Toshkent')
    assert у['title'] == 'Juma namozi · 13:05' and у['lang'] == 'uz'
    assert у['body'] == 'Keyingi: Asr 15:20 · Toshkent'
    assert [к['title'] for к in у['actions']] == ['Namoz vaqti', 'Qibla']
    п2 = push.Пункт(момент('2026-11-21', '05:50'), 'fajr', '06:00', 10, 'sunrise', '07:30')
    assert push.уведомление(п2, 'uz', 'Toshkent')['title'] == '10 daqiqadan keyin — Bomdod 06:00'
    assert push.уведомление_обновить('uz', СЕЙЧАС)['body'] == 'Namoz vaqtini yangilash uchun AI Ustazni oching'
    assert set(push.НАЗВАНИЯ['uz'].values()) == {'Bomdod', 'Quyosh', 'Peshin', 'Asr', 'Shom', 'Xufton'}
    for с in [*push.ТЕКСТЫ['uz'].values(), *push.НАЗВАНИЯ['uz'].values(), push.ДЖУМА['uz']]:
        assert not re.search(r'[а-яёәіңғүұқөһ]', re.sub(r'\{[^}]+\}', '', с), re.I), с  # латиница (кроме {подстановок})
        assert not re.search(r'(?i)\bsura|oyat|hadis', с), с


def test_текст_en():
    """en (владелец 20.11.2026): Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha; пятница — Jumu'ah prayer."""
    assert push.разобрать_подписку(тело(город='Istanbul', язык='en'), СЕЙЧАС).язык == 'en'
    п = push.Пункт(момент('2026-11-20', '13:05'), 'dhuhr', '13:05', 0, 'asr', '15:20')  # пятница
    у = push.уведомление(п, 'en', 'Almaty')
    assert у['title'] == "Jumu'ah prayer · 13:05" and у['lang'] == 'en'
    assert у['body'] == 'Next: Asr 15:20 · Almaty'
    assert [к['title'] for к in у['actions']] == ['Prayer times', 'Qibla']
    п2 = push.Пункт(момент('2026-11-21', '05:50'), 'fajr', '06:00', 10, 'sunrise', '07:30')
    assert push.уведомление(п2, 'en', 'Almaty')['title'] == 'In 10 min — Fajr 06:00'
    assert push.уведомление_обновить('en', СЕЙЧАС)['body'] == 'Open AI Ustaz to update the prayer times'
    assert set(push.НАЗВАНИЯ['en'].values()) == {'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'}
    for с in [*push.ТЕКСТЫ['en'].values(), *push.НАЗВАНИЯ['en'].values(), push.ДЖУМА['en']]:
        assert not re.search(r'[а-яёәіңғүұқөһ’ʻʼ]', re.sub(r'\{[^}]+\}', '', с), re.I), с  # латиница, апостроф ASCII
        assert not re.search(r'(?i)\bsurah?|ayah|hadith|quran', с), с  # без текста и ссылок Корана (правило 9)


def test_напоминание_и_восход():
    п = push.Пункт(момент('2026-11-20', '14:29'), 'asr', '14:39', 10, 'maghrib', '16:28')
    у = push.уведомление(п, 'ru', 'Алматы')
    assert у['title'] == 'Через 10 мин — Аср 14:39' and у['body'] == 'Алматы'
    assert у['tag'] == 'aiustaz-soon-asr-2026-11-20' and у['kind'] == 'soon'
    assert push.уведомление(п, 'kk', 'Алматы')['title'] == '10 минуттан кейін — Екінті 14:39'
    в = push.уведомление(push.Пункт(момент('2026-11-21', '07:40'), 'sunrise', '07:40', 0, 'dhuhr', '12:45'), 'ru', 'Астана')
    assert в['title'] == 'Восход · 07:40' and в['body'] == 'Далее: Зухр 12:45 · Астана'
    и = push.уведомление(push.Пункт(момент('2026-11-19', '19:00'), 'isha', '19:00', 0, 'fajr', '06:13'), 'ru', 'Алматы')
    # После иши — фаджр завтра (владелец 30.11.2026: «Далее: Фаджр 06:14 (завтра)»).
    assert и['title'] == 'Иша · 19:00' and и['body'] == 'Далее: Фаджр 06:13 (завтра) · Алматы'
    assert push.уведомление(push.Пункт(момент('2026-11-19', '19:00'), 'isha', '19:00'), 'ru', 'Алматы')['body'] == 'Алматы'


def test_служебные_тексты():
    о = push.уведомление_обновить('ru', СЕЙЧАС)
    assert о['silent'] is True and о['body'] == 'Откройте AI Ustaz, чтобы обновить время намаза' and о['url'] == '#/notifications'
    п = push.уведомление_проверка('kk', 'Алматы', СЕЙЧАС)
    assert п['tag'] == 'aiustaz-test' and п['body'] == 'Алматы' and п['title'] == 'Хабарландыру қосулы · AI Ustaz'
    # Владелец 30.11.2026: сразу после включения — «Уведомления включены» и следующий намаз (пятничный зухр — Джума).
    с = push.уведомление_проверка('ru', 'Алматы', СЕЙЧАС, push.Пункт(момент('2026-11-20', '12:45'), 'dhuhr', '12:45'))
    assert с['title'] == 'Уведомления включены · AI Ustaz' and с['body'] == 'Следующий намаз: Джума · 12:45 · Алматы'
    а = push.уведомление_проверка('en', 'Almaty', СЕЙЧАС, push.Пункт(момент('2026-11-20', '14:39'), 'asr', '14:39'))
    assert а['body'] == 'Next prayer: Asr · 14:39 · Almaty' and а['kind'] == 'test' and а['url'] == '#/notifications'


def test_тексты_без_арабского_эмодзи_и_призывов():
    """Правила CLAUDE.md: в уведомлениях нет текста Корана (арабского), хадисов, призывов, наград, эмодзи."""
    # ar и ur (владелец 28.11.2026) пишутся арабским письмом — для них признак текста Корана другой: огласовки
    # (наш Коран всегда Uthmani с харакатами; тексты интерфейса — без них).
    АРАБСКИЕ_ЯЗЫКИ = ('ar', 'ur')
    def тексты(языки):
        return ([с for я in языки for с in push.ТЕКСТЫ[я].values()] + [с for я in языки for с in push.НАЗВАНИЯ[я].values()]
                + [push.ДЖУМА[я] for я in языки])
    for с in тексты([я for я in push.ЯЗЫКИ if я in АРАБСКИЕ_ЯЗЫКИ]):
        assert not re.search(r'[\u064B-\u065F\u0670\u06D6-\u06ED]', с), с
    все = тексты(push.ЯЗЫКИ)
    for с in тексты([я for я in push.ЯЗЫКИ if я not in АРАБСКИЕ_ЯЗЫКИ]):
        assert not re.search(r'[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]', с), с
    for с in все:
        assert not re.search(r'[\U0001F000-\U0001FAFF☀-➿]', с), с
        assert not re.search(r'(?i)сур|аят|хадис|прочитайте|награ|серия|рейтинг|хасанат|недействит|сүре|аят|хадис', с), с


# ───────────── когда отправлять ─────────────

def test_решение():
    assert push.решение(СЕЙЧАС + 1, СЕЙЧАС) == 'рано'
    assert push.решение(СЕЙЧАС, СЕЙЧАС) == 'отправить'
    assert push.решение(СЕЙЧАС - 10 * 60_000, СЕЙЧАС) == 'отправить'
    assert push.решение(СЕЙЧАС - 10 * 60_000 - 1, СЕЙЧАС) == 'поздно'


def test_срок_жизни_и_обновление():
    assert push.срок_жизни(push.Пункт(0, 'asr', '14:39')) == (600, 'high')
    assert push.срок_жизни(push.Пункт(0, 'asr', '14:39', 30)) == (1800, 'high')
    assert push.нужно_напомнить_обновить(СЕЙЧАС + 2 * push.ДЕНЬ_МС, СЕЙЧАС, False)
    assert not push.нужно_напомнить_обновить(СЕЙЧАС + 2 * push.ДЕНЬ_МС, СЕЙЧАС, True)
    assert not push.нужно_напомнить_обновить(СЕЙЧАС + 4 * push.ДЕНЬ_МС, СЕЙЧАС, False)


def test_адрес_отписки():
    assert push.разобрать_адрес({'endpoint': АДРЕС_FCM}) == АДРЕС_FCM
    with pytest.raises(push.ОшибкаЗапроса):
        push.разобрать_адрес({'endpoint': 'https://evil.kz/x'})
    with pytest.raises(push.ОшибкаЗапроса):
        push.разобрать_адрес([АДРЕС_FCM])


# ───────────── пояс места (владелец 20.11.2026: время намаза в любой стране) ─────────────

def _пункт_в_поясе(день: str, время: str, смещение: int, ключ: str = 'asr') -> dict:
    from datetime import datetime, timedelta, timezone

    д = datetime.strptime(день + ' ' + время, '%Y-%m-%d %H:%M').replace(tzinfo=timezone(timedelta(minutes=смещение)))
    return {'at': int(д.timestamp() * 1000), 'key': ключ, 'time': время, 'before': 0, 'off': смещение}


def test_пояс_места_стамбул_и_нью_йорк():
    з = push.разобрать_подписку(тело([_пункт_в_поясе('2026-11-20', '15:41', 180), _пункт_в_поясе('2026-11-21', '14:20', -300)]), СЕЙЧАС)
    assert [п.смещение for п in з.пункты] == [180, -300]
    assert [п.время for п in з.пункты] == ['15:41', '14:20']


def test_без_смещения_по_умолчанию_utc5():
    з = push.разобрать_подписку(тело(), СЕЙЧАС)
    assert з.пункты[0].смещение == 300


def test_время_проверяется_по_смещению():
    п = _пункт_в_поясе('2026-11-20', '15:41', 180)
    ошибка(тело([dict(п, off=300)]), 'item.time')  # тот же момент в UTC+5 — другое местное время


@pytest.mark.parametrize('смещение', [301, -721, 845, '180', True, 1.5])
def test_кривое_смещение(смещение):
    ошибка(тело([dict(_пункт_в_поясе('2026-11-20', '15:41', 180), off=смещение)]), 'item.off')


def test_джума_и_тег_по_дню_места():
    # 20.11.2026 — пятница. 23:30 в Нью-Йорке (UTC−5) в четверг 19.11 — уже пятница по UTC+5, но не по месту.
    п = push.разобрать_подписку(тело([_пункт_в_поясе('2026-11-20', '12:05', -300, 'dhuhr')]), СЕЙЧАС).пункты[0]
    у = push.уведомление(п, 'ru', 'New York')
    assert у['title'].startswith('Джума') and у['tag'].endswith('2026-11-20')
    с = push.разобрать_подписку(тело([_пункт_в_поясе('2026-11-21', '01:30', 840, 'dhuhr')]), СЕЙЧАС).пункты[0]
    # 21.11 01:30 в UTC+14 — это 20.11 по UTC+5, но у места — суббота: не «Джума»
    assert not push.уведомление(с, 'ru', 'Kiritimati')['title'].startswith('Джума')
    assert push.уведомление(с, 'ru', 'Kiritimati')['tag'].endswith('2026-11-21')


def test_текст_новые_языки():
    """ar, tr, id, ur (владелец 28.11.2026): названия = app/src/prayer/day.ts; пятница — свой «джума»; текст = примеру экрана."""
    п = push.Пункт(момент('2026-11-20', '13:05'), 'dhuhr', '13:05', 0, 'asr', '15:20')  # пятница
    for язык, джума, тело_ in (
        ('ar', 'صلاة الجمعة', 'Makkah'),
        ('tr', 'Cuma namazı', 'Makkah'),
        ('id', 'Salat Jumat', 'Makkah'),
        ('ur', 'جمعہ کی نماز', 'Makkah'),
    ):
        assert push.разобрать_подписку(тело(город='Makkah', язык=язык), СЕЙЧАС).язык == язык
        у = push.уведомление(п, язык, 'Makkah')
        assert у['title'] == f'{джума} · 13:05' and у['lang'] == язык
        assert у['body'].endswith(' · ' + тело_) and '15:20' in у['body']
        assert set(push.ТЕКСТЫ[язык]) == set(push.ТЕКСТЫ['ru']) and set(push.НАЗВАНИЯ[язык]) == set(push.НАЗВАНИЯ['ru'])
        for с in [*push.ТЕКСТЫ[язык].values(), *push.НАЗВАНИЯ[язык].values(), push.ДЖУМА[язык]]:
            assert not re.search(r'[а-яёәіңғүұқөһ]', re.sub(r'\{[^}]+\}', '', с), re.I), с  # кроме {подстановок}
            # Правило 9: без текста Корана в уведомлениях — нет слов «сура/аят» и цитат.
            assert not re.search(r'(?i)sure|surah|ayet|ayat|سورة|آية', с), с
    п2 = push.Пункт(момент('2026-11-21', '05:50'), 'fajr', '06:00', 10, 'sunrise', '07:30')
    assert push.уведомление(п2, 'tr', 'İstanbul')['title'] == '10 dk sonra — İmsak 06:00'


# ───────────── одно живое уведомление и вид звука (владелец 30.11 и 01.12.2026) ─────────────

def test_одно_живое_уведомление_и_звук():
    п = push.Пункт(момент('2026-11-20', '14:39'), 'asr', '14:39', 0, 'maghrib', '16:28')
    н = push.Пункт(момент('2026-11-20', '14:29'), 'asr', '14:39', 10)
    for у in (push.уведомление(п, 'ru', 'Алматы'), push.уведомление(н, 'ru', 'Алматы'),
              push.уведомление_проверка('ru', 'Алматы', СЕЙЧАС, п)):
        assert у['live'] == push.ЖИВОЙ_ТЕГ == 'aiustaz-namaz' and у['renotify'] is True and у['silent'] is False
    assert push.уведомление(н, 'ru', 'Алматы')['tag'] == 'aiustaz-soon-asr-2026-11-20'  # для worker'а до 01.12.2026
    т = push.уведомление(п, 'ru', 'Алматы', 'silent')
    assert т['silent'] is True and т['renotify'] is False and т['sound'] == 'silent' and т['live'] == 'aiustaz-namaz'
    assert push.уведомление_проверка('ru', 'Алматы', СЕЙЧАС, п, 'silent')['silent'] is True
    # Азан и такбир (Android-приложение): у намаза и проверочного — свой звук, у напоминания — обычный.
    for з in ('adhan', 'takbir'):
        а = push.уведомление(п, 'ru', 'Алматы', з)
        assert а['silent'] is False and а['sound'] == з and а['live'] == 'aiustaz-namaz' and а['renotify'] is True
        assert push.уведомление_проверка('ru', 'Алматы', СЕЙЧАС, п, з)['sound'] == з
        assert push.уведомление(н, 'ru', 'Алматы', з)['sound'] == 'phone'
    assert push.уведомление(п, 'ru', 'Алматы', 'loud')['sound'] == 'phone'
    о = push.уведомление_обновить('ru', СЕЙЧАС)
    assert 'live' not in о and о['tag'] == 'aiustaz-refresh' and о['silent'] is True


def test_джума_в_далее():
    ф = push.Пункт(момент('2026-11-20', '06:00'), 'fajr', '06:00', 0, 'dhuhr', '12:45')  # пятница
    assert push.уведомление(ф, 'ru', 'Алматы')['body'] == 'Далее: Джума 12:45 · Алматы'
    assert push.уведомление(ф, 'en', 'Almaty')['body'] == "Next: Jumu'ah prayer 12:45 · Almaty"


def test_звук_в_подписке():
    assert push.разобрать_подписку(тело(), СЕЙЧАС).звук == 'phone'  # клиенты до 01.12.2026
    for з in push.ЗВУКИ:
        assert push.разобрать_подписку(dict(тело(), sound=з), СЕЙЧАС).звук == з
    for кривое in ('loud', '', None, 1, True):
        ошибка(dict(тело(), sound=кривое), 'sound')


def test_звук_полный_и_часть_азана():
    # Владелец 02.12.2026: «полный азан, часть азана и простое уведомление» — значения прежние, старые подписки работают:
    # adhan = «Полный азан», takbir = «Часть азана», phone = «Обычное уведомление», silent = «Без звука».
    assert push.ЗВУКИ == ('phone', 'silent', 'adhan', 'takbir')
    assert push.СВОИ_ЗВУКИ == ('adhan', 'takbir')
    for новое in ('adhan_full', 'adhan_part', 'full', 'part'):
        ошибка(dict(тело(), sound=новое), 'sound')


def test_диагностика():
    assert push.разобрать_диагностику({'step': 'subscribe', 'error': 'AbortError', 'browser': 'twa', 'perm': 'granted'}) \
        == 'subscribe|AbortError|twa|granted'
    assert push.разобрать_диагностику({'step': 'сервер', 'error': 'items.empty', 'browser': 'pwa-samsung', 'perm': 'granted', 'v': 1}) \
        == 'сервер|items.empty|pwa-samsung|granted'
    assert push.разобрать_диагностику({'step': 'разрешение'}) == 'разрешение|-|other|нет'
    for плохое, код in (
        ({'step': 'x'}, 'step'),
        ({'step': 'sw', 'error': 'Не удалось: +77011234567'}, 'error'),  # текст сообщения с личными данными — нет
        ({'step': 'sw', 'error': 'a' * 41}, 'error'),
        ({'step': 'sw', 'browser': 'Mozilla/5.0 (Linux; Android 14)'}, 'browser'),
        ({'step': 'sw', 'perm': 'yes'}, 'perm'),
        ({'step': 'sw', 'endpoint': 'https://fcm.googleapis.com/x'}, 'fields'),
        (['sw'], 'fields'),
    ):
        with pytest.raises(push.ОшибкаЗапроса) as е:
            push.разобрать_диагностику(плохое)
        assert е.value.код == код


# ───────────── одна установка — одна подписка (владелец 02.12.2026, скрин в Мекке: два одинаковых уведомления) ─────────────

МЕТКА = 'Zk3vQ9x_aB-cD1eF2gH3iA'  # 16 случайных байт base64url — как app/src/notify/push.ts меткаУстройства()
АДРЕС_НОВЫЙ = 'https://fcm.googleapis.com/fcm/send/def456:APA91bNEW' + 'y' * 40


def test_метка_установки_в_подписке():
    assert push.разобрать_подписку(тело(), СЕЙЧАС).устройство is None  # клиенты до 02.12.2026 — как раньше
    з = push.разобрать_подписку(dict(тело(), device=МЕТКА), СЕЙЧАС)
    # хранится только хэш (32 hex), самой метки в запросе нет
    assert з.устройство == push.хэш_устройства(МЕТКА) and re.fullmatch(r'[0-9a-f]{32}', з.устройство)
    assert МЕТКА not in repr(з) and з.устройство != push.хэш_адреса(МЕТКА)
    for кривое in ('', 'короткая', 'a' * 65, 'с пробелом и кириллицей', 'x/y+z=' * 4, 1, True, ['a' * 20]):
        ошибка(dict(тело(), device=кривое), 'device')


def test_одна_установка_одно_уведомление(хранилище):
    """Браузер сменил адрес подписки (новый ключ VAPID, InvalidStateError, вторая регистрация worker'а): прежняя подписка
    той же установки удаляется — на намаз уходит ОДНО уведомление, а не два."""
    import jobs

    отправлено = []
    отправить = lambda подписка, данные, ttl, срочность: отправлено.append((подписка['хэш'], данные['kind'])) or 201  # noqa: E731
    старая = push.разобрать_подписку(dict(тело(), device=МЕТКА), СЕЙЧАС)
    хранилище.сохранить(старая, СЕЙЧАС)
    новая = push.разобрать_подписку(dict(тело(адрес=АДРЕС_НОВЫЙ), device=МЕТКА), СЕЙЧАС)
    хранилище.сохранить(новая, СЕЙЧАС)
    assert list(хранилище.подписки) == [новая.хэш]
    assert (старая.хэш, 'replaced', None) in хранилище.журнал
    jobs.шаг(хранилище, отправить, момент('2026-11-20', '14:40'))
    assert [о for о in отправлено if о[1] == 'prayer'] == [(новая.хэш, 'prayer')]
    assert {х for х, _ in отправлено} == {новая.хэш}  # прежний адрес не получает ничего (и «обновите» тоже)
    # другая установка (другая метка) и клиент без метки — свои подписки, их не трогаем
    третья = push.разобрать_подписку(dict(тело(адрес=АДРЕС_FCM), device='Q' * 22), СЕЙЧАС)
    хранилище.сохранить(третья, СЕЙЧАС)
    хранилище.сохранить(push.разобрать_подписку(тело(адрес=АДРЕС_FCM + 'z'), СЕЙЧАС), СЕЙЧАС)
    assert len(хранилище.подписки) == 3
    # повторная подписка с тем же адресом без метки (старый клиент) метку не стирает
    хранилище.сохранить(push.разобрать_подписку(тело(адрес=АДРЕС_НОВЫЙ), СЕЙЧАС), СЕЙЧАС)
    assert хранилище.подписки[новая.хэш]['устройство'] == новая.устройство


def test_проверочное_одно_со_стабильным_тегом():
    """«Проверить уведомление» дважды подряд — один и тот же живой тег (worker заменяет, а не добавляет), и тот же
    прежний tag 'aiustaz-test' для worker'а до 01.12.2026; звук — только метка в полезной нагрузке."""
    п = push.Пункт(момент('2026-11-20', '17:38'), 'maghrib', '17:38', 0, 'isha', '19:08', 180)
    первое = push.уведомление_проверка('ru', 'Мекка', СЕЙЧАС, п, 'adhan')
    второе = push.уведомление_проверка('ru', 'Мекка', СЕЙЧАС + 30_000, п, 'phone')
    assert первое['body'] == второе['body'] == 'Следующий намаз: Магриб · 17:38 · Мекка'
    assert первое['tag'] == второе['tag'] == 'aiustaz-test' and первое['live'] == второе['live'] == push.ЖИВОЙ_ТЕГ
