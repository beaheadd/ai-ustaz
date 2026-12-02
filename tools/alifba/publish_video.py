"""Видеоурок «Арабский алфавит» к выкладке: перекодировать для веба, имена с хэшем, запись в content/alifba/videos.json и
команды публикации (сам ничего не загружает и не запускает).

Решения владельца 01.12.2026: видеоуроки снимаются вертикально 9:16 (720×1280, ~2:15, H.264/AAC), по одному на букву и
язык — оригинал на русском, kk/uz/en — дубляж поверх того же видео (меняется только звук); «Делай вертикальный блок видео
на сайте». Ролики — только со своего домена: aiustaz.pro/aiustaz-media/alifba/<имя> (nginx batr-world
deploy/aiustaz-app.nginx.conf), CSP media-src и img-src 'self'; без рекламы и трекинга, без чужих видеохостов.
Перед выпуском серии звук букв и огласовок слушает устаз (CLAUDE.md, исключение «Әліппе» к правилу 7), в титрах —
«синтезированный голос»; плашка «Черновик» на экране остаётся, пока устаз не посмотрел (правило 11).

Что делает (ffmpeg и ffprobe, без сети):
  1) проверяет исходник: есть видео, кадр вертикальный 9:16 (± 2 %; с учётом поворота), длительность 5 с…15 мин;
  2) 720p: H.264 High, yuv420p, CRF 23, maxrate 2 Мбит/с (bufsize 4), AAC 128 кбит/с, +faststart, метаданные сняты;
     480p (если не --no-480): 480×854, CRF 26, maxrate 0,8 Мбит/с, AAC 64 кбит/с моно — для медленной сети
     (приложение берёт его при saveData или 2g/3g, app/src/alifba/video.ts);
  3) постер JPEG 720×1280 — из --poster (картинка) или кадр ролика на --poster-at секунде; центр постера занимает
     кнопка ▶ (≈ 84 px) — главное в кадре лучше держать выше или ниже середины;
  4) проверяет результат (h264 High, yuv420p, 720×1280 / 480×854, moov перед mdat), считает sha256 и даёт имена
     <буква>-<язык>[-480].<sha256[:8]>.mp4 и <буква>-<язык>.<sha256[:8]>.jpg (имя с хэшем не меняется — кэш на год);
  5) пишет запись { src, src480, poster, длительность, sha256, байт, … } в content/alifba/videos.json (буквы — по
     порядку «Муаллим сани», языки — ru kk uz en ar tr id ur bn; поле youtube — id ролика на канале @aiustaz_pro
     для обратной ссылки из описаний на YouTube, ставится руками после загрузки на YouTube, при перевыкладке файла
     сохраняется; в приложение не идёт), пересобирает облегчённую копию
     для приложения app/src/alifba/videos.generated.json (tools/alifba/build_videos.py; после правки videos.json руками —
     запустить его) и печатает команды:
       (1) GitHub Release asset через `gh api` в beaheadd/ai-ustaz (тег alifba-media),
       (2) workflow batr-world «AI Ustaz media» (.github/workflows/aiustaz-media.yml) — upload с url/name/sha256,
       (3) проверка с aiustaz.pro, (4) выпуск mugalim с новой записью.
Файлы — в --out (по умолчанию media-out/alifba/ в корне репозитория; в .gitignore — ролики в git не кладём).

Запуск (из корня репозитория):
  python3 -I -B tools/alifba/publish_video.py --letter alif --lang ru --video ~/Видео/alif-ru-master.mp4 [--poster обложка.png]
      [--poster-at 2] [--no-480] [--out media-out/alifba] [--videos-json content/alifba/videos.json]
"""
import argparse
import hashlib
import json
import pathlib
import shlex
import shutil
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_videos  # noqa: E402

КОРЕНЬ = pathlib.Path(__file__).resolve().parents[2]
БУКВЫ = КОРЕНЬ / 'content' / 'letters.json'
ВИДЕО_JSON = КОРЕНЬ / 'content' / 'alifba' / 'videos.json'
ЯЗЫКИ = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn']
ПАПКА_САЙТА = '/aiustaz-media/alifba/'
РЕПОЗИТОРИЙ_МЕДИА = 'beaheadd/ai-ustaz'
ТЕГ = 'alifba-media'
РЕПОЗИТОРИЙ_САЙТА = 'beaheadd/batr-world'
WORKFLOW = 'aiustaz-media.yml'

