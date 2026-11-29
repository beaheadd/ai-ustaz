"""Страна и город по IP — локально, на нашем сервере в РК: база DB-IP «IP to City Lite» (mmdb), без внешних API.

Владелец 30.11.2026: «Мне нужна полная информация… Потом определение по IP — если нет, включить, чтобы мы знали, из
каких городов, стран люди заходят. GeoIP — поставить, если нет». CLAUDE.md: данные пользователей третьим лицам не
передаём, база — в РК; поэтому никакого внешнего сервиса: IP смотрим в файле базы на своём сервере.

База: DB-IP «IP to City Lite» (https://db-ip.com/db/download/ip-to-city-lite), лицензия CC BY 4.0 — атрибуция
«IP Geolocation by DB-IP» со ссылкой на db-ip.com: экран «Лицензии» (app/src/legal/server-licenses.json,
licenses/server/dbip-city-lite-CC-BY-4.0.txt) и админка под таблицей стран. Выходит ежемесячно, скачивается без ключа:
https://download.db-ip.com/free/dbip-city-lite-ГГГГ-ММ.mmdb.gz. Читаем библиотекой maxminddb (Apache-2.0, закреплена в
requirements.txt). Где лежит: /opt/mugalim/geo/dbip-city-lite.mmdb (+ dbip-city-lite.json — месяц, sha256, размер).
Кто обновляет: mugalim-jobs.service (поток geo, раз в 6 ч проверяет, вышла ли база нового месяца; фоновые задачи —
только там) и setup-server.sh при выкладке, если базы ещё нет. Замена атомарная (os.replace) и только после проверки:
gzip распаковался, размер в границах, maxminddb открывает файл, тип базы — City, 8.8.8.8 → US. Без базы всё работает,
страна и город — «не определены» ('').

Приватность: IP на вход — только в памяти, на время одного поиска; не сохраняем и не пишем в журнал. Наружу отдаём
только страну (ISO-код) и город (название из базы, en и ru, если есть).

Контракт:
  Место(страна: 'KZ' | '', город: 'Almaty' | '', город_ru: 'Алматы' | '') — неизменяемое; НЕТ_МЕСТА — пустое
  место_из_записи(запись: dict | None) -> Место          — чистая: запись mmdb (формат GeoIP2/DB-IP City) → Место
  ЧитательГео(путь, проверять_раз_в_с=300, часы=time.monotonic)
    .найти(ip: str) -> Место       — никогда не бросает; база открывается лениво и переоткрывается, когда файл заменили
    .состояние() -> {'есть': bool, 'месяц': 'ГГГГ-ММ' | '', 'тип': str}
  адрес_базы(год, месяц) -> str
  обновить_если_нужно(папка, сейчас_мс, скачать=скачать_файл, *, повтор_через_с=6 ч) -> dict  — один шаг (jobs, CLI);
    {итог: 'есть' | 'обновлено' | 'рано' | 'занято' (качает другой процесс) | 'ошибка', месяц, …}
  проверить_базу(путь) -> dict — открыть и проверить файл (исключение ОшибкаГео при неверном)
  Запуск: python -I geo.py --update [папка]   (setup-server.sh; печатает итог JSON, код 0 — даже если не скачалось)
"""
from __future__ import annotations

import fcntl
import gzip
import hashlib
import ipaddress
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

ПОЯС = timezone(timedelta(hours=5))   # месяцы и сутки — по Алматы (CLAUDE.md)
ИМЯ_БАЗЫ = 'dbip-city-lite.mmdb'
ИМЯ_СВЕДЕНИЙ = 'dbip-city-lite.json'
ПАПКА_ПО_УМОЛЧАНИЮ = '/opt/mugalim/geo'
АДРЕС = 'https://download.db-ip.com/free/dbip-city-lite-{год:04d}-{месяц:02d}.mmdb.gz'
АГЕНТ = 'aiustaz-server/1.0 (+https://aiustaz.pro)'
МАКС_GZ = 250 * 1024 * 1024           # сжатая ≈ 60–70 МБ (2026)
МАКС_БАЗА = 700 * 1024 * 1024         # распакованная ≈ 130 МБ
МИН_БАЗА = 1024                       # меньше — точно не база (тестовая база в pytest — несколько КБ)
ПОВТОР_С = 6 * 3600
КОНТРОЛЬ = ('8.8.8.8', 'US')          # публичный DNS Google — в любой версии базы США
ГОРОД = re.compile(r'[\x00-\x1f\x7f<>]')


