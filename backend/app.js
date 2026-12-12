import express from 'express';
import cors from 'cors';
import http from 'http';
import session from 'express-session';
import { Server } from 'socket.io';
import register_routes from './routes/register_routes.js';
import { connectSocket, disconnectSocket } from './helpers/presence.js';

const port = process.env.VITE_BACKEND_SERVER_PORT;
const socketPort = process.env.VITE_SOCKET_PORT || 4000;
const frontendOrigin = process.env.VITE_FRONTEND_IP + ':' + process.env.VITE_FRONTEND_SERVER_PORT;

const app = express();
const server = http.createServer(app);

// --- Socket.IO: presence and live updates ---
const socketIO = new Server(server, {
  cors: { origin: "*" }
});

// Route handlers broadcast through this
global.io = socketIO;

socketIO.on("connection", (socket) => {
  // Sent by the frontend right after a successful login
  socket.on("userLoggedIn", (userId) => {
    connectSocket(userId, socket.id);
    socket.emit("userOnline", userId);
    socket.emit("onlineStatus", { userId, status: "online" });
  });

  socket.on("disconnect", () => {
    const userId = disconnectSocket(socket.id);
    if (userId !== undefined) {
      socketIO.emit("userOffline", userId);
    }
  });
});

// --- REST API ---
app.use(cors({
  origin: frontendOrigin,
  methods: ['POST', 'PUT', 'GET', 'OPTIONS', 'HEAD'],
  credentials: true
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'nets2120_insecure',
  saveUninitialized: true,
  cookie: { httpOnly: false },
  resave: true
}));

register_routes(app);

app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
server.listen(socketPort, () => {
  console.log(`Socket.IO listening on port ${socketPort}`);
});
