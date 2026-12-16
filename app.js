(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const cfg = window.LEADHUNTER_CONFIG || {};
  const STATUS = ['Новый', 'Связались', 'Ответил', 'Заинтересован', 'Отказ', 'Клиент'];
  const FIELDS = {
    name: 'leadName', category: 'leadCategory', source_type: 'leadSourceType',
    address: 'leadAddress', phone: 'leadPhone', website: 'leadWebsite',
    telegram: 'leadTelegram', vk: 'leadVk', whatsapp: 'leadWhatsapp',
    other_contact: 'leadOther', score: 'leadScore', status: 'leadStatus',
    reason: 'leadReason', followup: 'leadFollowup', source_url: 'leadSourceUrl',
    notes: 'leadNotes'
  };

  let client = null;
  let currentUser = null;
  let leads = [];
  let authMode = 'login';
  let toastTimer = null;

  function message(el, text, type = '') {
    el.textContent = text || '';
    el.className = `message ${type}`.trim();
  }
  function toast(text, type = '') {
    const el = $('toast');
    el.textContent = text;
    el.className = `toast show ${type}`.trim();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.className = 'toast', 3200);
  }
  function setConnection(ok, text) {
    $('connection').innerHTML = `<i class="${ok ? 'online' : ''}"></i>${text}`;
  }
  function showAuth() {
    $('authView').classList.remove('hidden');
    $('appView').classList.add('hidden');
    $('logoutBtn').classList.add('hidden');
  }
  function showApp() {
    $('authView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    $('userEmail').textContent = currentUser?.email || '';
  }
  function setAuthMode(mode) {
    authMode = mode;
    const signup = mode === 'signup';
    $('authTitle').textContent = signup ? 'Создать аккаунт' : 'Вход в аккаунт';
    $('authSubtitle').textContent = signup ? 'Зарегистрируйся, чтобы создать личную облачную базу.' : 'Войди, чтобы открыть свою облачную CRM.';
    $('authSubmit').textContent = signup ? 'Зарегистрироваться' : 'Войти';
    $('switchText').textContent = signup ? 'Уже есть аккаунт?' : 'Нет аккаунта?';
    $('switchAuth').textContent = signup ? 'Войти' : 'Зарегистрироваться';
    $('authPassword').autocomplete = signup ? 'new-password' : 'current-password';
    message($('authMessage'), '');
  }

  async function loadLeads() {
    const { data, error } = await client.from('leads').select('*').order('updated_at', { ascending: false });
    if (error) throw error;
    leads = data || [];
    render();
  }

  function safeUrl(value, kind = '') {
    if (!value) return '';
    const raw = String(value).trim();
    if (!raw) return '';
    if (/^(https?:\/\/|mailto:|tel:)/i.test(raw)) return raw;
    if (kind === 'telegram') return `https://t.me/${encodeURIComponent(raw.replace(/^@/, '').replace(/^t\.me\//i, ''))}`;
    if (kind === 'vk' && /^@?[\w.-]+$/.test(raw)) return `https://vk.com/${raw.replace(/^@/, '')}`;
    if (kind === 'whatsapp') {
      const digits = raw.replace(/\D/g, '');
      return digits.length >= 10 ? `https://wa.me/${digits}` : '';
    }
    if (/^[\w.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(raw)) return `https://${raw}`;
    return '';
  }
  function link(label, value, kind = '') {
    const url = safeUrl(value, kind);
    return url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : '';
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function render() {
    const query = $('searchInput').value.trim().toLowerCase();
    const status = $('statusFilter').value;
    const score = $('scoreFilter').value;
    const filtered = leads.filter(lead => {
      const haystack = [lead.name, lead.category, lead.address, lead.phone, lead.website, lead.notes].join(' ').toLowerCase();
      return (!query || haystack.includes(query)) && (!status || lead.status === status) && (!score || lead.score === score);
    });
    $('statTotal').textContent = leads.length;
    $('statNew').textContent = leads.filter(x => x.status === 'Новый').length;
    $('statInterested').textContent = leads.filter(x => x.status === 'Заинтересован').length;
    $('statClients').textContent = leads.filter(x => x.status === 'Клиент').length;
    $('leadCount').textContent = filtered.length;
    $('emptyState').classList.toggle('hidden', filtered.length > 0);
    $('leadList').innerHTML = filtered.map(lead => {
      const contacts = [
        lead.phone ? `<a href="tel:${escapeHtml(lead.phone)}">Телефон</a>` : '',
        link('Сайт', lead.website), link('Telegram', lead.telegram, 'telegram'),
        link('VK', lead.vk, 'vk'), link('WhatsApp', lead.whatsapp, 'whatsapp'), link('Источник', lead.source_url)
      ].filter(Boolean).join('');
      return `<article class="lead-card" data-id="${escapeHtml(lead.id)}">
        <div class="lead-main">
          <div class="lead-title-row"><h3>${escapeHtml(lead.name)}</h3><span class="pill ${lead.score === 'Высокая' ? 'pill-high' : lead.score === 'Низкая' ? 'pill-low' : 'pill-mid'}">${escapeHtml(lead.score || 'Средняя')} перспектива</span></div>
          <div class="lead-meta">${escapeHtml(lead.category || 'Без категории')} ${lead.address ? '· ' + escapeHtml(lead.address) : ''}</div>
          ${lead.reason ? `<p class="lead-reason">${escapeHtml(lead.reason)}</p>` : ''}
          ${contacts ? `<div class="contact-links">${contacts}</div>` : ''}
          ${lead.notes ? `<p class="lead-notes">${escapeHtml(lead.notes)}</p>` : ''}
        </div>
        <div class="lead-side"><span class="status status-${STATUS.indexOf(lead.status)}">${escapeHtml(lead.status || 'Новый')}</span>${lead.followup ? `<small>Следующий контакт: ${escapeHtml(lead.followup)}</small>` : ''}<button class="button button-secondary edit-btn" type="button" data-edit="${escapeHtml(lead.id)}">Открыть</button></div>
      </article>`;
    }).join('');
  }

  function openDialog(lead = null) {
    $('leadForm').reset();
    $('leadId').value = lead?.id || '';
    $('dialogTitle').textContent = lead ? 'Редактировать лида' : 'Новый лид';
    $('deleteLeadBtn').classList.toggle('hidden', !lead);
    $('leadMessage').textContent = '';
    for (const [field, id] of Object.entries(FIELDS)) $(id).value = lead?.[field] ?? (field === 'source_type' ? 'Другое' : field === 'score' ? 'Средняя' : field === 'status' ? 'Новый' : '');
    $('leadDialog').showModal();
  }
  function formPayload() {
    const payload = {};
    for (const [field, id] of Object.entries(FIELDS)) payload[field] = $(id).value.trim() || null;
    payload.name = payload.name || '';
    return payload;
  }

  async function submitAuth(event) {
    event.preventDefault();
    const email = $('authEmail').value.trim();
    const password = $('authPassword').value;
    if (password.length < 6) return message($('authMessage'), 'Пароль должен содержать минимум 6 символов.', 'error');
    $('authSubmit').disabled = true;
    message($('authMessage'), 'Подключаюсь…');
    try {
      if (authMode === 'signup') {
        const { data, error } = await client.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          currentUser = data.user;
          await startWorkspace();
        } else {
          message($('authMessage'), 'Аккаунт создан. Подтверди почту по письму от Supabase, затем войди. Если письмо не пришло — проверь Spam или настройки SMTP.', 'success');
        }
      } else {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        currentUser = data.user;
        await startWorkspace();
      }
    } catch (error) {
      message($('authMessage'), error.message || 'Не удалось выполнить запрос.', 'error');
    } finally {
      $('authSubmit').disabled = false;
    }
  }

  async function startWorkspace() {
    try {
      showApp();
      setConnection(true, 'Подключено к облаку');
      await loadLeads();
    } catch (error) {
      showApp();
      setConnection(false, 'Ошибка загрузки');
      toast(`Ошибка загрузки лидов: ${error.message}`, 'error');
    }
  }

  async function saveLead(event) {
    event.preventDefault();
    const id = $('leadId').value;
    const payload = formPayload();
    if (!payload.name) return message($('leadMessage'), 'Укажи название компании или имя.', 'error');
    $('saveLeadBtn').disabled = true;
    message($('leadMessage'), 'Сохраняю…');
    try {
      let request;
      if (id) {
        request = client.from('leads').update(payload).eq('id', id).eq('user_id', currentUser.id).select().single();
      } else {
        request = client.from('leads').insert({ ...payload, user_id: currentUser.id }).select().single();
      }
      const { error } = await request;
      if (error) throw error;
      $('leadDialog').close();
      await loadLeads();
      toast(id ? 'Изменения сохранены' : 'Лид добавлен', 'success');
    } catch (error) {
      message($('leadMessage'), error.message || 'Ошибка сохранения.', 'error');
    } finally {
      $('saveLeadBtn').disabled = false;
    }
  }

  async function deleteLead() {
    const id = $('leadId').value;
    if (!id || !confirm('Удалить этого лида без возможности восстановления?')) return;
    $('deleteLeadBtn').disabled = true;
    try {
      const { error } = await client.from('leads').delete().eq('id', id).eq('user_id', currentUser.id);
      if (error) throw error;
      $('leadDialog').close();
      await loadLeads();
      toast('Лид удалён');
    } catch (error) {
      message($('leadMessage'), error.message || 'Ошибка удаления.', 'error');
    } finally {
      $('deleteLeadBtn').disabled = false;
    }
  }

  async function logout() {
    const { error } = await client.auth.signOut();
    if (error) toast(error.message, 'error');
    currentUser = null;
    leads = [];
    showAuth();
    setConnection(false, 'Не подключено');
  }

  async function forgotPassword() {
    const email = $('authEmail').value.trim();
    if (!email) return message($('authMessage'), 'Сначала введи свой email в поле выше.', 'error');
    $('forgotBtn').disabled = true;
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) throw error;
      message($('authMessage'), 'Письмо отправлено. Открой его на этом устройстве и нажми ссылку восстановления. Здесь появится форма нового пароля.', 'success');
    } catch (error) {
      message($('authMessage'), error.message || 'Не удалось отправить письмо.', 'error');
    } finally { $('forgotBtn').disabled = false; }
  }

  async function updatePassword(event) {
    event.preventDefault();
    const password = $('newPassword').value;
    const confirmPassword = $('confirmPassword').value;
    if (password.length < 8) return message($('resetMessage'), 'Пароль должен содержать минимум 8 символов.', 'error');
    if (password !== confirmPassword) return message($('resetMessage'), 'Пароли не совпадают.', 'error');
    $('savePasswordBtn').disabled = true;
    message($('resetMessage'), 'Сохраняю новый пароль…');
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      $('resetForm').reset();
      history.replaceState(null, '', location.pathname);
      $('resetPanel').classList.add('hidden');
      message($('authMessage'), 'Пароль успешно изменён. Теперь можешь пользоваться LeadHunter.', 'success');
      // Supabase leaves the user authenticated after password recovery; load the workspace.
      const { data } = await client.auth.getUser();
      if (data.user) { currentUser = data.user; await startWorkspace(); }
    } catch (error) {
      message($('resetMessage'), error.message || 'Не удалось изменить пароль.', 'error');
    } finally { $('savePasswordBtn').disabled = false; }
  }

  function showPasswordRecovery() {
    $('resetPanel').classList.remove('hidden');
    $('authTitle').textContent = 'Восстановление пароля';
    $('authSubtitle').textContent = 'Ссылка подтверждена. Задай новый пароль для аккаунта.';
    $('authForm').classList.add('hidden');
    $('forgotBtn').classList.add('hidden');
    $('switchText').parentElement.classList.add('hidden');
    message($('authMessage'), '');
    showAuth();
  }

  function exportCsv() {
    const headers = ['Название','Категория','Источник','Адрес','Телефон','Сайт','Telegram','VK','WhatsApp','Другой контакт','Перспективность','Статус','Причина','Следующий контакт','Ссылка на источник','Заметки'];
    const keys = ['name','category','source_type','address','phone','website','telegram','vk','whatsapp','other_contact','score','status','reason','followup','source_url','notes'];
    const quote = value => { let text = String(value ?? ''); if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = "'" + text; return `"${text.replace(/"/g, '""')}"`; };
    const csv = '\uFEFF' + [headers, ...leads.map(lead => keys.map(key => lead[key] ?? ''))].map(row => row.map(quote).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `leadhunter-${new Date().toISOString().slice(0,10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    $('authForm').addEventListener('submit', submitAuth);
    $('resetForm').addEventListener('submit', updatePassword);
    $('switchAuth').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'signup' : 'login'));
    $('forgotBtn').addEventListener('click', forgotPassword);
    $('logoutBtn').addEventListener('click', logout);
    $('addLeadBtn').addEventListener('click', () => openDialog());
    $('emptyAddBtn').addEventListener('click', () => openDialog());
    $('leadForm').addEventListener('submit', saveLead);
    $('deleteLeadBtn').addEventListener('click', deleteLead);
    $('cancelLead').addEventListener('click', () => $('leadDialog').close());
    $('closeDialog').addEventListener('click', () => $('leadDialog').close());
    $('leadList').addEventListener('click', event => {
      const button = event.target.closest('[data-edit]');
      if (!button) return;
      const lead = leads.find(item => item.id === button.dataset.edit);
      if (lead) openDialog(lead);
    });
    ['searchInput','statusFilter','scoreFilter'].forEach(id => $(id).addEventListener('input', render));
    $('exportBtn').addEventListener('click', exportCsv);
    $('leadDialog').addEventListener('click', event => {
      if (event.target === $('leadDialog')) $('leadDialog').close();
    });
  }

  async function init() {
    bindEvents();
    if (!window.supabase?.createClient) {
      setConnection(false, 'Не загружена библиотека Supabase');
      message($('authMessage'), 'Не удалось загрузить Supabase JS. Обнови страницу или проверь подключение к интернету.', 'error');
      return;
    }
    if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) {
      setConnection(false, 'Нет настроек Supabase');
      message($('authMessage'), 'Проверь URL и Publishable key в config.js.', 'error');
      return;
    }
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
    setConnection(true, 'Связь с Supabase установлена');
    setAuthMode('login');

    const { data, error } = await client.auth.getSession();
    if (error) {
      message($('authMessage'), error.message, 'error');
      return;
    }
    const isRecovery = /type=recovery/.test(location.hash) || new URLSearchParams(location.search).has('code');
    if (data.session && !isRecovery) {
      currentUser = data.session.user;
      await startWorkspace();
    }
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        showPasswordRecovery();
      } else if (event === 'SIGNED_OUT') {
        currentUser = null; leads = []; showAuth(); render();
      }
    });
    if (isRecovery) showPasswordRecovery();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
