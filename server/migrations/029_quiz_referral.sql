-- 029: викторина «Вопросы по исламу» со списком лидеров и конкурс приглашений (server/quiz.py, server/referral.py).
-- Владелец 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее
-- количество вопросов, он набирает очки. И такой будет список лидеров… Мы разыгрываем призы между теми, кто привлечёт
-- к нашему приложению наибольшее количество людей… у каждого будет своя ссылка». Уточнения: призы — по местам (топ-3 /
-- топ-10), без случайного розыгрыша; приглашённый — новое устройство, впервые открывшее AI Ustaz по ссылке и вернувшееся
-- на другой день (по Алматы); в списках — только никнейм аккаунта 16+; без аккаунта играть можно, но без места.
-- Приватность (CLAUDE.md): без IP (лимиты — хэш IP на час в push_limits), без настоящего имени и почты в списках; номер
-- устройства — случайный, приходит с устройства и хранится только хэшем (sha256). Удаление аккаунта удаляет ник, раунды,
-- код и засчитанные приглашения (ON DELETE CASCADE). Только добавляющая миграция.

-- Профиль игр аккаунта: ник для списков лидеров (модератор может скрыть — до смены ника), отметка «дисквалифицирован»
-- (накрутка: не в списках лидеров) и короткий код ссылки-приглашения.
CREATE TABLE IF NOT EXISTS game_profiles (
    user_id      BIGINT PRIMARY KEY REFERENCES account_users (id) ON DELETE CASCADE,
    nick         TEXT CHECK (nick IS NULL OR length(nick) BETWEEN 3 AND 20),
    nick_key     TEXT UNIQUE CHECK (nick_key IS NULL OR length(nick_key) BETWEEN 1 AND 40),
    nick_at      TIMESTAMPTZ,
    nick_hidden  BOOLEAN NOT NULL DEFAULT FALSE,
    banned       BOOLEAN NOT NULL DEFAULT FALSE,
    ref_code     TEXT UNIQUE CHECK (ref_code IS NULL OR ref_code ~ '^[a-z2-9]{6,10}$'),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Раунды викторины: 10 вопросов, по одному; время — по часам сервера (asked_at — когда выдан текущий вопрос; следующий
-- выдаётся только по запросу приложения — пока человек смотрит разбор ответа, время не идёт).
-- id — sha256 случайного токена раунда (сам токен — только у приложения). user_id — аккаунт (раунд в рейтинге) или NULL;
-- device — sha256 анонимного номера устройства (только для лимита без аккаунта). Раунды без аккаунта и брошенные —
-- удаляются через 7 дней; раунды аккаунта — пока есть аккаунт (из них — списки лидеров «неделя» и «всё время»).
CREATE TABLE IF NOT EXISTS quiz_rounds (
    id           TEXT PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
    user_id      BIGINT REFERENCES account_users (id) ON DELETE CASCADE,
    device       TEXT CHECK (device IS NULL OR device ~ '^[0-9a-f]{32}$'),
    lang         TEXT NOT NULL CHECK (lang IN ('ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur')),
    day          DATE NOT NULL,                    -- сутки по Алматы (UTC+5)
    week         DATE NOT NULL,                    -- понедельник недели по Алматы
    started_at   TIMESTAMPTZ NOT NULL,
    questions    JSONB NOT NULL,                   -- [{q: id вопроса, p: [порядок вариантов]}] ×10
    answers      JSONB NOT NULL DEFAULT '[]',      -- [{c: выбор (−1 — время вышло), ms: мс по серверу, pts}]
    current      SMALLINT NOT NULL DEFAULT 0,
    issued       BOOLEAN NOT NULL DEFAULT TRUE,    -- текущий вопрос уже выдан (время идёт с asked_at)
    asked_at     TIMESTAMPTZ NOT NULL,
    score        INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
    correct      SMALLINT NOT NULL DEFAULT 0,
    status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'abandoned')),
    finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS quiz_rounds_user ON quiz_rounds (user_id, day) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS quiz_rounds_device ON quiz_rounds (device, day) WHERE device IS NOT NULL;
CREATE INDEX IF NOT EXISTS quiz_rounds_week ON quiz_rounds (week, status) WHERE user_id IS NOT NULL;

-- Переходы по ссылке-приглашению: одно устройство — одна запись (первое открытие AI Ustaz на нём было по ссылке).
-- device — sha256 анонимного номера устройства; token_hash — sha256 токена, выданного при первом открытии (возвращение
-- засчитывается только с ним). Засчитано — когда устройство открыло приложение на другой день по Алматы (counted_day).
-- Незасчитанные — удаляются через 30 дней.
CREATE TABLE IF NOT EXISTS ref_visits (
    device       TEXT PRIMARY KEY CHECK (device ~ '^[0-9a-f]{32}$'),
    inviter      BIGINT NOT NULL REFERENCES account_users (id) ON DELETE CASCADE,
    token_hash   TEXT NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    first_day    DATE NOT NULL,
    visited_at   TIMESTAMPTZ NOT NULL,
    counted_day  DATE,
    counted_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ref_visits_inviter ON ref_visits (inviter, counted_day);

-- Настройки игр из админки: период конкурса приглашений, призы по местам (текст владельца на языках), сколько мест.
CREATE TABLE IF NOT EXISTS game_settings (
    key          TEXT PRIMARY KEY CHECK (key ~ '^[a-z_]{1,40}$'),
    value        JSONB NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
