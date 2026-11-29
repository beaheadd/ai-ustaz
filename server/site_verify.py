"""Подтверждение сайта aiustaz.pro в Google Search Console, Яндекс Вебмастере и Bing Webmaster — БЕЗ скриптов.

Решение владельца 29.11.2026: тег Google «для анализа посещения сайта» (Google Analytics / gtag) НЕ ставим — правила
проекта (CLAUDE.md: без сторонней аналитики и рекламного трекинга), лицензия QML, ответы в анкетах App Store / Google Play
«трекинга нет». Вместо него: «Ок делай 3 пункта» — своя статистика «Откуда пришли» (server/stats.py), Search Console —
владелец подтверждает домен через DNS TXT сам, и раздел «Интеграции» в админке (этот модуль) — коды подтверждения для
поисковиков. Поисковик проверяет владение, скачивая файл с нашего домена: ни скриптов, ни запросов к Google с устройства.

Почему файлы, а не мета-тег: index.html — статическая сборка (nginx отдаёт файл без сервера), а на / ботам поисковиков
(Googlebot, bingbot, Yandex) nginx отдаёт карточку превью (batr-world deploy/aiustaz-app.nginx.conf, @aiustaz_card) —
мета-тег в index.html они бы не увидели. Поэтому в админке — подсказка «выберите способ „HTML-файл“» (Google: ресурс «Префикс
URL» → «HTML-файл»; Яндекс — «HTML-файл»; Bing — «XML-файл»). Для ресурса Google «Домен» — только DNS (владелец сам).

Контракт API:
  GET /google<код>.html     -> 200 text/html «google-site-verification: google<код>.html» — только если такой код сохранён,
                               иначе 404. <код> — [0-9a-f]{8,40} (имя файла из Search Console: google1a2b3c….html)
  GET /yandex_<код>.html    -> 200 text/html (страница с «Verification: <код>», как в файле Яндекса), иначе 404
  GET /BingSiteAuth.xml     -> 200 application/xml <?xml version="1.0"?><users><user><код></user></users>, нет кода — 404
  GET  /api/admin/integrations (viewer+) -> {google, yandex, bing, обновлено, кем}
  POST /api/admin/integrations {google?, yandex?, bing?} (admin+, X-Aiustaz-Admin: 1) -> {ок, google, yandex, bing}
       400 google|yandex|bing — не похоже на код (для Google — нужен код способа «HTML-файл», не мета-тег). Пусто — убрать.
       Каждое изменение — в журнал admin_audit («интеграции: коды подтверждения»: было → стало по системам).
  nginx (batr-world): location ~ ^/(google[0-9a-f]+\\.html|yandex_[0-9a-f]+\\.html|BingSiteAuth\\.xml)$ → 127.0.0.1:8031.

Контракт модуля:
  разобрать_код(система, строка) -> str  ('' — убрать; ValueError(система) — не похоже на код). Принимает и само имя
    файла (google1a2b….html, yandex_1a2b….html), и содержимое файла / мета-тега Яндекса и Bing (код вытаскивается).
  ХранилищеИнтеграций(хранилище) — поверх db.Хранилище (site_settings, ключ 'verification')
    .коды() -> {google, yandex, bing, обновлено, кем};  .задать(коды, кто) -> None
  register(app, *, интеграции, доступ=None, админы=None, источники)
"""
from __future__ import annotations

import json
import re
from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

СИСТЕМЫ = ('google', 'yandex', 'bing')
_ШАБЛОНЫ = {
    'google': re.compile(r'[0-9a-f]{8,40}'),
    'yandex': re.compile(r'[0-9a-f]{8,40}'),
    'bing': re.compile(r'[0-9A-F]{16,64}'),
}
_ЗАГОЛОВКИ = {'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex'}
МАКС_ТЕЛО = 4 * 1024


def разобрать_код(система: str, з: object) -> str:
    """Код из того, что вставил владелец: имя файла, сам код, содержимое файла или мета-тега. '' — убрать код."""
    if система not in СИСТЕМЫ:
        raise ValueError(система)
    if з is None:
        return ''
    if not isinstance(з, str) or len(з) > 500:
        raise ValueError(система)
    т = з.strip()
    if not т:
        return ''
    if система == 'google':
        т = т.lower()
        м = re.search(r'google([0-9a-f]{8,40})\.html', т)
        код = м.group(1) if м else т
    elif система == 'yandex':
        т = т.lower()
        м = (re.search(r'yandex_([0-9a-f]{8,40})\.html', т) or re.search(r'verification:\s*([0-9a-f]{8,40})', т)
             or re.search(r'yandex-verification"?\s+content="([0-9a-f]{8,40})"', т))
        код = м.group(1) if м else т
    else:
        м = re.search(r'<user>\s*([0-9A-Fa-f]{16,64})\s*</user>', т) or re.search(r'msvalidate\.01"?\s+content="([0-9A-Fa-f]{16,64})"', т)
        код = (м.group(1) if м else т).upper()
    if not _ШАБЛОНЫ[система].fullmatch(код):
        raise ValueError(система)
    return код


