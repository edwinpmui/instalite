import bcrypt from 'bcrypt';
import { queryDatabase } from '../helpers/query.js';
import { markOnline, markOffline, listOnline } from '../helpers/presence.js';

const SALT_ROUNDS = 10;

// POST /register
export async function postRegister(req, res) {
  const linked_id = req.body.linked_nconst;
  const user = req.body.username;
  const raw_pass = req.body.password;
  const firstname = req.body.firstname;
  const lastname = req.body.lastname;
  const email = req.body.email;
  const birthday = req.body.birthday;
  const affiliation = req.body.affiliation;
  let hashtags;
  try {
    hashtags = Array.isArray(req.body.hashtags) ? req.body.hashtags : JSON.parse(req.body.hashtags || '[]');
  } catch {
    return res.status(400).json({ error: "Invalid hashtags." });
  }

  const similaractors = req.body.similaractors;

  try {
    const userExists = await queryDatabase(
      `SELECT * FROM users WHERE username = ?`,
      [user]
    );

    if (userExists[0].length > 0) {
      return res.status(409).json({
        error:
          "An account with this username already exists, please try again.",
      });
    }

    const hashedPassword = await bcrypt.hash(raw_pass, SALT_ROUNDS);

    await queryDatabase(
      `INSERT INTO users (username, linked_nconst, hashed_password, firstname, lastname, email, affiliation, birthday, hashtags, similaractors) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user,
        linked_id,
        hashedPassword,
        firstname,
        lastname,
        email,
        affiliation,
        birthday,
        JSON.stringify(hashtags),
        similaractors,
      ]
    );

    // Fetch new user_id
    const [[{ user_id }]] = await queryDatabase(`SELECT user_id FROM users WHERE username = ?`, [user]);

    // Insert hashtags and follow relationships
    for (const tag of hashtags) {
      await queryDatabase(
        `INSERT INTO hashtags (hashtag_id) VALUES (?) ON DUPLICATE KEY UPDATE hashtag_id = hashtag_id`,
        [tag]
      );

      await queryDatabase(
        `INSERT IGNORE INTO user_follows_hashtag (user_id, hashtag_id) VALUES (?, ?)`,
        [user_id, tag]
      );
    }

    req.session.user_id = user_id;

    markOnline(user_id);

    return res.status(201).json({ user });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// POST /login
export async function postLogin(req, res) {
  const username = req.body.username;
  const plain_password = req.body.password;

  if (!username || !plain_password) {
    return res.status(400).json({ error: "Invalid input." });
  }

  try {
    const users = await queryDatabase(
      `SELECT * FROM users WHERE username = ?`,
      [username]
    );

    if (users[0].length == 0) {
      return res
        .status(401)
        .json({ error: "Username and/or password are invalid." });
    }

    const user = users[0][0];
    const match = await bcrypt.compare(plain_password, user.hashed_password);

    if (!match) {
      return res
        .status(401)
        .json({ error: "Username and/or password are invalid." });
    }

    req.session.user_id = user.user_id;

    markOnline(user.user_id);

    return res.status(200).json({ username: username, userid: user.user_id });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// POST /logout
export async function postLogout(req, res) {
  markOffline(req.session.user_id);

  req.session.user_id = null;
  res.status(200).send({ message: "You were successfully logged out." });
}

// GET /onlineUsers
export async function getOnlineUsers(req, res) {
  res.status(200).json({ online: listOnline() });
}
