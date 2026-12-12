import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useEffect } from "react";
import { rootURL } from '../config';

export default function Signup() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstname, setFirstName] = useState("");
  const [lastname, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [birthday, setBirthday] = useState("");
  const [hashtags, setHashtags] = useState("");

  function parseHashtags(input) {
    return JSON.stringify(input.split(',').map(tag => tag.trim()));
  }

  //default value for actor embedding calculations
  const actorjson = {
    "people": []
  }

  const [suggestedHashtags, setSuggestedHashtags] = useState<string[]>([]);

  useEffect(() => {
    axios
      .get(`${rootURL}/topHashtags`)
      .then((response) => {
        setSuggestedHashtags(response.data.hashtags);
      })
      .catch((error) => {
        console.error("Error fetching top hashtags:", error);
      });
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();

    // Make sure passwords match
    if (password !== confirmPassword) {
      alert("Passwords do not match");
      return;
    }
  };

  const handleRegister = () => {
    const hashtagsjson = parseHashtags(hashtags);

    const similaractors = JSON.stringify(actorjson);

    axios
      .post(`${rootURL}/register`, {
        username,
        password,
        linked_nconst: "nm0000000", // placeholder until the user picks an actor
        firstname,
        lastname,
        email,
        affiliation,
        birthday,
        hashtags: hashtagsjson,
        similaractors
      }, { withCredentials: true })
      .then(() => {
        alert("Welcome " + username + "!");
        navigate("/" + username + "/home");
      })
      .catch((error) => {
        const reason = error.response?.data?.error ?? error.message;
        console.error("Registration error:", reason);
        alert("Registration failed: " + reason);
      });
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center">
      <form onSubmit={handleSubmit}>
        <div className="rounded-md bg-slate-50 p-6 space-y-2 w-full">
          <div className="font-bold flex w-full justify-center text-2xl mb-4">
            Sign Up to Pennstagram
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="username" className="font-semibold">
              Username
            </label>
            <input
              id="username"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="firstname" className="font-semibold">
              First name
            </label>
            <input
              id="firstname"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={firstname}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="lastname" className="font-semibold">
              Last name
            </label>
            <input
              id="lastname"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={lastname}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="email" className="font-semibold">
              Email
            </label>
            <input
              id="email"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="affiliation" className="font-semibold">
              Affiliation
            </label>
            <input
              id="affiliation"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={affiliation}
              onChange={(e) => setAffiliation(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="birthday" className="font-semibold">
              Birthday (YYYY-MM-DD)
            </label>
            <input
              id="birthday"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="password" className="font-semibold">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            <label htmlFor="confirmPassword" className="font-semibold">
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <div className="flex space-x-4 items-center justify-between">
            {suggestedHashtags.length > 0 && (
              <div className="text-sm text-gray-600 mb-1">
                Suggested hashtags:{" "}
                {suggestedHashtags.map((tag, i) => (
                  <span key={i} className="mr-2 text-gray-600 font-medium">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <label htmlFor="hashtags" className="font-semibold">
              Type in hashtags as a comma-separated list
            </label>
            <input
              id="hashtags"
              type="text"
              className="outline-none bg-white rounded-md border border-slate-100 p-2"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
            />
          </div>
          <div className="w-full flex justify-center">
            <button
              type="submit"
              onClick={() => handleRegister()}
              className="px-4 py-2 rounded-md bg-indigo-500 outline-none font-bold text-white"
            >
              Sign up
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
