/**
 * KINGDOM 500 - NEWS PAGE
 * Shows official announcements copied into our Discord channel (served by /api/news).
 */
import './news.css';

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function safeUrl(url) {
  return typeof url === 'string' && url.startsWith('https://') ? esc(url) : '';
}

function when(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function renderNews() {
  return `
  <section class="news-page">
    <button class="back-link" onclick="window.navigateSPA('home')">← Back to Kingdom Hub</button>
    <h2 class="news-title">📣 Official Announcements</h2>
    <p class="news-sub">Latest news from the game, delivered straight from the official Discord.</p>
    <div id="news-list" class="news-list"><p class="news-empty">Loading news…</p></div>
  </section>`;
}

export async function afterNews() {
  const list = document.getElementById('news-list');
  if (!list) return;
  try {
    const res = await fetch('/api/news');
    if (!res.ok) throw new Error('bad status ' + res.status);
    const { items } = await res.json();
    if (!items || !items.length) {
      list.innerHTML = '<p class="news-empty">No announcements yet. Check back soon.</p>';
      return;
    }
    list.innerHTML = items.map(item => {
      const img = safeUrl(item.image);
      return `
      <article class="news-card">
        ${item.title ? `<h3>${esc(item.title)}</h3>` : ''}
        ${img ? `<img src="${img}" alt="" loading="lazy">` : ''}
        <p class="news-text">${esc(item.text)}</p>
        <div class="news-meta">
          <span>${esc(when(item.time))}</span>
          <a href="${safeUrl(item.link)}" target="_blank" rel="noopener noreferrer">Read on Discord ↗</a>
        </div>
      </article>`;
    }).join('');
  } catch (error) {
    console.error('[Kingdom 500 News]', error);
    list.innerHTML = '<p class="news-empty">News is unavailable right now. Please try again later.</p>';
  }
}
