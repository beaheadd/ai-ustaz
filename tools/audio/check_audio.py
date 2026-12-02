"""Проверка content/audio-sources.json — источники чтения Корана для плеера (решение владельца 19.11.2026).

Запуск:  python3 -I -B tools/audio/check_audio.py [--content ПАПКА]   (её же вызывает tools/check_content.py)
Код возврата: 0 — всё чисто; 1 — есть ошибки.

Контракт для других инструментов: проверить(папка_контента) -> (ошибки: [str], счёт: {что: число}).

Правило 3 CLAUDE.md: Коран звучит только в живых записях кари по договору, без синтеза. Права на записи
аль-Афаси выясняет владелец — до разрешения плеер не играет. Что проверяется (те же образцы — app/src/audio/sources.ts):
  (а) у источника id ([a-z0-9-]), имя кари и атрибуция на ru, kk, uz и en, «разрешено» — строго true или false;
  (б') источник с cdn (владелец 27.11.2026: AlQuran Cloud) — хост из РАЗРЕШЁННЫЕ_CDN, издание, битрейт; база пустая;
  (б) «разрешено: true» — только с датой разрешения (ГГГГ-ММ-ДД), непустыми условиями и базой — путём на СВОЁМ домене
      (/aiustaz-audio/…: с «/», без схемы, «..», «//», не внутри /aiustaz/ — это сборка, аудио в ней нет);
      «разрешено: false» — база пустая (файлов нет, плеер ничего не запрашивает);
  (в) шаблон имени файла с {sura3} и {aya3} (.mp3/.m4a/.ogg/.opus), бисмилла — null или имя файла;
  (г) в данных нет внешних адресов (://);
  (д) в репозитории приложения нет аудиофайлов Корана: ни одного аудиофайла в app/public, app/src и content
      (файлы чтения лежат только на сервере своего домена, вне сборки и git). Исключение — азан уведомлений о намазе
      (владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза»): content/sounds/adhan.* и
      takbir.* (ogg, mp3, wav, m4a, caf) — живой муэдзин, не Коран; только файл, записанный в content/sounds/sources.json
      «файлы» с тем же sha256, автором и лицензией (полная проверка — ios-app/scripts/check-ios.mjs, twa/ci/twa-ci.mjs);
  (е) произношение зикров и дуа умры (владелец 30.11.2026): поле «аудио» собранных app/public/dhikr/*.json и
      app/public/umra/*.json — «Хисн»: файл hisn/<n>.mp3 (только имя на своём сервере, без адресов), у записи
      «Хисн» есть аудио, sha256/байт = content/dhikr/audio.json; в content/dhikr/audio.json нет лишних номеров;
      Коран: части — сура/аят в пределах, часть аята — только с изданиями наших чтецов (cdn.издание). Полную сверку
      текста (совпадение с огласовками, слова аята) делают build_dhikr.проверить() и build_umra.проверить();
  (ж) свой кэш CDN (владелец 30.11.2026: «уменьшить время перехода с одного аята на другой… Секунда хватит»): плеер на
      своём домене берёт чтецов CDN через /aiustaz-audio/cdn/quran/audio/<битрейт>/<издание>/<номер>.mp3 (nginx
      batr-world deploy/aiustaz-app.nginx.conf пропускает только битрейт из БИТРЕЙТЫ и издание вида ИЗДАНИЕ — те же
      образцы, иначе nginx ответит 404 и плеер уйдёт на запасной прямой адрес); поля «прокси» и «зеркало» в данных
      запрещены — их подставляет приложение (audio/mirror.ts), а в app/src/audio/mirror.ts путь кэша — ЗЕРКАЛО + '/cdn'.
      Внешние адреса приложения: прямой https://cdn.islamic.network — только CSP media-src (запасной путь и чужой хост).
"""
import hashlib
import json
import pathlib
import re
import sys

