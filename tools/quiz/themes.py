"""Темы Мусабаки из уже собранного контента приложения (детерминированно, без сети, без LLM) — для tools/quiz/build_quiz.py.

Владелец 01.12.2026: «Соревнования есть — Мусабака. Туда нужно добавить побольше данных: 99 имён Аллаха, потом информацию
про мечети… А то там только Коран». Вопросы берутся ТОЛЬКО из данных приложения — ничего не придумывается о религии:
  names    — 99 имён Аллаха: content/names/names.json (значения, произношение) + собранный app/public/names/names.<хэш>.json
             (арабское имя, вырезанное посимвольно из ат-Тирмизи № 3507); «что означает имя…» и «какое имя означает…»;
             варианты — другие имена того же перечня, БЕЗ близких по смыслу (ГРУППЫ_ИМЁН и общие слова значений);
  farz     — «40 парыз» (content/farz/farz40.json): «что относится к группе…» (варианты — пункты заведомо других групп,
             ДАЛЁКИЕ_ГРУППЫ) и число пунктов там, где оно однозначно (ислам — 5, ғұсыл — 3);
  namaz    — «Учимся намазу» (content/namaz/namaz.json; вопросы о ракаатах и фардах — в build_quiz.вопросы_намаза):
             смысл коротких формул (перевод из раздела) и порядок шагов намаза в 2 ракаата;
  umra     — «Умра» (content/umra/umra.json): порядок обрядов и числа/места из названий и кратких описаний шагов —
             каждый ответ сверяется: его ru-строка-основание должна стоять в umra.json (иначе ошибка сборки);
  zakat    — правила калькулятора закята (app/src/screens/ZakatScreen.tsx «Как считаем», app/src/zakat/calc.ts) — так же
             со сверкой строки-основания в исходнике;
  alphabet — арабский алфавит (content/letters.json): название буквы, буква по названию, «сёстры по точкам»
             (группаНачертания), буквы, которые не соединяются со следующей (соединяетсяСлева).
Всё — ЧЕРНОВИК (правило 11: шаблоны вопросов новые; исходные разделы тоже черновики): в рейтинговые раунды не идут, играются
  как «тренировка по теме» с плашкой «Черновик» (server/quiz.py). kk, uz, en — черновик для редактора-носителя.
Исламский календарь (месяцы хиджры) — не делаем: названий месяцев в данных приложения нет.
Контракт: вопросы_тем(корень) -> (список вопросов банка, {имя источника: sha256}); вопрос банка — как в build_quiz.py плюс
  «тема» и «ист» ({язык: подпись источника внутри приложения}).
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import random
import re

ЯЗ = ('ru', 'kk', 'uz', 'en')


class ОшибкаТемы(Exception):
    pass


def _сл(id_: str) -> random.Random:
    return random.Random(int(hashlib.sha256(id_.encode()).hexdigest()[:16], 16))


def _sha(путь: pathlib.Path) -> str:
    return hashlib.sha256(путь.read_bytes()).hexdigest()


def _вопрос(ид: str, вид: str, тема: str, источник: str, сложность: int, ист: dict, т: dict) -> dict:
    return {'id': ид, 'вид': вид, 'тема': тема, 'источник': источник, 'черновик': True, 'сложность': сложность,
            'ист': ист, 'т': т}


def _кавычки(с: str) -> str:
    return с.rstrip('.').strip()


# ───────────────────────────── 99 имён ─────────────────────────────
ИСТ_ИМЁН = {'ru': 'AI Ustaz → 99 имён Аллаха (перечень ат-Тирмизи № 3507; значения — черновик)',
            'kk': 'AI Ustaz → Аллаһтың 99 есімі (ат-Тирмизи № 3507; мағыналары — жоба)',
            'uz': 'AI Ustaz → Allohning 99 ismi (at-Termiziy № 3507; maʼnolari — qoralama)',
            'en': 'AI Ustaz → 99 Names of Allah (at-Tirmidhi no. 3507; meanings are a draft)'}
Ш_ИМЁН = {
    'names-meaning': {'ru': 'Что означает имя Аллаха «{п}»?', 'kk': '«{п}» есімінің мағынасы қандай?',
                      'uz': '«{п}» ismining maʼnosi nima?', 'en': 'What does the name of Allah “{п}” mean?'},
    'names-by-meaning': {'ru': 'Какое из имён Аллаха означает «{з}»?', 'kk': 'Аллаһтың қай есімінің мағынасы — «{з}»?',
                         'uz': 'Allohning qaysi ismi «{з}» maʼnosini bildiradi?', 'en': 'Which name of Allah means “{з}”?'},
}
# Близкие по смыслу имена не бывают отвлекателями друг для друга («однозначно неверные» варианты): милость, прощение,
# творение, власть, сила, величие, знание, видение и наблюдение, счёт, удел, справедливость, вечность, путь, кротость,
# святость и мир, охрана и покровительство, жизнь и смерть, удержание, вред и польза.
ГРУППЫ_ИМЁН = (
    {2, 3, 83, 48, 79}, {15, 35, 82, 80}, {12, 13, 14, 95, 59}, {4, 84, 77, 16, 56, 53}, {9, 54, 55, 69, 70, 16, 10, 25},
    {11, 34, 38, 42, 49, 66, 37, 78, 85, 57, 24}, {20, 32, 31}, {8, 28, 44, 51, 27, 58, 41}, {18, 40, 89, 17, 43},
    {29, 30, 86, 81, 19}, {63, 64, 68, 96, 74, 73, 65, 88}, {94, 98}, {33, 99}, {5, 6, 7}, {39, 8, 53, 56},
    {61, 62, 50, 60, 59}, {21, 90}, {91, 92},
)
# Известные имена (чаще всего звучат в Коране, дуа и зикрах; их учат первыми) — вопросы по ним легче.
ИЗВЕСТНЫЕ_ИМЕНА = frozenset({2, 3, 4, 5, 6, 9, 12, 15, 18, 20, 27, 28, 35, 43, 47, 48, 63, 64, 67, 68, 80, 93})
_СЛУЖЕБНЫЕ = frozenset({'всего', 'всему', 'всех', 'всеми', 'своей', 'своим', 'которому', 'которого', 'нуждающийся',
                        'the', 'and', 'all', 'everything', 'over', 'who', 'whom'})


def _основы(текст: str) -> set[str]:
    return {с[:5] for с in re.findall(r'[a-zа-яё]+', текст.lower()) if len(с) >= 5 and с not in _СЛУЖЕБНЫЕ}


def _близки(а: dict, б: dict) -> bool:
    if any(а['номер'] in г and б['номер'] in г for г in ГРУППЫ_ИМЁН):
        return True
    return any(_основы(а['значение'][я]) & _основы(б['значение'][я]) for я in ('ru', 'en'))


def вопросы_имён(корень: pathlib.Path) -> tuple[list[dict], dict]:
    исходник = корень / 'content' / 'names' / 'names.json'
    собранные = sorted((корень / 'app' / 'public' / 'names').glob('names.*.json'))
    if len(собранные) != 1:
        raise ОшибкаТемы('app/public/names: нужен ровно один names.<хэш>.json — python3 -I -B tools/names/build_names.py')
    имена_и = json.loads(исходник.read_bytes())['имена']
    имена = json.loads(собранные[0].read_bytes())['имена']
    if len(имена) != 99 or [и['номер'] for и in имена] != list(range(1, 100)):
        raise ОшибкаТемы('names: не 99 имён по порядку')
    for и, и0 in zip(имена, имена_и):  # собранный файл = свежим значениям (иначе пересобрать раздел имён)
        if и['значение'] != {я: и0['значение'][я] for я in и['значение']} or и['произношение'] != {я: и0['произношение'][я] for я in и['произношение']}:
            raise ОшибкаТемы(f'names: имя {и["номер"]} в app/public/names не совпадает с content/names/names.json — пересоберите')
    итог: list[dict] = []
    for и in имена[1:]:  # «Аллах» (№ 1) — значение содержит само имя: не спрашиваем
        н = и['номер']
        if any(и['произношение'][я].lower() in и['значение'][я].lower() for я in ЯЗ):
            continue
        можно = [д for д in имена[1:] if д['номер'] != н and not _близки(и, д)]
        известное = н in ИЗВЕСТНЫЕ_ИМЕНА
        for вид in ('names-meaning', 'names-by-meaning'):
            ид = f'q.{вид}.{н}'
            сл = _сл(ид)
            другие = сл.sample(можно, 3)
            т = {}
            for я in ЯЗ:
                if вид == 'names-meaning':
                    т[я] = {'q': Ш_ИМЁН[вид][я].replace('{п}', и['произношение'][я]), 'ar': и['ar'],
                            'o': [в['значение'][я] for в in [и, *другие]]}
                else:
                    т[я] = {'q': Ш_ИМЁН[вид][я].replace('{з}', и['значение'][я]),
                            'o': [{'t': в['произношение'][я], 'ar': в['ar']} for в in [и, *другие]]}
            сложность = (1 if известное else 2) if вид == 'names-meaning' else (2 if известное else 3)
            итог.append(_вопрос(ид, вид, 'names', f'names:{собранные[0].name}', сложность, ИСТ_ИМЁН, т))
    return итог, {'names': _sha(исходник), 'names-built': _sha(собранные[0])}


# ───────────────────────────── 40 парыз ─────────────────────────────
ИСТ_ПАРЫЗ = {'ru': 'AI Ustaz → 40 парыз (ханафитский мазхаб; черновик)', 'kk': 'AI Ustaz → 40 парыз (ханафи мәзһабы; жоба)',
             'uz': 'AI Ustaz → 40 farz (hanafiy mazhabi; qoralama)', 'en': 'AI Ustaz → 40 fard (Hanafi school; draft)'}
Ш_ПАРЫЗ = {'ru': 'Что из этого относится к парызам: «{г}»?', 'kk': 'Мыналардың қайсысы «{г}» тобына жатады?',
           'uz': 'Quyidagilardan qaysi biri «{г}» guruhiga kiradi?', 'en': 'Which of these belongs to the fard of “{г}”?'}
Ш_ЧИСЛО_ПАРЫЗ = {'ru': 'Сколько парызов в группе «{г}» (40 парыз)?', 'kk': '«{г}» тобында неше парыз бар (40 парыз)?',
                 'uz': '«{г}» guruhida nechta farz bor (40 farz)?', 'en': 'How many fard are in the “{г}” group (40 fard)?'}
# Отвлекатели — только из групп, с которыми спутать нельзя (иман и ислам между собой — нельзя: у ханафитов
# шахада связана с иманом; дәрет/ғұсыл/тәйәммум между собой — нельзя: «умыть лицо» есть и в ғұсыле; условия намаза
# — только против столпов и наоборот, как и разделено в самом «40 парыз»).
ДАЛЁКИЕ_ГРУППЫ = {
    'иман': ('дәрет', 'ғұсыл', 'тәйәммум', 'рүкін'), 'ислам': ('дәрет', 'ғұсыл', 'тәйәммум', 'рүкін'),
    'дәрет': ('иман', 'ислам', 'рүкін'), 'ғұсыл': ('иман', 'ислам', 'рүкін'), 'тәйәммум': ('иман', 'ислам', 'рүкін'),
    'шарт': ('рүкін',), 'рүкін': ('шарт',),
}
СЛОЖНОСТЬ_ГРУПП = {'иман': 1, 'ислам': 1, 'дәрет': 2, 'ғұсыл': 2, 'тәйәммум': 3, 'шарт': 3, 'рүкін': 3}
ЧИСЛА_ПАРЫЗ = {'ислам': ((3, 4, 6), 1), 'ғұсыл': ((2, 4, 5), 2)}   # однозначно у ханафитов; иман (6 или 7) и тәйәммум — нет
МАКС_ПАРЫЗ = 30


def вопросы_парыз(корень: pathlib.Path) -> tuple[list[dict], dict]:
    путь = корень / 'content' / 'farz' / 'farz40.json'
    д = json.loads(путь.read_bytes())
    группы: dict[str, dict] = {}
    for г in д['группы']:
        if 'подгруппы' in г:
            for п in г['подгруппы']:
                ключ = {'шарты': 'шарт', 'рукны': 'рүкін'}.get(п['id'], п['id'])
                группы[ключ] = {'название': {я: f'{г["название"][я]}: {п["название"][я]}' for я in ЯЗ}, 'пункты': п['пункты']}
        else:
            группы[г['id']] = {'название': г['название'], 'пункты': г['пункты']}
    if set(группы) != set(ДАЛЁКИЕ_ГРУППЫ):
        raise ОшибкаТемы(f'farz40.json: группы {sorted(группы)} ≠ ожидаемым {sorted(ДАЛЁКИЕ_ГРУППЫ)} — проверьте ДАЛЁКИЕ_ГРУППЫ')
    сколько: dict[str, int] = {}
    for г in группы.values():
        for п in г['пункты']:
            сколько[п['ru']] = сколько.get(п['ru'], 0) + 1
    итог: list[dict] = []
    for ключ, (неверные, сложность) in ЧИСЛА_ПАРЫЗ.items():
        г = группы[ключ]
        число = len(г['пункты'])
        ид = f'q.farz-count.{ключ}'
        итог.append(_вопрос(ид, 'farz-count', 'farz', f'farz:{д.get("версия")}', сложность, ИСТ_ПАРЫЗ,
                            {я: {'q': Ш_ЧИСЛО_ПАРЫЗ[я].replace('{г}', г['название'][я]), 'o': [str(з) for з in (число, *неверные)]} for я in ЯЗ}))
    # Пункты по кругу из всех групп, чтобы при ограничении МАКС_ПАРЫЗ остались все группы.
    очереди = {к: [п for п in г['пункты'] if сколько[п['ru']] == 1] for к, г in группы.items()}
    порядок: list[tuple[str, int, dict]] = []
    шаг = 0
    while any(очереди.values()):
        for к in группы:
            if очереди[к]:
                порядок.append((к, шаг, очереди[к].pop(0)))
        шаг += 1
    for ключ, номер, пункт in порядок[:МАКС_ПАРЫЗ - len(итог)]:
        ид = f'q.farz-item.{ключ}.{номер + 1}'
        сл = _сл(ид)
        чужие = [п for к in ДАЛЁКИЕ_ГРУППЫ[ключ] for п in группы[к]['пункты'] if сколько[п['ru']] == 1]
        другие = сл.sample(чужие, 3)
        итог.append(_вопрос(ид, 'farz-item', 'farz', f'farz:{д.get("версия")}', СЛОЖНОСТЬ_ГРУПП[ключ], ИСТ_ПАРЫЗ,
                            {я: {'q': Ш_ПАРЫЗ[я].replace('{г}', группы[ключ]['название'][я]), 'o': [п[я] for п in [пункт, *другие]]} for я in ЯЗ}))
    return итог, {'farz': _sha(путь)}


# ───────────────────────────── Намаз (дополнение) ─────────────────────────────
ИСТ_НАМАЗ = {'ru': 'AI Ustaz → Учимся намазу (ханафитский мазхаб; черновик)', 'kk': 'AI Ustaz → Намаз үйренеміз (ханафи; жоба)',
             'uz': 'AI Ustaz → Namozni oʻrganamiz (hanafiy; qoralama)', 'en': 'AI Ustaz → Learning the prayer (Hanafi; draft)'}
КОРОТКИЕ_ФОРМУЛЫ = ('takbir', 'ruku', 'tasmi', 'tahmid', 'sujud', 'salam')   # только из хадисов (HadeethEnc), не аяты
Ш_ФОРМУЛА = {'ru': 'Что означают слова «{п}»?', 'kk': '«{п}» сөздерінің мағынасы қандай?', 'uz': '«{п}» soʻzlarining maʼnosi nima?',
             'en': 'What do the words “{п}” mean?'}
Ш_ШАГ = {'ru': 'Что идёт в намазе из 2 ракаатов сразу после шага «{ш}»?', 'kk': 'Екі ракағат намазда «{ш}» қадамынан кейін бірден не келеді?',
         'uz': 'Ikki rakatli namozda «{ш}» qadamidan keyin darhol nima keladi?', 'en': 'In a 2-rak‘ah prayer, what comes right after “{ш}”?'}
ШАГОВ_ПОРЯДКА = 8


def вопросы_намаза_доп(корень: pathlib.Path) -> tuple[list[dict], dict]:
    путь = корень / 'content' / 'namaz' / 'namaz.json'
    д = json.loads(путь.read_bytes())
    версия = д.get('версия')
    тексты = {т_['id']: т_ for т_ in д['тексты']}
    итог: list[dict] = []
    формулы = [тексты[к] for к in КОРОТКИЕ_ФОРМУЛЫ]
    for ф in формулы:
        if 'hadeethenc' not in ф['источник']:
            raise ОшибкаТемы(f'namaz: формула {ф["id"]} — не из HadeethEnc')
        ид = f'q.namaz-meaning.{ф["id"]}'
        другие = _сл(ид).sample([х for х in формулы if х is not ф], 3)
        сложность = 3 if ф['id'] in ('ruku', 'sujud') else 2   # «Великий» и «Всевышний» — легко спутать
        итог.append(_вопрос(ид, 'namaz-meaning', 'namaz', f'namaz:{версия}', сложность, ИСТ_НАМАЗ,
                            {я: {'q': Ш_ФОРМУЛА[я].replace('{п}', _кавычки(ф['произношение'][я])),
                                 'o': [_кавычки(х['перевод'][я]) for х in [ф, *другие]]} for я in ЯЗ}))
    шаги = next(р for р in д['разделы'] if р['id'] == 'dva-rakaata')['шаги']
    названия = [ш['заголовок'] for ш in шаги]
    if len({н['ru'] for н in названия}) != len(названия):
        raise ОшибкаТемы('namaz: названия шагов повторяются')
    переходы = list(range(len(шаги) - 1))
    выбор = sorted(_сл('q.namaz-step').sample(переходы, ШАГОВ_ПОРЯДКА))
    for и in выбор:
        ид = f'q.namaz-step.{и + 1}'
        сл = _сл(ид)
        прочие = [н for к, н in enumerate(названия) if к not in (и, и + 1)]
        другие = сл.sample(прочие, 3)
        итог.append(_вопрос(ид, 'namaz-step', 'namaz', f'namaz:{версия}', 2, ИСТ_НАМАЗ,
                            {я: {'q': Ш_ШАГ[я].replace('{ш}', названия[и][я]), 'o': [н[я] for н in [названия[и + 1], *другие]]} for я in ЯЗ}))
    return итог, {}


# ───────────────────────────── Умра ─────────────────────────────
ИСТ_УМРЫ = {'ru': 'AI Ustaz → Умра (ханафитский мазхаб; черновик)', 'kk': 'AI Ustaz → Умра (ханафи; жоба)',
            'uz': 'AI Ustaz → Umra (hanafiy; qoralama)', 'en': 'AI Ustaz → Umrah (Hanafi; draft)'}
Ш_ОБРЯД = {'ru': 'Какой обряд умры идёт после шага «{ш}»?', 'kk': 'Умрада «{ш}» қадамынан кейін қай рәсім келеді?',
           'uz': 'Umrada «{ш}» qadamidan keyin qaysi amal keladi?', 'en': 'In umrah, which rite comes after “{ш}”?'}
Ш_ПЕРВЫЙ = {'ru': 'С какого обряда начинается умра?', 'kk': 'Умра қай рәсімнен басталады?', 'uz': 'Umra qaysi amaldan boshlanadi?',
            'en': 'Which rite does umrah begin with?'}


def _ч(*з):
    return dict(zip(ЯЗ, з))


# (id, сложность, основание — ru-строка, которая должна стоять в umra.json, вопрос, верный, 3 неверных)
ФАКТЫ_УМРЫ = (
    ('tawaf-circuits', 1, '7 кругов', _ч('Сколько кругов в тавафе?', 'Тауапта неше айналым бар?', 'Tavofda nechta aylanish bor?', 'How many circuits are there in tawaf?'),
     _ч('7', '7', '7', '7'), (_ч('3', '3', '3', '3'), _ч('5', '5', '5', '5'), _ч('10', '10', '10', '10'))),
    ('sai-laps', 1, '7 проходов', _ч('Сколько проходов между Сафой и Марвой в са‘й?', 'Сафа мен Марва арасындағы сағиде неше рет жүреді?',
                                     'Safo va Marva orasidagi saʼyda necha marta yuriladi?', 'How many laps between as-Safa and al-Marwah are there in sa‘y?'),
     _ч('7', '7', '7', '7'), (_ч('3', '3', '3', '3'), _ч('5', '5', '5', '5'), _ч('10', '10', '10', '10'))),
    ('maqam-rakat', 2, '2 ракаата за Макамом', _ч('Сколько ракаатов совершают за Макамом Ибрахима после тавафа?', 'Тауаптан кейін Ибраһим мақамының артында неше ракағат оқылады?',
                                                  'Tavofdan keyin Maqomi Ibrohim ortida necha rakat oʻqiladi?', 'How many rak‘ahs are prayed behind the Station of Ibrahim after tawaf?'),
     _ч('2', '2', '2', '2'), (_ч('1', '1', '1', '1'), _ч('3', '3', '3', '3'), _ч('4', '4', '4', '4'))),
    ('tawaf-side', 2, 'Кааба слева', _ч('С какой стороны от вас Кааба во время тавафа?', 'Тауап кезінде Қағба қай жағыңызда болады?',
                                        'Tavof paytida Kaʼba qaysi tomoningizda boʻladi?', 'On which side of you is the Kaaba during tawaf?'),
     _ч('Слева', 'Сол жағында', 'Chap tomonda', 'On the left'),
     (_ч('Справа', 'Оң жағында', 'Oʻng tomonda', 'On the right'), _ч('Впереди', 'Алдында', 'Oldinda', 'In front'), _ч('Позади', 'Артында', 'Orqada', 'Behind'))),
    ('tawaf-start', 2, 'от Чёрного камня до Чёрного камня', _ч('С какого места начинается и где заканчивается каждый круг тавафа?', 'Тауаптың әр айналымы қай жерден басталып, қай жерде бітеді?',
                                                                 'Tavofning har bir aylanishi qayerdan boshlanib, qayerda tugaydi?', 'Where does each circuit of tawaf begin and end?'),
     _ч('У Чёрного камня', 'Қара тастың тұсында', 'Qora tosh roʻparasida', 'At the Black Stone'),
     (_ч('У Макама Ибрахима', 'Ибраһим мақамының тұсында', 'Maqomi Ibrohim oldida', 'At the Station of Ibrahim'),
      _ч('У Йеменского угла', 'Йемен бұрышының тұсында', 'Yaman burchagi oldida', 'At the Yemeni Corner'),
      _ч('У источника Замзам', 'Зәмзәм бұлағының тұсында', 'Zamzam bulogʻi oldida', 'At the Zamzam well'))),
    ('sai-start', 2, 'Сафа → Марва — 1', _ч('С какого холма начинают са‘й?', 'Сағи қай төбеден басталады?', 'Saʼy qaysi tepalikdan boshlanadi?', 'Which hill does sa‘y start from?'),
     _ч('С Сафы', 'Сафадан', 'Safodan', 'From as-Safa'),
     (_ч('С Марвы', 'Марвадан', 'Marvadan', 'From al-Marwah'), _ч('От Макама Ибрахима', 'Ибраһим мақамынан', 'Maqomi Ibrohimdan', 'From the Station of Ibrahim'),
      _ч('От Чёрного камня', 'Қара тастан', 'Qora toshdan', 'From the Black Stone'))),
    ('sai-end', 2, 'седьмой заканчивается на Марве', _ч('Где заканчивается седьмой проход са‘й?', 'Сағидің жетінші жүрісі қай жерде бітеді?',
                                                         'Saʼyning yettinchi yurishi qayerda tugaydi?', 'Where does the seventh lap of sa‘y end?'),
     _ч('На Марве', 'Марвада', 'Marvada', 'On al-Marwah'),
     (_ч('На Сафе', 'Сафада', 'Safoda', 'On as-Safa'), _ч('У Чёрного камня', 'Қара тастың тұсында', 'Qora tosh roʻparasida', 'At the Black Stone'),
      _ч('У Макама Ибрахима', 'Ибраһим мақамының тұсында', 'Maqomi Ibrohim oldida', 'At the Station of Ibrahim'))),
    ('ihram-cloths', 2, 'два несшитых покрывала', _ч('Сколько несшитых покрывал у мужчины в ихраме?', 'Ихрамдағы ер адамда неше тігілмеген мата болады?',
                                                     'Ehromdagi erkakda nechta tikilmagan mato boʻladi?', 'How many unstitched sheets does a man wear in ihram?'),
     _ч('2', '2', '2', '2'), (_ч('1', '1', '1', '1'), _ч('3', '3', '3', '3'), _ч('4', '4', '4', '4'))),
    ('talbiya', 2, 'Тальбия', _ч('Что произносят, вступив в ихрам (после намерения)?', 'Ихрамға кіргенде (ниеттен кейін) не айтылады?',
                                 'Ehromga kirganda (niyatdan keyin) nima aytiladi?', 'What is said on entering ihram (after the intention)?'),
     _ч('Тальбию', 'Талбия', 'Talbiya', 'The talbiyah'),
     (_ч('Ташаххуд', 'Тәшәһһуд', 'Tashahhud', 'The tashahhud'), _ч('Тасми‘', 'Тасмиғ', 'Tasmiʼ', 'The tasmi‘'), _ч('Салам', 'Сәлем', 'Salom', 'The salam'))),
    ('black-stone', 2, 'У Чёрного камня — такбир', _ч('Что говорят у Чёрного камня в начале каждого круга тавафа?', 'Тауаптың әр айналымының басында Қара тастың тұсында не айтылады?',
                                                       'Tavofning har bir aylanishi boshida Qora tosh roʻparasida nima aytiladi?', 'What is said at the Black Stone at the start of each circuit of tawaf?'),
     _ч('Такбир «Аллаху акбар»', 'Тәкбір «Аллаһу әкбар»', 'Takbir «Allohu akbar»', 'The takbir “Allahu akbar”'),
     (_ч('Тальбию', 'Талбия', 'Talbiya', 'The talbiyah'), _ч('Ташаххуд', 'Тәшәһһуд', 'Tashahhud', 'The tashahhud'), _ч('Салам', 'Сәлем', 'Salom', 'The salam'))),
)


def вопросы_умры(корень: pathlib.Path) -> tuple[list[dict], dict]:
    путь = корень / 'content' / 'umra' / 'umra.json'
    д = json.loads(путь.read_bytes())
    версия = д.get('версия')
    весь_ru = json.dumps(д, ensure_ascii=False)
    шаги = [ш['название'] for ш in д['шаги']]
    итог: list[dict] = []
    итог.append(_вопрос('q.umra-first', 'umra-order', 'umra', f'umra:{версия}', 1, ИСТ_УМРЫ,
                        {я: {'q': Ш_ПЕРВЫЙ[я], 'o': [ш[я] for ш in [шаги[0], *_сл('q.umra-first').sample(шаги[1:], 3)]]} for я in ЯЗ}))
    for и in range(len(шаги) - 1):
        ид = f'q.umra-order.{и + 1}'
        другие = _сл(ид).sample([ш for к, ш in enumerate(шаги) if к not in (и, и + 1)], 3)
        итог.append(_вопрос(ид, 'umra-order', 'umra', f'umra:{версия}', 2, ИСТ_УМРЫ,
                            {я: {'q': Ш_ОБРЯД[я].replace('{ш}', шаги[и][я]), 'o': [ш[я] for ш in [шаги[и + 1], *другие]]} for я in ЯЗ}))
    for ключ, сложность, основание, вопрос, верный, неверные in ФАКТЫ_УМРЫ:
        if основание not in весь_ru:
            raise ОшибкаТемы(f'umra: основание «{основание}» вопроса {ключ} не найдено в umra.json — вопрос устарел')
        итог.append(_вопрос(f'q.umra-fact.{ключ}', 'umra-fact', 'umra', f'umra:{версия}', сложность, ИСТ_УМРЫ,
                            {я: {'q': вопрос[я], 'o': [в[я] for в in [верный, *неверные]]} for я in ЯЗ}))
    return итог, {'umra': _sha(путь)}


# ───────────────────────────── Закят ─────────────────────────────
ИСТ_ЗАКЯТА = {'ru': 'AI Ustaz → Закят → «Как считаем» (ханафитский мазхаб; черновик)', 'kk': 'AI Ustaz → Зекет → «Қалай есептейміз» (ханафи; жоба)',
              'uz': 'AI Ustaz → Zakot → «Qanday hisoblaymiz» (hanafiy; qoralama)', 'en': 'AI Ustaz → Zakat → “How we calculate” (Hanafi; draft)'}
ДОМ = _ч('Свой дом', 'Өз үйіңіз', 'Oʻz uyingiz', 'Your own home')
МАШИНА = _ч('Машина для себя', 'Өзіңізге арналған көлік', 'Oʻzingiz uchun mashina', 'A car for personal use')
ВЕЩИ = _ч('Домашние вещи и одежда', 'Үй заттары мен киім', 'Uy anjomlari va kiyim', 'Household items and clothing')
НАЛИЧНЫЕ = _ч('Наличные', 'Қолма-қол ақша', 'Naqd pul', 'Cash')
СЧЕТА = _ч('Деньги на картах и счетах', 'Карталар мен шоттардағы ақша', 'Karta va hisoblardagi pul', 'Money on cards and in accounts')
ТОВАРЫ = _ч('Товары для продажи', 'Сатуға арналған тауарлар', 'Sotish uchun tovarlar', 'Goods for sale')
ЗОЛОТО = _ч('Золото и серебро, в том числе украшения, которые носят', 'Алтын мен күміс, оның ішінде тағылатын әшекейлер',
            'Oltin va kumush, jumladan taqiladigan zargarlik buyumlari', 'Gold and silver, including jewellery that is worn')
ТЕРМИНЫ = {'нисаб': _ч('Нисаб', 'Нисап', 'Nisob', 'Nisab'), 'хауль': _ч('Хауль', 'Хауль', 'Havl', 'Hawl'),
           'ихрам': _ч('Ихрам', 'Ихрам', 'Ehrom', 'Ihram'), 'кыям': _ч('Кыям', 'Қиям', 'Qiyom', 'Qiyam')}
ФАКТЫ_ЗАКЯТА = (
    ('share', 1, '2,5 % (одна сороковая)', _ч('Какую долю имущества отдают как закят?', 'Мүліктің қандай үлесі зекетке беріледі?',
                                              'Mulkning qancha qismi zakot sifatida beriladi?', 'What share of wealth is given as zakat?'),
     _ч('2,5 % (одна сороковая)', '2,5 % (қырықтан бір)', '2,5 % (qirqdan bir)', '2.5% (one fortieth)'),
     (_ч('5 %', '5 %', '5 %', '5%'), _ч('10 %', '10 %', '10 %', '10%'), _ч('20 %', '20 %', '20 %', '20%'))),
    ('nisab-gold', 2, '85 г золота', _ч('Нисаб по золоту — это…', 'Алтын бойынша нисап — бұл…', 'Oltin boʻyicha nisob — bu…', 'The gold nisab is…'),
     _ч('85 г золота', '85 г алтын', '85 g oltin', '85 g of gold'),
     (_ч('50 г золота', '50 г алтын', '50 g oltin', '50 g of gold'), _ч('150 г золота', '150 г алтын', '150 g oltin', '150 g of gold'),
      _ч('300 г золота', '300 г алтын', '300 g oltin', '300 g of gold'))),
    ('nisab-silver', 3, '595 г серебра', _ч('Нисаб по серебру — это…', 'Күміс бойынша нисап — бұл…', 'Kumush boʻyicha nisob — bu…', 'The silver nisab is…'),
     _ч('595 г серебра', '595 г күміс', '595 g kumush', '595 g of silver'),
     (_ч('300 г серебра', '300 г күміс', '300 g kumush', '300 g of silver'), _ч('1 000 г серебра', '1 000 г күміс', '1 000 g kumush', '1,000 g of silver'),
      _ч('2 000 г серебра', '2 000 г күміс', '2 000 g kumush', '2,000 g of silver'))),
    ('hawl', 1, 'прошёл лунный год (хауль', _ч('Сколько времени должно пройти, после того как имущество достигло нисаба?', 'Мүлік нисапқа жеткен соң қанша уақыт өтуі керек?',
                                              'Mulk nisobga yetgandan keyin qancha vaqt oʻtishi kerak?', 'How much time must pass after wealth reaches the nisab?'),
     _ч('Лунный год (хауль)', 'Бір қамари жыл (хауль)', 'Bir qamariy yil (havl)', 'One lunar year (hawl)'),
     (_ч('Один месяц', 'Бір ай', 'Bir oy', 'One month'), _ч('Одна неделя', 'Бір апта', 'Bir hafta', 'One week'), _ч('Три года', 'Үш жыл', 'Uch yil', 'Three years'))),
    ('hawl-days', 3, 'около 354 дней', _ч('Сколько примерно дней в лунном году (хауль)?', 'Қамари жылда (хауль) шамамен неше күн бар?',
                                          'Qamariy yilda (havl) taxminan necha kun bor?', 'About how many days are in a lunar year (hawl)?'),
     _ч('Около 354', 'Шамамен 354', 'Taxminan 354', 'About 354'),
     (_ч('Около 300', 'Шамамен 300', 'Taxminan 300', 'About 300'), _ч('Ровно 365', 'Дәл 365', 'Roppa-rosa 365', 'Exactly 365'), _ч('Около 400', 'Шамамен 400', 'Taxminan 400', 'About 400'))),
    ('term-nisab', 1, 'Нисаб — наименьшая сумма', _ч('Как называется наименьшая сумма, с которой платят закят?', 'Зекет төленетін ең аз мөлшер қалай аталады?',
                                                      'Zakot toʻlanadigan eng kam miqdor qanday ataladi?', 'What is the minimum amount on which zakat is due called?'),
     ТЕРМИНЫ['нисаб'], (ТЕРМИНЫ['хауль'], ТЕРМИНЫ['ихрам'], ТЕРМИНЫ['кыям'])),
    ('term-hawl', 2, 'лунный год (хауль', _ч('Как называется лунный год, который должен пройти для закята?', 'Зекет үшін өтуі тиіс қамари жыл қалай аталады?',
                                             'Zakot uchun oʻtishi kerak boʻlgan qamariy yil qanday ataladi?', 'What is the lunar year that must pass for zakat called?'),
     ТЕРМИНЫ['хауль'], (ТЕРМИНЫ['нисаб'], ТЕРМИНЫ['ихрам'], ТЕРМИНЫ['кыям'])),
    ('debts', 2, 'Вычитаем: ваши долги, которые нужно отдать сейчас', _ч('Что вычитают из имущества при расчёте закята?', 'Зекетті есептегенде мүліктен не шегеріледі?',
                                                                         'Zakotni hisoblashda mulkdan nima ayiriladi?', 'What is deducted from wealth when calculating zakat?'),
     _ч('Ваши долги, которые нужно отдать сейчас', 'Қазір қайтаруға тиіс қарызыңыз', 'Hozir qaytarishingiz kerak boʻlgan qarzlaringiz', 'Your debts that must be repaid now'),
     (НАЛИЧНЫЕ, ТОВАРЫ, СЧЕТА)),
    ('not-home', 1, 'Не считаем: свой дом', _ч('Что из этого НЕ входит в имущество для закята?', 'Мыналардың қайсысы зекет мүлкіне КІРМЕЙДІ?',
                                               'Quyidagilardan qaysi biri zakot mulkiga KIRMAYDI?', 'Which of these is NOT counted for zakat?'),
     ДОМ, (НАЛИЧНЫЕ, СЧЕТА, ТОВАРЫ)),
    ('not-car', 2, 'машину для себя', _ч('Что из этого не облагается закятом?', 'Мыналардың қайсысынан зекет берілмейді?',
                                         'Quyidagilardan qaysi biridan zakot berilmaydi?', 'Which of these is not subject to zakat?'),
     МАШИНА, (ТОВАРЫ, НАЛИЧНЫЕ, СЧЕТА)),
    ('not-things', 2, 'домашние вещи и одежду', _ч('Что из этого не учитывают при расчёте закята?', 'Зекетті есептегенде мыналардың қайсысы ескерілмейді?',
                                                   'Zakotni hisoblashda quyidagilardan qaysi biri hisobga olinmaydi?', 'Which of these is left out when calculating zakat?'),
     ВЕЩИ, (СЧЕТА, ТОВАРЫ, НАЛИЧНЫЕ)),
    ('gold-worn', 3, 'в том числе украшения, которые носят', _ч('Что входит в имущество для закята (ханафитский мазхаб)?', 'Зекет мүлкіне не кіреді (ханафи мәзһабы)?',
                                                                'Zakot mulkiga nima kiradi (hanafiy mazhabi)?', 'What is counted for zakat (Hanafi school)?'),
     ЗОЛОТО, (ДОМ, МАШИНА, ВЕЩИ)),
    ('goods', 2, 'товары для продажи по рыночной цене', _ч('Что из этого входит в имущество для закята?', 'Мыналардың қайсысы зекет мүлкіне кіреді?',
                                                           'Quyidagilardan qaysi biri zakot mulkiga kiradi?', 'Which of these is counted for zakat?'),
     ТОВАРЫ, (ДОМ, МАШИНА, ВЕЩИ)),
)


def вопросы_закята(корень: pathlib.Path) -> tuple[list[dict], dict]:
    экран = корень / 'app' / 'src' / 'screens' / 'ZakatScreen.tsx'
    счёт = корень / 'app' / 'src' / 'zakat' / 'calc.ts'
    текст = экран.read_text(encoding='utf-8') + счёт.read_text(encoding='utf-8')
    if not re.search(r'НИСАБ_ЗОЛОТО_Г = 85;', текст) or not re.search(r'НИСАБ_СЕРЕБРО_Г = 595;', текст) or 'ДОЛЯ_ЗАКЯТА = 40;' not in текст:
        raise ОшибкаТемы('zakat: в calc.ts изменились нисаб или доля — проверьте вопросы о закяте')
    итог = []
    for ключ, сложность, основание, вопрос, верный, неверные in ФАКТЫ_ЗАКЯТА:
        if основание.lower() not in текст.lower():
            raise ОшибкаТемы(f'zakat: основание «{основание}» вопроса {ключ} не найдено в ZakatScreen.tsx/calc.ts — вопрос устарел')
        итог.append(_вопрос(f'q.zakat.{ключ}', 'zakat-fact', 'zakat', 'zakat:ZakatScreen.tsx', сложность, ИСТ_ЗАКЯТА,
                            {я: {'q': вопрос[я], 'o': [в[я] for в in [верный, *неверные]]} for я in ЯЗ}))
    return итог, {'zakat': hashlib.sha256(текст.encode()).hexdigest()}


# ───────────────────────────── Арабский алфавит ─────────────────────────────
ИСТ_БУКВ = {'ru': 'AI Ustaz → Әліппе: буквы, формы и «сёстры по точкам» (черновик)', 'kk': 'AI Ustaz → Әліппе: әріптер мен нүктелі «қарындастар» (жоба)',
            'uz': 'AI Ustaz → Alifbo: harflar va nuqtali «opa-singillar» (qoralama)', 'en': 'AI Ustaz → Alphabet: letters and “dot sisters” (draft)'}
Ш_БУКВ = {
    'letter-name': {'ru': 'Как называется эта буква?', 'kk': 'Бұл әріп қалай аталады?', 'uz': 'Bu harf qanday ataladi?', 'en': 'What is this letter called?'},
    'letter-glyph': {'ru': 'Какая из этих букв — «{б}»?', 'kk': 'Мына әріптердің қайсысы — «{б}»?', 'uz': 'Quyidagilardan qaysi biri — «{б}»?', 'en': 'Which of these letters is “{б}”?'},
    'letter-sister': {'ru': 'Какая буква пишется так же, как эта, и отличается только точками?',
                      'kk': 'Қай әріп осы әріп сияқты жазылады да, тек нүктелерімен ерекшеленеді?',
                      'uz': 'Qaysi harf shu harf kabi yoziladi va faqat nuqtalari bilan farq qiladi?',
                      'en': 'Which letter has the same shape as this one and differs only in its dots?'},
    'letter-nonjoin': {'ru': 'Какая из этих букв не соединяется со следующей буквой слова?', 'kk': 'Мына әріптердің қайсысы келесі әріппен жалғанбайды?',
                       'uz': 'Quyidagi harflardan qaysi biri keyingi harf bilan qoʻshilmaydi?', 'en': 'Which of these letters does not join the letter after it?'},
}
# «Сёстры» — только группы, у которых отдельные формы совпадают до точек (ب ت ث ن ي и ف ق различаются и формой — не берём).
ГРУППЫ_СЕСТЁР = ('ra-zay', 'dal-dhal', 'sad-dad', 'tta-zza', 'ain-ghain', 'sin-shin', 'jim-hha-kha')
БУКВ_ИМЯ, БУКВ_ЗНАК, БУКВ_СЕСТЁР = 10, 6, 7
ЧАСТЫЕ_БУКВЫ = frozenset({'alif', 'ba', 'ta', 'mim', 'nun', 'lam', 'ra', 'kaf', 'ya', 'waw', 'sin', 'dal'})


def вопросы_букв(корень: pathlib.Path) -> tuple[list[dict], dict]:
    путь = корень / 'content' / 'letters.json'
    все = json.loads(путь.read_bytes())
    буквы = [б for б in все if б.get('вид') == 'буква']
    if len(буквы) != 28:
        raise ОшибкаТемы(f'letters.json: букв {len(буквы)}, нужно 28')
    по_ид = {б['id']: б for б in буквы}
    итог: list[dict] = []

    def добавить(ид, вид, сложность, ar, варианты, подстановка=None):
        т = {}
        for я in ЯЗ:
            з = {'q': Ш_БУКВ[вид][я].replace('{б}', подстановка[я]) if подстановка else Ш_БУКВ[вид][я], 'o': варианты(я)}
            if ar:
                з['ar'] = ar
            т[я] = з
        итог.append(_вопрос(ид, вид, 'alphabet', 'letters.json', сложность, ИСТ_БУКВ, т))

    def отвлекатели(б, сл, n=3):
        сёстры = [д for д in буквы if д is not б and д['группаНачертания'] and д['группаНачертания'] == б['группаНачертания']]
        прочие = [д for д in буквы if д is not б and д not in сёстры]
        сл.shuffle(сёстры)
        выбор = сёстры[:2]
        return выбор + сл.sample(прочие, n - len(выбор))

    порядок = sorted(буквы, key=lambda б: б['порядок'])
    for б in _сл('q.letter-name').sample(порядок, БУКВ_ИМЯ):
        ид = f'q.letter-name.{б["id"]}'
        другие = отвлекатели(б, _сл(ид))
        добавить(ид, 'letter-name', 1 if б['id'] in ЧАСТЫЕ_БУКВЫ else 2, б['знак'], lambda я, б=б, д=другие: [в['название'][я] for в in [б, *д]])
    уже = {в['id'].split('.')[-1] for в in итог}
    for б in _сл('q.letter-glyph').sample([б for б in порядок if б['id'] not in уже], БУКВ_ЗНАК):
        ид = f'q.letter-glyph.{б["id"]}'
        другие = отвлекатели(б, _сл(ид))
        добавить(ид, 'letter-glyph', 2, None, lambda я, б=б, д=другие: [{'ar': в['знак']} for в in [б, *д]], б['название'])
    сёстры = [б for б in порядок if б['группаНачертания'] in ГРУППЫ_СЕСТЁР]
    for б in _сл('q.letter-sister').sample(сёстры, БУКВ_СЕСТЁР):
        ид = f'q.letter-sister.{б["id"]}'
        сл = _сл(ид)
        сестра = сл.choice([д for д in сёстры if д is not б and д['группаНачертания'] == б['группаНачертания']])
        чужие = [д for д in буквы if д['группаНачертания'] != б['группаНачертания']]
        другие = сл.sample(чужие, 3)
        добавить(ид, 'letter-sister', 2, б['знак'], lambda я, с=сестра, д=другие: [{'ar': в['знак']} for в in [с, *д]])
    несоединяемые = [б for б in порядок if not б['соединяетсяСлева']]
    соединяемые = [б for б in порядок if б['соединяетсяСлева']]
    for б in несоединяемые:
        ид = f'q.letter-nonjoin.{б["id"]}'
        другие = _сл(ид).sample(соединяемые, 3)
        добавить(ид, 'letter-nonjoin', 3, None, lambda я, б=б, д=другие: [{'t': в['название'][я], 'ar': в['знак']} for в in [б, *д]])
    if по_ид['alif']['соединяетсяСлева'] or not по_ид['ba']['соединяетсяСлева']:
        raise ОшибкаТемы('letters.json: «соединяетсяСлева» у алифа/ба — неожиданно')
    return итог, {'letters': _sha(путь)}


def знаки_букв(корень: pathlib.Path) -> set[str]:
    """Все арабские строки, которые могут стоять в поле ar вопросов алфавита (знак буквы)."""
    return {б['знак'] for б in json.loads((корень / 'content' / 'letters.json').read_bytes())}


def арабские_имена(корень: pathlib.Path) -> set[str]:
    собранные = sorted((корень / 'app' / 'public' / 'names').glob('names.*.json'))
    return {и['ar'] for п in собранные for и in json.loads(п.read_bytes())['имена']}


def вопросы_тем(корень: pathlib.Path) -> tuple[list[dict], dict]:
    итог: list[dict] = []
    источники: dict = {}
    for сборщик in (вопросы_имён, вопросы_парыз, вопросы_намаза_доп, вопросы_умры, вопросы_закята, вопросы_букв):
        в, и = сборщик(корень)
        итог += в
        источники.update(и)
    return итог, источники
