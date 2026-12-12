import { queryDatabase } from '../helpers/query.js';

// GET /:username/feed: friends, followed hashtags, Bluesky and federated posts, newest first
export async function getFeed(req, res) {
  const userId = req.session.user_id;
  if (!userId) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    // 1. Own and friends' posts
    const [friendPosts] = await queryDatabase(
      `
      SELECT p.post_id
      FROM posts p
      WHERE 
        p.author_id = ? 
        OR p.author_id IN (
          SELECT 
            CASE 
              WHEN f.user1_id = ? THEN f.user2_id 
              ELSE f.user1_id 
            END
          FROM friends f
          WHERE f.user1_id = ? OR f.user2_id = ?
        )
      `,
      [userId, userId, userId, userId]
    );

    const friendPostIds = friendPosts.map(row => row.post_id);

    // 2. Additional user_current_feed (non-algorithm)
    const [userFeedEntries] = await queryDatabase(
      `
      SELECT post_id, source, ord 
      FROM user_current_feeds
      WHERE user_id = ? AND source != 'algorithm'
      ORDER BY ord ASC
      `,
      [userId]
    );

    const blueskyIds = userFeedEntries
      .filter(row => row.source === 'bluesky')
      .map(row => row.post_id);

    const federatedIds = userFeedEntries
      .filter(row => row.source === 'federated')
      .map(row => row.post_id);

    // 3. Posts from followed hashtags
    const [hashtagPostIds] = await queryDatabase(
      `
      SELECT DISTINCT ph.post_id
      FROM user_follows_hashtag uf
      JOIN post_has_hashtag ph ON uf.hashtag_id = ph.hashtag_id
      WHERE uf.user_id = ?
      `,
      [userId]
    );

    const hashtagPostIdList = hashtagPostIds.map(row => row.post_id);

    // 4. Load post content

    const postIdSet = new Set([...hashtagPostIdList, ...friendPostIds]);

    let sql = '';
    let params = [];

    if (postIdSet.size > 0) {
      sql = `
        SELECT 
          u.username,
          p.parent_post,
          p.title,
          p.content,
          p.post_id,
          p.time_posted,
          p.image
        FROM posts p
        JOIN users u ON p.author_id = u.user_id
        WHERE p.post_id IN (${[...postIdSet].map(() => '?').join(',')})
      `;
      params = [...postIdSet];
    }

    const [mainPosts] = postIdSet.size > 0 ? await queryDatabase(sql, params) : [[]];

    // 5. Load bluesky and federated content
    let blueskyPosts = [];
    let federatedPosts = [];

    if (blueskyIds.length > 0) {
      [blueskyPosts] = await queryDatabase(
        `
        SELECT 
          text AS content,
          created_at AS time_posted,
          author_handle AS username,
          NULL AS parent_post,
          NULL AS title,
          id AS external_id,
          'bluesky' AS source
        FROM bluesky_posts_kafka
        WHERE id IN (${blueskyIds.map(() => '?').join(',')})
        `,
        blueskyIds
      );
    }

    if (federatedIds.length > 0) {
      [federatedPosts] = await queryDatabase(
        `
        SELECT 
          post_text AS content,
          created_at AS time_posted,
          username,
          NULL AS parent_post,
          NULL AS title,
          id AS external_id,
          'federated' AS source
        FROM federated_posts_kafka
        WHERE id IN (${federatedIds.map(() => '?').join(',')})
        `,
        federatedIds
      );
    }

    // 6. Combine and sort all posts. Bluesky and federated IDs come from other tables and
    // overlap with local post IDs, so those posts get no post_id: likes and comments only
    // apply to local posts.
    const localPosts = mainPosts.map(post => ({ ...post, source: 'local' }));
    const allPosts = [...localPosts, ...blueskyPosts, ...federatedPosts];

    allPosts.sort((a, b) => new Date(b.time_posted) - new Date(a.time_posted));

    return res.status(200).json({
      results: allPosts.map(post => ({
        username: post.username,
        parent_post: post.parent_post,
        title: post.title,
        content: post.content,
        post_id: post.source === 'local' ? post.post_id : null,
        source: post.source,
        external_id: post.external_id ?? null,
        image: post.image,
        time_posted: post.time_posted,
      }))
    });
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying feed." });
  }
}
