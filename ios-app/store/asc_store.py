#!/usr/bin/env python3
"""Страница AI Ustaz в App Store Connect — заполнение через App Store Connect API (без ручного ввода).

Назначение: тексты (ru, en-US), категории, авторское право, права на контент, возрастной рейтинг, цена «бесплатно»,
страны (все, кроме Китая), сведения для проверки App Review, скриншоты iPhone 6,9" и iPad 13" (screenshots-ipad/, с 1.0.1 —
владелец 30.11.2026 «и для айпада»), привязка сборки к версии.
Запуск — только из workflow .github/workflows/ios-store.yml: ключ API приходит из секретов GitHub в окружение
(ASC_ISSUER_ID, ASC_KEY_ID, ASC_KEY_P8) и нигде не печатается.

Контракт: python ios-app/store/asc_store.py --steps texts,categories,... [--version 1.0.0] [--build N]
  Шаги независимы: ошибка одного не останавливает остальные; в конце — сводка, код выхода 1, если что-то не вышло.
  Повторный запуск безопасен: существующее обновляется (PATCH), скриншоты в наборе заменяются целиком.
Решения владельца: категории «Стиль жизни» + «Образование», страны — все, кроме Китая, права на контент —
«выпускаем, условия — параллельно» (29.11.2026). Бесплатно, без покупок и рекламы (CLAUDE.md).
Раздел «Конфиденциальность приложения» (App Privacy) API не заполняет — его владелец отмечает вручную.
"""
import argparse
import glob
import hashlib
import json
import os
import re
import sys
import time

import jwt
import requests

АДРЕС = 'https://api.appstoreconnect.apple.com'
ПАКЕТ = 'pro.aiustaz.app'
ЗДЕСЬ = os.path.dirname(os.path.abspath(__file__))
БЕЗ_СТРАН = {'CHN'}  # решение владельца 29.11.2026: все страны, кроме Китая

_токен = {'знач': '', 'до': 0}


def токен():
    if time.time() < _токен['до'] - 60:
        return _токен['знач']
    сейчас = int(time.time())
    _токен['знач'] = jwt.encode(
        {'iss': os.environ['ASC_ISSUER_ID'], 'iat': сейчас, 'exp': сейчас + 1080, 'aud': 'appstoreconnect-v1'},
        os.environ['ASC_KEY_P8'].replace('\\n', '\n'), algorithm='ES256',
        headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})
    _токен['до'] = сейчас + 1080
    return _токен['знач']


class ОшибкаAPI(Exception):
    def __init__(self, ответ):
        self.код = ответ.status_code
        try:
            self.ошибки = ответ.json().get('errors', [])
        except ValueError:
            self.ошибки = [{'detail': ответ.text[:300]}]
        super().__init__(f'{ответ.request.method} {ответ.url.split("?")[0].replace(АДРЕС, "")} → {self.код}: ' +
                         '; '.join(f"{о.get('title', '')} {о.get('detail', '')}".strip() for о in self.ошибки))


def api(метод, путь, тело=None, параметры=None):
    for попытка in range(4):
        ответ = requests.request(метод, АДРЕС + путь, json=тело, params=параметры, timeout=60,
                                 headers={'Authorization': 'Bearer ' + токен()})
        if ответ.status_code in (429, 500, 502, 503, 504) and попытка < 3:
            time.sleep(3 * (попытка + 1))
            continue
        if ответ.status_code >= 400:
            raise ОшибкаAPI(ответ)
        return ответ.json() if ответ.content else {}


def все(путь, параметры=None):
    параметры = dict(параметры or {}, limit=200)
    данные = []
    while путь:
        ответ = api('GET', путь, параметры=параметры)
        данные += ответ.get('data', [])
        следующая = ответ.get('links', {}).get('next')
        путь, параметры = (следующая.replace(АДРЕС, ''), None) if следующая else (None, None)
    return данные


def исправить(тип, ид, атрибуты):
    return api('PATCH', f'/v1/{тип}/{ид}', {'data': {'type': тип, 'id': ид, 'attributes': атрибуты}})


def создать(тип, атрибуты, связи):
    данные = {'type': тип, 'relationships': {имя: {'data': {'type': т, 'id': и}} for имя, (т, и) in связи.items()}}
    if атрибуты:
        данные['attributes'] = атрибуты
    return api('POST', f'/v1/{тип}', {'data': данные})['data']


