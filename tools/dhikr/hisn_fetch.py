"""Сверка «Хисн аль-муслим» с самим сайтом hisnmuslim.com и сохранение его страниц об условиях (запускает workflow
.github/workflows/aiustaz-hisn-fetch.yml на раннере GitHub: из облачной сессии сайт закрыт).

Владелец 29–30.11.2026 после проверки устазом Харисом: «на всех наших дуа везде должен быть харакат» — арабский текст
зикров с огласовками берём из «Хисн аль-муслим» (content/dhikr/hisn-ar/, tools/dhikr/build_dhikr.py). Файлы взяты из
открытой копии и сверены с независимой квитанцией загрузки (content/sources.json, «hisn-almuslim»); этот скрипт
скачивает те же адреса с hisnmuslim.com и сравнивает sha256 с content/dhikr/hisn-ar/SHA256SUMS.

Контракт: python3 -I -B tools/dhikr/hisn_fetch.py <папка>
  <папка>/api/ar/husn_ar.json и <папка>/api/ar/<глава>.json — ответы сайта как есть (байты не меняются);
  <папка>/pages/*.html — главная страница и страницы сайта, похожие на условия/о сайте (как есть), до 12 штук;
  <папка>/manifest.json — {"дата", "файлы": {имя: {"адрес", "sha256", "байт"}}, "сверка": {имя: "совпало"|"иначе"|"нет"},
    "страницы": [адреса]}; код выхода 0 — все файлы совпали с SHA256SUMS, 1 — есть расхождения или ошибки (артефакт всё
  равно сохраняется: по нему решаем, обновлять ли сырьё).
Только чтение публичного сайта; без ключей и без записи куда-либо, кроме <папки>.
"""
import datetime
import hashlib
import html.parser
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

КОРЕНЬ = pathlib.Path(__file__).resolve().parents[2]
СУММЫ = КОРЕНЬ / 'content' / 'dhikr' / 'hisn-ar' / 'SHA256SUMS'
ОСНОВА = ('https://www.hisnmuslim.com', 'http://www.hisnmuslim.com')
СЛОВА_УСЛОВИЙ = ('حقوق', 'شروط', 'سياسة', 'الخصوصية', 'من نحن', 'اتصل', 'terms', 'privacy', 'about', 'copyright', 'contact')
АГЕНТ = 'aiustaz-hisn-check/1.0 (github actions; read-only)'


def скачать(путь):
    """GET с сайта: сначала https, потом http. Возвращает (адрес, байты)."""
    ошибка = None
    for основа in ОСНОВА:
        адрес = основа + путь
        for попытка in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(адрес, headers={'User-Agent': АГЕНТ}), timeout=60) as о:
                    return адрес, о.read()
            except Exception as е:  # noqa: BLE001 — любая сетевая ошибка: следующая попытка
                ошибка = е
                time.sleep(2 * (попытка + 1))
    raise RuntimeError(f'{путь}: {ошибка}')


class Ссылки(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.ссылки, self._href, self._текст = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self._href, self._текст = dict(attrs).get('href'), []

    def handle_data(self, data):
        if self._href is not None:
            self._текст.append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self._href is not None:
            self.ссылки.append((self._href, ' '.join(self._текст).strip()))
            self._href = None


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    выход = pathlib.Path(sys.argv[1])
    (выход / 'api' / 'ar').mkdir(parents=True, exist_ok=True)
    (выход / 'pages').mkdir(parents=True, exist_ok=True)
    ожидаемые = dict(reversed(с.split('  ', 1)) for с in СУММЫ.read_text('ascii').splitlines())
    манифест = {'дата': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'файлы': {},
                'сверка': {}, 'ошибки': [], 'страницы': []}

    def сохранить(имя, путь):
        адрес, байты = скачать(путь)
        (выход / 'api' / 'ar' / имя).write_bytes(байты)
        манифест['файлы'][имя] = {'адрес': адрес, 'sha256': hashlib.sha256(байты).hexdigest(), 'байт': len(байты)}
        return байты

    try:
        оглавление = сохранить('husn_ar.json', '/api/ar/husn_ar.json')
        главы = json.loads(оглавление.decode('utf-8-sig'))
        имена = sorted({urllib.parse.urlparse(г['TEXT']).path.rsplit('/', 1)[1] for г in next(iter(главы.values()))},
                       key=lambda и: int(и.split('.')[0]))
    except Exception as е:  # noqa: BLE001
        манифест['ошибки'].append(f'оглавление: {е}')
        имена = sorted((и for и in ожидаемые if и != 'husn_ar.json'), key=lambda и: int(и.split('.')[0]))
    for имя in имена:
        try:
            сохранить(имя, f'/api/ar/{имя}')
        except Exception as е:  # noqa: BLE001
            манифест['ошибки'].append(str(е))
    for имя, хэш in ожидаемые.items():
        есть = манифест['файлы'].get(имя)
        манифест['сверка'][имя] = 'нет' if not есть else ('совпало' if есть['sha256'] == хэш else 'иначе')
    for имя in манифест['файлы']:
        манифест['сверка'].setdefault(имя, 'новый')

    # Страницы об условиях: главная и ссылки с неё, похожие на «права / условия / о сайте / связь» (тот же сайт).
    try:
        адрес, байты = скачать('/')
        (выход / 'pages' / '00-index.html').write_bytes(байты)
        манифест['страницы'].append(адрес)
        разбор = Ссылки()
        разбор.feed(байты.decode('utf-8', 'replace'))
        найдено = []
        for href, текст in разбор.ссылки:
            полный = urllib.parse.urljoin(адрес, href or '')
            if urllib.parse.urlparse(полный).netloc.endswith('hisnmuslim.com') and any(
                    с in (текст + ' ' + полный).lower() for с in СЛОВА_УСЛОВИЙ) and полный not in найдено:
                найдено.append(полный)
        for н, полный in enumerate(найдено[:11], 1):
            ч = urllib.parse.urlparse(полный)
            try:
                адрес2, байты2 = скачать(ч.path + (('?' + ч.query) if ч.query else ''))
                (выход / 'pages' / f'{н:02d}.html').write_bytes(байты2)
                манифест['страницы'].append(адрес2)
            except Exception as е:  # noqa: BLE001
                манифест['ошибки'].append(f'страница {полный}: {е}')
    except Exception as е:  # noqa: BLE001
        манифест['ошибки'].append(f'главная: {е}')

    (выход / 'manifest.json').write_text(json.dumps(манифест, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    итог = {}
    for с in манифест['сверка'].values():
        итог[с] = итог.get(с, 0) + 1
    print('Сверка с content/dhikr/hisn-ar/SHA256SUMS:', итог)
    print('Страниц сохранено:', len(манифест['страницы']), '; ошибок:', len(манифест['ошибки']))
    for о in манифест['ошибки'][:20]:
        print('  ошибка:', о)
    return 0 if set(манифест['сверка'].values()) == {'совпало'} and not манифест['ошибки'] else 1


if __name__ == '__main__':
    sys.exit(main())