def тело_файла(система: str, код: str) -> tuple[bytes, str]:
    """Содержимое файла подтверждения — как его выдают сами системы."""
    if система == 'google':
        return f'google-site-verification: google{код}.html'.encode(), 'text/html; charset=utf-8'
    if система == 'yandex':
        return (f'<html>\n    <head>\n        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">\n    </head>\n'
                f'    <body>Verification: {код}</body>\n</html>\n').encode(), 'text/html; charset=utf-8'
    return f'<?xml version="1.0"?>\n<users>\n\t<user>{код}</user>\n</users>\n'.encode(), 'application/xml; charset=utf-8'


class ХранилищеИнтеграций:
    def __init__(self, хранилище) -> None:
        self._х = хранилище

    def коды(self) -> dict:
        with self._х.соединение() as с:
            р = с.execute("SELECT value, updated_at, updated_by FROM site_settings WHERE key = 'verification'").fetchone()
        з = р[0] if р else {}
        return {**{к: str(з.get(к, '') or '') for к in СИСТЕМЫ},
                'обновлено': int(р[1].timestamp() * 1000) if р else None, 'кем': р[2] if р else ''}

    def задать(self, коды: dict, кто: str) -> None:
        with self._х.соединение() as с:
            с.execute("""INSERT INTO site_settings (key, value, updated_at, updated_by) VALUES ('verification', %s::jsonb, now(), %s)
                         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by""",
                      (json.dumps({к: коды.get(к, '') for к in СИСТЕМЫ}), кто))


def register(app, *, интеграции: ХранилищеИнтеграций, доступ=None, админы=None,
             источники: str = 'https://aiustaz.pro,https://www.aiustaz.pro') -> None:
    разрешённые = {и.strip().rstrip('/') for и in источники.split(',') if и.strip()}

    def нет() -> Response:
        return Response(status_code=404, headers=_ЗАГОЛОВКИ)

    async def файл(система: str, код: str | None) -> Response:
        сохранённые = await run_in_threadpool(интеграции.коды)
        сохранён = сохранённые.get(система, '')
        if not сохранён or (код is not None and код != сохранён):
            return нет()
        тело, вид = тело_файла(система, сохранён)
        return Response(тело, media_type=вид, headers=_ЗАГОЛОВКИ)

    # Имя параметра пути — латиницей: Starlette распознаёт в шаблоне пути только [a-zA-Z_][a-zA-Z0-9_]*.
    @app.get('/google{code}.html', include_in_schema=False)
    async def google(code: str):
        return await файл('google', code) if _ШАБЛОНЫ['google'].fullmatch(code) else нет()

    @app.get('/yandex_{code}.html', include_in_schema=False)
    async def yandex(code: str):
        return await файл('yandex', code) if _ШАБЛОНЫ['yandex'].fullmatch(code) else нет()

    @app.get('/BingSiteAuth.xml', include_in_schema=False)
    async def bing():
        return await файл('bing', None)

    if доступ is None:
        return

    def ответ(д: dict, код: int = 200) -> JSONResponse:
        return JSONResponse(д, status_code=код, headers={'Cache-Control': 'no-store'})

    @app.get('/api/admin/integrations')
    async def прочитать(запрос: Request):
        _, отказ = await доступ(запрос, 'viewer')
        if отказ:
            return отказ
        return ответ(await run_in_threadpool(интеграции.коды))

    @app.post('/api/admin/integrations')
    async def задать(запрос: Request):
        кто, отказ = await доступ(запрос, 'admin', True)
        if отказ:
            return отказ
        источник = запрос.headers.get('origin')
        if источник is not None and источник.rstrip('/') not in разрешённые:
            return ответ({'ошибка': 'origin'}, 403)
        сырое = await запрос.body()
        if len(сырое) > МАКС_ТЕЛО:
            return ответ({'ошибка': 'size'}, 413)
        try:
            д = json.loads(сырое or b'{}')
        except (ValueError, UnicodeDecodeError):
            return ответ({'ошибка': 'json'}, 400)
        if not isinstance(д, dict) or set(д) - set(СИСТЕМЫ):
            return ответ({'ошибка': 'body'}, 400)
        было = await run_in_threadpool(интеграции.коды)
        стало = {к: было[к] for к in СИСТЕМЫ}
        for к in СИСТЕМЫ:
            if к in д:
                try:
                    стало[к] = разобрать_код(к, д[к])
                except ValueError:
                    return ответ({'ошибка': к}, 400)
        изменения = {к: {'было': было[к], 'стало': стало[к]} for к in СИСТЕМЫ if было[к] != стало[к]}
        if изменения:
            await run_in_threadpool(интеграции.задать, стало, кто.get('email', '') if кто else '')
            if админы is not None:
                await run_in_threadpool(админы.записать, кто, 'интеграции: коды подтверждения', ', '.join(изменения), изменения)
        return ответ({'ок': True, **стало, 'изменено': sorted(изменения)})

