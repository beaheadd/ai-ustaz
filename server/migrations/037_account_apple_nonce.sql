-- 037: одноразовые nonce для «Войти через Apple» (server/account.py; владелец 03.12.2026: «Через Apple, через Google,
-- через почту»). Приложение перед входом берёт у сервера nonce (POST /api/account/apple/nonce), передаёт его Apple, Apple
-- кладёт его в id_token; сервер принимает токен, только если nonce — выданный им, не просрочен (10 минут) и ещё не
-- использован (гасится одним UPDATE). Храним только sha256 nonce — сам nonce нигде не лежит. Не личные данные: ни почты,
-- ни IP. Старые строки удаляются при выдаче новых (старше суток). Только добавляющая миграция.

CREATE TABLE IF NOT EXISTS account_nonces (
    hash        TEXT PRIMARY KEY CHECK (hash ~ '^[0-9a-f]{64}$'),
    provider    TEXT NOT NULL CHECK (provider IN ('apple')),
    created_at  TIMESTAMPTZ NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    used        BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS account_nonces_created ON account_nonces (created_at);
