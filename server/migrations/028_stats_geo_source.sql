-- 028: полная статистика для админки — страна и город по IP, как открыли приложение, установки, действия, 8 языков.
-- Владелец 30.11.2026 (закрытое тестирование Google Play, TWA pro.aiustaz.app): «Мне нужна полная информация. Актуальная,
-- полная: сколько людей зашли, сколько скачали приложение с сайта, сколько пользуются, что смотрят. Всё это — в админ
-- панели. Потом определение по IP… чтобы мы знали, из каких городов, стран люди заходят. GeoIP — поставить».
-- Приватность: страна и город — из IP на нашем сервере (server/geo.py, база DB-IP City Lite в /opt/mugalim/geo), сам IP
-- не храним и не пишем в журнал (как и раньше — только хэш на минуту для лимита). Координат нет.
-- Только добавляющая миграция: прежние столбцы и ограничения 007 не трогаем (lang IN ('ru','kk','uz','en','-') —
-- язык ar/tr/id/ur кладём в новый lang_tag, в lang — '-'; читаем COALESCE(lang_tag, lang)).

-- Сеанс: язык (8 языков интерфейса), как открыли и место по IP.
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS lang_tag TEXT
    CHECK (lang_tag IS NULL OR lang_tag IN ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur'));
-- Как открыли: web — сайт во вкладке браузера; pwa — установлено с сайта (экран «Домой», start_url ?source=pwa);
-- twa — приложение из Google Play (pro.aiustaz.app, start_url ?source=twa); '' — старый клиент (до 30.11.2026).
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT ''
    CHECK (source IN ('', 'web', 'pwa', 'twa'));
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT ''
    CHECK (country ~ '^([A-Z]{2})?$');                                   -- ISO 3166-1, '' — не определена
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT ''
    CHECK (char_length(city) <= 80);                                     -- название из базы (en), '' — не определён
ALTER TABLE stats_sessions ADD COLUMN IF NOT EXISTS city_ru TEXT NOT NULL DEFAULT ''
    CHECK (char_length(city_ru) <= 80);                                  -- то же по-русски, если есть в базе
-- «Сейчас онлайн» — последние 5 минут.
CREATE INDEX IF NOT EXISTS stats_sessions_last ON stats_sessions (last_at);

-- Установки: устройство впервые открыло приложение с экрана телефона (pwa, а также событие браузера appinstalled)
-- или из Google Play (twa). Одно устройство — одна установка каждого вида.
CREATE TABLE IF NOT EXISTS stats_installs (
    sid   TEXT NOT NULL CHECK (sid ~ '^[A-Za-z0-9_-]{16,32}$'),
    kind  TEXT NOT NULL CHECK (kind IN ('pwa', 'twa')),
    day   DATE NOT NULL,                                                 -- по Алматы
    PRIMARY KEY (sid, kind)
);
CREATE INDEX IF NOT EXISTS stats_installs_day ON stats_installs (day);

-- Действия без экрана: check — проверка чтения голосом (ответ речевого сервиса), pages — сура открыта «Страницами».
CREATE TABLE IF NOT EXISTS stats_actions (
    day     DATE NOT NULL,
    action  TEXT NOT NULL CHECK (action ~ '^[a-z0-9-]{1,20}$'),
    hits    BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (day, action)
);
