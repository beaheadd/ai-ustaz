"""Облегчённая копия видеоуроков «Арабский алфавит» для приложения: content/alifba/videos.json → app/src/alifba/videos.generated.json.

Зачем (02.12.2026): приложение импортирует список роликов в ленивый чанк AlifbaScreen, а полная запись несёт поля для
выкладки и сверки — sha256, «байт», sha256_480, «байт_480», sha256_постер (≈ 200 байт на язык); с каждой новой серией
они раздували бы JS (бюджет check-dist). В приложение идут только поля, которые читает app/src/alifba/video.ts:
src, src480, poster, длительность. Поле youtube (id ролика на канале — для обратной ссылки из описаний на YouTube) в
копию НЕ идёт: владелец 02.12.2026 — «Нам не нужно людей отправлять наоборот на YouTube… Там не должно быть такой
кнопки»; check-dist падает, если youtube.com есть в JS. Полный файл остаётся источником: его пишет tools/alifba/publish_video.py
(и сразу пересобирает эту копию), проверяют tools/check_content.py и app/scripts/check-dist.mjs.

Контракт:
  облегчить(данные) → { буква: { язык: { только ПОЛЯ_ПРИЛОЖЕНИЯ, порядок полей как в источнике } } } (чистая функция);
  текст(данные) → JSON с отступом 2 и переводом строки в конце (как пишет publish_video.py);
  записать(источник=ИСТОЧНИК, копия=КОПИЯ) — пересобрать копию;
  проверить(источник=ИСТОЧНИК, копия=КОПИЯ) → [ошибки] — копия побайтно = свежей сборке.

Запуск (из корня репозитория):  python3 -I -B tools/alifba/build_videos.py [--check]
--check: ничего не пишет; код 1, если копия устарела.
"""
import json
import pathlib
import sys

КОРЕНЬ = pathlib.Path(__file__).resolve().parents[2]
ИСТОЧНИК = КОРЕНЬ / 'content' / 'alifba' / 'videos.json'
КОПИЯ = КОРЕНЬ / 'app' / 'src' / 'alifba' / 'videos.generated.json'
ПОЛЯ_ПРИЛОЖЕНИЯ = ('src', 'src480', 'poster', 'длительность')


def облегчить(данные):
    return {
        буква: {язык: {к: в for к, в in запись.items() if к in ПОЛЯ_ПРИЛОЖЕНИЯ} for язык, запись in языки.items()}
        for буква, языки in данные.items()
    }


def текст(данные):
    return json.dumps(облегчить(данные), ensure_ascii=False, indent=2) + '\n'


def записать(источник=ИСТОЧНИК, копия=КОПИЯ):
    копия.write_text(текст(json.loads(источник.read_text('utf-8'))), 'utf-8')


def проверить(источник=ИСТОЧНИК, копия=КОПИЯ):
    имя = копия.relative_to(КОРЕНЬ) if копия.is_relative_to(КОРЕНЬ) else копия
    try:
        нужно = текст(json.loads(источник.read_text('utf-8')))
    except (OSError, ValueError) as е:
        return [f'{источник.name}: не читается: {е}']
    if not копия.exists():
        return [f'нет {имя} — python3 -I -B tools/alifba/build_videos.py']
    if копия.read_text('utf-8') != нужно:
        return [f'{имя} устарела (≠ облегчённой content/alifba/videos.json) — python3 -I -B tools/alifba/build_videos.py']
    return []


def main(argv):
    if '--check' in argv:
        ошибки = проверить()
        for о in ошибки:
            print(о)
        if not ошибки:
            print('OK: копия видеоуроков для приложения = свежей сборке')
        return 1 if ошибки else 0
    записать()
    print(f'{КОПИЯ.relative_to(КОРЕНЬ)} ← {ИСТОЧНИК.relative_to(КОРЕНЬ)} (поля: {", ".join(ПОЛЯ_ПРИЛОЖЕНИЯ)})')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