class ОшибкаГео(RuntimeError):
    def __init__(self, код: str, подробно: str = '') -> None:
        super().__init__(f'{код}: {подробно}' if подробно else код)
        self.код = код


@dataclass(frozen=True)
class Место:
    страна: str = ''
    город: str = ''
    город_ru: str = ''


НЕТ_МЕСТА = Место()


def _имя(з: object) -> str:
    if not isinstance(з, str):
        return ''
    з = ГОРОД.sub('', з).strip()
    return з[:80]


def место_из_записи(запись: object) -> Место:
    """Запись mmdb → Место. Неизвестное, пустое и служебные коды (ZZ, XX) — пусто."""
    if not isinstance(запись, dict):
        return НЕТ_МЕСТА
    страна = запись.get('country')
    код = страна.get('iso_code') if isinstance(страна, dict) else None
    if not isinstance(код, str) or not re.fullmatch(r'[A-Z]{2}', код) or код in ('ZZ', 'XX'):
        return НЕТ_МЕСТА
    город = запись.get('city')
    имена = город.get('names') if isinstance(город, dict) else None
    имена = имена if isinstance(имена, dict) else {}
    en = _имя(имена.get('en'))
    ru = _имя(имена.get('ru')) if en else ''
    return Место(код, en, ru if ru != en else '')


def _ip(ip: object) -> str | None:
    """Только публичный адрес (частные, петлевые, служебные — None: искать нечего)."""
    if not isinstance(ip, str) or not ip or len(ip) > 45:
        return None
    try:
        а = ipaddress.ip_address(ip.strip())
    except ValueError:
        return None
    if isinstance(а, ipaddress.IPv6Address) and а.ipv4_mapped:
        а = а.ipv4_mapped
    if not а.is_global:
        return None
    return str(а)


class ЧитательГео:
    """Поиск по файлу базы (mmap). Файл заменили (jobs скачал новый месяц) — переоткроем при следующем поиске."""

    def __init__(self, путь: str | os.PathLike, *, проверять_раз_в_с: float = 300.0,
                 часы: Callable[[], float] = time.monotonic) -> None:
        self._путь = Path(путь)
        self._раз_в = проверять_раз_в_с
        self._часы = часы
        self._замок = threading.Lock()
        self._читатель = None
        self._отпечаток: tuple[int, int, int] | None = None
        self._проверено: float | None = None
        self._сведения: dict = {}

    def _отпечаток_файла(self) -> tuple[int, int, int] | None:
        try:
            с = self._путь.stat()
        except OSError:
            return None
        return (с.st_ino, с.st_size, int(с.st_mtime))

    def _обновить(self) -> None:
        сейчас = self._часы()
        if self._проверено is not None and сейчас - self._проверено < self._раз_в:
            return
        with self._замок:
            if self._проверено is not None and сейчас - self._проверено < self._раз_в:
                return
            self._проверено = сейчас
            отпечаток = self._отпечаток_файла()
            if отпечаток == self._отпечаток:
                return
            старый, self._читатель = self._читатель, None
            self._отпечаток = отпечаток
            self._сведения = {}
            if старый is not None:
                try:
                    старый.close()
                except Exception:  # noqa: BLE001
                    pass
            if отпечаток is None:
                return
            try:
                import maxminddb

                self._читатель = maxminddb.open_database(str(self._путь))
                м = self._читатель.metadata()
                self._сведения = {'тип': str(м.database_type)[:40],
                                  'месяц': datetime.fromtimestamp(int(м.build_epoch), tz=ПОЯС).strftime('%Y-%m')}
            except Exception:  # noqa: BLE001 — битый файл, нет библиотеки: работаем без места
                self._читатель = None

    def найти(self, ip: str) -> Место:
        адрес = _ip(ip)
        if адрес is None:
            return НЕТ_МЕСТА
        try:
            self._обновить()
            читатель = self._читатель
            if читатель is None:
                return НЕТ_МЕСТА
            return место_из_записи(читатель.get(адрес))
        except Exception:  # noqa: BLE001 — статистика не должна падать из-за базы мест
            return НЕТ_МЕСТА

    def состояние(self) -> dict:
        try:
            self._обновить()
        except Exception:  # noqa: BLE001
            pass
        return {'есть': self._читатель is not None, 'месяц': self._сведения.get('месяц', ''), 'тип': self._сведения.get('тип', '')}


