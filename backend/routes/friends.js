import { queryDatabase } from '../helpers/query.js';

// GET /:username/friends
export async function getFriends(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    const friends = await queryDatabase(
      `
      SELECT
        u.user_id AS user_id,
        u.username AS followed,
        CONCAT(u.firstname, ' ', u.lastname) AS primaryName
      FROM friends f
      JOIN users u ON (
          (f.user1_id = ? AND f.user2_id = u.user_id) OR
          (f.user2_id = ? AND f.user1_id = u.user_id)
      )
      `,
      [req.session.user_id, req.session.user_id]
    );

    const response = {
      results: friends[0].map((friend) => ({
        user_id: friend.user_id,
        followed: friend.followed,
        primaryName: friend.primaryName,
      })),      
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// GET /:username/recommendations: top social-rank users who are not already friends
export async function getFriendRecs(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  const userId = req.session.user_id;

  try {
    const [recommendations] = await queryDatabase(
      `
      SELECT u.user_id, u.username, CONCAT(u.firstname, ' ', u.lastname) AS primaryName
      FROM social_rank sr
      JOIN users u ON sr.user_id = u.user_id
      WHERE u.user_id != ?
        AND u.user_id NOT IN (
          SELECT
            CASE
              WHEN f.user1_id = ? THEN f.user2_id
              ELSE f.user1_id
            END
          FROM friends f
          WHERE f.user1_id = ? OR f.user2_id = ?
        )
      ORDER BY sr.score DESC
      LIMIT 10
      `,
      [userId, userId, userId, userId]

    );

    const response = {
      results: recommendations.map((rec) => ({
        recommendation: rec.username,
        primaryName: rec.primaryName,
      })),
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Error fetching top-ranked recommendations:", err);
    return res.status(500).json({ error: "Failed to fetch recommendations." });
  }
}

// POST /:username/addFriend
export async function addFriend(req, res) {
  const { target_username } = req.body;
  const userId = req.session.user_id;

  if (!target_username) {
    return res.status(400).json({ error: "Missing target username." });
  }

  try {
    const [[targetUser]] = await queryDatabase(
      `SELECT user_id FROM users WHERE username = ?`,
      [target_username]
    );

    if (!targetUser) {
      return res.status(404).json({ error: "Target user not found." });
    }

    const targetId = targetUser.user_id;

    if (targetId === userId) {
      return res.status(400).json({ error: "Cannot friend yourself." });
    }

    // Check if friendship already exists in either direction
    const [existing] = await queryDatabase(
      `SELECT * FROM friends 
       WHERE (user1_id = ? AND user2_id = ?) 
          OR (user1_id = ? AND user2_id = ?)`,
      [userId, targetId, targetId, userId]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Already friends." });
    }

    // Insert friendship
    await queryDatabase(
      `INSERT INTO friends (user1_id, user2_id) VALUES (?, ?)`,
      [userId, targetId]
    );

    global.io.emit("friendUpdate", { userId: req.session.user_id });

    return res.status(201).json({ message: "Friend added." });
  } catch (err) {
    console.error("Error adding friend:", err);
    return res.status(500).json({ error: "Failed to add friend." });
  }
}

// POST /:username/removeFriend
export async function removeFriend(req, res) {
  const { target_username } = req.body;
  const userId = req.session.user_id;

  if (!target_username) {
    return res.status(400).json({ error: "Missing target username." });
  }

  try {
    const [[targetUser]] = await queryDatabase(
      `SELECT user_id FROM users WHERE username = ?`,
      [target_username]
    );

    if (!targetUser) {
      return res.status(404).json({ error: "Target user not found." });
    }

    const targetId = targetUser.user_id;

    // Delete friendship in either direction
    const { affectedRows } = await queryDatabase(
      `DELETE FROM friends 
       WHERE (user1_id = ? AND user2_id = ?) 
          OR (user1_id = ? AND user2_id = ?)`,
      [userId, targetId, targetId, userId]
    ).then((result) => result[0]);

    if (affectedRows === 0) {
      return res.status(404).json({ error: "Friendship not found." });
    }

    global.io.emit("friendUpdate", { userId: req.session.user_id });

    return res.status(200).json({ message: "Friend removed." });
  } catch (err) {
    console.error("Error removing friend:", err);
    return res.status(500).json({ error: "Failed to remove friend." });
  }
}
