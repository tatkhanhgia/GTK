CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 999999999999),
  first_day TEXT NOT NULL,
  last_day TEXT CHECK (last_day >= first_day),
  note TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1
);
