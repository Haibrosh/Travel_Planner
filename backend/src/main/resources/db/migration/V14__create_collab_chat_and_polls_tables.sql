-- 1. TRIP MESSAGES 
CREATE TABLE IF NOT EXISTS app.trip_messages (
    message_id      BIGSERIAL PRIMARY KEY,
    trip_id         BIGINT NOT NULL,
    sender_id       BIGINT NOT NULL,

    content         TEXT NOT NULL,
    message_type    VARCHAR(20) NOT NULL DEFAULT 'TEXT',

    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_trip_messages_trip
        FOREIGN KEY (trip_id)
        REFERENCES app.trips(trip_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_trip_messages_sender
        FOREIGN KEY (sender_id)
        REFERENCES app.users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_trip_messages_content_nonempty
        CHECK (BTRIM(content) <> ''),

    CONSTRAINT chk_trip_messages_type
        CHECK (message_type IN ('TEXT', 'IMAGE'))
);

CREATE INDEX IF NOT EXISTS idx_trip_messages_trip_created
    ON app.trip_messages(trip_id, created_at DESC, message_id DESC);


-- 2. TRIP POLLS (chỉ chọn 1 đáp án)
CREATE TABLE IF NOT EXISTS app.trip_polls (
    poll_id         BIGSERIAL PRIMARY KEY,
    trip_id         BIGINT NOT NULL,
    created_by      BIGINT NOT NULL,

    question        VARCHAR(500) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    closes_at       TIMESTAMPTZ NULL,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_trip_polls_trip
        FOREIGN KEY (trip_id)
        REFERENCES app.trips(trip_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_trip_polls_creator
        FOREIGN KEY (created_by)
        REFERENCES app.users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_trip_polls_question_nonempty
        CHECK (BTRIM(question) <> ''),

    CONSTRAINT chk_trip_polls_status
        CHECK (status IN ('OPEN', 'CLOSED'))
);

CREATE INDEX IF NOT EXISTS idx_trip_polls_trip_created
    ON app.trip_polls(trip_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_trip_polls_updated_at ON app.trip_polls;
CREATE TRIGGER trg_trip_polls_updated_at
    BEFORE UPDATE ON app.trip_polls
    FOR EACH ROW
    EXECUTE FUNCTION app.set_updated_at();


-- 3. POLL OPTIONS 
CREATE TABLE IF NOT EXISTS app.poll_options (
    option_id       BIGSERIAL PRIMARY KEY,
    poll_id         BIGINT NOT NULL,

    option_text     VARCHAR(255) NOT NULL,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_poll_options_poll
        FOREIGN KEY (poll_id)
        REFERENCES app.trip_polls(poll_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_poll_options_text_nonempty
        CHECK (BTRIM(option_text) <> ''),

    CONSTRAINT uq_poll_options_poll_option
        UNIQUE (poll_id, option_id)
);

CREATE INDEX IF NOT EXISTS idx_poll_options_poll_sort
    ON app.poll_options(poll_id, sort_order ASC, option_id ASC);


-- 4. TRIP VOTES
CREATE TABLE IF NOT EXISTS app.trip_votes (
    vote_id         BIGSERIAL PRIMARY KEY,
    poll_id         BIGINT NOT NULL,
    option_id       BIGINT NOT NULL,
    user_id         BIGINT NOT NULL,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_trip_votes_poll_option
        FOREIGN KEY (poll_id, option_id)
        REFERENCES app.poll_options(poll_id, option_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_trip_votes_user
        FOREIGN KEY (user_id)
        REFERENCES app.users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT uq_trip_votes_poll_user
        UNIQUE (poll_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_votes_poll_option
    ON app.trip_votes(poll_id, option_id);
