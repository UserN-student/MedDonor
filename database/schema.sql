CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY,
 username TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 full_name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS donors (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 160),
 birth TEXT NOT NULL CHECK(date(birth) IS birth),
 sex TEXT NOT NULL CHECK(sex IN ('М','Ж')),
 blood TEXT NOT NULL CHECK(blood IN ('O','A','B','AB')),
 rh TEXT NOT NULL CHECK(rh IN ('+','-')),
 phone TEXT NOT NULL DEFAULT '',
 email TEXT NOT NULL DEFAULT '',
 registered TEXT NOT NULL CHECK(date(registered) IS registered AND registered>=birth),
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS donations (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 donor_id INTEGER NOT NULL REFERENCES donors(id),
 day TEXT NOT NULL CHECK(date(day) IS day),
 kind TEXT NOT NULL CHECK(kind IN ('Цельная кровь','Плазма','Тромбоциты')),
 volume INTEGER CHECK(volume IS NULL OR (typeof(volume)='integer' AND volume>0)),
 note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS donor_dates ON donations(donor_id,day);
CREATE TABLE IF NOT EXISTS audit_log (
 id INTEGER PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES users(id),
 donor_id INTEGER NOT NULL REFERENCES donors(id),
 action TEXT NOT NULL,
 description TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);