КОРЕНЬ = pathlib.Path(__file__).resolve().parent.parent.parent
ИД = re.compile(r'^[a-z0-9-]+$')
БАЗА = re.compile(r'^(?:/[A-Za-z0-9_-]+)+$')
ШАБЛОН = re.compile(r'^(?=.*\{sura3\})(?=.*\{aya3\})[A-Za-z0-9_{}-]+\.(mp3|m4a|ogg|opus)$')
ФАЙЛ_БИСМИЛЛЫ = re.compile(r'^[A-Za-z0-9_-]+\.(mp3|m4a|ogg|opus)$')
ДАТА = re.compile(r'^\d{4}-\d{2}-\d{2}$')
АУДИО = re.compile(r'\.(mp3|m4a|ogg|oga|opus|wav|flac|aac|weba|webm|caf|aiff?)$', re.I)
# Азан уведомлений (не Коран): content/sounds/<имя> — только с записью в content/sounds/sources.json.
ЗВУК_УВЕДОМЛЕНИЯ = re.compile(r'^(adhan|takbir)\.(ogg|mp3|wav|m4a|caf)$')
ГДЕ_НЕТ_АУДИО = ('app/public', 'app/src', 'content')
# CDN с разрешением (владелец 27.11.2026: AlQuran Cloud, учебное использование, стриминг) — тот же список, что
# РАЗРЕШЁННЫЕ_CDN в app/src/audio/sources.ts и media-src в scripts/after-export.mjs.
РАЗРЕШЁННЫЕ_CDN = ('cdn.islamic.network',)
ИЗДАНИЕ = re.compile(r'^[a-z]{2}\.[a-z0-9-]+$')
БИТРЕЙТЫ = (32, 40, 48, 64, 128, 192)


def звук_уведомления(ф, корень):
    """content/sounds/adhan.*|takbir.* с записью в sources.json: тот же sha256, автор, лицензия (без NC/ND), страница."""
    if ф.parent != корень / 'content' / 'sounds' or not ЗВУК_УВЕДОМЛЕНИЯ.match(ф.name):
        return False
    try:
        файлы = json.loads((ф.parent / 'sources.json').read_text(encoding='utf-8')).get('файлы') or []
    except (OSError, ValueError):
        return False
    sha = hashlib.sha256(ф.read_bytes()).hexdigest()
    return any(isinstance(з, dict) and з.get('файл') == ф.name and з.get('sha256') == sha and з.get('автор') and
               isinstance(з.get('лицензия'), str) and not re.search(r'NC|ND', з['лицензия']) and
               (з['лицензия'].startswith('Договор ') or str(з.get('ссылка', '')).startswith('https://'))
               for з in файлы)


def локализованный(з):
    return isinstance(з, dict) and all(isinstance(з.get(я), str) and з[я].strip() for я in ('ru', 'kk', 'uz', 'en'))


