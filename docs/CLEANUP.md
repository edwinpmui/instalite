# Code cleanup, December 2026

A pass over the finished course project to make it easier to read and review. It
was done after submission. The original state is commit
`79dd46e`; compare against it to see every change.

The REST API kept the same 41 routes, methods and paths in the first pass. The
follow-up below removed one unused route.

## Structure

`backend/routes/routes.js` held every handler in 2,015 lines. It is now split by
feature:

| File | Handles |
|---|---|
| `routes/auth.js` | register, login, logout, who is online |
| `routes/profile.js` | profile details, email, password, hashtags, linked actor |
| `routes/photos.js` | profile and post images, face matching |
| `routes/friends.js` | friends and recommendations |
| `routes/posts.js` | posts, comments, likes, top hashtags |
| `routes/feed.js` | the combined home feed |
| `routes/chat.js` | messages, private and group chats, invites |
| `routes/chatbot.js` | question answering over SQL and IMDB reviews |

Shared code moved to `backend/helpers/`: `query.js` (database access),
`presence.js` (online users), `text.js` (hashtags, dates) and `face_match.js`.
The routes no longer import from `app.js`, which removed a circular import.

In the frontend, server addresses and image URLs live in `src/config.ts` instead
of being rebuilt in eleven files. In the Spark jobs, the repeated JDBC setup is
now `readTable` and `writeTable` in `SparkJob.java`.

## Bugs fixed

| Problem | Fix |
|---|---|
| Login logged the request body, including the plaintext password, and the user's row with its password hash | Logging removed |
| Each login opened a server-side socket that was never used or closed | Removed |
| `updateEmail` had its login check commented out | Check restored |
| Removing a hashtag from a profile never unfollowed it: the code read the query result in the wrong shape | Reads the rows correctly |
| `Home.tsx` passed `post_id - index` to each post, so likes and comments went to the wrong post | Passes `post_id` |
| Creating a post with no content failed after the row was inserted | Missing text is treated as having no hashtags |
| The Livy launchers printed AWS keys and the database password | Removed |
| Spark jobs on EMR relied on a hardcoded database password, because `Config`'s static fields are not sent to the cluster | Settings are stored on the job object, which is |
| `FeedRanking` hid every failure behind "SQL error" and exited successfully | Prints the cause and exits with status 1 |
| The Kafka client counted each Bluesky post twice, so it returned half as many as asked | Counts once |
| Both launchers wrote results to the same CSV | Adsorption writes `adsorption-livy.csv` |

The session secret now comes from `SESSION_SECRET`, falling back to the old value.

## Removed

- **Dead code:** commented-out handlers, `chroma_routes.js` handlers that used
  undefined variables, the DynamoDB helper only they used, unused face-embedding
  methods, and debug logging.
- **Dependencies:** the backend listed React, Material UI, Playwright and others
  it never used. Its lockfile went from 2,124 packages to 674.
- **Files that should not be in git:** `kubectl.exe` (57 MB), compiled Java
  classes, test output and an empty root `package-lock.json`.
- **Tests that could not run:** `provided.test.js` and `kafka.test.js` imported
  files or functions that no longer existed. `config.json` was used only by the
  first. `setup_chatbot_test.py` was a copy of `setup_integration_test.py`.

## How it was checked

| Check | Result |
|---|---|
| Backend unit tests (`cd backend && npm test`), using a fake database | 10 pass |
| Frontend type check | 0 errors, was 15 |
| Frontend lint | 0 errors and 9 warnings, was 21 and 12 |
| Frontend production build | Succeeds |
| Java compile | Succeeds |
| Spark jobs keep their database settings through Livy's serializer | Confirmed |

Not checked: the app running end to end, the Docker images, or anything that
needs RDS, S3, EMR, Kafka or OpenAI. The Python integration tests need a running
server and were not run.

## Known issues, left as they are

- **The chatbot runs SQL written by the model.** It only checks that the query
  starts with `SELECT`, and blocks a few words in the question. A crafted question
  could still read private columns. It should use a read-only database user with
  access to the permitted columns only.
- **Group invites and messages are broadcast to every connected client**, which
  filters them in the browser. Socket.IO rooms would keep them private.
- **Top hashtags are not ranked.** The query sorts by the text `'rank'`, not a
  column, and the schema for that table is not in the repo.
- **`create_tables.js` is incomplete.** Tables such as `comments`, `post_likes`
  and `hashtags` were created by hand, so a new database will not work.

## Follow-up fixes

Five issues the first pass left as known issues were fixed afterwards.

| Problem | Fix |
|---|---|
| Some routes, including likes, comments, chat and the chatbot, did not check for a login | `register_routes.js` puts `requireLogin` (`helpers/auth.js`) on every route except `/hello`, `/login`, `/logout`, `/register` and `/topHashtags`, which the signup page needs. The frontend now sends the session cookie to `/onlineUsers` and the chatbot |
| `getChatSession` trusted both user IDs in the request | One side is always the logged-in user |
| The scheduled feed ranking never started | `start_backend.sh` starts `cron` and saves the environment for the job. `run_livy.sh` loads it, runs from its own folder, closes its SSH tunnel and logs to `/var/log/run_livy.log` |
| Bluesky and federated posts shared ID numbers with local posts | The feed gives them `post_id: null`, with `source` and `external_id`. The frontend shows no likes or comments for them |
| `kafka/` read `KAFKA_BROKER`, but the example env sets `KAFKA_BOOTSTRAP_SERVERS` | Reads `KAFKA_BOOTSTRAP_SERVERS` as a comma-separated `host:port` list, falling back to `KAFKA_BROKER`. `PORT` defaults to 9093 |
| `POST /:username/movies` pointed at `localhost:8001`, where nothing runs | Route removed, with `@langchain/community` and `langchain`, which only it used |
