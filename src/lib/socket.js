import { io } from 'socket.io-client';

// Point this to your Node.js backend URL
const SOCKET_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export const socket = io(SOCKET_URL, {
  autoConnect: false, // We will manually connect when the user joins the room
});