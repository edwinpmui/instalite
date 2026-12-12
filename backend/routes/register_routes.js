import multer from 'multer';

import { postLogin, postLogout, postRegister, getOnlineUsers } from './auth.js';
import {
  getProfile,
  updateEmail,
  updateHashtags,
  updateLinkedActor,
  updatePassword,
  getUserIdByUsernameRoute,
  getUsernameByUserIdRoute,
} from './profile.js';
import { uploadProfilePhoto, uploadPostPhoto } from './photos.js';
import { getFriends, getFriendRecs, addFriend, removeFriend } from './friends.js';
import {
  createPost,
  createComment,
  getComments,
  likePost,
  unlikePost,
  getLikes,
  getTopHashtags,
  getTopHashtagsForUser,
} from './posts.js';
import { getFeed } from './feed.js';
import {
  sendMessage,
  getMessages,
  getChatSession,
  sendPrivateInvite,
  acceptPrivateInvite,
  acceptGroupInvite,
  addUserToExistingGroup,
  leaveChat,
  createGroupChat,
  inviteToGroup,
} from './chat.js';
import { postChatbot } from './chatbot.js';
import { requireLogin as auth } from '../helpers/auth.js';

// Uploads are buffered in memory, then forwarded to S3
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // limit file size to 5MB
  },
});

// Every route except these needs a login: /hello, /login, /logout, /register and
// /topHashtags, which the signup page shows before an account exists.
export default function register_routes(app) {
  app.get('/hello', (req, res) => res.status(200).send({ message: 'Hello, world!' }));

  // Login and Logout Routes
  app.post('/login', postLogin);
  app.post('/logout', postLogout);

  // Registration Routes
  app.post('/register', postRegister);
  app.get('/getUserIdByUsername/:username', auth, getUserIdByUsernameRoute);
  app.get('/getUsernameByUserId/:userId', auth, getUsernameByUserIdRoute);

  // User Profile Routes
  app.get('/:username/profile', auth, getProfile);
  app.put('/:username/updateEmail', auth, updateEmail);
  app.put('/:username/updateHashtags', auth, updateHashtags);
  app.put('/:username/updateLinkedActor', auth, updateLinkedActor);
  app.put('/:username/updatePassword', auth, updatePassword);

  // Friends and Recommendations
  app.get('/:username/friends', auth, getFriends);
  app.get('/:username/recommendations', auth, getFriendRecs);
  app.post('/:username/addFriend', auth, addFriend);
  app.post('/:username/removeFriend', auth, removeFriend);

  // Post Routes
  app.post('/:username/createPost', auth, createPost);
  app.get('/:username/feed', auth, getFeed);
  app.put('/uploadPostPhoto', auth, upload.single("file"), uploadPostPhoto);

  // Comments and likes
  app.post('/:username/createComment', auth, createComment);
  app.get('/:username/comments/:post_id', auth, getComments);

  app.post('/:username/likePost', auth, likePost);
  app.post('/:username/unlikePost', auth, unlikePost);
  app.get('/:username/likes/:post_id', auth, getLikes);

  // Message Routes
  app.post('/:username/messages', auth, sendMessage);
  app.get('/:username/messages', auth, getMessages);
  app.post('/:username/messages/:chatId', auth, sendMessage);
  app.get('/:username/messages/:chatId', auth, getMessages);

  // Chat Routes
  app.post('/:username/private/sendInvite', auth, sendPrivateInvite);
  app.post('/:username/private/acceptInvite', auth, acceptPrivateInvite);
  app.post('/:username/group/acceptInvite', auth, acceptGroupInvite);
  app.post('/:username/group/addUserToExistingGroup', auth, addUserToExistingGroup);

  app.post('/:username/leaveChat', auth, leaveChat);
  app.post('/:username/getChatSession', auth, getChatSession);
  app.post('/:username/createGroupChat', auth, createGroupChat);
  app.post('/:username/inviteToGroup', auth, inviteToGroup);

  // Chatbot
  app.post('/:username/chatbot', auth, postChatbot);

  // Profile photo
  app.put('/:username/uploadProfilePhoto', auth, upload.single("profile_pic"), uploadProfilePhoto);

  // Hashtags
  app.get("/topHashtags", getTopHashtags);
  app.get('/:username/topHashtags', auth, getTopHashtagsForUser);

  app.get("/onlineUsers", auth, getOnlineUsers);
}
