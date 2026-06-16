// MediCare — chat + audio/video conferencing widget (shared by patient & doctor).
// Audio/video uses public Jitsi Meet rooms (no extra infra needed).

(function () {
  let activeContact = null;
  let pollTimer = null;
  let lastMessageId = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  async function api(action, opts = {}) {
    const url = '../php/chat.php?action=' + encodeURIComponent(action) +
      (opts.query ? '&' + opts.query : '');
    const init = { credentials: 'same-origin' };
    if (opts.body) { init.method = 'POST'; init.body = opts.body; }
    const res = await fetch(url, init);
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); }
    catch (e) { throw new Error('Server did not return JSON (HTTP '+res.status+'): '+text.slice(0,140)); }
    if (!json.success) throw new Error(json.message || 'Request failed');
    return json;
  }

  async function loadContacts() {
    const list = $('chatContacts');
    if (!list) return;
    list.innerHTML = '<div class="muted small">Loading…</div>';
    try {
      const { contacts } = await api('contacts');
      if (!contacts.length) { list.innerHTML = '<div class="muted small">No contacts yet.</div>'; return; }
      list.innerHTML = contacts.map(c => `
        <button type="button" class="chat-contact" data-id="${c.user_id}" data-name="${esc(c.full_name)}">
          <div class="chat-contact-avatar">${esc(c.full_name.charAt(0).toUpperCase())}</div>
          <div class="chat-contact-meta">
            <div class="chat-contact-name">${esc(c.full_name)}</div>
            <div class="chat-contact-sub">${esc(c.subtitle || c.role)}</div>
          </div>
          ${c.unread > 0 ? `<span class="chat-badge">${c.unread}</span>` : ''}
        </button>`).join('');
      list.querySelectorAll('.chat-contact').forEach(btn => {
        btn.addEventListener('click', () => openThread({
          user_id: +btn.dataset.id, full_name: btn.dataset.name
        }));
      });
    } catch (e) {
      list.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`;
    }
  }

  async function openThread(contact) {
    activeContact = contact;
    lastMessageId = 0;
    $('chatPeerName').textContent = contact.full_name;
    $('chatActions').style.display = 'flex';
    $('chatComposer').style.display = 'flex';
    $('chatPlaceholder').style.display = 'none';
    $('chatMessages').style.display = 'block';
    $('chatMessages').innerHTML = '<div class="muted small" style="padding:12px">Loading…</div>';
    await refreshThread();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(refreshThread, 4000);
  }

  async function refreshThread() {
    if (!activeContact) return;
    try {
      const { messages, me } = await api('thread', { query: 'with=' + activeContact.user_id });
      const box = $('chatMessages');
      const newest = messages.length ? messages[messages.length-1].id : 0;
      if (newest === lastMessageId) return;
      lastMessageId = newest;
      box.innerHTML = messages.map(m => {
        const mine = +m.sender_id === +me;
        const t = new Date(m.created_at.replace(' ','T')).toLocaleString();
        if (m.kind === 'call') {
          return `<div class="chat-msg ${mine?'mine':'theirs'}">
            <div class="chat-bubble call">
              <div><strong>${m.call_mode === 'video' ? '📹 Video' : '🎙 Audio'} call</strong></div>
              <a class="btn btn-primary" style="margin-top:6px;display:inline-block" href="${esc(m.call_url)}" target="_blank" rel="noopener">Join call</a>
            </div>
            <div class="chat-time">${esc(t)}</div>
          </div>`;
        }
        return `<div class="chat-msg ${mine?'mine':'theirs'}">
          <div class="chat-bubble">${esc(m.body)}</div>
          <div class="chat-time">${esc(t)}</div>
        </div>`;
      }).join('') || '<div class="muted small" style="padding:12px">No messages yet — say hi!</div>';
      box.scrollTop = box.scrollHeight;
    } catch (e) { /* ignore transient errors */ }
  }

  async function sendText(e) {
    e.preventDefault();
    if (!activeContact) return;
    const input = $('chatInput');
    const body = input.value.trim();
    if (!body) return;
    const fd = new FormData();
    fd.set('to', activeContact.user_id);
    fd.set('body', body);
    fd.set('kind', 'text');
    input.value = '';
    try { await api('send', { body: fd }); await refreshThread(); loadContacts(); }
    catch (e) { alert(e.message); }
  }

  async function startCall(mode) {
    if (!activeContact) return;
    const fd = new FormData();
    fd.set('to', activeContact.user_id);
    fd.set('kind', 'call');
    fd.set('call_mode', mode);
    try {
      const { call_url } = await api('send', { body: fd });
      window.open(call_url, '_blank', 'noopener');
      await refreshThread();
    } catch (e) { alert(e.message); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('chatContacts')) return;
    loadContacts();
    setInterval(loadContacts, 15000);
    $('chatForm')?.addEventListener('submit', sendText);
    $('chatAudioBtn')?.addEventListener('click', () => startCall('audio'));
    $('chatVideoBtn')?.addEventListener('click', () => startCall('video'));
  });
})();
