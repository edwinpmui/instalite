import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import TopNav from "../components/TopNav";
import { rootURL, uploadsURL, actorImagesURL } from '../config';

export default function Profile() {
  const { username } = useParams();
  const navigate = useNavigate();

  const [firstname, setFirstName] = useState("");
  const [lastname, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [birthday, setBirthday] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [image, setImage] = useState("");
  const [linked_nconst, setLinkedNconst] = useState(""); // Store linked_nconst
  const [actorName, setActorName] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  interface actorJSONFormat {
    "people": [
      {
        nconst: string;
        path: string;
        actor_name: string;
      }
    ] | []
  }
  const [actorJSON, setActorJSON] = useState<actorJSONFormat>({ "people": [] });

  const [showUploadPictureModal, setUploadPictureModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showHashtagsModal, setShowHashtagsModal] = useState(false);
  const [showActorModal, setShowActorModal] = useState(false);

  // New state for password update
  const [newPassword, setNewPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");

  const [topHashtags, setTopHashtags] = useState<string[]>([]);

  const handleActorChange = (actor_nconst) => {
    setLinkedNconst(actor_nconst);
  };

  const handleProfileFileChange = (event) => {
    setSelectedFile(event.target.files[0]);
  };

  const toggleEmailModal = () => {
    setShowEmailModal(!showEmailModal); // Toggle email modal visibility
  };

  const togglePasswordModal = () => {
    setShowPasswordModal(!showPasswordModal); // Toggle password modal visibility
  };

  const toggleHashtagsModal = () => {
    setShowHashtagsModal(!showHashtagsModal); // Toggle hashtags modal visibility
  };

  const toggleActorModal = () => {
    setShowActorModal(!showActorModal); // Toggle actor modal visibility
  };

  const toggleUploadPictureModal = () => {
    setUploadPictureModal(!showUploadPictureModal); // Toggle actor modal visibility
  };

  const updateImage = (localPath) => {
    setImage(uploadsURL + localPath);
  }

  const fetchData = async () => {
    try {
      const response = await axios.get(`${rootURL}/${username}/profile`, {
        withCredentials: true,
      });
      const user = response.data.results[0];
      setFirstName(user.firstname);
      setLastName(user.lastname);
      setEmail(user.email);
      setBirthday(user.birthday);
      setAffiliation(user.affiliation);
      setHashtags(user.hashtags);
      updateImage(user.image);

      // get actorJSON before linkedNConst for useEffect functionality
      if (user.similaractors) {
        setActorJSON(user.similaractors);
        setLinkedNconst(user.linked_nconst);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, [username]);

  useEffect(() => {
    if (showActorModal) {
      updateLinkedNconst();
    }

    if (linked_nconst && actorJSON) {
      const actor = actorJSON.people.find(
        (actor) => actor.nconst === linked_nconst
      );
      if (actor) {
        setActorName(actor.actor_name);
      }
    }
  }, [linked_nconst]);

  useEffect(() => {
    if (showHashtagsModal) {
      axios
        .get(`${rootURL}/${username}/topHashtags`, { withCredentials: true })
        .then((res) => {
          const tags = res.data.topHashtags.map((t) => `${t.hashtag}`);
          setTopHashtags(tags);
        })
        .catch((err) => {
          console.error("Error fetching top hashtags:", err);
          setTopHashtags([]);
        });
    }
  }, [showHashtagsModal]);

  const uploadPicture = async () => {
    toggleUploadPictureModal();
    try {
      if (selectedFile) {
        // Send the file to the backend as form data

        const formData = new FormData();
        formData.append("profile_pic", selectedFile);
        await axios.put(
          `${rootURL}/${username}/uploadProfilePhoto`,
          formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          },
          withCredentials: true
        });

        alert("Profile picture updated successfully. Refresh to see new profile picture!");
      } else {
        alert("No file selected");
      }
    } catch (error) {
      console.error("Error updating profile photo:", error);
    }
  };

  const updateEmail = async () => {
    toggleEmailModal();
    try {
      await axios.put(
        `${rootURL}/${username}/updateEmail`,
        { email },
        { withCredentials: true }
      );
      alert("Email updated successfully");
    } catch (error) {
      console.error("Error updating email:", error);
    }
  };

  const updatePassword = async () => {
    togglePasswordModal();
    try {
      await axios.put(
        `${rootURL}/${username}/updatePassword`,
        { currentPassword, newPassword },
        { withCredentials: true }
      );
      alert("Password updated successfully");
    } catch (error) {
      console.error("Error updating password:", error);
    }
  };

  const updateHashtags = async () => {
    toggleHashtagsModal();
    try {
      await axios.put(
        `${rootURL}/${username}/updateHashtags`,
        { hashtags: hashtags.split(",") },
        { withCredentials: true }
      );
      alert("Hashtags updated successfully");
    } catch (error) {
      console.error("Error updating hashtags:", error);
    }
  };

  const updateLinkedNconst = async () => {
    setShowActorModal(false);

    try {
      const selectedActor = actorJSON.people.find(actor => actor.nconst === linked_nconst);
      if (!selectedActor) {
        console.error("Selected actor not found in actorJSON.");
        return;
      }

      await axios.put(
        `${rootURL}/${username}/updateLinkedActor`,
        { linked_nconst: linked_nconst },
        { withCredentials: true }
      );

      // ✅ Post about the actor change
      const actorDisplayName = selectedActor.actor_name;
      const actorPostContent = `${username} changed their actor to ${actorDisplayName}`;
      await axios.post(
        `${rootURL}/${username}/createPost`,
        {
          title: `Update: Actor Change`,
          content: actorPostContent,
        },
        { withCredentials: true }
      );

      alert("Linked actor and announcement post updated successfully.");
    } catch (error) {
      console.error("Error updating linked actor:", error);
    }
  };

  if (!username) {
    return <div>Loading...</div>;
  }

  return (
    <div className="w-screen h-screen">
      <TopNav username={username} navigate={navigate} />

      {/* Profile Section */}
      <div className="profile-container w-full max-w-3xl mx-auto mt-10 p-6 bg-white rounded-lg shadow-lg">
        {/* Profile Header */}
        <div className="profile-header flex items-center space-x-4 mb-8">
          <img
            src={image}
            alt="Profile"
            className="w-24 h-24 rounded-full border-4 border-indigo-500"
          />
          <div className="profile-details">
            <h1 className="text-3xl font-semibold">
              {firstname} {lastname}
            </h1>
            <p className="text-xl text-gray-500">@{username}</p>
          </div>
          <button
            onClick={toggleUploadPictureModal}
            className="mt-2 mr-4 px-4 py-2 bg-pink-500 text-white rounded-md"
          >
            Upload Profile Picture
          </button>
        </div>

        {/* Profile Info */}
        <div className="profile-info space-y-4">
          <div className="info-item">
            <strong className="text-gray-700">Email:</strong>
            <p>{email}</p>
            <button
              onClick={toggleEmailModal}
              className="mt-2 mr-4 px-4 py-2 bg-indigo-500 text-white rounded-md"
            >
              Update Email
            </button>
            <button
              onClick={togglePasswordModal}
              className="mt-2 px-4 py-2 bg-indigo-500 text-white rounded-md"
            >
              Update Password
            </button>
          </div>

          <div className="info-item">
            <strong className="text-gray-700">Affiliation:</strong>
            <p>{affiliation}</p>
          </div>
          <div className="info-item">
            <strong className="text-gray-700">Birthday:</strong>
            <p>
              {new Date(birthday).toLocaleDateString("en-US", {
                timeZone: "UTC",
              })}
            </p>
          </div>

          <div className="info-item">
            <strong className="text-gray-700">Actor:</strong>
            <p>{actorName || "No actor selected"}</p>
            <button
              onClick={toggleActorModal}
              className="mt-2 px-4 py-2 bg-indigo-500 text-white rounded-md"
            >
              Change Actor
            </button>
          </div>

          <div className="info-item">
            <strong className="text-gray-700">Hashtags:</strong>
            <div className="hashtags flex flex-wrap space-x-2">{hashtags}</div>
            <button
              onClick={toggleHashtagsModal}
              className="mt-2 px-4 py-2 bg-indigo-500 text-white rounded-md"
            >
              Update Hashtags
            </button>
          </div>

          {/* Modal for uploading a pfp */}
          {showUploadPictureModal && (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-500 bg-opacity-50">
              <div className="bg-white p-6 rounded-md space-y-4">
                <div className="text-lg font-semibold">Update Profile Picture (supports BMP, JPEG, PNG, or GIF)</div>
                <input
                  type="file"
                  id="profile_pic"
                  name="profile_pic"
                  accept=".jpg, .jpeg, .bmp, .png, .gif"
                  onChange={handleProfileFileChange}
                  className="p-2 border border-gray-300 rounded-md"
                />
                <button
                  onClick={uploadPicture}
                  className="mt-4 px-4 py-2 bg-indigo-500 text-white rounded-md"
                >
                  Save
                </button>
                <button
                  onClick={toggleUploadPictureModal}
                  className="mt-4 px-4 py-2 bg-gray-300 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Modal for email update */}
          {showEmailModal && (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-500 bg-opacity-50">
              <div className="bg-white p-6 rounded-md space-y-4">
                <div className="text-lg font-semibold">Update Email</div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="p-2 border border-gray-300 rounded-md"
                />
                <button
                  onClick={updateEmail}
                  className="mt-4 px-4 py-2 bg-indigo-500 text-white rounded-md"
                >
                  Save
                </button>
                <button
                  onClick={toggleEmailModal}
                  className="mt-4 px-4 py-2 bg-gray-300 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Modal for password update */}
          {showPasswordModal && (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-500 bg-opacity-50">
              <div className="bg-white p-6 rounded-md space-y-4">
                <div className="text-lg font-semibold">Update Password</div>
                <input
                  type="password"
                  placeholder="Current Password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="p-2 border border-gray-300 rounded-md"
                />
                <input
                  type="password"
                  placeholder="New Password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-2 p-2 border border-gray-300 rounded-md"
                />
                <button
                  onClick={updatePassword}
                  className="mt-4 px-4 py-2 bg-indigo-500 text-white rounded-md"
                >
                  Save
                </button>
                <button
                  onClick={togglePasswordModal}
                  className="mt-4 px-4 py-2 bg-gray-300 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Modal for hashtags update */}
          {showHashtagsModal && (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-500 bg-opacity-50">
              <div className="bg-white p-6 rounded-md space-y-4">
                <div className="text-lg font-semibold">Update Hashtags</div>
                <div>
                  <div className="text-sm font-semibold text-gray-600 mb-1">
                    Top hashtags for you:
                  </div>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {topHashtags.map((tag) => (
                      <span key={tag} className="bg-indigo-100 text-indigo-700 px-2 py-1 rounded-full text-xs">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  className="p-2 border border-gray-300 rounded-md"
                />
                <button
                  onClick={updateHashtags}
                  className="mt-4 px-4 py-2 bg-indigo-500 text-white rounded-md"
                >
                  Save
                </button>
                <button
                  onClick={toggleHashtagsModal}
                  className="mt-4 px-4 py-2 bg-gray-300 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Modal for updating associated actor w/ profile */}
          {showActorModal && (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-500 bg-opacity-50">
              <div className="bg-white p-6 rounded-md space-y-4">
                <div className="text-lg font-semibold">Select an Actor</div>
                <div className="space-y-2">
                  {actorJSON?.people.map((actor) => (
                    <button
                      key={actor.nconst}
                      value={actor.nconst}
                      onClick={() => handleActorChange(actor.nconst)}
                      className="w-full text-left p-2 rounded-md border border-gray-300 hover:bg-gray-100"
                    >
                      {actor.actor_name}
                      <img src={actorImagesURL + actor.path} style={{ "width": "75px", "height": "75px" }} />
                    </button>
                  ))}
                </div>
                <div className="mt-4 text-center">
                  <button
                    onClick={toggleActorModal}
                    className="px-4 py-2 bg-gray-300 rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div >
  );
}
