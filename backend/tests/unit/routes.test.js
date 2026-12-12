import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { set_db_connection } from '../../helpers/rdbms.js';
import { postLogin, postRegister } from '../../routes/auth.js';
import { updateEmail, updateHashtags } from '../../routes/profile.js';
import { createPost } from '../../routes/posts.js';
import { getFeed } from '../../routes/feed.js';
import { getChatSession } from '../../routes/chat.js';
import { requireLogin } from '../../helpers/auth.js';

// A stand-in database: records every query and answers from `rowsFor`.
let queries;
let rowsFor;

beforeEach(() => {
  queries = [];
  rowsFor = () => [];
  set_db_connection({
    connect: async () => {},
    send_sql: async (sql, params) => {
      queries.push({ sql, params });
      return [rowsFor(sql), []]; // same [rows, fields] shape as mysql2
    },
  });
});

function fakeRes() {
  return {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('updateHashtags unfollows tags that were removed', async () => {
  rowsFor = (sql) => (sql.includes('SELECT h.hashtag_id') ? [{ hashtag_id: 'old' }, { hashtag_id: 'kept' }] : []);
  const res = fakeRes();
  await updateHashtags({ body: { hashtags: ['kept', 'new'] }, session: { user_id: 1 } }, res);

  assert.equal(res.statusCode, 200);
  const deletes = queries.filter((q) => q.sql.startsWith('DELETE'));
  assert.deepEqual(deletes.map((q) => q.params), [[1, 'old']]);
});

test('updateEmail rejects a request with no session', async () => {
  const res = fakeRes();
  await updateEmail({ body: { email: 'a@example.com' }, session: {} }, res);

  assert.equal(res.statusCode, 403);
  assert.equal(queries.length, 0);
});

test('createPost accepts a post with a title and no content', async () => {
  rowsFor = (sql) => (sql.includes('SELECT post_id') ? [{ post_id: 42 }] : []);
  const res = fakeRes();
  await createPost({ body: { title: 'Just a title' }, session: { user_id: 1 } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.post_id, 42);
});

test('postLogin starts a session and never logs the password', async (t) => {
  const hashed_password = await bcrypt.hash('hunter2', 4);
  rowsFor = () => [{ user_id: 5, hashed_password }];
  const logged = [];
  for (const level of ['log', 'debug', 'error']) {
    t.mock.method(console, level, (...args) => logged.push(JSON.stringify(args)));
  }

  const req = { body: { username: 'june', password: 'hunter2' }, session: {} };
  const res = fakeRes();
  await postLogin(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(req.session.user_id, 5);
  assert.ok(!logged.join().includes('hunter2'));
});

test('postLogin rejects a wrong password', async () => {
  const hashed_password = await bcrypt.hash('right', 4);
  rowsFor = () => [{ user_id: 5, hashed_password }];
  const req = { body: { username: 'june', password: 'wrong' }, session: {} };
  const res = fakeRes();
  await postLogin(req, res);

  assert.equal(res.statusCode, 401);
  assert.equal(req.session.user_id, undefined);
});

test('requireLogin rejects a request with no session and passes a logged-in one', () => {
  let called = 0;
  const res = fakeRes();
  requireLogin({ session: {} }, res, () => called++);
  assert.equal(res.statusCode, 403);
  assert.equal(called, 0);

  requireLogin({ session: { user_id: 1 } }, fakeRes(), () => called++);
  assert.equal(called, 1);
});

test('every route but the public ones requires a login', async (t) => {
  // register_routes loads face matching, which needs tfjs-node's native addon
  let register_routes;
  try {
    ({ default: register_routes } = await import('../../routes/register_routes.js'));
  } catch (err) {
    t.skip(`cannot load the routes here: ${err.message.split('\n')[0]}`);
    return;
  }

  const routes = [];
  const app = {};
  for (const method of ['get', 'post', 'put']) {
    app[method] = (path, ...handlers) => routes.push({ path, handlers });
  }
  register_routes(app);

  const isPublic = ['/hello', '/login', '/logout', '/register', '/topHashtags'];
  for (const { path, handlers } of routes) {
    assert.equal(handlers.includes(requireLogin), !isPublic.includes(path), path);
  }
  assert.ok(!routes.some((r) => r.path === '/:username/movies'));
});

test('getChatSession always includes the logged-in user', async () => {
  rowsFor = (sql) => (sql.startsWith('INSERT INTO chat_sessions') ? { insertId: 9 } : []);
  const res = fakeRes();
  await getChatSession({ body: { user1: 7, user2: 8 }, session: { user_id: 1 } }, res);

  assert.equal(res.statusCode, 201);
  const insert = queries.find((q) => q.sql.startsWith('INSERT INTO chat_sessions'));
  assert.deepEqual(insert.params, [1, 7]);
});

test('getFeed gives Bluesky and federated posts no post_id', async () => {
  rowsFor = (sql) => {
    if (sql.includes('p.author_id = ?')) return [{ post_id: 3 }];
    if (sql.includes('user_current_feeds')) return [{ post_id: 3, source: 'bluesky' }, { post_id: 3, source: 'federated' }];
    if (sql.includes('JOIN users u')) return [{ post_id: 3, username: 'june', time_posted: '2025-01-03' }];
    if (sql.includes('bluesky_posts_kafka')) return [{ external_id: 3, source: 'bluesky', time_posted: '2025-01-02' }];
    if (sql.includes('federated_posts_kafka')) return [{ external_id: 3, source: 'federated', time_posted: '2025-01-01' }];
    return [];
  };
  const res = fakeRes();
  await getFeed({ session: { user_id: 1 } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    res.body.results.map((p) => [p.source, p.post_id, p.external_id]),
    [['local', 3, null], ['bluesky', null, 3], ['federated', null, 3]],
  );
});

test('postRegister answers 400 to hashtags that are not JSON', async () => {
  const res = fakeRes();
  await postRegister({ body: { username: 'june', password: 'pw', hashtags: 'not json' }, session: {} }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(queries.length, 0);
});
