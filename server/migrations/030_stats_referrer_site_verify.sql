-- 030: «Откуда пришли» и кампании (UTM) в своей статистике, iPhone-приложение в «как открыли», коды подтверждения сайта
-- для поисковиков (раздел «Интеграции» админки).
-- Решение владельца 29.11.2026: тег Google Analytics / gtag НЕ ставим (CLAUDE.md: без сторонней аналитики и рекламного
-- трекинга, QML; в анкетах App Store / Google Play — «трекинга нет»); вместо него — «Ок делай 3 пункта»: 1) откуда пришли
-- в нашей статистике, 2) Search Console — владелец подтверждает домен через DNS сам, 3) раздел «Интеграции» в админке.
-- Приватность: от реферера клиент присылает только ГРУППУ источника (google, instagram, … или домен второго уровня
-- другого сайта), без полного адреса и параметров поиска; UTM — только utm_source / utm_medium / utm_campaign,
-- [a-z0-9_.-], ≤ 64. IP по-прежнему не храним.
-- Только добавляющая миграция: прежние столбцы и ограничения (007, 028) не трогаем.

-- Группа источника сеанса: direct (прямой заход), google, yandex, bing, instagram, facebook, whatsapp, telegram, tiktok,
-- youtube, vk, batr.kz, app (другое приложение Android), или домен второго уровня другого сайта (example.com).
-- NULL — сеанс до 030 (группу досчитывает сервер из прежнего столбца ref: stats.ХранилищеСтатистики.дозаполнить_группы).
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS ref_group TEXT
    CHECK (ref_group IS NULL OR ref_group ~ '^[a-z0-9.-]{1,40}$');
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS utm_source TEXT NOT NULL DEFAULT ''
    CHECK (utm_source ~ '^[a-z0-9_.-]{0,64}$');
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS utm_medium TEXT NOT NULL DEFAULT ''
    CHECK (utm_medium ~ '^[a-z0-9_.-]{0,64}$');
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS utm_campaign TEXT NOT NULL DEFAULT ''
    CHECK (utm_campaign ~ '^[a-z0-9_.-]{0,64}$');
-- iPhone-приложение AI Ustaz (оболочка ios-app/, ?source=ios): отдельной меткой — ограничение source (028) не меняем.
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS app_shell TEXT NOT NULL DEFAULT ''
    CHECK (app_shell IN ('', 'ios'));
CREATE INDEX IF NOT EXISTS stats_sessions_ref_group_null ON stats_sessions (ref) WHERE ref_group IS NULL;

-- Настройки сайта из админки (как game_settings у викторины): 'verification' — коды подтверждения Google Search Console,
-- Яндекс Вебмастера и Bing Webmaster (публичные строки, не секреты; отдаются только файлами /google….html,
-- /yandex_….html, /BingSiteAuth.xml — server/site_verify.py). Кто и когда менял — в admin_audit.
CREATE TABLE IF NOT EXISTS site_settings (
    key          TEXT PRIMARY KEY CHECK (key ~ '^[a-z_]{1,40}$'),
    value        JSONB NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by   TEXT NOT NULL DEFAULT ''
);
