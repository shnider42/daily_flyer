// Apply appearance before loading styles so a saved light preference also paints correctly.
  (() => {
    const key = 'dfe.mayhemmanaged.appearance';
    function apply(value) {
      const theme = value === 'light' ? 'light' : 'dark';
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#111714' : '#f6f7f2';
      const control = document.getElementById('color-theme');
      if (control) control.value = theme;
    }
    try { apply(localStorage.getItem(key)); } catch { apply('dark'); }
    document.addEventListener('change', ({target}) => {
      if (target.id !== 'color-theme') return;
      apply(target.value);
      try { localStorage.setItem(key, target.value); }
      catch { document.getElementById('theme-status').textContent = 'Theme applied for this visit. Browser storage is unavailable.'; }
    });
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) apply(event.newValue);
    });
  })();