# ───────────── скачивание (только mugalim-jobs и setup-server.sh) ─────────────
def адрес_базы(год: int, месяц: int) -> str:
    return АДРЕС.format(год=год, месяц=месяц)


def скачать_файл(адрес: str, куда: Path, *, таймаут: float = 120.0, макс_байт: int = МАКС_GZ) -> int:
    """GET → файл. 404 — ОшибкаГео('нет'), прочее — ОшибкаГео('сеть'|'http'|'размер')."""
    запрос = urllib.request.Request(адрес, headers={'User-Agent': АГЕНТ, 'Accept': 'application/gzip,*/*'})
    байт = 0
    try:
        with urllib.request.urlopen(запрос, timeout=таймаут) as ответ, open(куда, 'wb') as ф:  # noqa: S310 — адрес из константы
            длина = ответ.headers.get('Content-Length')
            if длина and длина.isdigit() and int(длина) > макс_байт:
                raise ОшибкаГео('размер', длина)
            while True:
                кусок = ответ.read(1 << 20)
                if not кусок:
                    break
                байт += len(кусок)
                if байт > макс_байт:
                    raise ОшибкаГео('размер', str(байт))
                ф.write(кусок)
    except urllib.error.HTTPError as е:
        raise ОшибкаГео('нет' if е.code == 404 else 'http', str(е.code)) from None
    except (urllib.error.URLError, TimeoutError, OSError) as е:
        raise ОшибкаГео('сеть', type(е).__name__) from None
    return байт


def проверить_базу(путь: Path) -> dict:
    размер = путь.stat().st_size
    if not МИН_БАЗА <= размер <= МАКС_БАЗА:
        raise ОшибкаГео('размер', str(размер))
    import maxminddb

    try:
        читатель = maxminddb.open_database(str(путь), maxminddb.MODE_FILE)
    except Exception as е:  # noqa: BLE001
        raise ОшибкаГео('формат', type(е).__name__) from None
    try:
        м = читатель.metadata()
        if 'city' not in str(м.database_type).lower():
            raise ОшибкаГео('тип', str(м.database_type)[:40])
        ip, страна = КОНТРОЛЬ
        место = место_из_записи(читатель.get(ip))
        if место.страна != страна:
            raise ОшибкаГео('контроль', f'{ip} → {место.страна or "—"}')
        return {'тип': str(м.database_type)[:40], 'узлов': int(м.node_count),
                'собрана': datetime.fromtimestamp(int(м.build_epoch), tz=ПОЯС).strftime('%Y-%m-%d')}
    finally:
        читатель.close()


def _sha256(путь: Path) -> str:
    х = hashlib.sha256()
    with open(путь, 'rb') as ф:
        for кусок in iter(lambda: ф.read(1 << 20), b''):
            х.update(кусок)
    return х.hexdigest()


def прочитать_сведения(папка: Path) -> dict:
    try:
        з = json.loads((папка / ИМЯ_СВЕДЕНИЙ).read_text('utf-8'))
        return з if isinstance(з, dict) else {}
    except (OSError, ValueError):
        return {}