# ── контекст: приложение, информация о приложении, версия ────────────────────────────────────────────
def приложение():
    данные = api('GET', '/v1/apps', параметры={'filter[bundleId]': ПАКЕТ})['data']
    if not данные:
        raise SystemExit(f'Приложение {ПАКЕТ} не найдено в App Store Connect (создано? ключ из той же команды?)')
    return данные[0]


def инфо_приложения(ид_прил):
    инфо = все(f'/v1/apps/{ид_прил}/appInfos')
    живые = ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO')
    for и in инфо:
        if (и['attributes'].get('state') or и['attributes'].get('appStoreState')) not in живые:
            return и
    return инфо[0]


def версия(ид_прил, строка_версии):
    версии = все(f'/v1/apps/{ид_прил}/appStoreVersions', {'filter[platform]': 'IOS'})
    редактируемые = [в for в in версии if в['attributes'].get('appStoreState') in (
        'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY')]
    for в in версии:  # для сводки: что сейчас в App Store Connect
        print(f"  версия {в['attributes']['versionString']}: {в['attributes'].get('appStoreState')}")
    if редактируемые:
        в = редактируемые[0]
        if строка_версии and в['attributes']['versionString'] != строка_версии:
            # номер версии в App Store должен совпадать с версией сборки (CFBundleShortVersionString)
            в = исправить('appStoreVersions', в['id'], {'versionString': строка_версии})['data']
            print(f'  версия в App Store → {строка_версии}')
        return в
    занята = [в for в in версии if в['attributes']['versionString'] == строка_версии]
    if занята:
        raise SystemExit(f"Версия {строка_версии} уже {занята[0]['attributes'].get('appStoreState')} — новую сборку "
                         f"выпускать под следующим номером (version=…)")
    return создать('appStoreVersions', {'platform': 'IOS', 'versionString': строка_версии or '1.0.0'},
                   {'app': ('apps', ид_прил)})


# ── шаги ─────────────────────────────────────────────────────────────────────────────────────────────
def шаг_тексты(кт):
    мета = кт['мета']
    лок_инфо = {л['attributes']['locale']: л for л in все(f"/v1/appInfos/{кт['инфо']['id']}/appInfoLocalizations")}
    лок_версии = {л['attributes']['locale']: л for л in
                  все(f"/v1/appStoreVersions/{кт['версия']['id']}/appStoreVersionLocalizations")}
    for лок, т in мета['locales'].items():
        поля_инфо = {'name': т['name'], 'subtitle': т['subtitle'], 'privacyPolicyUrl': т['privacyPolicyUrl']}
        if лок in лок_инфо:
            исправить('appInfoLocalizations', лок_инфо[лок]['id'], поля_инфо)
        else:
            создать('appInfoLocalizations', dict(поля_инфо, locale=лок), {'appInfo': ('appInfos', кт['инфо']['id'])})
        поля_версии = {к: т[к] for к in ('description', 'keywords', 'promotionalText', 'supportUrl', 'marketingUrl')}
        # «Что нового» (metadata.json whatsNew; владелец 30.11.2026 — виджет «Время намаза»): у первой версии 1.0.0 поля нет.
        if т.get('whatsNew') and кт['версия']['attributes'].get('versionString') != '1.0.0':
            поля_версии['whatsNew'] = т['whatsNew']
        if лок not in лок_версии:  # новая локаль в appInfo сама создаёт локаль версии — перечитать
            лок_версии = {л['attributes']['locale']: л for л in
                          все(f"/v1/appStoreVersions/{кт['версия']['id']}/appStoreVersionLocalizations")}
        if лок in лок_версии:
            ид = лок_версии[лок]['id']
            исправить('appStoreVersionLocalizations', ид, поля_версии)
        else:
            ид = создать('appStoreVersionLocalizations', dict(поля_версии, locale=лок),
                         {'appStoreVersion': ('appStoreVersions', кт['версия']['id'])})['id']
        кт.setdefault('лок_версии', {})[лок] = ид
        print(f'  {лок}: имя, подзаголовок, описание, ключевые слова, промотекст, адреса' + (', что нового' if 'whatsNew' in поля_версии else ''))
    исправить('appStoreVersions', кт['версия']['id'], {'copyright': мета['copyright']})
    print(f"  авторское право: {мета['copyright']}")


def шаг_категории(кт):
    мета = кт['мета']
    api('PATCH', f"/v1/appInfos/{кт['инфо']['id']}", {'data': {'type': 'appInfos', 'id': кт['инфо']['id'], 'relationships': {
        'primaryCategory': {'data': {'type': 'appCategories', 'id': мета['primaryCategory']}},
        'secondaryCategory': {'data': {'type': 'appCategories', 'id': мета['secondaryCategory']}}}}})
    print(f"  {мета['primaryCategory']} + {мета['secondaryCategory']}")


