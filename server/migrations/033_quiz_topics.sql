-- 033: темы Мусабаки (server/quiz.py). Владелец 01.12.2026: «Соревнования есть — Мусабака. Туда нужно добавить побольше
-- данных: 99 имён Аллаха, потом информацию про мечети… А то там только Коран». Раунд можно начать по теме (topic; NULL —
-- все темы). Тема, где проверенных устазом вопросов меньше 10, играется тренировкой с черновиками — такой раунд не идёт в
-- списки лидеров (rated = FALSE). Старые раунды — рейтинговые (DEFAULT TRUE). Только добавляющая миграция.
ALTER TABLE quiz_rounds ADD COLUMN IF NOT EXISTS topic TEXT CHECK (topic IS NULL OR topic ~ '^[a-z]{2,20}$');
ALTER TABLE quiz_rounds ADD COLUMN IF NOT EXISTS rated BOOLEAN NOT NULL DEFAULT TRUE;
