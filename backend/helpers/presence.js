/**
 * Who is online. Held in memory, so it resets on restart and is per-process.
 */

// user_id -> socket id, for users with a live Socket.IO connection
const sockets = new Map();

// user_ids with a login session
let loggedIn = [];

export function connectSocket(userId, socketId) {
  sockets.set(userId, socketId);
}

/** Forget a socket. Returns the user it belonged to, or undefined. */
export function disconnectSocket(socketId) {
  for (const [userId, id] of sockets.entries()) {
    if (id === socketId) {
      sockets.delete(userId);
      return userId;
    }
  }
  return undefined;
}

export function socketIdFor(userId) {
  return sockets.get(userId);
}

export function markOnline(userId) {
  loggedIn.push(userId);
}

export function markOffline(userId) {
  loggedIn = loggedIn.filter((id) => id !== userId);
}

export function listOnline() {
  return loggedIn;
}
