/**
 * KINGDOM 500 - LEADER ADMIN PORTAL & CMS MODULE
 * Admin sign-in uses Firebase Authentication (email + password).
 */

import { shrinkPhoto } from './kingdom-players.js';
import { leaders, councilPhotos, oldCouncilPhotos, defaultStats, defaultGallery, GALLERY_SLOTS } from './data.js';
import { readExtras } from './extras.js';

const KP_PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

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
    document.getElementById('activity-feed-preview')?.addEventListener('click', e => {
      const b = e.target.closest('[data-del-feed]');
      if (b) this._deleteActivityItem(Number(b.dataset.delFeed));
    });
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
    document.getElementById('refresh-kplayers-btn')?.addEventListener('click', () => this._loadKingdomPlayers());
    document.getElementById('kp-admin-cancel')?.addEventListener('click', () => this._kpReset());
    document.getElementById('kp-admin-photo')?.addEventListener('change', e => { this._kpPickPhoto(e.target.files?.[0]); e.target.value = ''; });
    document.getElementById('export-csv-btn')?.addEventListener('click', () => this._exportCSV());
    document.getElementById('clear-feed-btn')?.addEventListener('click', () => this._clearActivityFeed());
    document.getElementById('coadmin-add-btn')?.addEventListener('click', () => this._addCoAdmin());
    document.getElementById('coadmin-list')?.addEventListener('click', e => {
      const b = e.target.closest('[data-del-admin]');
      if (b) this._removeCoAdmin(b.dataset.delAdmin, b.dataset.name);
    });
  }

  openModal() {
    this.audio?.playClick();
    this.modal?.classList.add('active');
    document.documentElement.classList.add('k-modal-open');
    if (this.authed) this._showPanel();
    else this._showAuth();
  }

  close() {
    this.modal?.classList.remove('active');
    document.documentElement.classList.remove('k-modal-open');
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
    this._loadKingdomPlayers();
    this._loadDuty();
    this._loadActivityFeed();
    this._loadCoAdmins();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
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
          : code === 'k500/not-admin'
            ? '❌ This account is not a council admin.'
          : code === 'auth/too-many-requests'
            ? '❌ Too many attempts. Please wait a few minutes and try again.'
            : '❌ Wrong email, admin name or password.';
      }
    }
  }

  // ---- Co-admins (owner only: the list read fails for anyone else, so the tab stays hidden) ----
  async _loadCoAdmins() {
    const tab = document.getElementById('admins-tab-btn');
    let list = null;
    try { list = await window.firebaseAdmins?.list(); } catch (error) { console.warn('[Kingdom 500] co-admin list failed', error); }
    if (tab) tab.hidden = list === null;
    if (list === null) {
      if (document.getElementById('cms-admins')?.classList.contains('active')) document.querySelector('.admin-tab-btn')?.click();
      return;
    }
    const box = document.getElementById('coadmin-list');
    if (!box) return;
    box.innerHTML = list.length
      ? list.map(a => `<div class="admin-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.08)">
          <span><strong>${esc(a.name)}</strong> <span style="color:var(--text-muted);font-size:0.8rem">added ${a.ts ? esc(new Date(a.ts).toLocaleDateString()) : ''}</span></span>
          <button class="btn-outline-sm" type="button" data-del-admin="${esc(a.uid)}" data-name="${esc(a.name)}">Remove</button>
        </div>`).join('')
      : '<p style="color:var(--text-muted);font-size:0.85rem">No co-admins yet. Only you can sign in.</p>';
  }

  _coAdminMsg(text, ok) {
    const el = document.getElementById('coadmin-msg');
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? 'var(--gold, #d4af37)' : '#ff7b7b';
  }

  async _addCoAdmin() {
    this.audio?.playClick();
    const nameIn = document.getElementById('coadmin-name');
    const passIn = document.getElementById('coadmin-pass');
    const btn = document.getElementById('coadmin-add-btn');
    const name = (nameIn?.value || '').trim().toLowerCase();
    const pass = passIn?.value || '';
    if (!window.firebaseAdmins?.isLoginName(name)) { this._coAdminMsg('❌ Use 2–30 letters, numbers, dots, dashes or underscores, with no spaces or @.', false); return; }
    if (pass.length < 6) { this._coAdminMsg('❌ The password needs at least 6 characters.', false); return; }
    if (btn) btn.disabled = true;
    this._coAdminMsg('Creating the login…', true);
    try {
      await window.firebaseAdmins.add(name, pass);
      if (passIn) passIn.value = '';
      this._coAdminMsg(`✅ "${name}" can now sign in with that password.`, true);
      this._loadCoAdmins();
    } catch (error) {
      const code = error?.code || '';
      this._coAdminMsg(code === 'k500/name-taken'
        ? '❌ That admin name already exists with a different password. Pick another name.'
        : code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements'
          ? '❌ Firebase says the password is too weak. Try a longer one.'
        : code === 'auth/operation-not-allowed'
          ? '❌ Email/Password sign-in is turned off in Firebase Authentication.'
        : /permission/i.test(error?.message || '')
          ? '❌ The database rules don\'t allow this yet. Paste the new rules in Firebase first.'
          : '❌ Could not add the admin. Check your connection and try again.', false);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async _removeCoAdmin(uid, name) {
    this.audio?.playClick();
    if (!uid) return;
    if (!(await this._confirm(`Remove "${name}" as admin? They won't be able to change the site any more.`, 'Yes, remove'))) return;
    try {
      await window.firebaseAdmins.remove(uid);
      this._coAdminMsg(`✅ "${name}" is no longer an admin.`, true);
    } catch (error) {
      this._coAdminMsg('❌ Could not remove that admin. Try again.', false);
    }
    this._loadCoAdmins();
  }

  _loadStats() {
    const s = { ...defaultStats, ...(window.firebaseData?.read?.('stats') || readLocal('k500_custom_stats', defaultStats)) };
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('edit-stat-power', Math.round((Number(s.power) || 0) / 1_000_000));
    set('edit-stat-kvk', s.currentKvk);
    set('edit-stat-kvk-won', s.kvkWon);
  }

  async _saveStats() {
    if (!(await this._confirm('Save the new Kingdom Stats?'))) return;
    const get = id => parseInt(document.getElementById(id)?.value, 10);
    const millions = get('edit-stat-power');
    const stats = {
      power: millions > 0 ? millions * 1_000_000 : defaultStats.power,
      currentKvk: get('edit-stat-kvk') >= 0 ? get('edit-stat-kvk') : defaultStats.currentKvk,
      kvkWon: get('edit-stat-kvk-won') >= 0 ? get('edit-stat-kvk-won') : defaultStats.kvkWon
    };
    localStorage.setItem('k500_custom_stats', JSON.stringify(stats));
    const ok = await this._write('save-stats-btn', 'stats', stats);
    if (window._currentPage === 'stats' || window._currentPage === 'home') window.navigateSPA(window._currentPage, { replace: true });
    if (ok) this._saved('Kingdom Stats saved');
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
          <input type="text" id="off-photo-${i}" value="${esc(o.photo && !oldCouncilPhotos.includes(o.photo) ? o.photo : councilPhotos[i])}" placeholder="https://... or /council/viking-1.svg">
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

  async _saveGallery() {
    if (!(await this._confirm('Save the Gallery photos?'))) return;
    const items = Array.from({ length: GALLERY_SLOTS }, (_, i) => ({
      url: this._galleryData?.[i] || document.getElementById(`gal-url-${i}`)?.value.trim() || '',
      caption: document.getElementById(`gal-cap-${i}`)?.value.trim() || ''
    }));
    try { localStorage.setItem('k500_gallery', JSON.stringify(items)); } catch {}
    if (await this._write('save-gallery-btn', 'gallery', items)) this._saved('Gallery saved');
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
        if (!(await this._confirm('Delete this opinion note?', 'Yes, delete'))) return;
        btn.disabled = true;
        try { await window.firebaseOpinions.remove(btn.dataset.slot, btn.dataset.id); btn.closest('.officer-edit-item').remove(); this._saved('Note deleted'); }
        catch (e) { btn.disabled = false; this._toast('❌ Delete failed: ' + (e?.message || 'check the database rules')); }
      }));
    } catch (e) {
      box.innerHTML = `<p style="color:var(--text-muted)">Could not load notes: ${esc(e?.message || 'Firebase unavailable')}</p>`;
    }
  }

  async _loadKingdomPlayers() {
    const box = document.getElementById('kplayers-admin-list');
    if (!box) return;
    box.textContent = 'Loading…';
    this._kpStop?.();
    this._kpStop = null;
    const stop = await window.firebaseKingdomPlayers?.watch(list => {
      if (list === null) { box.innerHTML = '<p style="color:var(--text-muted)">Could not load the cards: Firebase unavailable.</p>'; return; }
      const cnt = document.getElementById('cms-player-count');
      if (cnt) cnt.textContent = list.length;
      this._kpList = list;
      if (!list.length) { box.innerHTML = '<p style="color:var(--text-muted)">No cards yet.</p>'; return; }
      const photoOk = p => KP_PHOTO.test(p || '');
      box.innerHTML = [...list].reverse().map(p => `<div class="officer-edit-item" style="display:flex;gap:12px;align-items:flex-start;margin-bottom:8px">
          ${photoOk(p.photo) ? `<img src="${p.photo}" alt="" style="width:56px;height:56px;object-fit:cover;flex:none;border:2px solid var(--bronze)">` : ''}
          <div style="flex:1;min-width:0"><strong style="color:var(--gold)">${esc(p.name)}</strong>${/^R[1-5]$/.test(p.rank || '') ? ` <span class="badge-tag">${p.rank}</span>` : ''}
          <span style="color:var(--text-muted);font-size:.8rem">${p.ts ? ' · ' + esc(new Date(p.ts).toLocaleString()) : ''}</span>
          <p style="margin-top:4px;overflow-wrap:anywhere">${esc(p.comment)}</p></div>
          <div style="display:flex;flex-direction:column;gap:6px"><button class="btn-gold-sm" type="button" data-edit="${esc(p.uid)}">Edit</button><button class="btn-outline-sm" type="button" data-uid="${esc(p.uid)}">Delete</button></div></div>`).join('');
      box.querySelectorAll('button[data-edit]').forEach(btn => btn.addEventListener('click', () => {
        const p = this._kpList.find(x => x.uid === btn.dataset.edit);
        if (p) this._kpStartEdit(p);
      }));
      box.querySelectorAll('button[data-uid]').forEach(btn => btn.addEventListener('click', async () => {
        if (!(await this._confirm('Delete this player card?', 'Yes, delete'))) return;
        btn.disabled = true;
        try { await window.firebaseKingdomPlayers.remove(btn.dataset.uid); this._saved('Card deleted'); }
        catch (e) { btn.disabled = false; this._toast('❌ Delete failed: ' + (e?.message || 'check the database rules')); }
      }));
    });
    this._kpStop = typeof stop === 'function' ? stop : null;
  }

  _renderExtras() {
    const x = readExtras();
    const codeBox = document.getElementById('codes-editor-list');
    if (!codeBox) return;
    codeBox.innerHTML = `<textarea id="codes-editor" rows="12" style="width:100%;font-family:monospace" aria-label="Gift codes, one per line">${esc(x.codes.map(c => c.reward ? `${c.code} | ${c.reward}` : c.code).join('\n'))}</textarea>`;
    document.getElementById('extras-discord').value = x.discord || '';
    document.getElementById('extras-contact').value = x.contact || '';
  }

  async _saveExtras() {
    if (!(await this._confirm('Save the gift codes and links?'))) return;
    const val = id => document.getElementById(id)?.value.trim() || '';
    const extras = {
      codes: (document.getElementById('codes-editor')?.value || '').split('\n').map(line => {
        const [code, ...note] = line.split('|');
        return { code: code.trim().slice(0, 24), reward: note.join('|').trim().slice(0, 60) };
      }).filter(c => c.code).slice(0, 100),
      codesV: 2,
      discord: val('extras-discord'),
      contact: val('extras-contact')
    };
    try { localStorage.setItem('k500_extras', JSON.stringify(extras)); } catch {}
    const ok = await this._write('save-extras-btn', 'extras', extras);
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'extras' } }));
    if (ok) this._saved('Codes & links saved');
  }

  async _saveOfficers() {
    if (!(await this._confirm('Save the Council Officers?'))) return;
    const slots = Array.from({ length: 8 }, (_, i) => ({
      name: document.getElementById(`off-name-${i}`)?.value.trim() || '',
      role: document.getElementById(`off-role-${i}`)?.value.trim() || '',
      alliance: document.getElementById(`off-ally-${i}`)?.value.trim() || 'xHTx',
      photo: document.getElementById(`off-photo-${i}`)?.value.trim() || '',
      desc: document.getElementById(`off-desc-${i}`)?.value.trim() || ''
    }));
    localStorage.setItem('k500_officers', JSON.stringify(slots));
    const ok = await this._write('save-officers-btn', 'councilOfficers', slots);
    if (window._currentPage === 'leadership') window.navigateSPA('leadership');
    if (ok) this._saved('Council Officers saved');
  }

  // Warriors tab: add a card for anyone, or edit the card picked from the list.
  _kpReset() {
    this._kpEdit = null; this._kpPhoto = '';
    ['new-player-name', 'new-player-rank', 'kp-admin-comment'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const pv = document.getElementById('kp-admin-preview'); if (pv) pv.innerHTML = '<span aria-hidden="true">📷</span>';
    const t = document.getElementById('kp-admin-title'); if (t) t.textContent = 'Add a Warrior Card';
    const b = document.getElementById('add-player-btn'); if (b) b.textContent = 'Add Warrior';
    const c = document.getElementById('kp-admin-cancel'); if (c) c.hidden = true;
  }

  _kpStartEdit(p) {
    this._kpEdit = p.uid; this._kpPhoto = KP_PHOTO.test(p.photo || '') ? p.photo : '';
    document.getElementById('new-player-name').value = p.name || '';
    document.getElementById('new-player-rank').value = /^R[1-5]$/.test(p.rank || '') ? p.rank : '';
    document.getElementById('kp-admin-comment').value = p.comment || '';
    document.getElementById('kp-admin-preview').innerHTML = this._kpPhoto ? `<img src="${this._kpPhoto}" alt="">` : '<span aria-hidden="true">📷</span>';
    document.getElementById('kp-admin-title').textContent = `Edit ${p.name || 'card'}`;
    document.getElementById('add-player-btn').textContent = 'Save Changes';
    document.getElementById('kp-admin-cancel').hidden = false;
    document.getElementById('kp-admin-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async _kpPickPhoto(file) {
    if (!file) return;
    try {
      this._kpPhoto = await shrinkPhoto(file);
      document.getElementById('kp-admin-preview').innerHTML = `<img src="${this._kpPhoto}" alt="">`;
    } catch { this._toast('❌ That file could not be used as a photo.'); }
  }

  async _addPlayer() {
    const name = document.getElementById('new-player-name')?.value.trim();
    const rank = document.getElementById('new-player-rank')?.value || '';
    const comment = document.getElementById('kp-admin-comment')?.value.trim();
    if (!name) { this._toast('❌ Enter the warrior name!'); return; }
    if (!/^R[1-5]$/.test(rank)) { this._toast('❌ Choose a rank (R1-R5)!'); return; }
    if (!this._kpPhoto) { this._toast('❌ Choose a photo!'); return; }
    if (!comment) { this._toast('❌ Write a comment!'); return; }
    const editing = this._kpEdit;
    if (!(await this._confirm(editing ? `Save the changes to ${name}?` : `Add ${name} (${rank}) to the Warrior Saga?`, editing ? 'Yes, save' : 'Yes, add'))) return;
    const btn = document.getElementById('add-player-btn');
    if (btn) btn.disabled = true;
    try {
      await window.firebaseKingdomPlayers.adminSave(editing, { name, rank, comment, photo: this._kpPhoto });
      this._saved(editing ? 'Card saved' : `Warrior ${name} added`);
      this._kpReset();
    } catch (e) {
      this._toast('❌ Save failed: ' + (e?.message || 'check the database rules'));
    } finally { if (btn) btn.disabled = false; }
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
          <button class="btn-gold-sm" style="padding:4px 8px;font-size:0.7rem" data-del-feed="${idx}">Remove</button>
        </div>
      </div>`).join('');
  }

  async _saveActivityFeed() {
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
    if (!(await this._confirm(`Add ${items.length === 1 ? 'this entry' : `these ${items.length} entries`} to the Activity Feed?`, 'Yes, save'))) return;
    const merged = [...items, ...this._feedItems()].slice(0, 20);
    localStorage.setItem('k500_activity_feed', JSON.stringify(merged));
    const ok = await this._write('save-activity-btn', 'activityFeed', merged);
    if (ok && editor) editor.value = '';
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    if (ok) this._saved('Activity Feed saved');
  }

  _feedItems() {
    const fromFirebase = window.firebaseData?.read?.('activityFeed');
    return [...asList(fromFirebase ?? readLocal('k500_activity_feed', []))];
  }

  async _deleteActivityItem(idx) {
    if (!(await this._confirm('Remove this Activity Feed entry?', 'Yes, remove'))) return;
    const items = this._feedItems();
    items.splice(idx, 1);
    localStorage.setItem('k500_activity_feed', JSON.stringify(items));
    const ok = await this._write(null, 'activityFeed', items);
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    if (ok) this._saved('Entry removed');
  }

  async _clearActivityFeed() {
    if (!(await this._confirm('Clear ALL Activity Feed entries? This cannot be undone.', 'Yes, clear all'))) return;
    const empty = [];
    localStorage.setItem('k500_activity_feed', JSON.stringify(empty));
    const ok = await this._write('clear-feed-btn', 'activityFeed', empty);
    this._loadActivityFeed();
    window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section: 'activityFeed' } }));
    if (ok) this._saved('Feed cleared');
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
    // Anyone can send an application, so a value starting with = + - @ (or a tab/return) could run as a
    // formula when the CSV is opened in Excel or Sheets. A leading ' makes it plain text.
    const cell = v => {
      let t = String(v ?? '');
      if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const rows = log.map(r => [r.name, r.id || '', r.currentKingdom || r.kingdom || '', r.power, r.notes || '', r.registeredAt || ''].map(cell));
    const csv = 'data:text/csv;charset=utf-8,' + encodeURIComponent([hdr.join(','), ...rows.map(r => r.join(','))].join('\n'));
    const a = Object.assign(document.createElement('a'), { href: csv, download: `K500_Duty_${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    this._toast('✅ CSV downloaded!');
    this.audio?.playClick();
  }

  /** Styled "Are you sure?" box. Resolves true when the admin confirms. */
  _confirm(message, okLabel = 'Yes, save') {
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'k-confirm';
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-modal', 'true');
      box.innerHTML = `<div class="k-confirm-card wood-panel">
          <h3>Are you sure?</h3>
          <p>${esc(message)}</p>
          <div class="k-confirm-actions">
            <button type="button" class="btn-outline-sm" data-k="no">Cancel</button>
            <button type="button" class="btn-gold-sm" data-k="yes">${esc(okLabel)}</button>
          </div>
        </div>`;
      const done = answer => {
        document.removeEventListener('keydown', onKey, true);
        box.remove();
        resolve(answer);
      };
      const onKey = e => {
        if (e.key === 'Escape') { e.stopPropagation(); done(false); }
      };
      box.addEventListener('click', e => {
        const k = e.target.closest('[data-k]')?.dataset.k;
        if (k) { this.audio?.playClick(); done(k === 'yes'); }
        else if (e.target === box) done(false);
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(box);
      box.querySelector('[data-k="yes"]').focus();
    });
  }

  /** Writes a section to the database. Shows "Saving…" on the button and returns false (with an error message) if it fails. */
  async _write(btnId, section, value) {
    if (!window.firebaseData?.writeSection) return true;
    const btn = btnId ? document.getElementById(btnId) : null;
    const label = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    try {
      await window.firebaseData.writeSection(section, value);
      return true;
    } catch (error) {
      this._toast('❌ Save failed: ' + (error?.message || 'Firebase unavailable'), true);
      return false;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  /** Big gold checkmark with "Changes saved", shown for a moment after a save goes through. */
  _saved(detail) {
    document.querySelector('.k-saved')?.remove();
    const el = document.createElement('div');
    el.className = 'k-saved';
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="k-saved-card wood-panel">
        <svg class="k-saved-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>
        <strong>Changes saved</strong>
        <span>${esc(detail)}</span>
      </div>`;
    el.addEventListener('click', () => el.remove());
    document.body.appendChild(el);
    this.audio?.playClick();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 1800);
  }

  _toast(msg, isError = msg.startsWith('❌')) {
    const t = document.createElement('div');
    t.style.cssText = (isError ? 'background:rgba(60,12,8,0.95);border:1px solid #ff9a8a;color:#ffb4a6;' : 'background:rgba(10,40,20,0.95);border:1px solid #22c55e;color:#4ade80;') + 'position:fixed;bottom:80px;right:24px;padding:12px 20px;border-radius:8px;font-size:0.9rem;z-index:1200';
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
