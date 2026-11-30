#!/usr/bin/env python3
"""App ID виджета «Время намаза» и возможность App Groups — через App Store Connect API (до архива в ios-build.yml).

Владелец 30.11.2026: «время намаза, чтобы постоянно на экране блокировки выходил, как Sajda» — расширение WidgetKit
pro.aiustaz.app.widget (ios-app/ios/App/PrayerWidget/) читает расписание из общей группы group.pro.aiustaz.app.
Скрипт (повторный запуск безопасен):
  1) App ID pro.aiustaz.app.widget — создаёт, если его нет (имя «AI Ustaz Widget», iOS);
  2) у pro.aiustaz.app и pro.aiustaz.app.widget включает возможность APP_GROUPS, если она выключена.
Саму группу group.pro.aiustaz.app публичный API не создаёт и к App ID не привязывает: это делает автоматическая
подпись Xcode (-allowProvisioningUpdates) или владелец один раз руками (ios-app/README.md, «Виджет»). Скрипт пишет
об этом в сводку. Ключ — из окружения (ASC_ISSUER_ID, ASC_KEY_ID, ASC_KEY_P8), значения не печатаются.

Контракт: python ios-app/store/asc_ids.py → код 0 — всё на месте; 1 — что-то не вышло (ios-build.yml идёт дальше:
шаг continue-on-error, подпись Xcode может справиться сама).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asc_store import ОшибкаAPI, api, все, создать  # noqa: E402

ПРИЛОЖЕНИЕ = 'pro.aiustaz.app'
ВИДЖЕТ = 'pro.aiustaz.app.widget'
ГРУППА = 'group.pro.aiustaz.app'


def найти(идентификатор):
    for з in все('/v1/bundleIds', {'filter[identifier]': идентификатор, 'filter[platform]': 'IOS'}):
        if з['attributes'].get('identifier') == идентификатор:
            return з
    return None


def app_id(идентификатор, имя, создавать):
    з = найти(идентификатор)
    if з:
        print(f'  App ID {идентификатор}: есть')
        return з
    if not создавать:
        raise RuntimeError(f'App ID {идентификатор} не найден (ios-app/README.md, шаг 2)')
    з = api('POST', '/v1/bundleIds', {'data': {'type': 'bundleIds', 'attributes': {
        'identifier': идентификатор, 'name': имя, 'platform': 'IOS'}}})['data']
    print(f'  App ID {идентификатор}: создан')
    return з


def группы_приложений(з):
    типы = {в['attributes'].get('capabilityType') for в in все(f"/v1/bundleIds/{з['id']}/bundleIdCapabilities")}
    идентификатор = з['attributes'].get('identifier')
    if 'APP_GROUPS' in типы:
        print(f'  {идентификатор}: App Groups включены')
        return
    создать('bundleIdCapabilities', {'capabilityType': 'APP_GROUPS'}, {'bundleId': ('bundleIds', з['id'])})
    print(f'  {идентификатор}: App Groups включены (сейчас)')


def main():
    итог = []
    for идентификатор, имя, создавать in ((ПРИЛОЖЕНИЕ, 'AI Ustaz', False), (ВИДЖЕТ, 'AI Ustaz Widget', True)):
        try:
            группы_приложений(app_id(идентификатор, имя, создавать))
            итог.append((идентификатор, 'OK'))
        except (ОшибкаAPI, RuntimeError) as о:
            print(f'  ОШИБКА {идентификатор}: {о}')
            итог.append((идентификатор, f'ОШИБКА: {о}'))
    сводка = os.environ.get('GITHUB_STEP_SUMMARY')
    if сводка:
        with open(сводка, 'a', encoding='utf-8') as ф:
            ф.write('### App ID и App Groups (виджет «Время намаза»)\n' + ''.join(f'- {и}: {р}\n' for и, р in итог) +
                    f'- группа `{ГРУППА}` должна быть отмечена у обоих App ID (developer.apple.com → Identifiers)\n')
    sys.exit(1 if any(р != 'OK' for _, р in итог) else 0)


if __name__ == '__main__':
    main()
