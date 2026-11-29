-- 031: гибкие очки викторины — уровень вопроса по ответам игроков (server/quiz.py).
-- Владелец 29.11.2026: «нужно сделать гибкий, не 100, а в зависимости от времени давать очки и от сложности вопроса давать
-- очки, придумай такую систему». По каждому вопросу банка — сколько раз показан (дан ответ или «время вышло») и сколько
-- раз верно; после 30 показов уровень (лёгкий / средний / сложный) берётся из доли верных. Только счётчики по вопросу —
-- без людей, устройств и времени ответа. Только добавляющая миграция.
CREATE TABLE IF NOT EXISTS quiz_question_stats (
    question_id  TEXT PRIMARY KEY CHECK (length(question_id) BETWEEN 1 AND 80),
    shown        INTEGER NOT NULL DEFAULT 0 CHECK (shown >= 0),
    correct      INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0 AND correct <= shown),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
