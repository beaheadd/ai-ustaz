-- 034: установки iPhone-приложения AI Ustaz (оболочка ios-app/, App Store) в статистике админки.
-- Владелец 02.12.2026 (по снимку «Админ-панель → Статистика»): «можем ли сюда добавить установки с Apple и активные
-- клиенты? Сколько активных людей, то есть каждый день пользуется?» → плитка «Из App Store (iPhone)» рядом с «Из Google
-- Play» (по тому же принципу: первое открытие приложения на устройстве; одно устройство — одна установка).
-- Приватность: те же анонимный id устройства и день по Алматы, что в stats_installs (028); новых данных нет.
-- Только добавляющая миграция: ограничение stats_installs.kind IN ('pwa','twa') (028) не меняем — iPhone отдельно.

CREATE TABLE IF NOT EXISTS stats_installs_ios (
    sid   TEXT PRIMARY KEY CHECK (sid ~ '^[A-Za-z0-9_-]{16,32}$'),
    day   DATE NOT NULL                                                  -- первое открытие в iPhone-приложении, по Алматы
);
CREATE INDEX IF NOT EXISTS stats_installs_ios_day ON stats_installs_ios (day);

-- Прошлые открытия iPhone-приложения (app_shell 'ios' с 030; сырые сеансы — 90 дней) → установки и суточные итоги.
INSERT INTO stats_installs_ios (sid, day)
    SELECT sid, min(day) FROM stats_sessions WHERE app_shell = 'ios' GROUP BY sid
    ON CONFLICT DO NOTHING;
INSERT INTO stats_daily (day, metric, key, value)
    SELECT day, 'install', 'ios', count(*) FROM stats_installs_ios GROUP BY day
    ON CONFLICT DO NOTHING;
