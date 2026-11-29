"""Банк вопросов викторины «Вопросы по исламу» — server/quiz_bank.json (детерминированно, без сети, без LLM).

Решение владельца 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее
количество вопросов, он набирает очки. И такой будет список лидеров». Вопросы — ТОЛЬКО из проверенного: ничего не
генерируется в рантайме и ничего не пишет LLM. Сервер (server/quiz.py) читает готовый файл, выдаёт вопросы по одному и сам
проверяет ответ; в приложение правильный ответ уходит только после ответа.

Источники:
  а) Tanzil Quran Metadata (content/quran/quran-data.js, CC BY 3.0; sha256 = якорю build_tajweed.ЭТАЛОН_SHA256_МЕТАДАННЫХ)
     и копия «показ» Tanzil Uthmani v1.1 (sha256 = quran_common.ЭТАЛОН_SHA256_ПОКАЗА): номер суры, имя суры по номеру,
     число аятов (куфийский счёт — Хафс от ‘Асыма, как в мусхафе приложения; сверяется: число аятов метаданных = числу
     аятов XML в каждой суре), джуз, где начинается сура (QuranData.Juz), какая сура идёт следом, и 4 общих вопроса
     (114 сур, 30 джузов, первая и последняя сура). Варианты — другие реальные значения из тех же данных.
     «Мекканская или мединская» НЕ спрашиваем: у части сур учёные расходятся (правило «без разногласий»), и вариантов два.
     Текста Корана в вопросах нет — только арабские имена сур из XML (атрибут name), это метаданные, не аяты.
  б) «Учимся намазу» (content/namaz/namaz.json): число ракаатов из таблицы раздела «Число ракаатов» и числа фардов
     (омовение — 4, намаз — 12, условия — 6, столпы — 6: число стоит в заголовке и равно числу пунктов). Раздел —
     черновик (версия «…черновик…») → и вопросы черновики (в игру не идут, пока устаз не проверит раздел).
     Зикры и 99 имён не берём: цель счётчика зикра — наша настройка, а не число из хадиса; значения имён — черновик.
  в) Ручной список content/quiz/manual.json ({id, черновик, источник, вопрос: {язык: текст}, варианты: 4 × {язык: текст},
     верный — первый}) — в игре только с «черновик»: false; флаг снимает устаз (правило 11).
Языки: 8 (ru, kk, uz, en, ar, tr, id, ur); шаблоны kk, uz, en, ar, tr, id, ur — черновик для редактора-носителя.
  Имя суры: ru — транслитерация приложения (quran_common.ТРАНСЛИТ_RU), uz — ТРАНСЛИТ_UZ, en/tr/id — tname Tanzil,
  ar/ur — арабское имя; kk — транслитерации нет (решение 19.11.2026: «если сомневаетесь — только номер и арабское имя»):
  вопрос «бұл сүре…», арабское имя — отдельной строкой (поле ar).
Формат вопроса: {id, вид, источник, черновик, т: {язык: {q, n?, ar?, o: [{t?, ar?} | строка ×4]}}} — верный ответ —
  ВСЕГДА o[0] (порядок перемешивает сервер); все 4 варианта разные на каждом языке.
Запуск: python3 -I -B tools/quiz/build_quiz.py [--check]   (check_content.py сверяет файл со свежей сборкой)
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import random
import re
import sys

КОРЕНЬ = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(КОРЕНЬ / 'tools' / 'quran'))
import quran_common as к  # noqa: E402

ВЫХОД = КОРЕНЬ / 'server' / 'quiz_bank.json'
РУЧНЫЕ = КОРЕНЬ / 'content' / 'quiz' / 'manual.json'
НАМАЗ = КОРЕНЬ / 'content' / 'namaz' / 'namaz.json'
ЯЗЫКИ = ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur')
ОСНОВНЫЕ = ('ru', 'kk', 'uz', 'en')
ФОРМАТ = 1
# sha256 файла Tanzil Quran Metadata (то же, что build_tajweed.ЭТАЛОН_SHA256_МЕТАДАННЫХ — сверяется ниже).
ЭТАЛОН_МЕТАДАННЫХ = '9e9930c592aaa34b5c7a79ff4e99ffdc782263a266090bfe2c49e4ed4bac4ca4'
АРАБСКОЕ = re.compile('[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]')

# ─────────────── шаблоны (ru — основной; остальные — черновик для редактора-носителя) ───────────────
Ш = {
    'sura-number': {
        'ru': 'Какой номер у суры {s} в мусхафе?', 'kk': 'Бұл сүре мусхафта нешінші сүре?',
        'uz': '{s} surasi mushafda nechanchi sura?', 'en': 'What is the number of Surah {s} in the mushaf?',
        'ar': 'ما رقم سورة {s} في المصحف؟', 'tr': '{s} Suresi mushafta kaçıncı suredir?',
        'id': 'Surah {s} adalah surah ke berapa dalam mushaf?', 'ur': 'مصحف میں سورۃ {s} کا نمبر کیا ہے؟'},
    'sura-name': {
        'ru': 'Как называется сура № {n}?', 'kk': '№ {n} сүренің аты қандай?', 'uz': '{n}-sura qanday nomlanadi?',
        'en': 'Which surah is number {n}?', 'ar': 'ما اسم السورة رقم {n}؟', 'tr': '{n}. sure hangisidir?',
        'id': 'Surah ke-{n} adalah surah apa?', 'ur': 'سورۃ نمبر {n} کا نام کیا ہے؟'},
    'sura-ayahs': {
        'ru': 'Сколько аятов в суре {s}?', 'kk': 'Бұл сүреде неше аят бар?', 'uz': '{s} surasida nechta oyat bor?',
        'en': 'How many ayahs are in Surah {s}?', 'ar': 'كم عدد آيات سورة {s}؟', 'tr': '{s} Suresi kaç ayettir?',
        'id': 'Berapa jumlah ayat Surah {s}?', 'ur': 'سورۃ {s} میں کتنی آیات ہیں؟'},
    'sura-juz': {
        'ru': 'В каком джузе начинается сура {s}?', 'kk': 'Бұл сүре қай парадан басталады?',
        'uz': '{s} surasi qaysi poradan boshlanadi?', 'en': 'In which juz does Surah {s} begin?',
        'ar': 'في أي جزء تبدأ سورة {s}؟', 'tr': '{s} Suresi hangi cüzde başlar?',
        'id': 'Surah {s} dimulai di juz berapa?', 'ur': 'سورۃ {s} کس پارے میں شروع ہوتی ہے؟'},
    'sura-next': {
        'ru': 'Какая сура идёт в мусхафе сразу после суры {s}?', 'kk': 'Мусхафта бұл сүреден кейін қай сүре келеді?',
        'uz': 'Mushafda {s} surasidan keyin qaysi sura keladi?', 'en': 'Which surah comes right after Surah {s} in the mushaf?',
        'ar': 'ما السورة التي تلي سورة {s} في المصحف؟', 'tr': 'Mushafta {s} Suresinden hemen sonra hangi sure gelir?',
        'id': 'Surah apa yang datang tepat setelah Surah {s} dalam mushaf?', 'ur': 'مصحف میں سورۃ {s} کے فوراً بعد کون سی سورۃ ہے؟'},
}
ПРИМЕЧАНИЕ_АЯТОВ = {
    'ru': 'Счёт аятов — куфийский (чтение Хафс от ‘Асыма), как в мусхафе приложения.',
    'kk': 'Аяттар куфа есебімен (Хафс ‘Асымнан оқуы), қолданбадағы мусхафтағыдай.',
    'uz': 'Oyatlar kufa hisobida (Hafs ‘Osimdan qiroati), ilovadagi mushafdagidek.',
    'en': "Ayahs are counted by the Kufan count (Hafs from 'Asim), as in the app's mushaf.",
    'ar': 'العدّ الكوفي (رواية حفص عن عاصم) كما في مصحف التطبيق.',
    'tr': 'Ayetler Kûfe sayımına göre (Hafs an Âsım), uygulamadaki mushaftaki gibi.',
    'id': "Ayat dihitung menurut hitungan Kufah (Hafs dari 'Ashim), seperti mushaf di aplikasi.",
    'ur': 'آیات کی گنتی کوفی ہے (حفص عن عاصم)، جیسے ایپ کے مصحف میں۔',
}
ДЖУЗ = {'ru': '{n}-й джуз', 'kk': '{n}-пара', 'uz': '{n}-pora', 'en': 'Juz {n}', 'ar': 'الجزء {n}', 'tr': '{n}. cüz',
        'id': 'Juz {n}', 'ur': 'پارہ {n}'}
ОБЩИЕ = {
    'q.total-suras': ({'ru': 'Сколько сур в Коране?', 'kk': 'Құранда неше сүре бар?', 'uz': 'Qurʼonda nechta sura bor?',
                       'en': 'How many surahs are in the Quran?', 'ar': 'كم عدد سور القرآن؟', 'tr': "Kuran'da kaç sure vardır?",
                       'id': "Berapa jumlah surah dalam Al-Qur'an?", 'ur': 'قرآن میں کتنی سورتیں ہیں؟'},
                      ['114', '100', '99', '120']),
    'q.total-juz': ({'ru': 'На сколько джузов делят Коран?', 'kk': 'Құран неше параға бөлінеді?',
                     'uz': 'Qurʼon nechta poraga boʻlinadi?', 'en': 'Into how many juz is the Quran divided?',
                     'ar': 'إلى كم جزءًا يُقسَّم القرآن؟', 'tr': 'Kuran kaç cüze ayrılır?',
                     'id': "Al-Qur'an dibagi menjadi berapa juz?", 'ur': 'قرآن کتنے پاروں میں تقسیم ہے؟'},
                    ['30', '40', '20', '12']),
}
ПЕРВАЯ_ПОСЛЕДНЯЯ = {
    'q.first-sura': ({'ru': 'Какая сура открывает мусхаф?', 'kk': 'Мусхаф қай сүремен ашылады?',
                      'uz': 'Mushaf qaysi sura bilan ochiladi?', 'en': 'Which surah opens the mushaf?',
                      'ar': 'ما السورة التي يُفتتح بها المصحف؟', 'tr': 'Mushaf hangi sure ile başlar?',
                      'id': 'Surah apa yang membuka mushaf?', 'ur': 'مصحف کس سورۃ سے شروع ہوتا ہے؟'}, [1, 2, 112, 114]),
    'q.last-sura': ({'ru': 'Какой сурой заканчивается мусхаф?', 'kk': 'Мусхаф қай сүремен аяқталады?',
                     'uz': 'Mushaf qaysi sura bilan tugaydi?', 'en': 'Which surah ends the mushaf?',
                     'ar': 'ما السورة التي يُختم بها المصحف؟', 'tr': 'Mushaf hangi sure ile biter?',
                     'id': 'Surah apa yang menutup mushaf?', 'ur': 'مصحف کس سورۃ پر ختم ہوتا ہے؟'}, [114, 113, 112, 1]),
}

# «Учимся намазу» — шаблоны только на 4 языках раздела (ar, tr, id, ur — сервер покажет en; это черновики).
Ш_НАМАЗ = {
    'rakat': {'ru': 'Сколько ракаатов «{к}» в намазе {н}? (ханафитский мазхаб)',
              'kk': '{н} намазында «{к}» неше ракағат? (ханафи мәзһабы)',
              'uz': '{н} namozida «{к}» necha rakat? (hanafiy mazhabi)',
              'en': "How many rak'ahs of “{к}” are in the {н} prayer? (Hanafi school)"},
}
СЧЁТ_НАМАЗА = (
    # (id, раздел, группа или None — название раздела, вопрос по языкам, варианты-неверные)
    ('n.wudu-fard', 'taharat', 0, {'ru': 'Сколько фардов у омовения (ханафитский мазхаб)?', 'kk': 'Дәреттің неше парызы бар (ханафи мәзһабы)?',
                                   'uz': 'Tahoratning nechta farzi bor (hanafiy mazhabi)?', 'en': 'How many obligatory acts does wudu have (Hanafi school)?'}, (3, 5, 6)),
    ('n.salah-fard', 'farzy', None, {'ru': 'Сколько фардов у намаза (ханафитский мазхаб)?', 'kk': 'Намаздың неше парызы бар (ханафи мәзһабы)?',
                                     'uz': 'Namozning nechta farzi bor (hanafiy mazhabi)?', 'en': 'How many obligations does the prayer have (Hanafi school)?'}, (6, 10, 14)),
    ('n.salah-conditions', 'farzy', 0, {'ru': 'Сколько условий (шартов) у намаза (ханафитский мазхаб)?', 'kk': 'Намаздың неше шарты бар (ханафи мәзһабы)?',
                                        'uz': 'Namozning nechta sharti bor (hanafiy mazhabi)?', 'en': 'How many conditions does the prayer have (Hanafi school)?'}, (4, 5, 7)),
    ('n.salah-pillars', 'farzy', 1, {'ru': 'Сколько столпов (рукнов) у намаза (ханафитский мазхаб)?', 'kk': 'Намаздың неше рүкіні бар (ханафи мәзһабы)?',
                                     'uz': 'Namozning nechta rukni bor (hanafiy mazhabi)?', 'en': 'How many pillars does the prayer have (Hanafi school)?'}, (4, 5, 7)),
)


class ОшибкаСборки(Exception):
    pass


def _сл(id_: str) -> random.Random:
    """Свой детерминированный генератор на вопрос: одинаковые варианты при каждой сборке."""
    return random.Random(int(hashlib.sha256(id_.encode()).hexdigest()[:16], 16))


def _соседи(верное: int, всего: list[int], сл: random.Random, n: int = 3, окно: int = 6) -> list[int]:
    """n других значений из «всего», ближайших к верному (в окне ±окно, затем — любые), без повторов."""
    другие = sorted({з for з in всего if з != верное})
    близкие = [з for з in другие if abs(з - верное) <= окно]
    сл.shuffle(близкие)
    выбор = близкие[:n]
    if len(выбор) < n:
        прочие = [з for з in другие if з not in выбор]
        прочие.sort(key=lambda з: (abs(з - верное), з))
        выбор += прочие[:n - len(выбор)]
    return выбор


def данные_корана() -> dict:
    сырые = к.ПУТЬ_МЕТАДАННЫХ.read_bytes()
    sha_м = hashlib.sha256(сырые).hexdigest()
    if sha_м != ЭТАЛОН_МЕТАДАННЫХ:
        raise ОшибкаСборки(f'quran-data.js: sha256 {sha_м} ≠ эталону {ЭТАЛОН_МЕТАДАННЫХ}')
    копия = к.прочитать_xml()
    if копия.sha256 != к.ЭТАЛОН_SHA256_ПОКАЗА:
        raise ОшибкаСборки(f'Tanzil XML: sha256 {копия.sha256} ≠ эталону показа')
    en, аятов_мета = к.транслит_en()
    _, джузы, _ = к.метаданные()
    if len(копия.суры) != к.СУР:
        raise ОшибкаСборки('в XML не 114 сур')
    for с in копия.суры:
        if len(с.аяты) != аятов_мета[с.номер - 1]:
            raise ОшибкаСборки(f'сура {с.номер}: аятов в XML {len(с.аяты)}, в метаданных {аятов_мета[с.номер - 1]}')
    if sum(аятов_мета) != к.АЯТОВ:
        raise ОшибкаСборки('всего аятов не 6236')
    джуз_суры = [к._номер_части(джузы, н, 1) for н in range(1, к.СУР + 1)]
    return {'имена': [с.имя for с in копия.суры], 'аятов': list(аятов_мета), 'en': en, 'ru': к.ТРАНСЛИТ_RU,
            'uz': к.ТРАНСЛИТ_UZ, 'джуз': джуз_суры, 'sha_мета': sha_м, 'sha_xml': копия.sha256}


def _метка(д: dict, н: int, язык: str) -> str | None:
    """Имя суры для фразы вопроса; None — у языка транслитерации нет (kk)."""
    if язык in ('ar', 'ur'):
        return д['имена'][н - 1]
    if язык == 'ru':
        return д['ru'][н - 1]
    if язык == 'uz':
        return д['uz'][н - 1]
    if язык in ('en', 'tr', 'id'):
        return д['en'][н - 1]
    return None


def _вариант_суры(д: dict, н: int, язык: str) -> dict:
    м = _метка(д, н, язык)
    if язык in ('ar', 'ur'):
        return {'ar': м}
    return {'t': м, 'ar': д['имена'][н - 1]} if м else {'ar': д['имена'][н - 1]}


def _вопрос_о_суре(д: dict, вид: str, н: int, язык: str) -> dict:
    м = _метка(д, н, язык)
    if м and язык not in ('ar', 'ur'):
        м = м.replace('-', '\u2011')  # «аль‑Бакара» во фразе вопроса не рвётся на две строки (неразрывный дефис)
    в = {'q': Ш[вид][язык].replace('{s}', м or '').replace('{n}', str(н))}
    if язык not in ('ar', 'ur') and вид != 'sura-name':
        в['ar'] = д['имена'][н - 1]  # арабское имя суры отдельной строкой (в kk — вместо имени во фразе)
    if вид == 'sura-ayahs':
        в['n'] = ПРИМЕЧАНИЕ_АЯТОВ[язык]
    return в


def вопросы_корана(д: dict) -> list[dict]:
    итог: list[dict] = []
    номера = list(range(1, к.СУР + 1))
    for н in номера:
        # 1) номер суры
        сл = _сл(f'q.sura-number.{н}')
        неверные = _соседи(н, номера, сл, окно=5)
        итог.append({'id': f'q.sura-number.{н}', 'вид': 'sura-number', 'источник': 'tanzil-metadata', 'черновик': False,
                     'т': {я: {**_вопрос_о_суре(д, 'sura-number', н, я), 'o': [str(з) for з in [н, *неверные]]} for я in ЯЗЫКИ}})
        # 2) имя суры по номеру
        сл = _сл(f'q.sura-name.{н}')
        другие = _соседи(н, номера, сл, окно=8)
        итог.append({'id': f'q.sura-name.{н}', 'вид': 'sura-name', 'источник': 'tanzil-uthmani', 'черновик': False,
                     'т': {я: {**_вопрос_о_суре(д, 'sura-name', н, я), 'o': [_вариант_суры(д, з, я) for з in [н, *другие]]} for я in ЯЗЫКИ}})
        # 3) число аятов (куфийский счёт)
        сл = _сл(f'q.sura-ayahs.{н}')
        верно = д['аятов'][н - 1]
        неверные = _соседи(верно, д['аятов'], сл, окно=max(4, верно // 5))
        итог.append({'id': f'q.sura-ayahs.{н}', 'вид': 'sura-ayahs', 'источник': 'tanzil-metadata+uthmani', 'черновик': False,
                     'т': {я: {**_вопрос_о_суре(д, 'sura-ayahs', н, я), 'o': [str(з) for з in [верно, *неверные]]} for я in ЯЗЫКИ}})
        # 4) джуз, где начинается сура
        сл = _сл(f'q.sura-juz.{н}')
        верно = д['джуз'][н - 1]
        неверные = _соседи(верно, list(range(1, 31)), сл, окно=3)
        итог.append({'id': f'q.sura-juz.{н}', 'вид': 'sura-juz', 'источник': 'tanzil-metadata', 'черновик': False,
                     'т': {я: {**_вопрос_о_суре(д, 'sura-juz', н, я), 'o': [ДЖУЗ[я].replace('{n}', str(з)) for з in [верно, *неверные]]} for я in ЯЗЫКИ}})
        # 5) следующая сура
        if н < к.СУР:
            сл = _сл(f'q.sura-next.{н}')
            другие = [з for з in _соседи(н + 1, номера, сл, n=4, окно=6) if з != н][:3]
            итог.append({'id': f'q.sura-next.{н}', 'вид': 'sura-next', 'источник': 'tanzil-uthmani', 'черновик': False,
                         'т': {я: {**_вопрос_о_суре(д, 'sura-next', н, я), 'o': [_вариант_суры(д, з, я) for з in [н + 1, *другие]]} for я in ЯЗЫКИ}})
    for ид, (вопрос, варианты) in ОБЩИЕ.items():
        итог.append({'id': ид, 'вид': 'quran-general', 'источник': 'tanzil-metadata', 'черновик': False,
                     'т': {я: {'q': вопрос[я], 'o': list(варианты)} for я in ЯЗЫКИ}})
    if len(д['имена']) != 114 or max(д['джуз']) != 30:
        raise ОшибкаСборки('общие вопросы: не 114 сур или не 30 джузов')
    for ид, (вопрос, суры) in ПЕРВАЯ_ПОСЛЕДНЯЯ.items():
        итог.append({'id': ид, 'вид': 'quran-general', 'источник': 'tanzil-uthmani', 'черновик': False,
                     'т': {я: {'q': вопрос[я], 'o': [_вариант_суры(д, з, я) for з in суры]} for я in ЯЗЫКИ}})
    return итог


def вопросы_намаза(путь: pathlib.Path = НАМАЗ) -> tuple[list[dict], str]:
    сырые = путь.read_bytes()
    н = json.loads(сырые)
    черновик = 'черновик' in str(н.get('версия', '')) or not н.get('версия')
    разделы = {р['id']: р for р in н['разделы']}
    итог: list[dict] = []
    таблица = разделы['rakaaty']['таблица']
    колонки = таблица['колонки'][1:]
    for строка in таблица['строки']:
        ключ_намаза = строка['намаз']['en'].lower()
        for и, число in enumerate(строка['числа']):
            if not isinstance(число, int) or число <= 0:
                continue  # «0» — в этой части ракаатов нет: не спрашиваем
            ид = f'n.rakat.{ключ_намаза}.{и}'
            неверные = [з for з in (1, 2, 3, 4) if з != число][:3]
            итог.append({'id': ид, 'вид': 'namaz-rakat', 'источник': f'namaz:{н.get("версия")}', 'черновик': черновик,
                         'т': {я: {'q': Ш_НАМАЗ['rakat'][я].replace('{к}', колонки[и][я]).replace('{н}', строка['намаз'][я]),
                                   'o': [str(з) for з in [число, *неверные]]} for я in ОСНОВНЫЕ}})
    for ид, раздел, группа, вопрос, неверные in СЧЁТ_НАМАЗА:
        р = разделы[раздел]
        if группа is None:
            заголовок = р['название']
            число = sum(len(г['пункты']) for г in р['группы'])
        else:
            заголовок = р['группы'][группа]['заголовок']
            число = len(р['группы'][группа]['пункты'])
        for я in ОСНОВНЫЕ:
            if str(число) not in re.findall(r'\d+', заголовок[я]):
                raise ОшибкаСборки(f'{ид}: в заголовке «{заголовок[я]}» нет числа {число} (число пунктов) — проверьте namaz.json')
        итог.append({'id': ид, 'вид': 'namaz-count', 'источник': f'namaz:{н.get("версия")}', 'черновик': черновик,
                     'т': {я: {'q': вопрос[я], 'o': [str(з) for з in [число, *неверные]]} for я in ОСНОВНЫЕ}})
    return итог, hashlib.sha256(сырые).hexdigest()


def вопросы_ручные(путь: pathlib.Path = РУЧНЫЕ) -> tuple[list[dict], str]:
    сырые = путь.read_bytes()
    д = json.loads(сырые)
    итог = []
    for в in д.get('вопросы', []):
        if not isinstance(в.get('id'), str) or not re.fullmatch(r'm\.[a-z0-9.-]{1,60}', в['id']):
            raise ОшибкаСборки(f'manual.json: id «{в.get("id")}» — нужно m.<латиница>')
        if not isinstance(в.get('черновик'), bool):
            raise ОшибкаСборки(f'{в["id"]}: нет поля «черновик» (true/false)')
        варианты = в.get('варианты')
        if not isinstance(в.get('вопрос'), dict) or not isinstance(варианты, list) or len(варианты) != 4:
            raise ОшибкаСборки(f'{в["id"]}: нужно «вопрос» {{язык: текст}} и 4 «варианта»')
        т = {я: {'q': текст, 'o': [вар.get(я) for вар in варианты]} for я, текст in в['вопрос'].items() if я in ЯЗЫКИ}
        for я, з in т.items():
            if not all(isinstance(о, str) and о.strip() for о in з['o']):
                raise ОшибкаСборки(f'{в["id"]} [{я}]: вариант без текста')
        итог.append({'id': в['id'], 'вид': 'manual', 'источник': str(в.get('источник', 'manual'))[:120], 'черновик': в['черновик'], 'т': т})
    return итог, hashlib.sha256(сырые).hexdigest()


def _текст_варианта(в) -> str:
    return в if isinstance(в, str) else (в.get('t') or '') + '|' + (в.get('ar') or '')


def проверить_вопросы(вопросы: list[dict], имена_сур: set[str]) -> None:
    видели = set()
    for в in вопросы:
        ид = в['id']
        if ид in видели:
            raise ОшибкаСборки(f'повтор id {ид}')
        видели.add(ид)
        нужно = ЯЗЫКИ if not в['черновик'] else ОСНОВНЫЕ
        for я in нужно:
            if я not in в['т']:
                raise ОшибкаСборки(f'{ид}: нет языка {я}')
        for я, з in в['т'].items():
            о = з['o']
            if len(о) != 4 or len({_текст_варианта(х) for х in о}) != 4:
                raise ОшибкаСборки(f'{ид} [{я}]: нужно 4 разных варианта')
            if not з['q'].strip():
                raise ОшибкаСборки(f'{ид} [{я}]: пустой вопрос')
            # Без текста Корана: арабское письмо (кроме фраз ar/ur) — только имена сур из XML.
            if я not in ('ar', 'ur'):
                for кусок in [з['q'], з.get('n', '')] + [х if isinstance(х, str) else х.get('t') or '' for х in о]:
                    if АРАБСКОЕ.search(кусок):
                        raise ОшибкаСборки(f'{ид} [{я}]: арабское письмо в тексте вопроса или варианта')
            for кусок in [з.get('ar')] + [х.get('ar') for х in о if isinstance(х, dict)]:
                if кусок is not None and кусок not in имена_сур:
                    raise ОшибкаСборки(f'{ид} [{я}]: поле ar — не имя суры из Tanzil')


def собрать() -> str:
    д = данные_корана()
    коран = вопросы_корана(д)
    намаз, sha_намаза = вопросы_намаза()
    ручные, sha_ручных = вопросы_ручные()
    вопросы = коран + намаз + ручные
    проверить_вопросы(вопросы, set(д['имена']))
    живых = sum(1 for в in вопросы if not в['черновик'])
    данные = {
        'формат': ФОРМАТ,
        'решение': 'Владелец 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на '
                   'большее количество вопросов, он набирает очки. И такой будет список лидеров».',
        'правила': 'Только из проверенного (tools/quiz/build_quiz.py): метаданные Tanzil и копия Tanzil Uthmani v1.1, «Учимся '
                   'намазу» (черновик — не в игре), content/quiz/manual.json (черновик: true — не в игре). Верный ответ — o[0].',
        'источники': {'tanzil-metadata': д['sha_мета'], 'tanzil-uthmani': д['sha_xml'], 'namaz': sha_намаза, 'manual': sha_ручных},
        'атрибуция': 'Tanzil Quran Metadata (ver 1.0), © 2008-2009 Tanzil.info, CC BY 3.0; Tanzil Uthmani v1.1 (tanzil.net)',
        'всего': len(вопросы), 'живых': живых, 'черновиков': len(вопросы) - живых,
        'вопросы': вопросы,
    }
    return json.dumps(данные, ensure_ascii=False, separators=(',', ':')) + '\n'


def main(argv: list[str]) -> int:
    try:
        текст = собрать()
    except ОшибкаСборки as е:
        print('ОШИБКА: ' + str(е))
        return 1
    if '--check' in argv:
        ок = ВЫХОД.exists() and ВЫХОД.read_text(encoding='utf-8') == текст
        print('server/quiz_bank.json ' + ('совпадает со сборкой' if ок else 'НЕ совпадает — пересоберите'))
        return 0 if ок else 1
    ВЫХОД.write_text(текст, encoding='utf-8')
    д = json.loads(текст)
    print(f'{ВЫХОД.relative_to(КОРЕНЬ)}: {len(текст.encode()) // 1024} КБ, вопросов {д["всего"]} (в игре {д["живых"]}, '
          f'черновиков {д["черновиков"]})')
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
