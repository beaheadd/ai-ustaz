"""Маленький писатель файлов MaxMind DB (формат mmdb 2.0) — только для тестов geo.py: несколько выдуманных сетей.

Свой, по открытой спецификации https://maxmind.github.io/MaxMind-DB/ (без чужого кода и без новой зависимости).
База IPv6 (IPv4 — в ::/96, как у DB-IP), размер записи 24 бита; данные — строки, целые, словари, списки.
Контракт: записать_mmdb(путь, сети: [(сеть 'a.b.c.d/n' | 'x::/n', запись dict)], тип='DBIP-City-Lite', собрана=секунды)
"""
from __future__ import annotations

import ipaddress
import struct

МЕТКА = b'\xab\xcd\xefMaxMind.com'


def _размер(тип: int, размер: int) -> bytes:
    if размер < 29:
        первый, хвост = размер, b''
    elif размер < 29 + 256:
        первый, хвост = 29, bytes([размер - 29])
    elif размер < 285 + 65536:
        первый, хвост = 30, struct.pack('>H', размер - 285)
    else:
        первый, хвост = 31, struct.pack('>I', размер - 65821)[1:]
    if тип <= 7:
        return bytes([(тип << 5) | первый]) + хвост
    return bytes([первый, тип - 7]) + хвост


def _целое(тип: int, число: int) -> bytes:
    б = число.to_bytes((число.bit_length() + 7) // 8, 'big') if число else b''
    return _размер(тип, len(б)) + б


def закодировать(з, тип_целого: int = 6) -> bytes:
    if isinstance(з, str):
        б = з.encode('utf-8')
        return _размер(2, len(б)) + б
    if isinstance(з, bool):
        return _размер(14, int(з))
    if isinstance(з, int):
        return _целое(тип_целого, з)
    if isinstance(з, dict):
        return _размер(7, len(з)) + b''.join(закодировать(к) + закодировать(в) for к, в in з.items())
    if isinstance(з, list):
        return _размер(11, len(з)) + b''.join(закодировать(в) for в in з)
    raise TypeError(type(з))


def записать_mmdb(путь, сети: list[tuple[str, dict]], *, тип: str = 'DBIP-City-Lite', собрана: int = 1_795_000_000) -> None:
    узлы: list[list] = [[None, None]]
    данные = b''
    for сеть, запись in сети:
        с = ipaddress.ip_network(сеть)
        if с.version == 4:
            биты, длина = int(с.network_address), 96 + с.prefixlen
        else:
            биты, длина = int(с.network_address), с.prefixlen
        смещение = len(данные)
        данные += закодировать(запись)
        узел = 0
        for i in range(длина):
            бит = (биты >> (127 - i)) & 1 if с.version == 6 else ((биты >> (31 - (i - 96))) & 1 if i >= 96 else 0)
            if i == длина - 1:
                узлы[узел][бит] = ('данные', смещение)
                break
            следующий = узлы[узел][бит]
            if следующий is None:
                узлы.append([None, None])
                узлы[узел][бит] = ('узел', len(узлы) - 1)
                следующий = узлы[узел][бит]
            assert следующий[0] == 'узел', 'сети в тесте не должны пересекаться'
            узел = следующий[1]
    число = len(узлы)

    def запись(з) -> int:
        if з is None:
            return число
        return з[1] if з[0] == 'узел' else число + 16 + з[1]

    дерево = b''.join(запись(л).to_bytes(3, 'big') + запись(п).to_bytes(3, 'big') for л, п in узлы)
    сведения = (_размер(7, 9)
                + закодировать('binary_format_major_version') + _целое(5, 2)
                + закодировать('binary_format_minor_version') + _целое(5, 0)
                + закодировать('build_epoch') + _целое(9, собрана)
                + закодировать('database_type') + закодировать(тип)
                + закодировать('description') + закодировать({'en': 'тестовая база'})
                + закодировать('ip_version') + _целое(5, 6)
                + закодировать('languages') + закодировать(['en', 'ru'])
                + закодировать('node_count') + _целое(6, число)
                + закодировать('record_size') + _целое(5, 24))
    with open(путь, 'wb') as ф:
        ф.write(дерево + b'\x00' * 16 + данные + МЕТКА + сведения)


def место(страна: str, город_en: str | None = None, город_ru: str | None = None) -> dict:
    з: dict = {'country': {'iso_code': страна, 'names': {'en': страна}}}
    if город_en:
        з['city'] = {'names': {'en': город_en, **({'ru': город_ru} if город_ru else {})}}
    return з


ТЕСТОВЫЕ_СЕТИ = [
    ('8.8.8.0/24', место('US', 'Mountain View')),
    ('2.132.0.0/16', место('KZ', 'Almaty', 'Алматы')),
    ('95.56.0.0/16', место('KZ', 'Astana', 'Астана')),
    ('84.54.64.0/20', место('UZ', 'Tashkent', 'Ташкент')),
    ('5.2.0.0/16', место('TR')),
    ('2a00:1450::/32', место('DE', 'Frankfurt am Main', 'Франкфурт-на-Майне')),
]
