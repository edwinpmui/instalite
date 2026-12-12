import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import TopNav from '../components/TopNav';
import { io } from "socket.io-client";
import { rootURL, socketHost } from '../config';

interface Friend {
  followed: string; // followed username now
  primaryName: string;
  user_id: number;
}

interface Recommendation {
  recommendation: string; // recommended username now
  primaryName: string;
}

export default function Friends() {
  const { username } = useParams();
  const navigate = useNavigate();

  const [friends, setFriends] = useState<Friend[]>([]);
  const [recs, setRecs] = useState<Recommendation[]>([]);

  const [onlineUsers, setOnlineUsers] = useState<number[]>([]);

  useEffect(() => {
    const refreshData = async () => {
      try {
        const friendRes = await axios.get(`${rootURL}/${username}/friends`, { withCredentials: true });
        const recRes = await axios.get(`${rootURL}/${username}/recommendations`, { withCredentials: true });
        const onlineRes = await axios.get(`${rootURL}/onlineUsers`, { withCredentials: true });

        setFriends(friendRes.data.results);
        setRecs(recRes.data.results);
        setOnlineUsers(onlineRes.data.online || []);
      } catch (error) {
        console.error("Error refreshing data:", error);
        navigate("/");
      }
    };

    refreshData();

    // Keep the lists and online dots current while the page is open
    const socket = io(socketHost);
    socket.on("friendUpdate", refreshData);
    socket.on("userOnline", (id: number) => {
      setOnlineUsers((prev) => (prev.includes(id) ? prev : [...prev, id]));
    });
    socket.on("userOffline", (id: number) => {
      setOnlineUsers((prev) => prev.filter((uid) => uid !== id));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleAddFriend = async (targetUsername: string) => {
    try {
      await axios.post(
        `${rootURL}/${username}/addFriend`,
        { target_username: targetUsername },
        { withCredentials: true }
      );

      setRecs((prev) =>
        prev.filter((r) => r.recommendation !== targetUsername)
      );

      // Re-fetch friends
      const response = await axios.get(`${rootURL}/${username}/friends`, {
        withCredentials: true,
      });
      setFriends(response.data.results);
    } catch (err) {
      console.error('Failed to add friend:', err);
    }
  };

  const handleRemoveFriend = async (targetUsername: string) => {
    try {
      await axios.post(
        `${rootURL}/${username}/removeFriend`,
        { target_username: targetUsername },
        { withCredentials: true }
      );
      setFriends((prev) => prev.filter((f) => f.followed !== targetUsername));
    } catch (err) {
      console.error('Failed to remove friend:', err);
    }
  };

  return (
    <div>
      <TopNav username={username} navigate={navigate} />

      <div className="h-full w-full mx-auto max-w-[1800px] flex flex-col space-y-6 p-4">
        <div>
          <h2 className="text-xl font-bold mb-2">{username}'s Friends</h2>
          {friends.length > 0 ? (
            <div className="space-y-2">
              {friends.map((f) => (
                <div key={f.followed} className="flex justify-between items-center bg-slate-100 p-3 rounded-md">
                  <div className="flex items-center space-x-2">
                  <span className={`h-3 w-3 rounded-full ${onlineUsers.includes(f.user_id) ? "bg-green-500" : "bg-gray-300"}`}></span>

                    <div>
                      <div className="font-semibold">{f.primaryName}</div>
                      <div className="text-sm text-gray-500">@{f.followed}</div>
                    </div>
                  </div>
                  <button onClick={() => handleRemoveFriend(f.followed)} className="text-red-600 hover:underline font-medium">
                    Remove
                  </button>
                </div>
              ))}

            </div>
          ) : (
            <p className="text-gray-500 italic mb-2">
              You have no friends yet.
            </p>
          )}
        </div>

        <div>
          <h2 className="text-xl font-bold mb-2">
            Recommended Friends
          </h2>
          {recs.length > 0 ? (
            <div className="space-y-2">
              {recs.map((r) => (
                <div
                  key={r.recommendation}
                  className="flex justify-between items-center bg-slate-100 p-3 rounded-md"
                >
                  <span className="font-semibold">{r.primaryName}</span>
                  <button
                    onClick={() => handleAddFriend(r.recommendation)}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 italic mb-2">
              No recommended users are currently online.
            </p>
          )}
        </div>

        <div className="mt-6">
          <h3 className="text-lg font-bold mb-2">Manually Manage Friends</h3>
          <ManualFriendControls
            onAdd={handleAddFriend}
            onRemove={handleRemoveFriend}
          />
        </div>
      </div>
    </div>
  );
}

function ManualFriendControls({
  onAdd,
  onRemove,
}: {
  onAdd: (username: string) => void;
  onRemove: (username: string) => void;
}) {
  const [usernameInput, setUsernameInput] = useState('');

  const handleAdd = () => {
    onAdd(usernameInput);
    setUsernameInput('');
  };

  const handleRemove = () => {
    onRemove(usernameInput);
    setUsernameInput('');
  };

  return (
    <div className="flex space-x-4 items-center">
      <input
        value={usernameInput}
        onChange={(e) => setUsernameInput(e.target.value)}
        placeholder="Enter username"
        className="border px-3 py-1 rounded-md"
      />
      <button
        onClick={handleAdd}
        className="text-blue-600 hover:underline"
      >
        Add
      </button>
      <button
        onClick={handleRemove}
        className="text-red-600 hover:underline"
      >
        Remove
      </button>
    </div>
  );
}
