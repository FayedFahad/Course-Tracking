// Apply the saved palette before the stylesheet paints the page.
(() => {
  const storageKey = 'course-ledger:appearance';
  const root = document.documentElement;
  const prefersNight = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  function updateButtons() {
    const day = root.dataset.theme === 'day';
    const label = day ? 'Night mode' : 'Day mode';
    for (const button of document.querySelectorAll('[data-theme-toggle]')) {
      button.title = label;
      const text = button.querySelector('span');
      if (text) text.textContent = label;
      button.querySelector('use')?.setAttribute('href', day ? '#i-moon' : '#i-sun');
    }
  }

  function apply(value) {
    const theme = value === 'day' || value === 'night' ? value : prefersNight() ? 'night' : 'day';
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'day' ? '#f4f5f8' : '#0f1219';
    updateButtons();
  }

  let initial;
  try {
    initial = localStorage.getItem(storageKey);
  } catch {
    // Storage may be disabled in this browser.
  }
  apply(initial);
  document.addEventListener('DOMContentLoaded', updateButtons);
  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    apply(root.dataset.theme === 'day' ? 'night' : 'day');
    try {
      localStorage.setItem(storageKey, root.dataset.theme);
    } catch {
      // The selected palette still applies for this visit.
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) apply(event.newValue);
  });
})();
