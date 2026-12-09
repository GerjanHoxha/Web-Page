import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Kingdom 500 Chat: its own app, built separately from the website and served by its own Worker
// (wrangler.chat.jsonc). `npm run build:chat` writes dist-chat/.
export default defineConfig({
  root: resolve(import.meta.dirname, 'chat'),
  publicDir: resolve(import.meta.dirname, 'chat/public'),
  server: { port: 5174, fs: { allow: [import.meta.dirname] } },
  build: {
    outDir: resolve(import.meta.dirname, 'dist-chat'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1700 // the voice SDK (Agora) is one big file, loaded only when joining a voice room
  }
});
