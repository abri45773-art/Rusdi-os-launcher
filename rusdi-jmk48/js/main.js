// Rusdi OS Launcher — Space Edition · Main Entry
document.addEventListener('DOMContentLoaded', () => {
  const $ = (id) => document.getElementById(id);

  const boot = $('boot-screen');
  const lock = $('lock-screen');
  const home = $('home-screen');
  const drawer = $('app-drawer');
  const controlCenter = $('control-center');
  const appView = $('app-view');
  const contextMenu = $('context-menu');
  const dimmer = $('screen-dim');
  const toastEl = $('toast');

  const state = {
    booted: false,
    unlocked: false,
    dim: 0,
    brightness: 80,
    volume: 60,
    toggles: { wifi: true, bt: false, airplane: false, flash: false, dnd: false, rotate: false }
  };

  /* ===== SMALL UI HELPERS ===== */
  let toastTimer;
  function showToast(text, icon = '✨') {
    toastEl.innerHTML = `<span>${icon}</span><span>${text}</span>`;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 1800);
  }

  function applyDim(value) {
    state.dim = Math.max(0, Math.min(70, Math.round((100 - value) * 0.7)));
    dimmer.style.opacity = String(state.dim / 100);
  }

  function saveSettings() {
    Store.set('rusdi-settings', JSON.stringify({
      wallpaper: state.wallpaper,
      brightness: state.brightness,
      volume: state.volume,
      toggles: state.toggles,
      sound: state.sound,
      notifications: state.notifications
    }));
  }

  /* ===== STARFIELD ANIMATION ===== */
  const canvas = $('starfield');
  const ctx = canvas.getContext('2d');
  let stars = [];
  const STAR_COUNT = window.innerWidth < 420 ? 110 : 160;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function initStars() {
    stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.5 + 0.3,
        speed: Math.random() * 0.3 + 0.05,
        twinkle: Math.random() * Math.PI * 2,
        twinkleSpeed: Math.random() * 0.02 + 0.005
      });
    }
  }
  initStars();

  function drawStars() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    stars.forEach(s => {
      s.twinkle += s.twinkleSpeed;
      const alpha = 0.5 + Math.sin(s.twinkle) * 0.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.shadowColor = '#fff';
      ctx.shadowBlur = s.r * 3;
      ctx.fill();
      s.y += s.speed;
      if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
    });
    ctx.shadowBlur = 0;
    requestAnimationFrame(drawStars);
  }
  drawStars();

  /* ===== BOOT SEQUENCE ===== */
  const bootHints = ['Menjelajahi galaksi...', 'Menginisialisasi nebula...', 'Memuat bintang...', 'Menyiapkan peluncuran...'];
  let hintIdx = 0;
  const hintEl = $('boot-hint');
  const hintInterval = setInterval(() => {
    hintIdx = (hintIdx + 1) % bootHints.length;
    hintEl.textContent = bootHints[hintIdx];
  }, 700);

  setTimeout(() => {
    clearInterval(hintInterval);
    boot.style.transition = 'opacity 0.6s';
    boot.style.opacity = '0';
    setTimeout(() => {
      boot.classList.add('hidden');
      lock.classList.remove('hidden');
      state.booted = true;
      updateClocks();
    }, 600);
  }, 3000);

  /* ===== CLOCKS & STATUS ===== */
  function updateClocks() {
    const d = new Date();
    const hm = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const longDate = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

    $('lock-time').textContent = hm;
    $('lock-date').textContent = longDate;
    $('cw-time').textContent = hm;
    $('cw-date').textContent = longDate;
    $('status-time').textContent = hm;
  }
  setInterval(updateClocks, 1000);
  updateClocks();

  // Real battery level when the browser/WebView exposes it
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      const render = () => {
        const pct = Math.round(b.level * 100);
        const bolt = b.charging ? '⚡' : '';
        $('status-battery').textContent = `🔋 ${pct}%${bolt}`;
        $('lock-battery').textContent = `🔋 ${pct}%${bolt}`;
      };
      render();
      b.addEventListener('levelchange', render);
      b.addEventListener('chargingchange', render);
    }).catch(() => {});
  }

  /* ===== LOCK SCREEN UNLOCK ===== */
  const unlockBtn = $('lock-unlock');
  let touchStartY = 0;
  let unlocking = false;

  const unlock = () => {
    if (unlocking) return;
    unlocking = true;
    lock.style.transition = 'opacity 0.4s, transform 0.4s';
    lock.style.opacity = '0';
    lock.style.transform = 'translateY(-100%)';
    setTimeout(() => {
      lock.classList.add('hidden');
      home.classList.remove('hidden');
      state.unlocked = true;
      initHome();
    }, 400);
  };

  unlockBtn.addEventListener('click', unlock);
  lock.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY; }, { passive: true });
  lock.addEventListener('touchend', (e) => {
    if (touchStartY - e.changedTouches[0].clientY > 80) unlock();
  });

  /* ===== HOME SCREEN ===== */
  let homeReady = false;
  function initHome() {
    if (homeReady) return;
    homeReady = true;
    renderAppGrid();
    renderDock();
    setupSearch();
    setupDrawer();
    setupControlCenter();
    setupSwipeGestures();
    setupLongPress();
    setupAppChrome();
    setupStatusBarTap();
    loadSettings();
    openAppFromUrl();
  }

  function appIconHtml(app, key) {
    return `
      <div class="app-icon" data-app="${key}">
        <div class="app-icon-tile ${app.glow || ''} ${app.gradient || ''}">${app.icon}</div>
        <div class="app-icon-name">${app.name}</div>
      </div>
    `;
  }

  function bindIcons(container, afterOpen) {
    container.querySelectorAll('.app-icon').forEach(icon => {
      icon.addEventListener('click', (e) => {
        e.preventDefault();
        if (icon.dataset.moved === '1') { icon.dataset.moved = '0'; return; }
        const app = APPS[icon.dataset.app];
        if (!app) return;
        WM.openApp(app);
        if (afterOpen) afterOpen();
      });
    });
  }

  function renderAppGrid(filter = '') {
    const container = $('app-grid');
    const apps = HOME_APPS.filter(k => APPS[k] && APPS[k].name.toLowerCase().includes(filter.toLowerCase()));
    container.innerHTML = apps.map(k => appIconHtml(APPS[k], k)).join('') ||
      `<div class="empty-hint">Tidak ada aplikasi yang cocok 🌌</div>`;
    bindIcons(container);
  }

  function renderDock() {
    const container = $('dock');
    container.innerHTML = DOCK_APPS.map(k => appIconHtml(APPS[k], k)).join('');
    bindIcons(container);
  }

  /* ===== SEARCH (home + drawer) ===== */
  function setupSearch() {
    const searchInput = $('search-input');
    searchInput.addEventListener('input', () => renderAppGrid(searchInput.value));
    searchInput.addEventListener('focus', () => {
      openDrawer(searchInput.value);
      searchInput.value = '';
      renderAppGrid();
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') searchInput.blur();
    });
  }

  /* ===== APP DRAWER ===== */
  function openDrawer(preset = '') {
    renderDrawerGrid(preset);
    drawer.classList.remove('hidden');
    const input = $('drawer-search');
    input.value = preset;
    setTimeout(() => input.focus({ preventScroll: true }), 120);
  }
  function closeDrawer() {
    drawer.classList.add('hidden');
    $('drawer-search').blur();
    $('drawer-search').value = '';
  }
  const drawerOpen = () => !drawer.classList.contains('hidden');

  function renderDrawerGrid(filter = '') {
    const container = $('drawer-grid');
    const apps = DRAWER_APPS.filter(k => APPS[k].name.toLowerCase().includes(filter.toLowerCase()));
    container.innerHTML = apps.map(k => appIconHtml(APPS[k], k)).join('') ||
      `<div class="empty-hint">Aplikasi tidak ditemukan</div>`;
    bindIcons(container, closeDrawer);
  }

  function setupDrawer() {
    $('drawer-search').addEventListener('input', (e) => renderDrawerGrid(e.target.value));
    $('drawer-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = $('drawer-grid').querySelector('.app-icon');
        if (first) first.click();
      }
      if (e.key === 'Escape') closeDrawer();
    });
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) closeDrawer();
      if (e.target.classList.contains('drawer-handle')) closeDrawer();
    });
  }

  /* ===== CONTROL CENTER ===== */
  function setupControlCenter() {
    const brightness = controlCenter.querySelector('.cc-brightness input');
    const volume = controlCenter.querySelector('.cc-volume input');

    brightness.value = state.brightness;
    volume.value = state.volume;
    brightness.addEventListener('input', () => {
      state.brightness = +brightness.value;
      applyDim(state.brightness);
      saveSettings();
    });
    volume.addEventListener('input', () => {
      state.volume = +volume.value;
      saveSettings();
    });

    controlCenter.querySelectorAll('.cc-tile').forEach(tile => {
      if (tile.querySelector('input')) return;
      const key = ['cc-wifi', 'cc-bt', 'cc-airplane', 'cc-flash', 'cc-dnd', 'cc-rotate']
        .find(c => tile.classList.contains(c));
      if (!key) return;
      if (tile.classList.contains('active')) {
        const short = key.replace('cc-', '');
        if (state.toggles[short] !== undefined) state.toggles[short] = true;
      }
      tile.addEventListener('click', () => {
        const short = key.replace('cc-', '');
        const on = tile.classList.toggle('active');
        state.toggles[short] = on;
        const label = tile.querySelector('small').textContent;
        showToast(`${label} ${on ? 'aktif' : 'nonaktif'}`, on ? '✅' : '⭕');
        saveSettings();
      });
    });

    controlCenter.addEventListener('click', (e) => {
      if (e.target === controlCenter || e.target.classList.contains('cc-handle')) closeControlCenter();
    });
  }

  function openControlCenter() {
    controlCenter.classList.remove('hidden');
    $('cc-brightness').value = state.brightness;
    $('cc-volume').value = state.volume;
  }
  function closeControlCenter() { controlCenter.classList.add('hidden'); }
  const ccOpen = () => !controlCenter.classList.contains('hidden');

  function setupStatusBarTap() {
    const right = document.querySelector('.status-right');
    if (right) right.addEventListener('click', openControlCenter);
    $('status-time').addEventListener('click', openControlCenter);
  }

  /* ===== SWIPE GESTURES ===== */
  function setupSwipeGestures() {
    let startX = 0, startY = 0;
    home.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    home.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      const absX = Math.abs(dx), absY = Math.abs(dy);
      if (absY > 80 && absY > absX) {
        if (dy < 0 && startY > window.innerHeight * 0.55) openDrawer();
        else if (dy > 0 && startY < 120) openControlCenter();
      }
    }, { passive: true });

    let dStartY = 0;
    drawer.addEventListener('touchstart', (e) => { dStartY = e.touches[0].clientY; }, { passive: true });
    drawer.addEventListener('touchend', (e) => {
      if (e.changedTouches[0].clientY - dStartY > 80) closeDrawer();
    });

    let cStartY = 0;
    controlCenter.addEventListener('touchstart', (e) => { cStartY = e.touches[0].clientY; }, { passive: true });
    controlCenter.addEventListener('touchend', (e) => {
      if (e.changedTouches[0].clientY - cStartY > 80) closeControlCenter();
    });

    // Dipakai juga untuk APK: tombol back Android
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') handleBack();
    });
  }

  /* ===== APP VIEW CHROME ===== */
  function setupAppChrome() {
    $('av-back').addEventListener('click', () => WM.back());
    $('av-menu').addEventListener('click', (e) => {
      const app = WM.current();
      if (!app) return;
      showContextMenu(e.clientX, e.clientY, [
        { icon: 'ℹ️', label: 'Info Aplikasi', act: () => showAppInfo(app) },
        ...(WM.history.length > 1 ? [{ icon: '🔙', label: 'Aplikasi Sebelumnya', act: () => WM.back() }] : []),
        { icon: '✖️', label: 'Tutup Aplikasi', act: () => WM.close() }
      ]);
    });
  }

  /* ===== BACK HANDLING (hardware / browser) ===== */
  function goHome() {
    WM.close();
    closeDrawer();
    closeControlCenter();
    hideContextMenu();
  }

  function handleBack() {
    if (!contextMenu.classList.contains('hidden')) { hideContextMenu(); return true; }
    if (ccOpen()) { closeControlCenter(); return true; }
    if (drawerOpen()) { closeDrawer(); return true; }
    if (WM.isOpen()) { WM.back(); return true; }
    return false;
  }

  // Dipakai oleh pembungkus Android (MainActivity).
  window.androidBack = handleBack;
  window.rusdiGoHome = goHome;

  /* ===== CONTEXT MENU / LONG PRESS ===== */
  function customMenuOpen() { return !contextMenu.classList.contains('hidden'); }
  function hideContextMenu() { contextMenu.classList.add('hidden'); }

  function showContextMenu(x, y, items) {
    contextMenu.innerHTML = items.map(i => `<div class="ctx-item">${i.icon} ${i.label}</div>`).join('');
    contextMenu.classList.remove('hidden');
    const rect = contextMenu.getBoundingClientRect();
    contextMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)) + 'px';
    contextMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)) + 'px';
    contextMenu.querySelectorAll('.ctx-item').forEach((item, idx) => {
      item.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hideContextMenu();
        items[idx].act();
      });
    });
  }

  function showAppInfo(app) {
    const sheet = document.createElement('div');
    sheet.className = 'info-backdrop';
    sheet.innerHTML = `
      <div class="info-sheet">
        <div class="info-app-icon ${app.gradient || ''} ${app.glow || ''}">${app.icon}</div>
        <div class="info-app-name">${app.name}</div>
        <div class="info-app-meta">Aplikasi bawaan Rusdi OS · Space Edition</div>
        <div class="info-rows">
          <div><span>Versi</span><span>2.0</span></div>
          <div><span>Izin</span><span>Tidak ada</span></div>
          <div><span>Ukuran</span><span>&lt; 1 MB</span></div>
          <div><span>Tipe</span><span>Web App</span></div>
        </div>
        <button class="info-close">Tutup</button>
      </div>
    `;
    document.body.appendChild(sheet);
    const close = () => sheet.remove();
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.classList.contains('info-close')) close(); });
  }

  function setupLongPress() {
    let timer = null;
    let longPressed = false;
    let startX = 0, startY = 0;

    const cancel = () => { clearTimeout(timer); timer = null; };

    const start = (target, clientX, clientY) => {
      const icon = target.closest ? target.closest('.app-icon') : null;
      if (!icon) return;
      longPressed = false;
      startX = clientX; startY = clientY;
      cancel();
      timer = setTimeout(() => {
        const app = APPS[icon.dataset.app];
        if (!app) return;
        longPressed = true;
        icon.dataset.moved = '1';
        if (navigator.vibrate) navigator.vibrate(12);
        showContextMenu(startX, startY, [
          { icon: '🚀', label: `Buka ${app.name}`, act: () => WM.openApp(app) },
          { icon: 'ℹ️', label: 'Info Aplikasi', act: () => showAppInfo(app) }
        ]);
      }, 520);
    };

    document.addEventListener('touchstart', (e) => {
      start(e.target, e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    document.addEventListener('touchend', cancel);
    document.addEventListener('touchmove', cancel);

    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      start(e.target, e.clientX, e.clientY);
    });
    document.addEventListener('pointerup', cancel);
    document.addEventListener('pointermove', cancel);
    document.addEventListener('contextmenu', (e) => {
      if (e.target.closest && e.target.closest('.app-icon')) e.preventDefault();
    });
    document.addEventListener('click', () => hideContextMenu());
    document.addEventListener('scroll', (e) => {
      if (e.target && e.target.querySelector && e.target.querySelector('.app-icon')) hideContextMenu();
    }, true);
  }

  /* ===== SETTINGS / WALLPAPER ===== */
  const WALLPAPERS = [
    'linear-gradient(135deg,#05010f,#1a0a3e,#4c1d95)',
    'linear-gradient(135deg,#0a0524,#064e3b)',
    'linear-gradient(135deg,#1e1b4b,#831843)',
    'linear-gradient(135deg,#0c0a1e,#312e81)',
    'linear-gradient(135deg,#020617,#4c1d95,#831843)'
  ];

  function loadSettings() {
    const saved = Store.getJSON('rusdi-settings', {});
    state.wallpaper = saved.wallpaper ?? 0;
    state.brightness = saved.brightness ?? 80;
    state.volume = saved.volume ?? 60;
    state.sound = saved.sound ?? true;
    state.notifications = saved.notifications ?? true;
    if (saved.toggles) state.toggles = { ...state.toggles, ...saved.toggles };

    if (state.wallpaper !== undefined) {
      document.body.style.background = WALLPAPERS[state.wallpaper] || WALLPAPERS[0];
    }
    applyDim(state.brightness);
    $('cc-brightness').value = state.brightness;
    $('cc-volume').value = state.volume;

    Object.entries(state.toggles).forEach(([k, v]) => {
      const tile = controlCenter.querySelector(`.cc-${k}`);
      if (tile) tile.classList.toggle('active', !!v);
    });
  }

  /* ===== DEEP LINK (?app=notes) ===== */
  function openAppFromUrl() {
    const key = new URLSearchParams(location.search).get('app');
    if (key && APPS[key]) setTimeout(() => WM.openApp(APPS[key]), 350);
  }

  /* ===== NATIVE (CAPACITOR) INTEGRATION ===== */
  async function setupNative() {
    const cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;

    try {
      const statusBar = cap.Plugins.StatusBar;
      if (statusBar) {
        await statusBar.setOverlaysWebView({ overlay: true });
        await statusBar.setStyle({ style: 'DARK' });
        await statusBar.hide();
      }
    } catch (err) { /* plugin opsional */ }

    try {
      const appPlugin = cap.Plugins.App;
      if (appPlugin) {
        appPlugin.addListener('backButton', () => {
          if (!handleBack()) appPlugin.exitApp();
        });
        appPlugin.addListener('appStateChange', ({ isActive }) => {
          if (isActive) updateClocks();
        });
      }
    } catch (err) { /* plugin opsional */ }
  }
  setupNative();

  /* ===== SERVICE WORKER (web/PWA saja) ===== */
  const isNative = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if ('serviceWorker' in navigator && !isNative && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
});
