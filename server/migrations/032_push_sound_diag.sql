-- Уведомления о намазе (владелец 01.12.2026): «уведомление что-то не приходит… реши этот вопрос»; «нужно, чтобы
-- пользователь выбрал… 2-3 варианта». Только добавление (миграции AI Ustaz — только добавляющие).
--   push_subscriptions.sound — звук уведомлений подписки: 'phone' (обычный; по умолчанию — и для старых подписок),
--     'silent' (тихо), 'adhan' (азан), 'takbir' (такбир) — азан и такбир играет только Android-приложение (TWA).
--   push_log.detail — подробность события без личных данных: у 'diag' — «шаг|ошибка|браузер|разрешение» с телефона
--     (POST /api/push/diag), у 'reject:*' — код отказа сервера (items.empty, origin, rate…). Ни IP, ни адреса подписки.
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS sound TEXT NOT NULL DEFAULT 'phone';
DO $$ BEGIN
    ALTER TABLE push_subscriptions ADD CONSTRAINT push_subscriptions_sound_check CHECK (sound IN ('phone', 'silent', 'adhan', 'takbir'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
ALTER TABLE push_log ADD COLUMN IF NOT EXISTS detail TEXT;
DO $$ BEGIN
    ALTER TABLE push_log ADD CONSTRAINT push_log_detail_len CHECK (detail IS NULL OR char_length(detail) <= 120);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
