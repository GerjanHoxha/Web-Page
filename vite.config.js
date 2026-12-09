import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Two pages: the website (index.html) and the Kingdom 500 Chat app (chat/index.html).
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 1700, // the voice SDK (Agora) is one big file, loaded only when joining a voice room
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        chat: resolve(import.meta.dirname, 'chat/index.html')
      }
    }
  }
});
