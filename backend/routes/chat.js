import { queryDatabase } from '../helpers/query.js';
import { formatDateToDateTime } from '../helpers/text.js';
import { socketIdFor } from '../helpers/presence.js';

// POST /:username/messages/:chatId
export async function sendMessage(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  const userid = req.session.user_id;

  const dateformatted = formatDateToDateTime(new Date());

  const { chatId, content } = req.body;

  if (!content) {
    return res.status(400).json({ error: "Invalid input." });
  }

  try {
    // chat_id -1 marks a message sent outside any chat session
    await queryDatabase(
      `INSERT INTO messages (chat_id, user_id, content, created_at) 
       VALUES (?, ?, ?, ?)`,
      [chatId || -1, userid, content, dateformatted]
    );
    // Fetch the user's display name (username) from the users table
    const userQuery = await queryDatabase(
      `SELECT username FROM users WHERE user_id = ?`,
      [userid]
    );

    // Retrieve the username from the query result
    const username = userQuery[0][0]?.username;
    // Emit new message to all users in the chat session
    global.io.emit("newMessage", {
      user_id: userid,
      username: username,
      content: content,
      chat_id: chatId,
    });

    return res.status(201).json({ message: "Message sent." });
  } catch (error) {
    console.error("Database error:", error);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// GET /:username/messages/:chatId
export async function getMessages(req, res) {
  const { chatId } = req.params;

  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  try {
    // Join messages with the users table to fetch the username
    const messages = await queryDatabase(
      `SELECT m.user_id, u.username, m.content, m.created_at 
       FROM messages m
       JOIN users u ON m.user_id = u.user_id
       WHERE m.chat_id = ?
       ORDER BY m.created_at ASC`,
      [chatId]
    );

    // Format response to include both user_id and username
    const response = {
      results: messages[0].map((msg) => ({
        user_id: msg.user_id,
        username: msg.username, // Include username from the users table
        content: msg.content,
        created_at: msg.created_at,
      })),
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Database error:", err);
    return res.status(500).json({ error: "Error querying database." });
  }
}

// POST /:username/getChatSession: find or create the 1v1 session for two users
export async function getChatSession(req, res) {
  // One side is always the logged-in user, so a client cannot open a chat between two others
  const user1 = req.session.user_id;
  const user2 = String(req.body.user1) === String(user1) ? req.body.user2 : req.body.user1;
  if (user2 === undefined || user2 === null || String(user2) === String(user1)) {
    return res.status(400).json({ error: "Invalid input." });
  }

  try {
    // Check if any 1v1 session exists — regardless of chat_members
    const [existingSessions] = await queryDatabase(
      `SELECT chat_id FROM chat_sessions 
       WHERE is_group_chat = FALSE 
       AND ((user1 = ? AND user2 = ?) OR (user1 = ? AND user2 = ?))`,
      [user1, user2, user2, user1]
    );

    if (existingSessions.length > 0) {
      const chatId = existingSessions[0].chat_id;

      // Ensure user1 is in chat_members
      const [existingMember1] = await queryDatabase(
        `SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?`,
        [chatId, user1]
      );
      if (existingMember1.length === 0) {
        await queryDatabase(
          `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
          [chatId, user1]
        );
      }

      // Ensure user2 is in chat_members
      const [existingMember2] = await queryDatabase(
        `SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?`,
        [chatId, user2]
      );
      if (existingMember2.length === 0) {
        await queryDatabase(
          `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
          [chatId, user2]
        );
      }

      return res.status(200).json({ chat_id: chatId });
    }

    // Otherwise, create a brand new 1v1 session
    const [result] = await queryDatabase(
      `INSERT INTO chat_sessions (user1, user2, is_group_chat) VALUES (?, ?, FALSE)`,
      [user1, user2]
    );
    const chatId = result.insertId;

    await queryDatabase(
      `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?), (?, ?)`,
      [chatId, user1, chatId, user2]
    );

    return res.status(201).json({ chat_id: chatId });
  } catch (error) {
    console.error("Error fetching/creating chat session:", error);
    return res.status(500).json({ error: "Error with database." });
  }
}

// POST /:username/private/sendInvite
export async function sendPrivateInvite(req, res) {
  const { friend, chatId } = req.body;
  const userId = req.session.user_id;

  const friendSocketId = socketIdFor(parseInt(friend, 10));
  if (!friendSocketId)
    return res.status(400).json({ error: "Friend is offline." });

  global.io.emit("chatInvite", {
    senderId: userId,
    friend,
    chatId,
    isGroup: false,
  });

  return res.status(200).json({ message: "Private invite sent." });
}

// POST /:username/private/acceptInvite
export async function acceptPrivateInvite(req, res) {
  const { senderid } = req.body;
  const userId = req.session.user_id;

  try {
    const [existingChats] = await queryDatabase(
      `SELECT chat_id FROM chat_sessions 
       WHERE is_group_chat = FALSE AND ((user1 = ? AND user2 = ?) OR (user1 = ? AND user2 = ?))`,
      [userId, senderid, senderid, userId]
    );

    let sessionId;
    if (existingChats.length > 0) {
      sessionId = existingChats[0].chat_id;
    } else {
      const [result] = await queryDatabase(
        `INSERT INTO chat_sessions (user1, user2, is_group_chat) VALUES (?, ?, FALSE)`,
        [userId, senderid]
      );
      sessionId = result.insertId;

      await queryDatabase(
        `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?), (?, ?)`,
        [sessionId, userId, sessionId, senderid]
      );
    }

    global.io.emit("chatStatus", "active", {
      sender: senderid,
      receiver: userId,
      chatId: sessionId,
    });

    return res
      .status(200)
      .json({ message: "Private chat accepted.", chat_id: sessionId });
  } catch (error) {
    console.error("Error accepting private invite:", error);
    return res.status(500).json({ error: "Failed to accept private invite." });
  }
}

// Broadcast a group invite; clients ignore it unless they are in recipients
function emitGroupInvite(senderId, chatId, recipients) {
  global.io.emit("chatInvite", {
    senderId,
    chatId,
    isGroup: true,
    recipients,
  });
}

// POST /:username/group/acceptInvite
export async function acceptGroupInvite(req, res) {
  const { chatId } = req.body;
  const userId = req.session.user_id;

  try {
    global.io.emit("chatStatus", "active", {
      chatId,
      userId,
    });
    return res
      .status(200)
      .json({ message: "Group chat accepted.", chat_id: chatId });
  } catch (error) {
    console.error("Error accepting group invite:", error);
    return res.status(500).json({ error: "Failed to accept group invite." });
  }
}

// POST /:username/leaveChat
export async function leaveChat(req, res) {
  const { chatId } = req.body;
  const userId = req.session.user_id;

  try {
    await queryDatabase(
      `DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?`,
      [chatId, userId]
    );

    const [remaining] = await queryDatabase(
      `SELECT COUNT(*) AS count FROM chat_members WHERE chat_id = ?`,
      [chatId]
    );

    if (remaining[0].count === 0) {
      await queryDatabase(
        `UPDATE chat_sessions SET is_active = FALSE WHERE chat_id = ?`,
        [chatId]
      );
    }

    global.io.emit("chatStatus", "left", { chatId, userId });

    return res.status(200).json({ message: "Left chat successfully." });
  } catch (error) {
    console.error("Error leaving chat:", error);
    return res.status(500).json({ error: "Error processing leave." });
  }
}

// POST /:username/createGroupChat
export async function createGroupChat(req, res) {
  const { userIds } = req.body;
  const creatorId = req.session.user_id;

  if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
    return res
      .status(400)
      .json({ error: "userIds must be a non-empty array." });
  }

  const group = [
    ...new Set([...userIds.map((id) => parseInt(id, 10)), creatorId]),
  ].sort((a, b) => a - b);

  try {
    const [existingChats] = await queryDatabase(
      `SELECT cm.chat_id
       FROM chat_members cm
       JOIN chat_sessions cs ON cs.chat_id = cm.chat_id
       WHERE cs.is_group_chat = TRUE
       GROUP BY cm.chat_id
       HAVING COUNT(*) = ? AND 
              SUM(CASE WHEN cm.user_id IN (${group
        .map(() => "?")
        .join(",")}) THEN 1 ELSE 0 END) = ?`,
      [group.length, ...group, group.length]
    );

    if (existingChats.length > 0) {
      const existingChatId = existingChats[0].chat_id;

      // Check if creator is already in that chat
      const [alreadyMember] = await queryDatabase(
        `SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?`,
        [existingChatId, creatorId]
      );

      if (alreadyMember.length === 0) {
        // Rejoining existing chat session
        await queryDatabase(
          `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
          [existingChatId, creatorId]
        );

        return res.status(200).json({ chat_id: existingChatId });
      }

      return res
        .status(409)
        .json({ error: "A chat with the same members already exists." });
    }

    const [result] = await queryDatabase(
      `INSERT INTO chat_sessions (is_group_chat) VALUES (TRUE)`
    );
    const chatId = result.insertId;

    const values = group.map((user_id) => [chatId, user_id]);
    await Promise.all(
      values.map(([cid, uid]) =>
        queryDatabase(
          `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
          [cid, uid]
        )
      )
    );

    const invitedUsers = values
      .map(([_, uid]) => uid)
      .filter((uid) => uid !== creatorId);

    emitGroupInvite(creatorId, chatId, invitedUsers);

    return res.status(201).json({ chat_id: chatId });
  } catch (error) {
    console.error("Error creating group chat:", error);
    return res.status(500).json({ error: "Server error creating group chat." });
  }
}

// POST /:username/inviteToGroup
export async function inviteToGroup(req, res) {
  const { chatId, newUserId } = req.body;
  const inviterId = req.session.user_id;

  if (!chatId || !newUserId) {
    return res
      .status(400)
      .json({ error: "chatId and newUserId are required." });
  }

  try {
    // Step 1: Get existing members of the chat
    const [existingMembers] = await queryDatabase(
      `SELECT user_id FROM chat_members WHERE chat_id = ?`,
      [chatId]
    );
    const currentMemberIds = existingMembers.map((m) => m.user_id);

    // Step 2: Reject if user is already in chat
    if (currentMemberIds.includes(parseInt(newUserId))) {
      return res.status(400).json({ error: "User is already in this chat." });
    }

    // Step 3: Check for duplicate group
    const newGroup = [...currentMemberIds, parseInt(newUserId)].sort(
      (a, b) => a - b
    );

    const [matchingChats] = await queryDatabase(
      `SELECT cm.chat_id
       FROM chat_members cm
       GROUP BY cm.chat_id
       HAVING COUNT(*) = ? AND 
              SUM(CASE WHEN cm.user_id IN (${newGroup
        .map(() => "?")
        .join(",")}) THEN 1 ELSE 0 END) = ?`,
      [newGroup.length, ...newGroup, newGroup.length]
    );

    if (matchingChats.length > 0) {
      return res
        .status(409)
        .json({ error: "A chat with that group already exists." });
    }

    // Step 4: Add user to this chat
    await queryDatabase(
      `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
      [chatId, newUserId]
    );

    // Optional: Notify members (emit socket event)
    global.io.emit("chatStatus", "new_member", {
      chatId,
      addedUserId: newUserId,
      inviterId,
    });

    return res.status(200).json({ message: "User added to group chat." });
  } catch (error) {
    console.error("Error inviting user to group:", error);
    return res.status(500).json({ error: "Error processing invite." });
  }
}

// POST /:username/group/addUserToExistingGroup
export async function addUserToExistingGroup(req, res) {
  const { chatId, userIdToAdd } = req.body;
  const requesterId = req.session.user_id;

  if (!chatId || !userIdToAdd) {
    return res.status(400).json({ error: "chatId and userIdToAdd required." });
  }

  try {
    // Insert new member into chat_members
    await queryDatabase(
      `INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)`,
      [chatId, userIdToAdd]
    );

    // Send chatInvite to the new user only
    emitGroupInvite(requesterId, chatId, [parseInt(userIdToAdd)]);

    return res.status(200).json({ message: "User added to group chat." });
  } catch (error) {
    console.error("Error adding user to group:", error);
    return res.status(500).json({ error: "Error adding user to group chat." });
  }
}
