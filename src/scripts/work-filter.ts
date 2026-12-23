/** Progressive URL-synced work filters (field × format). All cards remain visible without JS. */
export {};

const root = document.querySelector<HTMLElement>('[data-work-index]');
if (root) {
  const categoryButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const formatButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-format-filter]'));
  const cards = Array.from(root.querySelectorAll<HTMLElement>('.work-card'));
  const countEl = root.querySelector<HTMLElement>('[data-work-count]');
  const emptyEl = root.querySelector<HTMLElement>('[data-work-empty]');
  const validCategories = new Set(categoryButtons.map((button) => button.dataset.filter || 'all').filter(Boolean));
  const validFormats = new Set(formatButtons.map((button) => button.dataset.formatFilter || 'all').filter(Boolean));

  const readUrl = () => {
    const params = new URLSearchParams(window.location.search);
    return {
      category: params.get('category') || 'all',
      format: params.get('format') || 'all',
    };
  };

  const apply = (requested: { category: string; format: string }, updateUrl: boolean) => {
    const category = validCategories.has(requested.category) ? requested.category : 'all';
    const format = validFormats.has(requested.format) ? requested.format : 'all';
    let shown = 0;

    cards.forEach((card) => {
      const match =
        (category === 'all' || card.dataset.category === category) &&
        (format === 'all' || card.dataset.format === format);
      card.hidden = !match;
      if (match) shown += 1;
    });

    categoryButtons.forEach((button) => {
      const on = (button.dataset.filter || 'all') === category;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-active', on);
    });
    formatButtons.forEach((button) => {
      const on = (button.dataset.formatFilter || 'all') === format;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-active', on);
    });

    if (countEl) {
      const template = countEl.dataset.template || '{n} / {total}';
      const pad = (value: number) => String(value).padStart(2, '0');
      countEl.textContent = template.replace('{n}', pad(shown)).replace('{total}', pad(cards.length));
    }
    if (emptyEl) emptyEl.hidden = shown !== 0;

    if (updateUrl) {
      const url = new URL(window.location.href);
      if (category === 'all') url.searchParams.delete('category');
      else url.searchParams.set('category', category);
      if (format === 'all') url.searchParams.delete('format');
      else url.searchParams.set('format', format);
      history.replaceState(null, '', url);
    }
  };

  categoryButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const next = readUrl();
      apply({ category: button.dataset.filter || 'all', format: next.format }, true);
    }),
  );
  formatButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const next = readUrl();
      apply({ category: next.category, format: button.dataset.formatFilter || 'all' }, true);
    }),
  );
  window.addEventListener('popstate', () => apply(readUrl(), false));
  apply(readUrl(), false);
}
