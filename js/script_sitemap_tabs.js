document.addEventListener('DOMContentLoaded', () => {
  const tabBar = document.getElementById('sitemap-tab-bar');
  const tabBarWrap = document.querySelector('.sitemap-tab-bar-wrap');
  const track = document.getElementById('sitemap-tabs-track');
  const viewport = document.getElementById('sitemap-tabs-viewport');
  const buttons = Array.from(document.querySelectorAll('.sitemap-tab-btn[data-tab]'));
  const panelUpdate = document.getElementById('tab-panel-update');
  const panelGarapan = document.getElementById('tab-panel-garapan');

  if (!tabBar || !track || !panelUpdate || !panelGarapan || buttons.length === 0) {
    return;
  }

  const panels = {
    update: panelUpdate,
    garapan: panelGarapan,
  };

  let activeTab = 'update';
  let collapseTimer = null;

  function applyTab(tabName, options = {}) {
    const { updateHash = false, scrollToTop = false, animate = true } = options;
    const nextTab = tabName === 'garapan' ? 'garapan' : 'update';
    const nextPanel = panels[nextTab];
    const prevTab = activeTab;
    activeTab = nextTab;

    // Pastikan kedua panel terlihat selama proses slide
    window.clearTimeout(collapseTimer);
    panelUpdate.classList.remove('is-collapsed');
    panelGarapan.classList.remove('is-collapsed');

    if (!animate) {
      const prevTransition = track.style.transition;
      track.style.transition = 'none';
      track.classList.toggle('show-garapan', nextTab === 'garapan');
      void track.offsetWidth;
      track.style.transition = prevTransition;
    } else {
      track.classList.toggle('show-garapan', nextTab === 'garapan');
    }

    buttons.forEach((btn) => {
      const isSelected = btn.dataset.tab === nextTab;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
      btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    });

    Object.entries(panels).forEach(([key, panel]) => {
      const isActive = key === nextTab;
      panel.setAttribute('aria-hidden', String(!isActive));
    });

    // Setelah slide selesai, ciutkan panel non-aktif agar tidak menyisakan ruang kosong panjang
    const collapseInactive = () => {
      const otherPanel = nextTab === 'update' ? panelGarapan : panelUpdate;
      otherPanel.classList.add('is-collapsed');
      // Beri tahu ResizeObserver / carousel di tab aktif bahwa layout sudah stabil
      window.dispatchEvent(new Event('resize'));
    };

    if (!animate) {
      collapseInactive();
    } else {
      collapseTimer = window.setTimeout(collapseInactive, 380);
    }

    if (updateHash && window.location.hash !== `#${nextTab}`) {
      try {
        history.replaceState(null, '', `#${nextTab}`);
      } catch {
        // Fallback aman bila file://
      }
    }

    if (scrollToTop && prevTab !== nextTab && tabBarWrap) {
      const barTop = tabBarWrap.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY > barTop + 20) {
        window.scrollTo({ top: barTop, behavior: 'smooth' });
      }
    }

    // Focus tab hanya saat berpindah lewat keyboard
    if (nextPanel && options.focusBtn) {
      const btn = buttons.find((b) => b.dataset.tab === nextTab);
      if (btn) btn.focus();
    }
  }

  // Click handler tombol tab
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTab(btn.dataset.tab, { updateHash: true, scrollToTop: true, animate: true });
    });

    btn.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        applyTab('garapan', { updateHash: true, scrollToTop: false, animate: true, focusBtn: true });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        applyTab('update', { updateHash: true, scrollToTop: false, animate: true, focusBtn: true });
      }
    });
  });

  // Swipe gesture aman di mobile (tidak bentrok dengan carousel horizontal .update-grid / .partner-grid)
  let touchStartX = 0;
  let touchStartY = 0;
  let swipeBlocked = false;

  const isInsideScrollableChild = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest(
        '.update-grid, .update-scroll-container, .partner-grid, .moe-barchart-wrapper, table, input, select, textarea, button, a'
      )
    );
  };

  if (viewport) {
    viewport.addEventListener(
      'touchstart',
      (event) => {
        if (!event.touches || event.touches.length !== 1) {
          swipeBlocked = true;
          return;
        }
        swipeBlocked = isInsideScrollableChild(event.target);
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;
      },
      { passive: true }
    );

    viewport.addEventListener(
      'touchend',
      (event) => {
        if (swipeBlocked || !event.changedTouches || event.changedTouches.length !== 1) {
          return;
        }
        const dx = event.changedTouches[0].clientX - touchStartX;
        const dy = event.changedTouches[0].clientY - touchStartY;

        // Hanya ganti tab jika geser horizontal tegas dan jauh lebih dominan dari scroll vertikal
        if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) {
          return;
        }

        if (dx < 0 && activeTab === 'update') {
          applyTab('garapan', { updateHash: true, scrollToTop: true, animate: true });
        } else if (dx > 0 && activeTab === 'garapan') {
          applyTab('update', { updateHash: true, scrollToTop: true, animate: true });
        }
      },
      { passive: true }
    );
  }

  // Inisialisasi awal: default selalu Tab 1 (daftar-update), kecuali URL memiliki #garapan
  const initialHash = window.location.hash.replace('#', '').toLowerCase();
  applyTab(initialHash === 'garapan' ? 'garapan' : 'update', {
    updateHash: false,
    scrollToTop: false,
    animate: false,
  });

  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace('#', '').toLowerCase();
    if (hash === 'garapan' || hash === 'update') {
      applyTab(hash, { updateHash: false, scrollToTop: true, animate: true });
    }
  });
});
