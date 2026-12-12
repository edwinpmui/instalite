import bcrypt from 'bcrypt';
import { queryDatabase } from '../helpers/query.js';

// GET /:username/profile
export async function getProfile(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    const profile = await queryDatabase(
      `SELECT * 
        FROM users u
         WHERE u.user_id = ?`,
      [req.session.user_id]
    );

    // Format response exactly as specified
    const response = {
      results: profile[0].map((profile) => ({
        user_id: profile.user_id,
        username: profile.username,
        firstname: profile.firstname,
        lastname: profile.lastname,
        email: profile.email,
        hashtags: profile.hashtags,
        image: profile.image,
        affiliation: profile.affiliation,
        similaractors: profile.similaractors,
        birthday: profile.birthday,
        linked_nconst: profile.linked_nconst,
      })),
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// PUT /:username/updateEmail
export async function updateEmail(req, res) {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: "Invalid email." });
  }

  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    await queryDatabase(`UPDATE users SET email = ? WHERE user_id = ?`, [
      email,
      req.session.user_id,
    ]);

    return res.status(200).json({ message: "Email updated successfully." });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error updating email." });
  }
}

// PUT /:username/updatePassword
export async function updatePassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "Invalid input." });
  }

  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    const users = await queryDatabase(`SELECT * FROM users WHERE user_id = ?`, [
      req.session.user_id,
    ]);

    const user = users[0][0];
    const match = await bcrypt.compare(currentPassword, user.hashed_password);

    if (!match) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await queryDatabase(
      `UPDATE users SET hashed_password = ? WHERE user_id = ?`,
      [hashedPassword, req.session.user_id]
    );

    return res.status(200).json({ message: "Password updated successfully." });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error updating password." });
  }
}

// PUT /:username/updateLinkedActor
export async function updateLinkedActor(req, res) {
  const { linked_nconst } = req.body;

  if (!linked_nconst) {
    return res.status(400).json({ error: "Invalid linked_nconst." });
  }

  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    await queryDatabase(
      `UPDATE users SET linked_nconst = ? WHERE user_id = ?`,
      [linked_nconst, req.session.user_id]
    );
    return res.status(200).json({ message: "Linked nconst updated successfully." });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error updating linked_nconst." });
  }
}

// PUT /:username/updateHashtags
export async function updateHashtags(req, res) {
  const { hashtags } = req.body;

  if (!hashtags || !Array.isArray(hashtags)) {
    return res.status(400).json({ error: "Hashtags must be an array." });
  }

  const user_id = req.session.user_id;

  try {
    // 1. Optionally store hashtags as JSON blob in user profile
    await queryDatabase(`UPDATE users SET hashtags = ? WHERE user_id = ?`, [
      JSON.stringify(hashtags),
      user_id,
    ]);

    // 2. Get current follows: hashtag_id is the actual hashtag string
    const [currentRows] = await queryDatabase(
      `SELECT h.hashtag_id FROM hashtags h
       JOIN user_follows_hashtag ufh ON h.hashtag_id = ufh.hashtag_id
       WHERE ufh.user_id = ?`,
      [user_id]
    );

    const currentFollows = new Set(currentRows.map(row => row.hashtag_id));
    const updatedTags = new Set(hashtags);

    // 3. Insert new hashtags and follows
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

    // 4. Remove unfollowed hashtags
    for (const oldTag of currentFollows) {
      if (!updatedTags.has(oldTag)) {
        await queryDatabase(
          `DELETE FROM user_follows_hashtag WHERE user_id = ? AND hashtag_id = ?`,
          [user_id, oldTag]
        );
      }
    }

    return res.status(200).json({ message: "Hashtags updated successfully." });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error updating hashtags." });
  }
}

// Resolve a username to its user_id, or null if there is no such user
async function getUserIdByUsername(username) {
  const [[user]] = await queryDatabase(
    `SELECT user_id FROM users WHERE username = ?`,
    [username]
  );

  return user?.user_id || null;
}

// GET /getUserIdByUsername/:username
export async function getUserIdByUsernameRoute(req, res) {
  const { username } = req.params;
  try {
    const userId = await getUserIdByUsername(username);
    if (!userId) {
      return res.status(404).json({ error: "User not found." });
    }
    return res.status(200).json({ user_id: userId });
  } catch (err) {
    console.error("Error getting user ID:", err);
    return res.status(500).json({ error: "Failed to fetch user ID." });
  }
}

// GET /getUsernameByUserId/:userId
export async function getUsernameByUserIdRoute(req, res) {
  const { userId } = req.params;
  try {
    const [[user]] = await queryDatabase(
      `SELECT username FROM users u WHERE u.user_id = ?`,
      [userId]
    );
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
    return res.status(200).json({ username: user.username });
  } catch (err) {
    console.error("Error fetching username:", err);
    return res.status(500).json({ error: "Failed to fetch username." });
  }
}