def проверить(контент, корень=КОРЕНЬ):
    ошибки, счёт = [], {}

    def ош(где, что):
        ошибки.append(f'audio-sources.json: {где}: {что}')

    файл = pathlib.Path(контент) / 'audio-sources.json'
    if not файл.exists():
        return [f'audio-sources.json: нет файла {файл}'], счёт
    сырой = файл.read_text(encoding='utf-8')
    try:
        данные = json.loads(сырой)
    except json.JSONDecodeError as е:
        return [f'audio-sources.json: JSON не читается: {е}'], счёт
    if '://' in сырой:
        ош('-', 'внешний адрес (://) — база только путь на своём домене, условия — текст без схемы')
    источники = данные.get('источники') if isinstance(данные, dict) else None
    if not isinstance(источники, list) or not источники:
        ош('источники', 'нужен непустой список')
        источники = []
    видел = set()
    for н, и in enumerate(источники):
        где = f'источники[{н}]'
        if not isinstance(и, dict):
            ош(где, 'не объект')
            continue
        ид = и.get('id')
        где = f'источники.{ид}'
        if not (isinstance(ид, str) and ИД.match(ид)):
            ош(где, 'id — латиница в нижнем регистре, цифры, «-»')
        elif ид in видел:
            ош(где, 'id повторяется')
        видел.add(ид)
        if not локализованный(и.get('кари')):
            ош(где, 'нужно имя кари на ru, kk, uz и en')
        if not локализованный(и.get('атрибуция')):
            ош(где, 'нужна атрибуция на ru, kk, uz и en')
        for поле in ('прокси', 'зеркало'):
            if поле in и:
                ош(где, f'поле «{поле}» в данных не задаётся — его подставляет приложение (audio/mirror.ts)')
        cdn = и.get('cdn')
        if cdn is not None:
            if not isinstance(cdn, dict) or cdn.get('хост') not in РАЗРЕШЁННЫЕ_CDN:
                ош(где, f'cdn.хост — только {", ".join(РАЗРЕШЁННЫЕ_CDN)}')
            elif not (isinstance(cdn.get('издание'), str) and ИЗДАНИЕ.match(cdn['издание'])):
                ош(где, f'cdn.издание вида ar.husary, а не {cdn.get("издание")!r}')
            elif cdn.get('битрейт') not in БИТРЕЙТЫ:
                ош(где, f'cdn.битрейт — один из {БИТРЕЙТЫ}')
        if cdn is None and not (isinstance(и.get('шаблон'), str) and ШАБЛОН.match(и['шаблон'])):
            ош(где, f'шаблон — имя файла с {{sura3}} и {{aya3}} (.mp3/.m4a/.ogg/.opus), а не {и.get("шаблон")!r}')
        бисмилла = и.get('бисмилла')
        if бисмилла is not None and not (isinstance(бисмилла, str) and ФАЙЛ_БИСМИЛЛЫ.match(бисмилла)):
            ош(где, f'бисмилла — null или имя файла, а не {бисмилла!r}')
        разрешено = и.get('разрешено')
        база = и.get('база')
        if разрешено not in (True, False):
            ош(где, 'разрешено — true или false')
        if разрешено is True:
            if not (isinstance(и.get('дата_разрешения'), str) and ДАТА.match(и['дата_разрешения'])):
                ош(где, 'разрешено без даты разрешения (ГГГГ-ММ-ДД)')
            if not (isinstance(и.get('условия'), str) and и['условия'].strip()):
                ош(где, 'разрешено без условий договора')
            if cdn is not None:
                if база not in ('', None):
                    ош(где, 'у источника с cdn база пустая')
            elif not (isinstance(база, str) and БАЗА.match(база)):
                ош(где, f'база — путь на своём домене вида /aiustaz-audio/…, а не {база!r}')
            elif база == '/aiustaz' or база.startswith('/aiustaz/'):
                ош(где, 'база внутри /aiustaz/ — это сборка приложения; аудио — вне её (/aiustaz-audio/…)')
            счёт['источников с разрешением'] = счёт.get('источников с разрешением', 0) + 1
        else:
            if база not in ('', None):
                ош(где, 'без разрешения база пустая — файлов нет и плеер ничего не запрашивает')
            счёт['источников без разрешения (не играют)'] = счёт.get('источников без разрешения (не играют)', 0) + 1

    # (ж) свой кэш CDN: путь в приложении совпадает с location nginx /aiustaz-audio/cdn/quran/audio/
    зеркало_ts = корень / 'app' / 'src' / 'audio' / 'mirror.ts'
    if зеркало_ts.exists():
        т = зеркало_ts.read_text(encoding='utf-8')
        if "export const ЗЕРКАЛО = '/aiustaz-audio';" not in т or "export const ПРОКСИ_CDN = ЗЕРКАЛО + '/cdn';" not in т:
            ошибки.append("app/src/audio/mirror.ts: путь своего кэша CDN — '/aiustaz-audio/cdn' (как location nginx aiustaz.pro)")
        else:
            счёт['чтецов CDN через свой кэш'] = sum(1 for и in источники if isinstance(и, dict) and isinstance(и.get('cdn'), dict) and и.get('разрешено') is True)

    # (е) произношение зикров и дуа умры
    издания = {и['cdn']['издание'] for и in источники if isinstance(и, dict) and isinstance(и.get('cdn'), dict) and и.get('разрешено') is True}
    ошибки.extend(проверить_произношение(pathlib.Path(контент), pathlib.Path(корень), издания, счёт))

    # (д) аудиофайлов Корана в репозитории нет
    for п in ГДЕ_НЕТ_АУДИО:
        папка = pathlib.Path(корень) / п
        if not папка.exists():
            continue
        for ф in папка.rglob('*'):
            if ф.is_file() and АУДИО.search(ф.name) and 'node_modules' not in ф.parts:
                if звук_уведомления(ф, pathlib.Path(корень)):
                    счёт['записей азана уведомлений'] = счёт.get('записей азана уведомлений', 0) + 1
                    continue
                ошибки.append(f'аудиофайл в репозитории: {ф.relative_to(корень)} — чтение кари только на сервере своего домена')
        счёт['папок без аудиофайлов'] = счёт.get('папок без аудиофайлов', 0) + 1
    return ошибки, счёт


