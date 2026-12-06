/**
 * KINGDOM 500 - LEADER ADMIN PORTAL & CMS MODULE
 * Admin sign-in uses Firebase Authentication (email + password).
 */

import { leaders, councilPhotos, defaultStats, defaultGallery, GALLERY_SLOTS } from './data.js';
import { readExtras } from './extras.js';

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function readLocal(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch { return fallback; }
}

function asList(value) {
  if (Array.isArray(value)) return value;
  return value && typeof value === 'object' ? Object.values(value) : [];
}

export class AdminEngine {
  constructor(audioEngine, rosterRef) {
    this.audio = audioEngine;
    this.roster = rosterRef;
    this.modal = document.getElementById('admin-modal');
    this.authBox = document.getElementById('admin-auth-box');
    this.panelBox = document.getElementById('admin-panel');
    this.passIn = document.getElementById('admin-passcode');
    this.errTxt = document.getElementById('admin-auth-err');
    this.emailIn = document.getElementById('admin-email');
    this.authed = false;
    this._bindStatic();
  }

  _bindStatic() {
    document.getElementById('admin-trigger')?.addEventListener('click', () => this.openModal());
    document.getElementById('footer-admin-btn')?.addEventListener('click', () => this.openModal());

    document.getElementById('admin-close')?.addEventListener('click', () => this.close());
    document.getElementById('admin-login-btn')?.addEventListener('click', () => this._auth());
    this.passIn?.addEventListener('keydown', e => {
      if (e.key === 'Enter') this._auth();
    });
    this.modal?.addEventListener('click', e => {
      if (e.target === this.modal) this.close();
    });

    document.querySelectorAll('.admin-tab-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.cms-tab-content').forEach(t => t.classList.remove('active'));
        e.currentTarget.classList.add('active');
        document.getElementById(e.currentTarget.dataset.tab)?.classList.add('active');
      });
    });

    document.getElementById('save-stats-btn')?.addEventListener('click', () => this._saveStats());
    document.getElementById('save-officers-btn')?.addEventListener('click', () => this._saveOfficers());
    document.getElementById('add-player-btn')?.addEventListener('click', () => this._addPlayer());
    document.getElementById('save-activity-btn')?.addEventListener('click', () => this._saveActivityFeed());
    document.getElementById('save-gallery-btn')?.addEventListener('click', () => this._saveGallery());
    document.getElementById('save-extras-btn')?.addEventListener('click', () => this._saveExtras());
    document.getElementById('refresh-opinions-btn')?.addEventListener('click', () => this._loadOpinions());
    document.getElementById('export-csv-btn')?.addEventListener('click', () => this._exportCSV());
    document.getElementById('clear-feed-btn')?.addEventListener('click', () => this._clearActivityFeed());
  }

  openModal() {
    this.audio?.playClick();
    this.modal?.classList.add('active');
    if (this.authed) this._showPanel();
    else this._showAuth();
  }

  close() {
    this.modal?.classList.remove('active');
  }

  _showAuth() {
    if (this.authBox) this.authBox.style.display = 'flex';
    if (this.panelBox) this.panelBox.style.display = 'none';
    if (this.errTxt) this.errTxt.style.display = 'none';
    if (this.passIn) this.passIn.value = '';
    if (this.emailIn) this.emailIn.value = '';
  }

  _showPanel() {
    if (this.authBox) this.authBox.style.display = 'none';
    if (this.panelBox) this.panelBox.style.display = 'block';
    this._loadStats();
    this._renderOfficers();
    this._renderGallery();
    this._renderExtras();
    this._loadOpinions();
    this._loadDuty();
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    const cnt = document.getElementById('cms-player-count');
    if (cnt) cnt.textContent = this.roster.players.length;
  }

  async _auth() {
    this.audio?.playClick();
    try {
      await window.firebaseAuth.login(this.emailIn?.value.trim(), this.passIn?.value);
      this.authed = true;
      this._showPanel();
    } catch (error) {
      if (this.errTxt) {
        this.errTxt.style.display = 'block';
        const code = error?.code || '';
        this.errTxt.textContent = code === 'k500/unavailable' || code === 'auth/network-request-failed'
          ? '❌ Could not reach the sign-in service. Check your connection and try again.'
          : code === 'auth/too-many-requests'
            ? '❌ Too many attempts. Please wait a few minutes and try again.'
            : '❌ Wrong email or password.';
      }
    }
  }

  _loadStats() {
    const s = { ...defaultStats, ...(window.firebaseData?.read?.('stats') || readLocal('k500_custom_stats', defaultStats)) };
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('edit-stat-power', Math.round((Number(s.power) || 0) / 1_000_000));
    set('edit-stat-kvk', s.currentKvk);
    set('edit-stat-kvk-won', s.kvkWon);
  }

  _saveStats() {
    const get = id => parseInt(document.getElementById(id)?.value, 10);
    const millions = get('edit-stat-power');
    const stats = {
      power: millions > 0 ? millions * 1_000_000 : defaultStats.power,
      currentKvk: get('edit-stat-kvk') >= 0 ? get('edit-stat-kvk') : defaultStats.currentKvk,
      kvkWon: get('edit-stat-kvk-won') >= 0 ? get('edit-stat-kvk-won') : defaultStats.kvkWon
    };
    localStorage.setItem('k500_custom_stats', JSON.stringify(stats));
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('stats', stats).catch(() => {});
    }
    if (window._currentPage === 'stats' || window._currentPage === 'home') window.navigateSPA(window._currentPage, { replace: true });
    this._toast('✅ Kingdom Stats saved!');
    this.audio?.playClick();
  }

  _renderOfficers() {
    const container = document.getElementById('officers-editor-list');
    if (!container) return;
    const saved = Array.isArray(window.firebaseData?.read?.('councilOfficers')) ? window.firebaseData.read('councilOfficers') : asList(readLocal('k500_officers', leaders));
    const slots = Array.from({ length: 8 }, (_, i) => saved[i] || { name: '', role: '', alliance: 'xHTx', photo: '', desc: '' });
    container.innerHTML = slots.map((o, i) => `
      <div class="officer-edit-item glass-card" style="margin-bottom:12px;padding:14px">
        <h4 style="color:var(--gold);margin-bottom:8px">Officer Slot #${i + 1}</h4>
        <div class="form-row">
          <input type="text" id="off-name-${i}" value="${esc(o.name)}" placeholder="Officer Name">
          <input type="text" id="off-role-${i}" value="${esc(o.role)}" placeholder="Title/Role">
          <input type="text" id="off-ally-${i}" value="${esc(o.alliance || 'xHTx')}" placeholder="Alliance Tag">
        </div>
        <div class="form-group" style="margin-top:8px">
          <label style="font-size:0.8rem;color:var(--text-muted)">Photo URL</label>
          <input type="text" id="off-photo-${i}" value="${esc(o.photo || councilPhotos[i])}" placeholder="https://...">
        </div>
        <div class="form-group">
          <label style="font-size:0.8rem;color:var(--text-muted)">Short Bio</label>
          <input type="text" id="off-desc-${i}" value="${esc(o.desc)}" placeholder="Short description">
        </div>
      </div>`).join('');
  }

  _renderGallery() {
    const container = document.getElementById('gallery-editor-list');
    if (!container) return;
    const saved = asList(window.firebaseData?.read?.('gallery') || readLocal('k500_gallery', []));
    const hasSaved = saved.some(g => g && g.url);
    const slots = Array.from({ length: GALLERY_SLOTS }, (_, i) => (hasSaved ? saved[i] : defaultGallery[i]) || { url: '', caption: '' });
    container.innerHTML = slots.map((g, i) => `
      <div class="officer-edit-item gallery-edit-item">
        <img class="gallery-edit-preview" id="gal-prev-${i}" alt="" ${g.url ? `src="${esc(g.url)}"` : 'hidden'}>
        <div style="flex:1;min-width:0">
          <h4 style="color:var(--gold);margin-bottom:8px">Photo #${i + 1}</h4>
          <div class="form-row">
            <input type="text" id="gal-url-${i}" value="${esc(g.url && !g.url.startsWith('data:') ? g.url : '')}" placeholder="https://… image link" aria-label="Photo ${i + 1} link">
            <label class="btn-outline-sm gallery-upload">Upload<input type="file" accept="image/*" id="gal-file-${i}" hidden></label>
          </div>
          <input type="text" id="gal-cap-${i}" value="${esc(g.caption)}" maxlength="60" placeholder="Short caption" aria-label="Photo ${i + 1} caption" style="width:100%;margin-top:8px">
        </div>
      </div>`).join('');
    // Uploaded images are kept here (data URLs are too long to show in the text box).
    this._galleryData = slots.map(g => (g.url && g.url.startsWith('data:') ? g.url : ''));
    slots.forEach((_, i) => {
      const urlIn = document.getElementById(`gal-url-${i}`);
      const prev = document.getElementById(`gal-prev-${i}`);
      urlIn?.addEventListener('input', () => {
        this._galleryData[i] = '';
        const v = urlIn.value.trim();
        if (v.startsWith('https://')) { prev.src = v; prev.hidden = false; } else if (!v) { prev.hidden = true; }
      });
      document.getElementById(`gal-file-${i}`)?.addEventListener('change', async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const data = await shrinkImage(file, 1280, 0.78);
          this._galleryData[i] = data;
          urlIn.value = '';
          prev.src = data; prev.hidden = false;
        } catch { this._toast('❌ That file could not be read as an image.'); }
      });
    });
  }

  _saveGallery() {
    const items = Array.from({ length: GALLERY_SLOTS }, (_, i) => ({
      url: this._galleryData?.[i] || document.getElementById(`gal-url-${i}`)?.value.trim() || '',
      caption: document.getElementById(`gal-cap-${i}`)?.value.trim() || ''
    }));
    try { localStorage.setItem('k500_gallery', JSON.stringify(items)); } catch {}
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('gallery', items).catch(error => {
        this._toast('❌ Gallery save failed: ' + (error?.message || 'Firebase unavailable'));
      });
    }
    this._toast('✅ Gallery saved!');
    this.audio?.playClick();
  }

  async _loadOpinions() {
    const box = document.getElementById('opinions-admin-list');
    if (!box) return;
    box.textContent = 'Loading…';
    let officers = window.firebaseData?.read?.('councilOfficers');
    if (!Array.isArray(officers) || !officers.length) officers = leaders;
    try {
      const list = await window.firebaseOpinions.listAll();
      if (!list.length) { box.innerHTML = '<p style="color:var(--text-muted)">No notes yet.</p>'; return; }
      box.innerHTML = list.map(n => `<div class="officer-edit-item" style="display:flex;gap:12px;align-items:flex-start;margin-bottom:8px">
          <div style="flex:1;min-width:0"><strong style="color:var(--gold)">${esc(officers[n.slot]?.name || 'Slot ' + (Number(n.slot) + 1))}</strong>
          <span style="color:var(--text-muted);font-size:.8rem"> · ${esc(n.nick || 'Anonymous')}${n.ts ? ' · ' + esc(new Date(n.ts).toLocaleString()) : ''}</span>
          <p style="margin-top:4px">${esc(n.text)}</p></div>
          <button class="btn-outline-sm" type="button" data-slot="${esc(n.slot)}" data-id="${esc(n.id)}">Delete</button></div>`).join('');
      box.querySelectorAll('button[data-id]').forEach(btn => btn.addEventListener('click', async () => {
        btn.disabled = true;
        try { await window.firebaseOpinions.remove(btn.dataset.slot, btn.dataset.id); btn.closest('.officer-edit-item').remove(); this._toast('🗑️ Note deleted'); }
        catch (e) { btn.disabled = false; this._toast('❌ Delete failed: ' + (e?.message || 'check the database rules')); }
      }));
    } catch (e) {
      box.innerHTML = `<p style="color:var(--text-muted)">Could not load notes: ${esc(e?.message || 'Firebase unavailable')}</p>`;
    }
  }

  _renderExtras() {
    const x = readExtras();
    const codes = Array.from({ length: 6 }, (_, i) => x.codes[i] || { code: '', reward: '' });
    const heroes = Array.from({ length: 6 }, (_, i) => x.heroes[i] || { name: '', role: '', img: '', note: '' });
    const codeBox = document.getElementById('codes-editor-list');
    const heroBox = document.getElementById('heroes-editor-list');
    if (!codeBox || !heroBox) return;
    codeBox.innerHTML = codes.map((c, i) => `<div class="form-row" style="margin-bottom:8px">
        <input type="text" id="code-${i}" value="${esc(c.code)}" maxlength="24" placeholder="Code" aria-label="Code ${i + 1}">
        <input type="text" id="code-rw-${i}" value="${esc(c.reward)}" maxlength="60" placeholder="Reward / note" aria-label="Code ${i + 1} reward">
      </div>`).join('');
    heroBox.innerHTML = heroes.map((h, i) => `<div class="officer-edit-item gallery-edit-item">
        <img class="gallery-edit-preview" id="hero-prev-${i}" alt="" ${h.img ? `src="${esc(h.img)}"` : 'hidden'}>
        <div style="flex:1;min-width:0">
          <div class="form-row">
            <input type="text" id="hero-name-${i}" value="${esc(h.name)}" maxlength="30" placeholder="Hero name" aria-label="Hero ${i + 1} name">
            <input type="text" id="hero-role-${i}" value="${esc(h.role)}" maxlength="30" placeholder="Role (e.g. Infantry lead)" aria-label="Hero ${i + 1} role">
          </div>
          <div class="form-row" style="margin-top:8px">
            <input type="text" id="hero-img-${i}" value="${esc(h.img && !h.img.startsWith('data:') ? h.img : '')}" placeholder="https://… portrait link" aria-label="Hero ${i + 1} portrait link">
            <label class="btn-outline-sm gallery-upload">Upload<input type="file" accept="image/*" id="hero-file-${i}" hidden></label>
          </div>
          <textarea id="hero-note-${i}" maxlength="400" rows="2" placeholder="Build notes: talents, pairings, gear" aria-label="Hero ${i + 1} build notes" style="width:100%;margin-top:8px">${esc(h.note)}</textarea>
        </div>
      </div>`).join('');
    document.getElementById('extras-discord').value = x.discord || '';
    document.getElementById('extras-contact').value = x.contact || '';
    this._heroData = heroes.map(h => (h.img && h.img.startsWith('data:') ? h.img : ''));
    heroes.forEach((_, i) => {
      const urlIn = document.getElementById(`hero-img-${i}`);
      const prev = document.getElementById(`hero-prev-${i}`);
      urlIn?.addEventListener('input', () => {
        this._heroData[i] = '';
        const v = urlIn.value.trim();
        if (v.startsWith('https://')) { prev.src = v; prev.hidden = false; } else if (!v) { prev.hidden = true; }
      });
      document.getElementById(`hero-file-${i}`)?.addEventListener('change', async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const data = await shrinkImage(file, 640, 0.8);
          this._heroData[i] = data;
          urlIn.value = '';
          prev.src = data; prev.hidden = false;
        } catch { this._toast('❌ That file could not be read as an image.'); }
      });
    });
  }

  _saveExtras() {
    const val = id => document.getElementById(id)?.value.trim() || '';
    const extras = {
      codes: Array.from({ length: 6 }, (_, i) => ({ code: val(`code-${i}`), reward: val(`code-rw-${i}`) })).filter(c => c.code),
      heroes: Array.from({ length: 6 }, (_, i) => ({ name: val(`hero-name-${i}`), role: val(`hero-role-${i}`), img: this._heroData?.[i] || val(`hero-img-${i}`), note: val(`hero-note-${i}`) })).filter(h => h.name),
      discord: val('extras-discord'),
      contact: val('extras-contact')
    };
    try { localStorage.setItem('k500_extras', JSON.stringify(extras)); } catch {}
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('extras', extras).catch(error => {
        this._toast('❌ Save failed: ' + (error?.message || 'Firebase unavailable'));
      });
    }
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'extras' } }));
    this._toast('✅ Codes & heroes saved!');
    this.audio?.playClick();
  }

  _saveOfficers() {
    const slots = Array.from({ length: 8 }, (_, i) => ({
      name: document.getElementById(`off-name-${i}`)?.value.trim() || '',
      role: document.getElementById(`off-role-${i}`)?.value.trim() || '',
      alliance: document.getElementById(`off-ally-${i}`)?.value.trim() || 'xHTx',
      photo: document.getElementById(`off-photo-${i}`)?.value.trim() || '',
      desc: document.getElementById(`off-desc-${i}`)?.value.trim() || ''
    }));
    localStorage.setItem('k500_officers', JSON.stringify(slots));
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('councilOfficers', slots).catch(error => {
        this._toast('❌ Council save failed: ' + (error?.message || 'Firebase unavailable'));
      });
    }
    if (window._currentPage === 'leadership') window.navigateSPA('leadership');
    this._toast('✅ Council Officers updated!');
    this.audio?.playClick();
  }

  _addPlayer() {
    const name = document.getElementById('new-player-name')?.value.trim();
    const rank = document.getElementById('new-player-rank')?.value || '';
    const power = parseInt(document.getElementById('new-player-power')?.value) || 35_000_000;
    if (!name) {
      this._toast('❌ Enter warrior name!');
      return;
    }
    if (!rank) {
      this._toast('❌ Choose a rank (R1-R5)!');
      return;
    }
    this.roster.players.unshift({
      name,
      rank,
      power,
      kills: Math.floor(power * 0.07),
      status: 'Active'
    });
    this.roster.savePlayers();
    const cnt = document.getElementById('cms-player-count');
    if (cnt) cnt.textContent = this.roster.players.length;
    this._toast(`✅ Warrior ${name} added!`);
    this.audio?.playClick();
    if (window._currentPage === 'roster') window.navigateSPA('roster');
    ['new-player-name', 'new-player-rank', 'new-player-power'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  }

  _loadActivityFeed() {
    const items = this._feedItems();
    const preview = document.getElementById('activity-feed-preview');
    if (!preview) return;
    if (!items.length) {
      preview.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:20px">No activity feed entries yet.</p>';
      return;
    }
    preview.innerHTML = items.map((item, idx) => `
      <div class="feed-preview-item" style="background:rgba(0,0,0,0.3);padding:12px;border-radius:6px;margin-bottom:8px;border-left:3px solid var(--gold)">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:8px">
          <div style="flex:1">
            <div style="font-size:1.4rem;margin-bottom:4px">${esc(item.icon || '⚔️')}</div>
            <h4 style="color:var(--gold-light);margin-bottom:4px">${esc(item.title || 'War Activity')}</h4>
            <p style="color:var(--text-muted);font-size:0.9rem;margin-bottom:4px">${esc(item.text)}</p>
            <span style="font-size:0.75rem;color:var(--text-muted)">${esc(item.time || 'Just now')}</span>
          </div>
          <button class="btn-gold-sm" style="padding:4px 8px;font-size:0.7rem" onclick="window.adminEngine._deleteActivityItem(${idx})">Remove</button>
        </div>
      </div>`).join('');
  }

  _saveActivityFeed() {
    const editor = document.getElementById('activity-feed-editor');
    const raw = editor?.value || '';
    const items = (raw || '').split(/\n+/).map(line => line.trim()).filter(Boolean).map(line => {
      const [icon = '⚔️', title = 'War Activity', text = '', time = 'Just now'] = line.split('|');
      return { icon: icon.trim(), title: title.trim(), text: text.trim(), time: time.trim() || 'Just now' };
    });
    if (!items.length) {
      this._toast('❌ Add at least one feed entry.');
      return;
    }
    const merged = [...items, ...this._feedItems()].slice(0, 20);
    localStorage.setItem('k500_activity_feed', JSON.stringify(merged));
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('activityFeed', merged).catch(error => {
        this._toast('❌ Activity save failed: ' + (error?.message || 'Firebase unavailable'));
      });
    }
    if (editor) editor.value = '';
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    this._toast('✅ Activity entry added!');
    this.audio?.playClick();
  }

  _feedItems() {
    const fromFirebase = window.firebaseData?.read?.('activityFeed');
    return [...asList(fromFirebase ?? readLocal('k500_activity_feed', []))];
  }

  _deleteActivityItem(idx) {
    const items = this._feedItems();
    items.splice(idx, 1);
    localStorage.setItem('k500_activity_feed', JSON.stringify(items));
    if (window.firebaseData?.writeSection) {
      window.firebaseData.writeSection('activityFeed', items).catch(() => {});
    }
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    this._toast('✅ Entry removed!');
    this.audio?.playClick();
  }

  _clearActivityFeed() {
    if (confirm('🔥 Clear ALL activity feed entries?')) {
      const empty = [];
      localStorage.setItem('k500_activity_feed', JSON.stringify(empty));
      if (window.firebaseData?.writeSection) {
        window.firebaseData.writeSection('activityFeed', empty).catch(() => {});
      }
      this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
      this._toast('✅ Feed cleared!');
      this.audio?.playClick();
    }
  }

  async _loadDuty() {
    const tbody = document.getElementById('admin-duty-tbody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">Loading applications…</td></tr>';
    try {
      this._dutyLog = await window.firebaseApplications.list();
    } catch (error) {
      console.error('[Kingdom 500 Admin] could not load applications', error);
      this._dutyLog = asList(readLocal('k500_duty_log', []));
      this._toast('❌ Could not load applications from Firebase. Showing this browser only.');
    }
    this._renderDuty();
  }

  _renderDuty() {
    const log = this._dutyLog || asList(readLocal('k500_duty_log', []));
    const cnt = document.getElementById('duty-count');
    if (cnt) cnt.textContent = log.length;
    const tbody = document.getElementById('admin-duty-tbody');
    if (!tbody) return;
    if (!log.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">No roll call submissions yet.</td></tr>';
      return;
    }
    tbody.innerHTML = log.map(r => `
      <tr>
        <td><strong style="color:var(--gold-light)">${esc(r.name)}</strong></td>
        <td style="color:var(--text-muted)">${esc(r.id || '-')}</td>
        <td>${esc(r.currentKingdom || r.kingdom || '-')}</td>
        <td style="color:var(--gold)">${this.roster.formatNumber(r.power)}</td>
        <td>${esc(r.notes || '-')}</td>
        <td style="font-size:0.8rem;color:var(--text-muted)">${esc(r.registeredAt || 'Just now')}</td>
      </tr>`).join('');
  }

  _exportCSV() {
    const log = this._dutyLog || asList(readLocal('k500_duty_log', []));
    if (!log.length) {
      this._toast('❌ No duty entries to export!');
      return;
    }
    const hdr = ['In-Game Name', 'Player ID', 'Current Kingdom', 'Might', 'Notes', 'Registration Time'];
    const rows = log.map(r => [r.name, r.id || '', r.currentKingdom || r.kingdom || '', r.power, r.notes || '', r.registeredAt || ''].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`));
    const csv = 'data:text/csv;charset=utf-8,' + encodeURIComponent([hdr.join(','), ...rows.map(r => r.join(','))].join('\n'));
    const a = Object.assign(document.createElement('a'), { href: csv, download: `K500_Duty_${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    this._toast('✅ CSV downloaded!');
    this.audio?.playClick();
  }

  _toast(msg) {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:80px;right:24px;background:rgba(34,197,94,0.15);border:1px solid #22c55e;color:#4ade80;padding:12px 20px;border-radius:8px;font-size:0.9rem;z-index:99';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; setTimeout(() => t.remove(), 300); }, 3000);
  }
}

/** Shrink an uploaded image so it fits in the database: longest side at most `max` px, saved as JPEG. */
function shrinkImage(file, max, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}