def _записать_сведения(папка: Path, сведения: dict) -> None:
    врем = папка / (ИМЯ_СВЕДЕНИЙ + '.tmp')
    врем.write_text(json.dumps(сведения, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    os.replace(врем, папка / ИМЯ_СВЕДЕНИЙ)


def _месяцы(сейчас_мс: int) -> list[tuple[int, int]]:
    """Этот месяц и прошлый (база месяца выходит в первые дни; пока её нет — берём прошлую)."""
    д = datetime.fromtimestamp(сейчас_мс / 1000, tz=ПОЯС)
    прошлый = (д.year, д.month - 1) if д.month > 1 else (д.year - 1, 12)
    return [(д.year, д.month), прошлый]


def обновить_если_нужно(папка: str | os.PathLike, сейчас_мс: int, скачать: Callable[[str, Path], int] = скачать_файл, *,
                        повтор_через_с: int = ПОВТОР_С, распаковать_макс: int = МАКС_БАЗА) -> dict:
    """Один шаг: база этого месяца уже стоит — ничего; иначе (не чаще раза в 6 ч) скачать этот или прошлый месяц,
    распаковать, проверить и атомарно заменить. Возвращает {итог: 'есть'|'обновлено'|'рано'|'ошибка', …}."""
    папка = Path(папка)
    папка.mkdir(parents=True, exist_ok=True)
    # Один скачивающий за раз: mugalim-jobs и setup-server.sh могут совпасть по времени при выкладке.
    with open(папка / '.lock', 'a+') as замок:
        try:
            fcntl.flock(замок, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return {'итог': 'занято'}
        return _обновить_под_замком(папка, сейчас_мс, скачать, повтор_через_с, распаковать_макс)


def _обновить_под_замком(папка: Path, сейчас_мс: int, скачать: Callable[[str, Path], int], повтор_через_с: int,
                         распаковать_макс: int) -> dict:
    сведения = прочитать_сведения(папка)
    база = папка / ИМЯ_БАЗЫ
    месяцы = [f'{г:04d}-{м:02d}' for г, м in _месяцы(сейчас_мс)]
    if база.exists() and сведения.get('месяц') == месяцы[0]:
        return {'итог': 'есть', 'месяц': месяцы[0]}
    попытка = сведения.get('попытка_мс')
    if isinstance(попытка, int) and 0 <= сейчас_мс - попытка < повтор_через_с * 1000:
        return {'итог': 'рано', 'месяц': сведения.get('месяц', '')}
    сведения['попытка_мс'] = сейчас_мс
    _записать_сведения(папка, сведения)
    gz = папка / '.download.mmdb.gz'
    врем = папка / '.download.mmdb'
    ошибки = []
    try:
        for (год, месяц), метка in zip(_месяцы(сейчас_мс), месяцы):
            if база.exists() and сведения.get('месяц') == метка:
                return {'итог': 'есть', 'месяц': метка, 'новой_нет': ошибки}
            try:
                скачать(адрес_базы(год, месяц), gz)
                with gzip.open(gz, 'rb') as вход, open(врем, 'wb') as выход:
                    байт = 0
                    while True:
                        кусок = вход.read(1 << 20)
                        if not кусок:
                            break
                        байт += len(кусок)
                        if байт > распаковать_макс:
                            raise ОшибкаГео('размер', 'распакованная больше предела')
                        выход.write(кусок)
                проверка = проверить_базу(врем)
            except ОшибкаГео as е:
                ошибки.append(f'{метка}: {е}')
                continue
            except (OSError, EOFError, gzip.BadGzipFile) as е:
                ошибки.append(f'{метка}: gzip {type(е).__name__}')
                continue
            sha = _sha256(врем)
            размер = врем.stat().st_size
            os.chmod(врем, 0o644)
            os.replace(врем, база)
            сведения = {'месяц': метка, 'sha256': sha, 'байт': размер, 'источник': адрес_базы(год, месяц),
                        'скачано': datetime.fromtimestamp(сейчас_мс / 1000, tz=ПОЯС).isoformat(timespec='seconds'),
                        'лицензия': 'CC BY 4.0 — IP Geolocation by DB-IP (https://db-ip.com)', **проверка}
            _записать_сведения(папка, сведения)
            return {'итог': 'обновлено', 'месяц': метка, 'байт': размер, 'sha256': sha[:16]}
        return {'итог': 'ошибка', 'месяц': сведения.get('месяц', ''), 'ошибки': ошибки}
    finally:
        for ф in (gz, врем):
            try:
                ф.unlink()
            except OSError:
                pass


def главный(аргументы: list[str]) -> int:
    if not аргументы or аргументы[0] != '--update':
        print('запуск: python -I geo.py --update [папка]', file=sys.stderr)
        return 2
    папка = аргументы[1] if len(аргументы) > 1 else ПАПКА_ПО_УМОЛЧАНИЮ
    try:
        итог = обновить_если_нужно(папка, int(time.time() * 1000), повтор_через_с=0)
    except Exception as е:  # noqa: BLE001 — выкладку не роняем
        итог = {'итог': 'ошибка', 'ошибки': [type(е).__name__]}
    print(json.dumps(итог, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(главный(sys.argv[1:]))