def шаг_права(кт):
    исправить('apps', кт['прил']['id'], {'contentRightsDeclaration': кт['мета']['contentRights']})
    print(f"  {кт['мета']['contentRights']}")


ВОЗРАСТ = {  # docs: ios/age-rating.md — содержания для взрослых нет; ожидаемый рейтинг 4+
    'alcoholTobaccoOrDrugUseOrReferences': 'NONE', 'contests': 'NONE', 'gamblingSimulated': 'NONE',
    'horrorOrFearThemes': 'NONE', 'matureOrSuggestiveThemes': 'NONE', 'medicalOrTreatmentInformation': 'NONE',
    'profanityOrCrudeHumor': 'NONE', 'sexualContentGraphicAndNudity': 'NONE', 'sexualContentOrNudity': 'NONE',
    'violenceCartoonOrFantasy': 'NONE', 'violenceRealistic': 'NONE',
    'violenceRealisticProlongedGraphicOrSadistic': 'NONE', 'gunsOrOtherWeapons': 'NONE',
    'gambling': False, 'unrestrictedWebAccess': False, 'lootBox': False, 'messagingAndChat': False,
    'userGeneratedContent': False, 'parentalControls': False, 'ageAssurance': False, 'advertising': False,
    'healthOrWellnessTopics': False, 'kidsAgeBand': None,
}


def шаг_возраст(кт):
    ид = api('GET', f"/v1/appInfos/{кт['инфо']['id']}/ageRatingDeclaration")['data']['id']
    поля, пробовали_NONE = dict(ВОЗРАСТ), set()
    for _ in range(3 * len(поля)):
        try:
            исправить('ageRatingDeclarations', ид, поля)
            print(f'  все ответы «нет» ({len(поля)} полей)')
            return
        except ОшибкаAPI as о:
            нужные = {м.group(1) for е in о.ошибки if 'missing' in (е.get('title', '') + е.get('detail', '')).lower()
                      for м in [re.search(r"attribute '(\w+)'", е.get('detail', ''))] if м} - set(поля)
            if нужные:  # Apple добавила вопрос в анкету — у нас такого нет: «нет»
                for к in нужные:
                    print(f'  новое поле {к} → нет')
                    поля[к] = False
                continue
            плохие = {е.get('source', {}).get('pointer', '').rsplit('/', 1)[-1] for е in о.ошибки} & set(поля)
            if not плохие:
                raise
            for к in плохие:
                if поля[к] is False and к not in пробовали_NONE:  # «нет» не подошло по типу — уровень NONE
                    пробовали_NONE.add(к)
                    поля[к] = 'NONE'
                    print(f'  поле {к} → NONE')
                else:  # Apple убрала вопрос из анкеты — пропускаем
                    print(f'  поле {к} не принято, пропускаю')
                    поля.pop(к)
    raise RuntimeError('анкета возраста не принята')


def шаг_цена(кт):
    ид_прил = кт['прил']['id']
    точки = все(f'/v1/apps/{ид_прил}/appPricePoints', {'filter[territory]': 'USA'})
    бесплатно = next(т for т in точки if float(т['attributes'].get('customerPrice') or 0) == 0)
    api('POST', '/v1/appPriceSchedules', {
        'data': {'type': 'appPriceSchedules', 'relationships': {
            'app': {'data': {'type': 'apps', 'id': ид_прил}},
            'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}},
            'manualPrices': {'data': [{'type': 'appPrices', 'id': '${price}'}]}}},
        'included': [{'type': 'appPrices', 'id': '${price}', 'attributes': {'startDate': None},
                      'relationships': {'appPricePoint': {'data': {'type': 'appPricePoints', 'id': бесплатно['id']}}}}]})
    print('  бесплатно (Free)')


def шаг_страны(кт):
    ид_прил = кт['прил']['id']
    страны = [т['id'] for т in все('/v1/territories')]
    try:
        есть = api('GET', f'/v1/apps/{ид_прил}/appAvailabilityV2')['data']
    except ОшибкаAPI as о:
        if о.код != 404:
            raise
        есть = None
    if not есть:
        api('POST', '/v2/appAvailabilities', {
            'data': {'type': 'appAvailabilities', 'attributes': {'availableInNewTerritories': True}, 'relationships': {
                'app': {'data': {'type': 'apps', 'id': ид_прил}},
                'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': f'${{{с}}}'} for с in страны]}}},
            'included': [{'type': 'territoryAvailabilities', 'id': f'${{{с}}}', 'attributes': {'available': с not in БЕЗ_СТРАН},
                          'relationships': {'territory': {'data': {'type': 'territories', 'id': с}}}} for с in страны]})
    else:
        for т in все(f"/v2/appAvailabilities/{есть['id']}/territoryAvailabilities", {'include': 'territory'}):
            страна = т['relationships']['territory']['data']['id']
            нужно = страна not in БЕЗ_СТРАН
            if т['attributes'].get('available') != нужно:
                исправить('territoryAvailabilities', т['id'], {'available': нужно})
    print(f'  {len(страны) - len(БЕЗ_СТРАН & set(страны))} стран, без: {", ".join(sorted(БЕЗ_СТРАН))}')


