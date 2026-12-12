// Addresses come from the VITE_* variables in the root env file.
const env = import.meta.env;

export const rootURL =
  `${env.VITE_BACKEND_IP ?? 'http://localhost'}:${env.VITE_BACKEND_SERVER_PORT ?? '8080'}`;

export const socketHost =
  `${env.VITE_SOCKET_IP ?? 'http://localhost'}:${env.VITE_SOCKET_PORT ?? '4000'}`;

// User uploads: profile pictures and post images
export const uploadsURL = 'https://nets2120-face-chroma-whenisthefinal-2.s3.us-east-1.amazonaws.com/';

// IMDB actor photos
export const actorImagesURL = 'https://nets2120-images.s3.amazonaws.com/';
