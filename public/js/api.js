const API_BASE = 'https://korecome-result-backend.onrender.com';

const API = {
  token: () => sessionStorage.getItem('kt'),

  async req(url, opt = {}) {
    const h = { ...(opt.headers || {}) };
    const isForm = opt.body instanceof FormData;

    if (!isForm && opt.body !== undefined) {
      h['Content-Type'] = 'application/json';
    }

    if (this.token()) {
      h.Authorization = 'Bearer ' + this.token();
    }

    const r = await fetch(new URL(url, API_BASE), {
      ...opt,
      headers: h
    });

    const d = await r.json().catch(() => ({
      message: 'Bad server response'
    }));

    if (!r.ok) throw Error(d.message || 'Request failed');

    return d;
  },

  guard(role) {
    if (!this.token() || sessionStorage.getItem('kr') !== role) {
      location.href = '/login.html';
    }
  },

  logout() {
    sessionStorage.clear();
    location.href = '/login.html';
  }
};

document.addEventListener('click', e => {
  if (e.target.id === 'logout') API.logout();
});