// Rusdi OS Launcher — penyimpanan lokal yang aman (file:// / mode privat)
// Rusdi OS Launcher — Window Manager (mobile fullscreen, multitasking sederhana)
class WindowManager {
  constructor() {
    this.appView = document.getElementById('app-view');
    this.appViewBody = document.getElementById('app-view-body');
    this.titleEl = document.getElementById('av-title');
    this.backBtn = document.getElementById('av-back');
    this.history = [];
    this.timers = [];
  }

  /** Aplikasi yang sedang tampil. */
  current() {
    return this.history.length ? this.history[this.history.length - 1] : null;
  }

  /** Apakah ada aplikasi yang terbuka. */
  isOpen() {
    return !this.appView.classList.contains('hidden');
  }

  /** Bersihkan timer milik aplikasi sebelumnya supaya tidak bocor. */
  clearTimers() {
    this.timers.forEach((id) => clearInterval(id));
    this.timers = [];
  }

  openApp(app) {
    if (!app || typeof app.render !== 'function') return;
    const active = this.current();
    if (active === app && this.isOpen()) return;
    this.history.push(app);
    this.render(app);
    this.appView.classList.remove('hidden');
  }

  render(app) {
    this.clearTimers();
    this.titleEl.textContent = app.name;
    this.appViewBody.innerHTML = '';
    this.appViewBody.scrollTop = 0;

    // Interval yang dibuat saat render diikat ke window manager supaya
    // tidak menumpuk ketika pengguna berpindah aplikasi (multitasking).
    const nativeSetInterval = window.setInterval;
    window.setInterval = (fn, ms, ...rest) => {
      const id = nativeSetInterval(fn, ms, ...rest);
      this.timers.push(id);
      return id;
    };

    try {
      app.render(this.appViewBody);
    } catch (err) {
      this.appViewBody.innerHTML = `
        <div style="text-align:center;padding:40px 20px;color:rgba(240,240,255,.7)">
          <div style="font-size:40px">🌠</div>
          <p style="margin-top:12px">Aplikasi ini tersesat di luar angkasa.</p>
          <p style="font-size:12px;opacity:.6">${String(err && err.message ? err.message : err)}</p>
        </div>`;
    } finally {
      window.setInterval = nativeSetInterval;
    }
  }

  close() {
    this.appView.classList.add('hidden');
    this.clearTimers();
    this.appViewBody.innerHTML = '';
    this.history = [];
  }

  back() {
    if (this.history.length > 1) {
      this.history.pop();
      this.render(this.history[this.history.length - 1]);
    } else {
      this.close();
    }
  }
}

const WM = new WindowManager();

/** localStorage bisa diblokir di WebView file:// atau mode privat. */
const Store = {
  get(key, fallback = null) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  getJSON(key, fallback) {
    try {
      const raw = Store.get(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch {
      return fallback;
    }
  }
};
