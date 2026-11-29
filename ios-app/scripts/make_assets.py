#!/usr/bin/env python3
"""Значок и заставка iPhone-приложения AI Ustaz (оболочка ios-app/) — из значка App Store 1024×1024.

Решение владельца 30.11.2026: приложение для iPhone — оболочка + нативное; значок — тот же, что для App Store
(мечеть, полумесяц и звезда, вариант «А» 20.11.2026), заставка — в цветах дизайна A: светлая — фон #F5EFE2,
тёмная — изумруд #0F4C45; в центре — значок со скруглёнными углами (без надписей и лиц).

Контракт:
  python3 -I ios-app/scripts/make_assets.py <icon-1024.png>
    → ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png (непрозрачный RGB, 1024×1024, без альфы — App Store)
      + Contents.json (одна картинка 1024, iOS масштабирует сама);
    → ios/App/App/Assets.xcassets/Splash.imageset/splash-light.png, splash-dark.png (2732×2732) + Contents.json
      (светлая/тёмная — appearances luminosity). Повторный запуск даёт те же байты.
Нужен Pillow (только на машине разработчика; в сборку Xcode идут готовые PNG из git).
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ЗДЕСЬ = Path(__file__).resolve().parent.parent
КАТАЛОГ = ЗДЕСЬ / 'ios' / 'App' / 'App' / 'Assets.xcassets'
ФОН_СВЕТЛЫЙ = (0xF5, 0xEF, 0xE2)
ФОН_ТЁМНЫЙ = (0x0F, 0x4C, 0x45)
СТОРОНА = 2732
ЗНАЧОК = 560  # на iPhone (aspect fill) — ≈ 180 pt в центре экрана


def скруглить(картинка: Image.Image, радиус: int) -> Image.Image:
    маска = Image.new('L', картинка.size, 0)
    ImageDraw.Draw(маска).rounded_rectangle((0, 0, картинка.size[0] - 1, картинка.size[1] - 1), радиус, fill=255)
    итог = картинка.convert('RGBA')
    итог.putalpha(маска)
    return итог


def заставка(значок: Image.Image, фон: tuple) -> Image.Image:
    холст = Image.new('RGB', (СТОРОНА, СТОРОНА), фон)
    малый = скруглить(значок.resize((ЗНАЧОК, ЗНАЧОК), Image.LANCZOS), int(ЗНАЧОК * 0.225))
    место = ((СТОРОНА - ЗНАЧОК) // 2, (СТОРОНА - ЗНАЧОК) // 2)
    холст.paste(малый, место, малый)
    return холст


def записать_json(путь: Path, данные: dict) -> None:
    путь.write_text(json.dumps(данные, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit('использование: make_assets.py <icon-1024.png>')
    значок = Image.open(sys.argv[1]).convert('RGB')
    if значок.size != (1024, 1024):
        sys.exit(f'значок должен быть 1024×1024, а не {значок.size}')

    иконки = КАТАЛОГ / 'AppIcon.appiconset'
    for старый in иконки.glob('*.png'):
        старый.unlink()
    значок.save(иконки / 'AppIcon-1024.png', optimize=True)
    записать_json(иконки / 'Contents.json', {
        'images': [{'filename': 'AppIcon-1024.png', 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}],
        'info': {'author': 'xcode', 'version': 1},
    })

    заставки = КАТАЛОГ / 'Splash.imageset'
    for старый in заставки.glob('*.png'):
        старый.unlink()
    заставка(значок, ФОН_СВЕТЛЫЙ).save(заставки / 'splash-light.png', optimize=True)
    заставка(значок, ФОН_ТЁМНЫЙ).save(заставки / 'splash-dark.png', optimize=True)
    записать_json(заставки / 'Contents.json', {
        'images': [
            {'idiom': 'universal', 'filename': 'splash-light.png'},
            {'idiom': 'universal', 'filename': 'splash-dark.png',
             'appearances': [{'appearance': 'luminosity', 'value': 'dark'}]},
        ],
        'info': {'author': 'xcode', 'version': 1},
    })
    print('значок и заставка готовы:', иконки, заставки)


if __name__ == '__main__':
    main()