def проверить_произношение(контент, корень, издания, счёт):
    ошибки = []
    путь_сумм = контент / 'dhikr' / 'audio.json'
    if not путь_сумм.exists():
        return [f'dhikr/audio.json: нет файла {путь_сумм}']
    try:
        суммы = json.loads(путь_сумм.read_text(encoding='utf-8')).get('хисн', {})
    except (json.JSONDecodeError, AttributeError) as е:
        return [f'dhikr/audio.json: не читается: {е}']
    аудио_хисн = set()
    папка_хисн = контент / 'dhikr' / 'hisn-ar'
    for ф in sorted(папка_хисн.glob('*.json')):
        if ф.name == 'husn_ar.json':
            continue
        for записи in json.loads(ф.read_text(encoding='utf-8-sig')).values():
            for з in записи:
                if str(з.get('AUDIO', '')).endswith(f'/ar/{з["ID"]}.mp3'):
                    аудио_хисн.add(з['ID'])
    нужные = set()
    for раздел, ключ in (('dhikr', 'зикры'), ('umra', 'дуа')):
        # dhikr/ — ещё и хадисы листа ⓘ (hadith-<язык>.*.json, 02.12.2026): набор — только dhikr.<хэш>.json.
        файлы = sorted(ф for ф in (корень / 'app' / 'public' / раздел).glob('*.json') if not ф.name.startswith('hadith-'))
        if len(файлы) != 1:
            ошибки.append(f'произношение: в app/public/{раздел} {len(файлы)} файлов, нужен один')
            continue
        сырой = файлы[0].read_text(encoding='utf-8')
        for з in json.loads(сырой).get(ключ, []):
            а = з.get('аудио')
            if а is None:
                continue
            где = f'произношение {раздел} {з.get("id")}'
            if '://' in json.dumps(а, ensure_ascii=False):
                ошибки.append(f'{где}: в поле «аудио» внешний адрес — только имя файла на своём сервере')
            if а.get('вид') == 'хисн':
                н = а.get('хисн')
                if not isinstance(н, int) or а.get('файл') != f'hisn/{н}.mp3' or н not in аудио_хисн:
                    ошибки.append(f'{где}: «Хисн» № {н} — файл hisn/<n>.mp3 и запись с аудио')
                    continue
                нужные.add(н)
                ждём = суммы.get(str(н))
                есть = {к: а[к] for к in ('sha256', 'байт') if к in а}
                if (ждём or {}) != есть:
                    ошибки.append(f'{где}: sha256/байт {есть} ≠ content/dhikr/audio.json {ждём}')
                счёт['произношение: «Хисн»'] = счёт.get('произношение: «Хисн»', 0) + 1
            elif а.get('вид') == 'коран':
                for ч in а.get('части', []):
                    if not (isinstance(ч.get('сура'), int) and 1 <= ч['сура'] <= 114 and isinstance(ч.get('аят'), int) and ч['аят'] >= 1):
                        ошибки.append(f'{где}: часть {ч} — сура 1…114 и аят')
                    if 'слова' in ч and not (ч.get('издания') and set(ч['издания']) <= издания):
                        ошибки.append(f'{где}: часть аята — издания {ч.get("издания")} не из наших чтецов {sorted(издания)}')
                счёт['произношение: Коран'] = счёт.get('произношение: Коран', 0) + 1
            else:
                ошибки.append(f'{где}: вид «{а.get("вид")}» — только «хисн» или «коран» (синтеза нет)')
    лишние = sorted(int(к) for к in суммы if int(к) not in нужные)
    if лишние:
        ошибки.append(f'dhikr/audio.json: номера {лишние} ни у одного зикра или дуа — убрать')
    return ошибки


def main():
    контент = КОРЕНЬ / 'content'
    if '--content' in sys.argv:
        контент = pathlib.Path(sys.argv[sys.argv.index('--content') + 1]).resolve()
    ошибки, счёт = проверить(контент)
    print('Проверка источников чтения (content/audio-sources.json)')
    for к, в in счёт.items():
        print(f'  {к}: {в}')
    if ошибки:
        print(f'ОШИБКИ ({len(ошибки)}):')
        for е in ошибки:
            print('  - ' + е)
        return 1
    print('Итог: ошибок нет.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
