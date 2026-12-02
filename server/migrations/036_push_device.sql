-- Уведомления о намазе: одна подписка на одну установку приложения (владелец 02.12.2026, скрин в Мекке: «Проверить
-- уведомление» — два одинаковых уведомления на одном Android). Только добавление (миграции AI Ustaz — только добавляющие).
--   push_subscriptions.device_hash — sha256 (32 hex) случайной метки установки, которую присылает клиент (поле device,
--     app/src/notify/push.ts): не из железа и не из аккаунта, сама метка не хранится. При подписке с новым адресом сервер
--     удаляет прежние подписки с той же меткой (db.Хранилище.сохранить; в журнал — событие 'replaced'). NULL — клиент
--     до 02.12.2026 (как раньше: подписка по адресу).
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS device_hash TEXT;
DO $$ BEGIN
    ALTER TABLE push_subscriptions ADD CONSTRAINT push_subscriptions_device_hash_len CHECK (device_hash IS NULL OR char_length(device_hash) <= 64);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS push_subscriptions_device ON push_subscriptions (device_hash) WHERE device_hash IS NOT NULL;
