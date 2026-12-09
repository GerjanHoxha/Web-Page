// Kingdom 500 Chat: its own Worker and address, separate from the website.
// Serves the app (dist-chat/) and its server API under /api/chat/*, plus the cron for reminders.
import { chatApi, chatCron } from './chat-api.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/chat/')) return chatApi(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(chatCron(env).catch(error => console.error('[chat cron]', error)));
  }
};
