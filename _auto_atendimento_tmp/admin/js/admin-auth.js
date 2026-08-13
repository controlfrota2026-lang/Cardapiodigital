(function () {
  const STORAGE_KEY = 'auto-atendimento:admin-auth';
  const USERS_KEY = 'auto-atendimento:admin-users';
  const DEFAULT_CREDENTIALS = {
    username: 'admin',
    password: 'admin123',
  };
  const CONFIG = window.AUTO_ATENDIMENTO_ADMIN_CREDENTIALS || {};
  const CREDENTIALS = {
    username: String(CONFIG.username || DEFAULT_CREDENTIALS.username),
    password: String(CONFIG.password || DEFAULT_CREDENTIALS.password),
  };

  function nowIso() {
    return new Date().toISOString();
  }

  function readUsersRaw() {
    try {
      const raw = window.localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  function writeUsersRaw(users) {
    try {
      window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
      return true;
    } catch (error) {
      return false;
    }
  }

  function normalizeUser(user) {
    return {
      username: String(user?.username || '').trim(),
      password: String(user?.password || ''),
      nome: String(user?.nome || '').trim(),
      role: String(user?.role || 'Operador').trim(),
      created_at: String(user?.created_at || nowIso()),
    };
  }

  function initUsers() {
    const existing = readUsersRaw();
    if (existing && existing.length) return existing.map(normalizeUser);

    const defaults = [normalizeUser({
      username: CREDENTIALS.username,
      password: CREDENTIALS.password,
      nome: 'Administrador',
      role: 'Administrador',
      created_at: nowIso(),
    })];
    writeUsersRaw(defaults);
    return defaults;
  }

  function getUsers() {
    const users = readUsersRaw();
    if (Array.isArray(users) && users.length) {
      return users.map(normalizeUser).filter((user) => user.username);
    }
    return initUsers();
  }

  function saveUsers(users) {
    const next = Array.isArray(users)
      ? users.map(normalizeUser).filter((user) => user.username)
      : [];
    if (!next.length) return false;
    return writeUsersRaw(next);
  }

  function addUser(payload) {
    const nextUser = normalizeUser(payload);
    if (!nextUser.username || !nextUser.password) {
      return { ok: false, error: 'Informe usuário e senha.' };
    }

    const users = getUsers();
    if (users.some((user) => user.username.toLowerCase() === nextUser.username.toLowerCase())) {
      return { ok: false, error: 'Já existe um usuário com esse nome.' };
    }

    users.push(nextUser);
    saveUsers(users);
    return { ok: true, user: nextUser };
  }

  function removeUser(username) {
    const normalized = String(username || '').trim();
    if (!normalized) {
      return { ok: false, error: 'Usuário inválido.' };
    }

    const users = getUsers();
    if (users.length <= 1) {
      return { ok: false, error: 'É preciso manter ao menos um usuário.' };
    }

    const filtered = users.filter((user) => user.username.toLowerCase() !== normalized.toLowerCase());
    if (filtered.length === users.length) {
      return { ok: false, error: 'Usuário não encontrado.' };
    }

    saveUsers(filtered);
    return { ok: true };
  }

  function updateUserPassword(username, password) {
    const normalized = String(username || '').trim();
    const nextPassword = String(password || '');
    if (!normalized || !nextPassword) {
      return { ok: false, error: 'Informe usuário e senha.' };
    }

    const users = getUsers();
    const index = users.findIndex((user) => user.username.toLowerCase() === normalized.toLowerCase());
    if (index === -1) {
      return { ok: false, error: 'Usuário não encontrado.' };
    }

    users[index].password = nextPassword;
    saveUsers(users);
    return { ok: true };
  }

  function isAuthenticated() {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function setAuthenticated(value) {
    try {
      if (value) {
        window.sessionStorage.setItem(STORAGE_KEY, '1');
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      // silencioso
    }
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderLogin(pageTitle = 'Admin - Auto Atendimento', subtitle = 'Acesso restrito ao painel administrativo.') {
    document.body.innerHTML = `
      <div class="login-page">
        <div class="login-box">
          <div class="login-logo">🍔 Admin</div>
          <div class="login-sub">${escapeHtml(subtitle)}</div>
          <form id="adminLoginForm">
            <div class="login-error" id="adminLoginError">Usuário ou senha inválidos.</div>
            <div class="field">
              <label for="adminUsername">Usuário</label>
              <input type="text" id="adminUsername" autocomplete="username" required>
            </div>
            <div class="field">
              <label for="adminPassword">Senha</label>
              <input type="password" id="adminPassword" autocomplete="current-password" required>
            </div>
            <button type="submit" class="btn-login">Entrar</button>
          </form>
        </div>
      </div>
    `;
    document.title = pageTitle;

    const form = document.getElementById('adminLoginForm');
    const error = document.getElementById('adminLoginError');
    const username = document.getElementById('adminUsername');
    const password = document.getElementById('adminPassword');

    username?.focus();

    form?.addEventListener('submit', (event) => {
      event.preventDefault();

      const enteredUser = String(username?.value || '').trim();
      const enteredPass = String(password?.value || '');
      const users = getUsers();
      const valid = users.some((user) => user.username.toLowerCase() === enteredUser.toLowerCase() && user.password === enteredPass);

      if (!valid) {
        if (error) error.classList.add('show');
        if (password) password.value = '';
        password?.focus();
        return;
      }

      setAuthenticated(true);
      window.location.reload();
    });
  }

  function requireAuth(options = {}) {
    if (isAuthenticated()) {
      return true;
    }

    renderLogin(
      options.pageTitle || 'Admin - Auto Atendimento',
      options.subtitle || 'Acesso restrito ao painel administrativo.'
    );
    return false;
  }

  function logout() {
    setAuthenticated(false);
    window.location.reload();
  }

  function bindLogoutButtons() {
    document.querySelectorAll('.btn-logout-sidebar').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        logout();
      });
    });
  }

  window.AutoAtendimentoAdminAuth = {
    require: requireAuth,
    logout,
    isAuthenticated,
    bindLogoutButtons,
    getUsers,
    addUser,
    removeUser,
    updateUserPassword,
    credentialsHint: CREDENTIALS,
  };

  initUsers();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (isAuthenticated()) {
        bindLogoutButtons();
      }
    });
  } else if (isAuthenticated()) {
    bindLogoutButtons();
  }
})();