КАЧЕСТВА = {
    # имя: (ширина, высота, crf, maxrate, bufsize, аудио)
    '720': (720, 1280, 23, '2000k', '4000k', ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000']),
    '480': (480, 854, 26, '800k', '1600k', ['-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-ar', '48000']),
}


class Ошибка(Exception):
    pass


def выполнить(команда):
    р = subprocess.run(команда, capture_output=True, text=True)
    if р.returncode != 0:
        raise Ошибка('ffmpeg/ffprobe: ' + (р.stderr.strip().splitlines() or ['ошибка'])[-1])
    return р.stdout


def проба(путь):
    return json.loads(выполнить(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', str(путь)]))


def видеопоток(данные):
    for п in данные.get('streams', []):
        if п.get('codec_type') == 'video' and п.get('disposition', {}).get('attached_pic') != 1:
            return п
    raise Ошибка('в файле нет видеопотока')


def поворот(поток):
    for сд in поток.get('side_data_list', []) or []:
        if 'rotation' in сд:
            return int(round(float(сд['rotation'])))
    тег = (поток.get('tags') or {}).get('rotate')
    return int(тег) if тег and тег.lstrip('-').isdigit() else 0


def размер_кадра(поток):
    ш, в = int(поток['width']), int(поток['height'])
    return (в, ш) if abs(поворот(поток)) % 180 == 90 else (ш, в)


def проверить_исходник(путь):
    if not путь.is_file():
        raise Ошибка(f'нет файла {путь}')
    д = проба(путь)
    ш, в = размер_кадра(видеопоток(д))
    if not (в > ш and abs((ш / в) / (9 / 16) - 1) <= 0.02):
        raise Ошибка(f'кадр {ш}×{в} — нужен вертикальный 9:16 (720×1280), ± 2 %')
    длит = float(д.get('format', {}).get('duration') or 0)
    if not 5 <= длит <= 900:
        raise Ошибка(f'длительность {длит:.1f} с — вне 5 с…15 мин')
    звук = any(п.get('codec_type') == 'audio' for п in д.get('streams', []))
    return ш, в, длит, звук


def перекодировать(вход, выход, качество, звук):
    ш, в, crf, макс, буфер, аудио = КАЧЕСТВА[качество]
    команда = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', str(вход), '-map', '0:v:0']
    команда += (['-map', '0:a:0'] + аудио) if звук else ['-an']
    команда += [
        '-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn',
        '-vf', f'scale={ш}:{в}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1',
        '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.0', '-pix_fmt', 'yuv420p', '-preset', 'slow',
        '-crf', str(crf), '-maxrate', макс, '-bufsize', буфер, '-g', '60',
        '-movflags', '+faststart', str(выход),
    ]
    выполнить(команда)


def сделать_постер(вход_видео, постер, секунда, выход):
    фильтр = 'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1'
    if постер:
        if not постер.is_file():
            raise Ошибка(f'нет файла постера {постер}')
        команда = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', str(постер)]
    else:
        команда = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', str(секунда), '-i', str(вход_видео)]
    выполнить(команда + ['-frames:v', '1', '-map_metadata', '-1', '-vf', фильтр, '-q:v', '3', str(выход)])
    ш, в = размер_кадра(видеопоток(проба(выход)))
    if abs((ш / в) / (9 / 16) - 1) > 0.02:
        print(f'  ВНИМАНИЕ: постер {ш}×{в} — не 9:16, в блоке будут поля', file=sys.stderr)


def moov_до_mdat(путь):
    """+faststart: верхний атом moov идёт раньше mdat — браузер начинает играть, не дожидаясь конца файла."""
    with open(путь, 'rb') as ф:
        while True:
            заголовок = ф.read(8)
            if len(заголовок) < 8:
                return False
            размер, тип = int.from_bytes(заголовок[:4], 'big'), заголовок[4:8]
            if тип == b'moov':
                return True
            if тип == b'mdat':
                return False
            if размер == 1:
                размер = int.from_bytes(ф.read(8), 'big')
                ф.seek(размер - 16, 1)
            elif размер < 8:
                return False
            else:
                ф.seek(размер - 8, 1)


def проверить_ролик(путь, качество):
    ш, в = КАЧЕСТВА[качество][:2]
    д = проба(путь)
    п = видеопоток(д)
    if (п.get('codec_name'), п.get('profile'), п.get('pix_fmt')) != ('h264', 'High', 'yuv420p'):
        raise Ошибка(f'{путь.name}: {п.get("codec_name")} {п.get("profile")} {п.get("pix_fmt")} — ждали h264 High yuv420p')
    if (int(п['width']), int(п['height'])) != (ш, в):
        raise Ошибка(f'{путь.name}: {п["width"]}×{п["height"]} — ждали {ш}×{в}')
    if not moov_до_mdat(путь):
        raise Ошибка(f'{путь.name}: нет +faststart (moov после mdat)')
    return float(д['format']['duration']), int(д['format'].get('bit_rate') or 0)


def sha256(путь):
    h = hashlib.sha256()
    with open(путь, 'rb') as ф:
        for кусок in iter(lambda: ф.read(1 << 20), b''):
            h.update(кусок)
    return h.hexdigest()


def с_хэшем(путь, основа, расширение):
    сумма = sha256(путь)
    итог = путь.with_name(f'{основа}.{сумма[:8]}.{расширение}')
    путь.replace(итог)
    return итог, сумма


def порядок_букв():
    буквы = json.loads(БУКВЫ.read_text('utf-8'))
    return [б['id'] for б in sorted((б for б in буквы if б.get('вид') == 'буква' and isinstance(б.get('порядок'), int)
                                     and 1 <= б['порядок'] <= 28), key=lambda б: б['порядок'])]


def записать_json(путь, буква, язык, запись, порядок):
    данные = json.loads(путь.read_text('utf-8')) if путь.exists() else {}
    прежняя = данные.get(буква, {}).get(язык) or {}
    if прежняя.get('youtube'):  # id ролика на YouTube (обратная ссылка из описаний) — не теряем при перевыкладке файла
        запись = {**запись, 'youtube': прежняя['youtube']}
    данные.setdefault(буква, {})[язык] = запись
    упорядочено = {б: {я: данные[б][я] for я in ЯЗЫКИ if я in данные[б]} for б in порядок if б in данные}
    путь.write_text(json.dumps(упорядочено, ensure_ascii=False, indent=2) + '\n', 'utf-8')


def команды(файлы):
    q = shlex.quote
    строки = [
        '# (1) Файлы — в GitHub Release ' + РЕПОЗИТОРИЙ_МЕДИА + ' (тег ' + ТЕГ + '; релиз создаётся один раз; в репозитории',
        '#     должен быть хотя бы один коммит):',
        f'gh api repos/{РЕПОЗИТОРИЙ_МЕДИА}/releases/tags/{ТЕГ} --jq .id 2>/dev/null || \\',
        f'  gh api -X POST repos/{РЕПОЗИТОРИЙ_МЕДИА}/releases -f tag_name={ТЕГ} -f name={q("Alifba media")} -F prerelease=true \\',
        f'    -f body={q("Видеоуроки «Арабский алфавит» AI Ustaz: ролики и постеры, имена с sha256. Отдаёт aiustaz.pro/aiustaz-media/alifba/.")} --jq .id',
        f'RID=$(gh api repos/{РЕПОЗИТОРИЙ_МЕДИА}/releases/tags/{ТЕГ} --jq .id)',
    ]
    for путь, сумма, тип in файлы:
        строки.append(f'gh api -X POST "https://uploads.github.com/repos/{РЕПОЗИТОРИЙ_МЕДИА}/releases/$RID/assets?name={путь.name}" '
                      f'-H {q("Content-Type: " + тип)} --input {q(str(путь))} --jq .browser_download_url')
    строки += ['', f'# (2) На сервер — workflow «AI Ustaz media» в {РЕПОЗИТОРИЙ_САЙТА} (по одному на файл; sha256 сверяется дважды):']
    for путь, сумма, тип in файлы:
        url = f'https://github.com/{РЕПОЗИТОРИЙ_МЕДИА}/releases/download/{ТЕГ}/{путь.name}'
        строки.append(f'gh api -X POST repos/{РЕПОЗИТОРИЙ_САЙТА}/actions/workflows/{WORKFLOW}/dispatches -f ref=main '
                      f"-f 'inputs[action]=upload' -f 'inputs[url]={url}' -f 'inputs[name]={путь.name}' -f 'inputs[sha256]={сумма}'")
    строки += [
        '', '# (3) Проверка: ход — вкладка Actions batr-world; файлы на сервере — action=status; с сайта:',
        f"gh api -X POST repos/{РЕПОЗИТОРИЙ_САЙТА}/actions/workflows/{WORKFLOW}/dispatches -f ref=main -f 'inputs[action]=status'",
    ]
    for путь, _, _ in файлы:
        строки.append(f'curl -sSI https://aiustaz.pro{ПАПКА_САЙТА}{путь.name} | grep -iE "^(HTTP|content-type|content-length|cache-control)"')
    строки += ['', '# (4) Выпуск mugalim: content/alifba/videos.json (запись выше) → PR → сборка → выкладка (только после шага 2).']
    return '\n'.join(строки)


def main(argv=None):
    п = argparse.ArgumentParser(description='Видеоурок «Арабский алфавит» к выкладке (ничего не загружает).')
    п.add_argument('--letter', required=True, help='id буквы из content/letters.json (alif, ba, …)')
    п.add_argument('--lang', required=True, choices=ЯЗЫКИ)
    п.add_argument('--video', required=True, type=pathlib.Path)
    п.add_argument('--poster', type=pathlib.Path, help='обложка (png/jpg/webp); нет — кадр ролика')
    п.add_argument('--poster-at', type=float, default=2.0, help='секунда кадра для постера (без --poster)')
    п.add_argument('--no-480', action='store_true', help='без облегчённого 480p')
    п.add_argument('--out', type=pathlib.Path, default=КОРЕНЬ / 'media-out' / 'alifba')
    п.add_argument('--videos-json', type=pathlib.Path, default=ВИДЕО_JSON)
    а = п.parse_args(argv)
    for инстр in ('ffmpeg', 'ffprobe'):
        if not shutil.which(инстр):
            raise Ошибка(f'нет {инстр} (apt install ffmpeg)')
    порядок = порядок_букв()
    if а.letter not in порядок:
        raise Ошибка(f'буква {а.letter!r} — не из 28 букв content/letters.json')
    ш, в, длит, звук = проверить_исходник(а.video)
    print(f'Исходник: {а.video.name} — {ш}×{в}, {длит:.1f} с, звук: {"есть" if звук else "НЕТ"}')
    if not звук:
        print('  ВНИМАНИЕ: в ролике нет звука', file=sys.stderr)
    а.out.mkdir(parents=True, exist_ok=True)
    основа = f'{а.letter}-{а.lang}'
    файлы = []
    врем = а.out / f'.{основа}.720.tmp.mp4'
    перекодировать(а.video, врем, '720', звук)
    длит720, бит720 = проверить_ролик(врем, '720')
    ролик, сумма = с_хэшем(врем, основа, 'mp4')
    файлы.append((ролик, сумма, 'video/mp4'))
    запись = {'src': ПАПКА_САЙТА + ролик.name}
    if not а.no_480:
        врем = а.out / f'.{основа}.480.tmp.mp4'
        перекодировать(а.video, врем, '480', звук)
        _, бит480 = проверить_ролик(врем, '480')
        ролик480, сумма480 = с_хэшем(врем, основа + '-480', 'mp4')
        файлы.append((ролик480, сумма480, 'video/mp4'))
        запись['src480'] = ПАПКА_САЙТА + ролик480.name
    врем = а.out / f'.{основа}.poster.tmp.jpg'
    сделать_постер(а.video, а.poster, а.poster_at, врем)
    постер, сумма_п = с_хэшем(врем, основа, 'jpg')
    файлы.append((постер, сумма_п, 'image/jpeg'))
    запись['poster'] = ПАПКА_САЙТА + постер.name
    запись['длительность'] = round(длит720)
    запись['sha256'] = сумма
    запись['байт'] = ролик.stat().st_size
    if not а.no_480:
        запись['sha256_480'] = сумма480
        запись['байт_480'] = ролик480.stat().st_size
    запись['sha256_постер'] = сумма_п
    записать_json(а.videos_json, а.letter, а.lang, запись, порядок)
    if а.videos_json.resolve() == ВИДЕО_JSON.resolve():
        build_videos.записать()  # облегчённая копия для приложения (app/src/alifba/videos.generated.json)
    print('\nФайлы (в git не кладём):')
    for путь, с, _ in файлы:
        print(f'  {путь}  {путь.stat().st_size:,} байт  sha256 {с}'.replace(',', ' '))
    print(f'  720p ≈ {бит720 / 1e6:.2f} Мбит/с' + ('' if а.no_480 else f', 480p ≈ {бит480 / 1e6:.2f} Мбит/с') + f', {длит720:.1f} с')
    print(f'\nЗапись {а.letter}.{а.lang} → {а.videos_json}:')
    print(json.dumps(запись, ensure_ascii=False, indent=2))
    print('\nКоманды публикации (выполняет владелец; скрипт ничего не загружает):\n')
    print(команды(файлы))


if __name__ == '__main__':
    try:
        main()
    except Ошибка as о:
        print('ОШИБКА: ' + str(о), file=sys.stderr)
        sys.exit(1)
