import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import TopNav from "../components/TopNav";
import { io, Socket } from "socket.io-client";
import { rootURL, socketHost } from '../config';

interface IMessage {
  user_id: string;
  content: string;
  created_at: string;
  username: string;
  chat_id: string;
}

interface IChat {
  chat_id: string;
  members: { user_id: string; username: string }[];
  latestMessage?: string;
  isGroup: boolean;
}

interface IChatInvite {
  senderId: string;
  chatId: string;
  isGroup: boolean;
  recipients: number[]; // group invites only
  friend: string; // private invites only
}

export default function Chat() {
  const { username } = useParams();
  const navigate = useNavigate();

  const [socket, setSocket] = useState<Socket | null>(null);
  const [userId, setUserId] = useState<string>("");
  const [displayName, setDisplayName] = useState<string>("");
  const [chatId, setChatId] = useState<string>("");
  const [messages, setMessages] = useState<IMessage[]>([]);
  const [newContent, setNewContent] = useState("");
  const [selectedFriend, setSelectedFriend] = useState<string>("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [inviteSender, setInviteSender] = useState<string>("");
  const [inviteReceived, setInviteReceived] = useState<boolean>(false);
  const [isGroupInvite, setIsGroupInvite] = useState<boolean>(false);
  const [inviteChatId, setInviteChatId] = useState<string>("");
  const [inviteSenderUsername, setInviteSenderUsername] = useState<string>("");

  useEffect(() => {
    const resolveSenderUsername = async () => {
      if (inviteSender) {
        const name = await getUsernameById(inviteSender);
        setInviteSenderUsername(name);
      }
    };
    resolveSenderUsername();
  }, [inviteSender]);

  const [userIdToAdd, setNewUserId] = useState("");
  const [status, setStatus] = useState("");

  const [chats, setChats] = useState<IChat[]>([]);
  const [friendsList, setFriendsList] = useState<
    { user_id: string; username: string }[]
  >([]);

  useEffect(() => {
    const newSocket = io(socketHost);
    setSocket(newSocket);
    return () => {
      newSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    fetchUserData();
    fetchFriends();
  }, []);

  const fetchUserData = async () => {
    const res = await axios.get(`${rootURL}/${username}/profile`, {
      withCredentials: true,
    });
    const user = res.data.results[0];
    setUserId(user.user_id);
    setDisplayName(user.username);
  };

  const fetchFriends = async () => {
    try {
      const res = await axios.get(`${rootURL}/${username}/friends`, {
        withCredentials: true,
      });
      const friends = res.data.results;
      const populatedFriends = await Promise.all(
        friends.map(async (friend: { followed: string; primaryName: string }) => {
          const res = await axios.get(`${rootURL}/getUserIdByUsername/${friend.followed}`, {
            withCredentials: true,
          });
          return { username: friend.followed, user_id: res.data.user_id };
        })
      );
      setFriendsList(populatedFriends);
    } catch (error) {
      console.error("Error fetching friends list:", error);
    }
  };

  const fetchMessages = async (chatId: string) => {
    const res = await axios.get(`${rootURL}/${username}/messages/${chatId}`, {
      withCredentials: true,
    });
    setMessages(res.data.results);
  };

  useEffect(() => {
    if (!socket || !userId) return;

    const handleInvite = (data: IChatInvite) => {
      const { senderId, chatId, isGroup, recipients, friend } = data;
      if (isGroup) {
        if (senderId === userId || !recipients.includes(parseInt(userId)))
          return;
        setInviteSender(senderId);
        setInviteReceived(true);
        setIsGroupInvite(true);
        setInviteChatId(chatId);
      } else {
        if (parseInt(friend, 10) !== parseInt(userId, 10)) return;
        setInviteSender(senderId);
        setInviteReceived(true);
        setIsGroupInvite(false);
      }
    };

    const handleNewMessage = (newMsg: IMessage) => {
      if (String(newMsg.chat_id) === String(chatId)) {
        setMessages((prev) => [...prev, newMsg]);
      }
      setChats((prev) =>
        prev.map((c) =>
          c.chat_id === newMsg.chat_id
            ? { ...c, latestMessage: newMsg.content }
            : c
        )
      );
    };

    const handleChatLeft = ({
      chatId: leftId,
      userId: leftUser,
    }: {
      chatId: string;
      userId: string;
    }) => {
      if (leftUser === userId) {
        setChats((prev) => prev.filter((c) => c.chat_id !== leftId));
        if (chatId === leftId) {
          setChatId("");
          setMessages([]);
        }
      }
    };

    socket.on("chatInvite", handleInvite);
    socket.on("newMessage", handleNewMessage);
    socket.on(
      "chatStatus",
      (status, data) => status === "left" && handleChatLeft(data)
    );

    return () => {
      socket.off("chatInvite", handleInvite);
      socket.off("newMessage", handleNewMessage);
      socket.off("chatStatus");
    };
  }, [socket, userId, chatId]);

  const getUsernameById = async (id: string): Promise<string> => {
    const friend = friendsList.find((f) => f.user_id === id);
    if (friend) return friend.username;

    try {
      const res = await axios.get(`${rootURL}/getUsernameByUserId/${id}`, {
        withCredentials: true,
      });
      return res.data.username;
    } catch (err) {
      console.warn("Could not find username for ID", id);
      return "Unknown";
    }
  };

  useEffect(() => {
    if (chatId) fetchMessages(chatId);
  }, [chatId]);

  const sendMessage = async () => {
    if (!newContent || !chatId) return;
    await axios.post(
      `${rootURL}/${username}/messages/${chatId}`,
      { content: newContent, chatId },
      { withCredentials: true }
    );
    setNewContent("");
  };

  const fetchUserIdByUsername = async (username: string) => {
    try {
      const res = await axios.get(`${rootURL}/getUserIdByUsername/${username}`, {
        withCredentials: true,
      });

      return res.data.user_id;
    } catch (error) {
      console.error("Error fetching user ID by username:", error);
      return null;
    }
  };

  const sendInvite = async () => {
    if (!selectedFriend) return;
    const friendId = await fetchUserIdByUsername(selectedFriend);
    if (!friendId) {
      alert("Could not find user.");
      return;
    }

    const res = await axios.post(
      `${rootURL}/${username}/getChatSession`,
      { user1: userId, user2: friendId },
      { withCredentials: true }
    );
    const chatId = res.data.chat_id;
    setChatId(chatId);

    await axios.post(
      `${rootURL}/${username}/private/sendInvite`,
      { friend: friendId, chatId },
      { withCredentials: true }
    );

    setSelectedFriend("");
  };

  const acceptInvite = async () => {
    const endpoint = isGroupInvite
      ? "group/acceptInvite"
      : "private/acceptInvite";

    const res = await axios.post(
      `${rootURL}/${username}/${endpoint}`,
      { chatId: inviteChatId, senderid: inviteSender },
      { withCredentials: true }
    );

    const acceptedChatId = res.data.chat_id;
    setChatId(acceptedChatId);

    const ids = [userId, inviteSender];
    const newMembers = await Promise.all(
      ids.map(async (id) => ({
        user_id: id,
        username: await getUsernameById(id),
      }))
    );

    setChats((prev) => [
      ...prev,
      { chat_id: acceptedChatId, members: newMembers, isGroup: isGroupInvite },
    ]);

    setInviteReceived(false);
    setInviteSender("");
  };

  const leaveChat = async () => {
    await axios.post(
      `${rootURL}/${username}/leaveChat`,
      { chatId },
      { withCredentials: true }
    );
  };

  const createGroupChat = async () => {
    // Require at least two other members
    if (selectedFriends.length < 2) {
      alert("Please select at least two users to start a group chat.");
      return;
    }

    try {
      const res = await axios.post(
        `${rootURL}/${username}/createGroupChat`,
        { userIds: selectedFriends },
        { withCredentials: true }
      );
      const newChatId = res.data.chat_id;
      setChatId(newChatId);
      setSelectedFriends([]);
      setChats((prev) => [
        ...prev,
        {
          chat_id: newChatId,
          members: [...selectedFriends, userId].map((id) => {
            const user = friendsList.find((f) => f.user_id === id);
            return {
              user_id: id,
              username: user?.username || (id === userId ? displayName : "Unknown"),
            };
          }),
          isGroup: true
        },
      ]);
    } catch (err) {
      console.error("Group chat error", err);
    }
  };

  const loadPreviousChat = async () => {
    if (!selectedFriend) return;
    const friendId = await fetchUserIdByUsername(selectedFriend);
    if (!friendId) {
      alert("Could not find user.");
      return;
    }

    const res = await axios.post(
      `${rootURL}/${username}/getChatSession`,
      { user1: userId, user2: friendId },
      { withCredentials: true }
    );

    const chatId = res.data.chat_id;
    setChatId(chatId);
    setSelectedFriend("");
  };

  const handleAddUser = async () => {
    try {
      const res = await axios.post(
        `${rootURL}/${username}/group/addUserToExistingGroup`,
        { chatId, userIdToAdd },
        { withCredentials: true }
      );
      setStatus(res.data.message);
    } catch (err) {
      const reason = axios.isAxiosError(err) && err.response?.data?.error;
      setStatus(reason || "Error adding user");
    }
  };

  return (
    <div className="w-screen h-screen flex">
      <div className="w-1/3 p-4 border-r">
        <h2>Chats</h2>
        {chats.map((chat, idx) => (
          <div key={chat.chat_id}>
            <button onClick={() => setChatId(chat.chat_id)}>
              Chat {idx + 1}
              <br />
              <em>{chat.latestMessage || "(no messages)"}</em>
            </button>
          </div>
        ))}

        <hr className="my-4" />

        <h2>Start 1v1 Chat</h2>
        <select
          value={selectedFriend}
          onChange={(e) => setSelectedFriend(e.target.value)}
          className="border p-2"
        >
          <option value="">Select a friend</option>
          {friendsList.map((friend) => (
            <option key={friend.username} value={friend.username}>
              {friend.username}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <button onClick={sendInvite}>Invite</button>
          <button onClick={loadPreviousChat}>Load Chat</button>
        </div>

        <h2 className="mt-4">Start Group Chat</h2>
        {friendsList.map((friend) => (
          <label key={friend.username}>
            <input
              type="checkbox"
              value={String(friend.user_id)} // Ensure it's always a string
              checked={selectedFriends.includes(String(friend.user_id))} // Compare strings
              onChange={(e) => {
                const id = e.target.value;
                setSelectedFriends((prev) =>
                  e.target.checked
                    ? [...prev, id]
                    : prev.filter((f) => f !== id)
                );
              }}
            />

            {friend.username}
          </label>
        ))}
        <button onClick={createGroupChat}>Create Group Chat</button>

        <div className="p-4 border rounded mt-4">
          <h2 className="font-semibold mb-2">Add User to Group Chat</h2>
          <select
            value={userIdToAdd}
            onChange={(e) => setNewUserId(e.target.value)}
            className="border px-2 py-1 mr-2"
          >
            <option value="">Select a friend to add</option>
            {friendsList.map((friend) => (
              <option key={friend.user_id} value={friend.user_id}>
                {friend.username}
              </option>
            ))}
          </select>

          <button onClick={handleAddUser} className="bg-blue-500 text-white px-3 py-1 rounded">
            Add
          </button>
          {status && <p className="mt-2 text-sm text-gray-700">{status}</p>}
        </div>
      </div>

      <div className="flex-1 p-4">
        <TopNav username={username} navigate={navigate} />
        <h1>Current Chat</h1>
        {inviteReceived && (
          <div>
            <p>You have a new invite from {inviteSenderUsername}</p>
            <button onClick={acceptInvite}>Accept</button>
            <button onClick={() => setInviteReceived(false)}>Decline</button>
          </div>
        )}

        <div className="border p-2 h-96 overflow-y-scroll">
          {messages.map((m, i) => (
            <div key={i}>
              <strong>{m.username}</strong>: {m.content}
            </div>
          ))}
        </div>

        <input
          className="border mt-2 p-1"
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder="Type a message"
        />
        <button onClick={sendMessage}>Send</button>
        <button onClick={leaveChat}>Leave Chat</button>
      </div>
    </div>
  );
}
