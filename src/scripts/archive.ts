/** Archive filters (media type × field collection) + accessible lightbox with hash deep links. */
export {};

type ArchivePayload = {
  id: string; kind: 'image' | 'video' | 'ip'; title: string; alt: string; src: string; poster: string | null;
  width: number; height: number; year: string; added: string; medium: string; size: string; duration: string | null;
  palette: string[] | null; note: string; tags: string[]; categoryTitle: string; collection: string;
  collectionTitle: string; tools: string; provenance: string; license: string;
};
type Labels = {
  prev: string; next: string; image: string; video: string; ip: string; videoTip: string; unsupported: string;
  medium: string; year: string; size: string; duration: string; palette: string; note: string;
  collection: string; added: string; tools: string; provenance: string; license: string;
};

const root = document.querySelector<HTMLElement>('[data-archive]');
const dataEl = document.querySelector<HTMLScriptElement>('#archive-data');
const dialog = document.querySelector<HTMLDialogElement>('#archive-dialog');
if (root && dataEl && dialog) {
  const all: ArchivePayload[] = JSON.parse(dataEl.textContent || '[]');
  const labels: Labels = JSON.parse(dialog.dataset.labels || '{}');
  const typeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-type-filter]'));
  const collectionButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-collection-filter]'));
  const groups = Array.from(root.querySelectorAll<HTMLElement>('.archive-group'));
  const tiles = Array.from(root.querySelectorAll<HTMLButtonElement>('.archive-tile'));
  const countEl = root.querySelector<HTMLElement>('[data-archive-count]');
  const emptyEl = root.querySelector<HTMLElement>('[data-archive-empty]');
  const mediaWrap = dialog.querySelector<HTMLElement>('[data-lightbox-media]');
  const titleEl = dialog.querySelector<HTMLElement>('[data-lightbox-title]');
  const kindEl = dialog.querySelector<HTMLElement>('[data-lightbox-kind]');
  const metaEl = dialog.querySelector<HTMLElement>('[data-lightbox-meta]');
  const paletteWrap = dialog.querySelector<HTMLElement>('[data-lightbox-palette]');
  const paletteList = paletteWrap?.querySelector<HTMLUListElement>('ul');
  const noteEl = dialog.querySelector<HTMLElement>('[data-lightbox-note]');
  const tipEl = dialog.querySelector<HTMLElement>('[data-lightbox-tip]');
  const tagsEl = dialog.querySelector<HTMLElement>('[data-lightbox-tags]');
  const counterEl = dialog.querySelector<HTMLElement>('[data-lightbox-count]');
  const pagerCount = dialog.querySelector<HTMLElement>('[data-lightbox-pager-count]');
  const openBtn = dialog.querySelector<HTMLElement>('[data-lightbox-close]');
  let current = -1;

  const setMeta = (term: string, value: string) => {
    if (!metaEl || !value) return;
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    dd.textContent = value;
    div.append(dt, dd);
    metaEl.appendChild(div);
  };
  const kindLabel = (kind: ArchivePayload['kind']) => (kind === 'video' ? labels.video : kind === 'ip' ? labels.ip : labels.image);

  const render = (index: number) => {
    const item = all[index];
    if (!item || !mediaWrap) return;
    current = index;
    mediaWrap.replaceChildren();
    if (item.kind === 'video') {
      const video = document.createElement('video');
      video.controls = true;
      video.preload = 'metadata';
      video.playsInline = true;
      video.poster = item.poster || '';
      video.src = item.src;
      video.setAttribute('aria-label', item.title);
      video.addEventListener('error', () => {
        if (titleEl) titleEl.textContent = item.title;
        mediaWrap.replaceChildren(Object.assign(document.createElement('p'), { textContent: labels.unsupported }));
      });
      mediaWrap.appendChild(video);
    } else {
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.alt;
      img.width = item.width;
      img.height = item.height;
      if (item.kind === 'ip') img.classList.add('is-square');
      mediaWrap.appendChild(img);
    }
    if (titleEl) titleEl.textContent = item.title;
    if (kindEl) kindEl.textContent = item.kind === 'ip' ? item.categoryTitle : `${item.categoryTitle} · ${kindLabel(item.kind)}`;
    if (counterEl) counterEl.textContent = `${String(index + 1).padStart(2, '0')} / ${String(all.length).padStart(2, '0')}`;
    if (pagerCount) pagerCount.textContent = `${String(index + 1).padStart(2, '0')} / ${String(all.length).padStart(2, '0')}`;
    if (metaEl) {
      metaEl.replaceChildren();
      setMeta(labels.collection, item.collectionTitle);
      setMeta(labels.medium, item.medium);
      setMeta(labels.year, item.year);
      setMeta(labels.added, item.added);
      setMeta(labels.size, item.size);
      setMeta(labels.tools, item.tools);
      setMeta(labels.provenance, item.provenance);
      setMeta(labels.license, item.license);
      if (item.duration) setMeta(labels.duration, item.duration);
    }
    if (paletteWrap && paletteList) {
      paletteList.replaceChildren();
      if (item.palette?.length) {
        paletteWrap.hidden = false;
        item.palette.forEach((hex) => {
          const li = document.createElement('li');
          const swatch = document.createElement('i');
          swatch.style.background = hex;
          swatch.setAttribute('aria-hidden', 'true');
          const code = document.createElement('code');
          code.textContent = hex;
          li.append(swatch, code);
          paletteList.appendChild(li);
        });
      } else {
        paletteWrap.hidden = true;
      }
    }
    if (noteEl) noteEl.textContent = item.note;
    if (tipEl) {
      tipEl.hidden = item.kind !== 'video';
      tipEl.textContent = labels.videoTip;
    }
    if (tagsEl) {
      tagsEl.replaceChildren();
      item.tags.forEach((tag) => {
        const li = document.createElement('li');
        li.textContent = tag;
        tagsEl.appendChild(li);
      });
    }
  };

  const syncHash = (id: string | null) => {
    const url = new URL(window.location.href);
    url.hash = id ? id : '';
    history.replaceState(null, '', url);
  };
  const openAt = (index: number) => {
    const item = all[index];
    if (!item) return;
    if (!dialog.open) dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    render(index);
    syncHash(item.id);
  };
  const close = () => { if (dialog.open) dialog.close(); };
  const step = (delta: number) => {
    if (current < 0) return;
    const next = (current + delta + all.length) % all.length;
    render(next);
    syncHash(all[next].id);
  };

  root.querySelectorAll<HTMLButtonElement>('.archive-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const index = all.findIndex((item) => item.id === tile.dataset.assetId);
      if (index >= 0) openAt(index);
    });
  });
  dialog.querySelectorAll('[data-lightbox-prev]').forEach((button) => button.addEventListener('click', () => step(-1)));
  dialog.querySelectorAll('[data-lightbox-next]').forEach((button) => button.addEventListener('click', () => step(1)));
  openBtn?.addEventListener('click', close);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    const video = mediaWrap?.querySelector('video');
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    if (current >= 0) syncHash(null);
    current = -1;
  });
  document.addEventListener('keydown', (event) => {
    if (!dialog.open) return;
    if ((event.target as HTMLElement | null)?.tagName === 'VIDEO') return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
  });

  const allowedTypes = new Set(['all', ...typeButtons.map((button) => button.dataset.typeFilter || 'all')]);
  const allowedCollections = new Set(['all', ...collectionButtons.map((button) => button.dataset.collectionFilter || 'all')]);
  const readUrl = () => {
    const params = new URLSearchParams(window.location.search);
    return {
      type: params.get('type') || 'all',
      collection: params.get('collection') || 'all',
    };
  };

  const applyFilters = (requested: { type: string; collection: string }, updateUrl: boolean) => {
    const type = allowedTypes.has(requested.type) ? requested.type : 'all';
    const collection = allowedCollections.has(requested.collection) ? requested.collection : 'all';
    let visible = 0;

    tiles.forEach((tile) => {
      const group = tile.closest<HTMLElement>('.archive-group');
      const match =
        (type === 'all' || group?.dataset.kind === type) &&
        (collection === 'all' || tile.dataset.collection === collection);
      tile.hidden = !match;
      if (match) visible += 1;
    });
    groups.forEach((group) => {
      const anyVisible = Array.from(group.querySelectorAll<HTMLButtonElement>('.archive-tile')).some((tile) => !tile.hidden);
      group.hidden = !anyVisible;
    });

    typeButtons.forEach((button) => {
      const on = (button.dataset.typeFilter || 'all') === type;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-active', on);
    });
    collectionButtons.forEach((button) => {
      const on = (button.dataset.collectionFilter || 'all') === collection;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('is-active', on);
    });

    if (countEl) {
      const template = countEl.dataset.template || '{n} / {total}';
      const pad = (value: number) => String(value).padStart(2, '0');
      countEl.textContent = template.replace('{n}', pad(visible)).replace('{total}', pad(all.length));
    }
    if (emptyEl) emptyEl.hidden = visible !== 0;

    if (updateUrl) {
      const url = new URL(window.location.href);
      if (type === 'all') url.searchParams.delete('type');
      else url.searchParams.set('type', type);
      if (collection === 'all') url.searchParams.delete('collection');
      else url.searchParams.set('collection', collection);
      history.replaceState(null, '', url);
    }
  };

  typeButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const state = readUrl();
      applyFilters({ type: button.dataset.typeFilter || 'all', collection: state.collection }, true);
    }),
  );
  collectionButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const state = readUrl();
      applyFilters({ type: state.type, collection: button.dataset.collectionFilter || 'all' }, true);
    }),
  );
  window.addEventListener('popstate', () => applyFilters(readUrl(), false));
  applyFilters(readUrl(), false);

  const hashId = decodeURIComponent(window.location.hash.replace(/^#/, ''));
  if (hashId) {
    const start = all.findIndex((item) => item.id === hashId);
    if (start >= 0) openAt(start);
  }
}