def шаг_проверка(кт):
    р = {к: з for к, з in кт['мета']['review'].items() if not к.startswith('_')}
    фамилия, телефон = os.environ.get('REVIEW_LAST_NAME', '').strip(), os.environ.get('REVIEW_PHONE', '').strip()
    р['contactLastName'] = фамилия or р.get('contactLastName') or кт['мета']['review']['contactFirstName']
    if телефон:
        р['contactPhone'] = телефон
    try:
        есть = api('GET', f"/v1/appStoreVersions/{кт['версия']['id']}/appStoreReviewDetail")['data']
    except ОшибкаAPI as о:
        if о.код != 404:
            raise
        есть = None
    if есть:
        исправить('appStoreReviewDetails', есть['id'], р)
    else:
        создать('appStoreReviewDetails', р, {'appStoreVersion': ('appStoreVersions', кт['версия']['id'])})
    print('  контакт, заметки для проверяющего, вход не обязателен' + ('' if телефон else ' (телефон не задан!)'))


def загрузить_снимок(ид_набора, путь):
    данные = open(путь, 'rb').read()
    снимок = создать('appScreenshots', {'fileName': os.path.basename(путь), 'fileSize': len(данные)},
                     {'appScreenshotSet': ('appScreenshotSets', ид_набора)})
    for оп in снимок['attributes']['uploadOperations']:
        кусок = данные[оп['offset']:оп['offset'] + оп['length']]
        заголовки = {з['name']: з['value'] for з in оп.get('requestHeaders', [])}
        ответ = requests.request(оп['method'], оп['url'], data=кусок, headers=заголовки, timeout=120)
        ответ.raise_for_status()
    исправить('appScreenshots', снимок['id'], {'uploaded': True, 'sourceFileChecksum': hashlib.md5(данные).hexdigest()})


# Наборы скриншотов: папка → тип экрана в App Store Connect. iPhone 6,9" (1320×2868) — обязателен; iPad 13"
# (2064×2752) — обязателен, когда приложение поддерживает iPad (владелец 30.11.2026 «и для айпада», версия 1.0.1).
# Папки нет — набор не трогаем.
НАБОРЫ = (('screenshots', 'APP_IPHONE_67', 'iPhone 6,9"'), ('screenshots-ipad', 'APP_IPAD_PRO_3GEN_129', 'iPad 13"'))


def заменить_набор(ид_лок, наборы, тип, файлы):
    """Набор типа `тип` у локали версии: старые скриншоты удалить, залить `файлы` по порядку."""
    набор = next((н for н in наборы if н['attributes']['screenshotDisplayType'] == тип), None)
    if набор:
        for с in все(f"/v1/appScreenshotSets/{набор['id']}/appScreenshots"):
            api('DELETE', f"/v1/appScreenshots/{с['id']}")
    else:
        набор = создать('appScreenshotSets', {'screenshotDisplayType': тип},
                        {'appStoreVersionLocalization': ('appStoreVersionLocalizations', ид_лок)})
    for ф in файлы:
        загрузить_снимок(набор['id'], ф)


def шаг_скриншоты(кт):
    лок_версии = кт.get('лок_версии') or {л['attributes']['locale']: л['id'] for л in
                                         все(f"/v1/appStoreVersions/{кт['версия']['id']}/appStoreVersionLocalizations")}
    for лок, ид_лок in лок_версии.items():
        наборы = None
        for папка, тип, имя in НАБОРЫ:
            файлы = sorted(glob.glob(os.path.join(ЗДЕСЬ, папка, лок, '*.jpg')))
            if not файлы:
                continue
            if наборы is None:
                наборы = все(f'/v1/appStoreVersionLocalizations/{ид_лок}/appScreenshotSets')
            заменить_набор(ид_лок, наборы, тип, файлы)
            print(f'  {лок}: {len(файлы)} скриншотов {имя}')


