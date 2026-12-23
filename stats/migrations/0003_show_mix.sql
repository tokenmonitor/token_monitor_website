-- Publishing a member's model mix is opt-in.
ALTER TABLE profiles ADD COLUMN show_mix INTEGER NOT NULL DEFAULT 0 CHECK(show_mix IN (0,1));
