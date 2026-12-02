CREATE TABLE user_avatars (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  image_data text NOT NULL CHECK (length(image_data) BETWEEN 4 AND 349528),
  revision text NOT NULL CHECK (length(revision) = 36),
  updated integer NOT NULL
);
