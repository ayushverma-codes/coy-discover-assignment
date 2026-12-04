import "server-only";

export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY
        CHECK (length(trim(id)) > 0),

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    age INTEGER NOT NULL
        CHECK (age >= 18),

    photo_url TEXT NOT NULL
        CHECK (length(trim(photo_url)) > 0),

    bio TEXT NOT NULL
        CHECK (length(trim(bio)) > 0),

    city TEXT,

    college TEXT,

    interests TEXT NOT NULL
        CHECK (
            json_valid(interests)
            AND json_type(interests) = 'array'
            AND json_array_length(interests) > 0
        ),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (
        length(trim(coalesce(city, ''))) > 0
        OR
        length(trim(coalesce(college, ''))) > 0
    )
) STRICT;

CREATE TABLE IF NOT EXISTS swipes (
    id INTEGER PRIMARY KEY,

    swiper_id TEXT NOT NULL
        REFERENCES profiles(id) ON DELETE RESTRICT,

    target_id TEXT NOT NULL
        REFERENCES profiles(id) ON DELETE RESTRICT,

    action TEXT NOT NULL
        CHECK (action IN ('like', 'pass')),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (swiper_id <> target_id),

    UNIQUE (swiper_id, target_id)
) STRICT;

CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY,

    user_one_id TEXT NOT NULL
        REFERENCES profiles(id) ON DELETE RESTRICT,

    user_two_id TEXT NOT NULL
        REFERENCES profiles(id) ON DELETE RESTRICT,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (user_one_id < user_two_id),

    UNIQUE (user_one_id, user_two_id)
) STRICT;

/*
 * Indexes for incoming swipes and match lookups.
 *
 * The UNIQUE constraints already provide indexes for
 * outgoing swipe pairs and canonical match pairs.
 */
CREATE INDEX IF NOT EXISTS idx_swipes_target
ON swipes (target_id, action);

CREATE INDEX IF NOT EXISTS idx_matches_user_two
ON matches (user_two_id);

/*
 * A match must never exist unless both users
 * have liked each other.
 */
CREATE TRIGGER IF NOT EXISTS enforce_mutual_match
BEFORE INSERT ON matches
FOR EACH ROW
BEGIN
    SELECT RAISE(
        ABORT,
        'Match requires reciprocal likes'
    )
    WHERE NOT EXISTS (
        SELECT 1
        FROM swipes
        WHERE swiper_id = NEW.user_one_id
          AND target_id = NEW.user_two_id
          AND action = 'like'
    )
    OR NOT EXISTS (
        SELECT 1
        FROM swipes
        WHERE swiper_id = NEW.user_two_id
          AND target_id = NEW.user_one_id
          AND action = 'like'
    );
END;

/*
 * Swipe decisions are immutable within this assignment.
 * Undoing a swipe would violate the agreed no-repeat
 * behavior unless a separate feature were designed.
 */
CREATE TRIGGER IF NOT EXISTS prevent_swipe_update
BEFORE UPDATE ON swipes
FOR EACH ROW
BEGIN
    SELECT RAISE(
        ABORT,
        'Swipe decisions cannot be modified'
    );
END;

CREATE TRIGGER IF NOT EXISTS prevent_swipe_delete
BEFORE DELETE ON swipes
FOR EACH ROW
BEGIN
    SELECT RAISE(
        ABORT,
        'Swipe decisions cannot be deleted'
    );
END;

/*
 * Existing matches must not be reassigned to
 * a different pair of users.
 */
CREATE TRIGGER IF NOT EXISTS prevent_match_update
BEFORE UPDATE ON matches
FOR EACH ROW
BEGIN
    SELECT RAISE(
        ABORT,
        'Existing matches cannot be modified'
    );
END;
`;
