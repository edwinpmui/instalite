import { queryDatabase } from '../helpers/query.js';
import { extractHashtags } from '../helpers/text.js';

// POST /:username/createPost
export async function createPost(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  const { title, content, parent_id } = req.body;

  if (!title && !content) {
    return res.status(400).json({ error: "Invalid input." });
  }

  try {
    await queryDatabase(
      `INSERT INTO posts (title, content, author_id, parent_post, time_posted) VALUES (?, ?, ?, ?, NOW())`,
      [
        title,
        content,
        req.session.user_id,
        parent_id ? parseInt(parent_id) : null,
      ]
    );

    const [rows] = await queryDatabase(
      `SELECT post_id FROM posts 
       WHERE title = ? AND content = ? AND author_id = ? AND parent_post <=> ? 
       ORDER BY time_posted DESC 
       LIMIT 1`,
      [title, content, req.session.user_id, parent_id ? parseInt(parent_id) : null]
    );

    
    const post_id = rows[0]?.post_id;

    // 2. Extract hashtags
    const hashtags = extractHashtags(content);

    for (let tag of hashtags) {
      // Insert into hashtag table if not exists

      await queryDatabase(
        `INSERT IGNORE INTO hashtags (hashtag_id) VALUES (?)`,
        [tag]
      );

      await queryDatabase(
        'INSERT IGNORE INTO post_has_hashtag (post_id, hashtag_id) VALUES (?, ?)',
        [post_id, tag]
      );
    }

    return res.status(201).json({ message: "Post created.", post_id });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// POST /:username/createComment
export async function createComment(req, res) {
  const { post_id, parent_comment_id, content } = req.body;
  const user_id = req.session.user_id;

  if (!content || (!post_id && !parent_comment_id)) {
    return res.status(400).json({ error: "Invalid input." });
  }

  try {
    await queryDatabase(
      `INSERT INTO comments (post_id, parent_comment_id, user_id, content, time_commented) 
       VALUES (?, ?, ?, ?, NOW())`,
      [post_id || null, parent_comment_id || null, user_id, content]
    );

    const hashtags = extractHashtags(content);

    for (let tag of hashtags) {
      await queryDatabase(
        `INSERT IGNORE INTO hashtags (hashtag_id) VALUES (?)`,
        [tag]
      );

      // Associate the hashtag with the post that the comment was made under
      if (post_id) {
        await queryDatabase(
          `INSERT IGNORE INTO post_has_hashtag (post_id, hashtag_id) VALUES (?, ?)`,
          [post_id, tag]
        );
      }
    }

    return res.status(201).json({ message: "Comment created." });
  } catch (err) {
    console.error("Error creating comment:", err);
    return res.status(500).json({ error: "Failed to create comment." });
  }
}

// GET /:username/comments/:post_id
export async function getComments(req, res) {
  const { post_id } = req.params;

  if (!post_id) {
    return res.status(400).json({ error: "Missing post ID." });
  }

  try {
    const comments = await queryDatabase(
      `SELECT 
         c.comment_id, 
         c.content, 
         c.time_commented, 
         c.parent_comment_id,
         u.username
       FROM comments c
       JOIN users u ON c.user_id = u.user_id
       WHERE c.post_id = ?
       ORDER BY c.time_commented ASC`,
      [post_id]
    );

    const response = {
      results: comments[0].map((comment) => ({
        comment_id: comment.comment_id,
        content: comment.content,
        timestamp: comment.time_commented,
        parent_comment_id: comment.parent_comment_id,
        username: comment.username,
      })),
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Error fetching comments:", err);
    return res.status(500).json({ error: "Failed to fetch comments." });
  }
}

// POST /:username/likePost
export async function likePost(req, res) {
  const { post_id } = req.body;
  const user_id = req.session.user_id;

  if (!post_id) {
    return res.status(400).json({ error: "Missing post ID." });
  }

  try {
    await queryDatabase(
      `INSERT IGNORE INTO post_likes (post_id, user_id) VALUES (?, ?)`,
      [post_id, user_id]
    );

    return res.status(201).json({ message: "Post liked." });
  } catch (err) {
    console.error("Error liking post:", err);
    return res.status(500).json({ error: "Failed to like post." });
  }
}

// POST /:username/unlikePost
export async function unlikePost(req, res) {
  const { post_id } = req.body;
  const user_id = req.session.user_id;

  if (!post_id) {
    return res.status(400).json({ error: "Missing post ID." });
  }

  try {
    await queryDatabase(
      `DELETE FROM post_likes WHERE post_id = ? AND user_id = ?`,
      [post_id, user_id]
    );

    return res.status(200).json({ message: "Post unliked." });
  } catch (err) {
    console.error("Error unliking post:", err);
    return res.status(500).json({ error: "Failed to unlike post." });
  }
}

// GET /:username/likes/:post_id
export async function getLikes(req, res) {
  const { post_id } = req.params;

  if (!post_id) {
    return res.status(400).json({ error: "Missing post ID." });
  }

  try {
    const likes = await queryDatabase(
      `SELECT u.username
       FROM post_likes pl
       JOIN users u ON pl.user_id = u.user_id
       WHERE pl.post_id = ?`,
      [post_id]
    );

    const response = {
      count: likes[0].length,
      users: likes[0].map(like => like.username),
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Error fetching likes:", err);
    return res.status(500).json({ error: "Failed to fetch likes." });
  }
}

// GET /topHashtags
// NOTE: 'rank' is a quoted string literal, so this ORDER BY is a no-op. See docs/CLEANUP.md.
export async function getTopHashtags(req, res) {
  try {
    const [results] = await queryDatabase(
      `SELECT hashtag_id FROM hashtags ORDER BY 'rank' DESC LIMIT 10`
    );
    const hashtags = results.map(row => row.hashtag_id);
    return res.status(200).json({ hashtags });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Failed to fetch top hashtags." });
  }
}

// GET /:username/topHashtags: the hashtags adsorption weighted highest for this user
export async function getTopHashtagsForUser(req, res) {
  const username = req.params.username;

  try {
    const [[{ user_id }]] = await queryDatabase(
      'SELECT user_id FROM users WHERE username = ?',
      [username]
    );

    const [results] = await queryDatabase(
      `SELECT 
         SUBSTRING_INDEX(node, ':', -1) AS hashtag, 
         weight 
       FROM adsorption_node_weights 
       WHERE user_id = ? AND node LIKE 'hashtag:%' 
       ORDER BY weight DESC 
       LIMIT 5`,
      [user_id]
    );

    res.status(200).json({ topHashtags: results });
  } catch (err) {
    console.error('Error fetching top hashtags:', err);
    res.status(500).json({ error: 'Failed to fetch top hashtags' });
  }
}
