/** Progressive URL-synced work filter. All cards remain visible without JS. */
export {};

const root = document.querySelector<HTMLElement>('[data-work-index]');
if (root) {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const cards = Array.from(root.querySelectorAll<HTMLElement>('.work-card'));
  const countEl = root.querySelector<HTMLElement>('[data-work-count]');
  const valid = new Set(buttons.map((b) => b.dataset.filter || 'all').filter(Boolean));

  const apply = (requested: string, updateUrl: boolean) => {
    const category = valid.has(requested) ? requested : 'all';
    let shown = 0;
    cards.forEach((card) => {
      const match = category === 'all' || card.dataset.category === category;
      card.hidden = !match;
      if (match) shown += 1;
    });
    buttons.forEach((button) => {
      const on = (button.dataset.filter || 'all') === category;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-active', on);
    });
    if (countEl) {
      const template = countEl.dataset.template || '{n} / {total}';
      const pad = (value: number) => String(value).padStart(2, '0');
      countEl.textContent = template.replace('{n}', pad(shown)).replace('{total}', pad(cards.length));
    }
    if (updateUrl) {
      const url = new URL(window.location.href);
      if (category === 'all') url.searchParams.delete('category');
      else url.searchParams.set('category', category);
      history.replaceState(null, '', url);
    }
  };

  const fromUrl = () => new URLSearchParams(window.location.search).get('category') || 'all';
  buttons.forEach((button) => button.addEventListener('click', () => apply(button.dataset.filter || 'all', true)));
  window.addEventListener('popstate', () => apply(fromUrl(), false));
  apply(fromUrl(), false);
}
