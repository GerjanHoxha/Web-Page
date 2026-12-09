// Kingdom 500 - news API (/api/news from the Discord channel) and the chat app's server (/api/chat/*).
// Everything else is the static site.
import { chatApi, chatCron } from './worker/chat-api.js';

const CACHE_SECONDS = 120;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/news') return news(request, env);
    if (url.pathname.startsWith('/api/chat/')) return chatApi(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(chatCron(env).catch(error => console.error('[chat cron]', error)));
  }
};

async function news(request, env) {
  if (!env.DISCORD_TOKEN || !env.DISCORD_CHANNEL_ID) {
    return json({ error: 'News is not configured.' }, 500);
  }

  const cache = caches.default;
  const cacheKey = new Request(new URL('/api/news', request.url).toString());
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const res = await fetch(`https://discord.com/api/v10/channels/${env.DISCORD_CHANNEL_ID}/messages?limit=20`, {
    headers: { Authorization: `Bot ${env.DISCORD_TOKEN}`, 'User-Agent': 'Kingdom500Site (https://vikingrise500.workers.dev, 1.0)' }
  });
  if (!res.ok) return json({ error: 'Discord request failed', status: res.status }, 502);

  const messages = await res.json();
  const items = messages.filter(m => m.type === 0 || m.type === 19).map(m => {
    const embed = (m.embeds || [])[0] || {};
    const image = (m.attachments || []).find(a => (a.content_type || '').startsWith('image/'))?.url
      || embed.image?.url || embed.thumbnail?.url || null;
    return {
      id: m.id,
      time: m.timestamp,
      author: m.author?.global_name || m.author?.username || 'Discord',
      text: m.content || embed.description || '',
      title: embed.title || '',
      image,
      link: `https://discord.com/channels/${env.DISCORD_GUILD_ID}/${env.DISCORD_CHANNEL_ID}/${m.id}`
    };
  }).filter(i => i.text || i.title || i.image);

  const response = json({ items }, 200, { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` });
  await cache.put(cacheKey, response.clone());
  return response;
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