def шаг_сборка(кт):
    номер = кт['арг'].build
    фильтр = {'filter[app]': кт['прил']['id'], 'sort': '-uploadedDate', 'limit': 20}
    if номер:
        фильтр['filter[version]'] = номер
    for _ in range(40):  # обработка в Apple — до ~20 минут
        сборки = [с for с in api('GET', '/v1/builds', параметры=фильтр)['data']
                  if с['attributes'].get('processingState') == 'VALID' and not с['attributes'].get('expired')]
        if сборки:
            break
        print('  сборка ещё обрабатывается в Apple, жду 30 с…')
        time.sleep(30)
    else:
        raise RuntimeError('готовой сборки нет — проверьте TestFlight')
    сборка = сборки[0]
    if сборка['attributes'].get('usesNonExemptEncryption') is None:
        исправить('builds', сборка['id'], {'usesNonExemptEncryption': False})
    api('PATCH', f"/v1/appStoreVersions/{кт['версия']['id']}/relationships/build",
        {'data': {'type': 'builds', 'id': сборка['id']}})
    print(f"  к версии привязана сборка {сборка['attributes']['version']}")


def шаг_отправка(кт):
    """Отправить версию на проверку App Review (владелец 04.12.2026: «Выкладывай на iPhone новую версию» — раньше
    это была кнопка «Добавить для проверки» в App Store Connect). Без привязанной сборки не отправляем."""
    вид = кт['версия']['id']
    сборка = api('GET', f'/v1/appStoreVersions/{вид}/build')['data']
    if not сборка:
        raise RuntimeError('к версии не привязана сборка — сначала шаг build')
    открытые = api('GET', '/v1/reviewSubmissions', параметры={
        'filter[app]': кт['прил']['id'], 'filter[platform]': 'IOS', 'filter[state]': 'READY_FOR_REVIEW'})['data']
    if открытые:
        отправка = открытые[0]
    else:
        отправка = создать('reviewSubmissions', {'platform': 'IOS'}, {'app': ('apps', кт['прил']['id'])})
    элементы = все(f"/v1/reviewSubmissions/{отправка['id']}/items")
    if not элементы:
        создать('reviewSubmissionItems', {}, {'reviewSubmission': ('reviewSubmissions', отправка['id']),
                                              'appStoreVersion': ('appStoreVersions', вид)})
    исправить('reviewSubmissions', отправка['id'], {'submitted': True})
    print(f"  версия {кт['версия']['attributes']['versionString']} (сборка {сборка['attributes']['version']}) "
          f"отправлена на проверку App Review")


ШАГИ = {'texts': шаг_тексты, 'categories': шаг_категории, 'rights': шаг_права, 'age': шаг_возраст,
        'price': шаг_цена, 'countries': шаг_страны, 'review': шаг_проверка, 'screenshots': шаг_скриншоты,
        'build': шаг_сборка, 'submit': шаг_отправка}


def main():
    п = argparse.ArgumentParser()
    п.add_argument('--steps', default='texts,categories,rights,age,price,countries,review,screenshots')
    п.add_argument('--version', default='1.0.0')
    п.add_argument('--build', default='')
    арг = п.parse_args()
    кт = {'арг': арг, 'мета': json.load(open(os.path.join(ЗДЕСЬ, 'metadata.json'), encoding='utf-8'))}
    кт['прил'] = приложение()
    кт['инфо'] = инфо_приложения(кт['прил']['id'])
    кт['версия'] = версия(кт['прил']['id'], арг.version)
    print(f"Приложение {ПАКЕТ} (Apple ID {кт['прил']['id']}), версия {кт['версия']['attributes']['versionString']}")
    итог = []
    for имя in [ш.strip() for ш in арг.steps.split(',') if ш.strip()]:
        print(f'== {имя}')
        try:
            ШАГИ[имя](кт)
            итог.append((имя, 'OK'))
        except Exception as о:  # шаги независимы — сводка в конце
            print(f'  ОШИБКА: {о}')
            итог.append((имя, f'ОШИБКА: {о}'))
    print('\nИтог:')
    for имя, рез in итог:
        print(f'  {имя}: {рез}')
    сводка = os.environ.get('GITHUB_STEP_SUMMARY')
    if сводка:
        with open(сводка, 'a', encoding='utf-8') as ф:
            ф.write('### App Store Connect — страница AI Ustaz\n' + ''.join(f'- {и}: {р}\n' for и, р in итог))
    sys.exit(1 if any(р != 'OK' for _, р in итог) else 0)


if __name__ == '__main__':
    main()
