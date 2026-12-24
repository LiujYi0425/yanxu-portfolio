import type { SceneId, SceneDef } from './domain/scenes.ts';
import type { PortfolioEntry } from './domain/portfolio-map.ts';

export interface UiCallbacks {
  onScene(id: SceneId): void;
  onSoundToggle(): void;
  onScopeToggle(on: boolean): void;
  onCameraPreset(id: string): void;
  onAction(id: string): void;
  onPetPat(): void;
  onPetTalk(): void;
  onPetWish(): void;
  onKeysToggle(open: boolean): void;
  onCluePulse(): void;
  onLockReset(): void;
  onUnlockViaKey(id: string): void;
  onRevealReplay(): void;
  onRevealNext(): void;
  onRevealClose(): void;
  onMoveStart(dir: string): void;
  onMoveEnd(dir: string): void;
  onBubbleClick(): void;
}

const CONTAINER_HINT_ZH: Record<string, string> = {
  product_podium: '书桌一角的透明棱镜展示台',
  portal_frame: '书架上方悬浮的棱镜星门光环',
  fireplace: '北侧电子水雾壁炉的炉台上方',
  mezz_lowtable: '半层书廊小圆矮几的正上方',
  water_basin: '云端露台东边的镜面圆水钵',
  brand_pedestal: '地毯北侧的星晶圆柱展台',
  mirror_floor: '南墙穿衣镜泛着柔光的镜面',
  nightstand_s: '床南侧床头柜的灯影之间',
  lamp_floor_read: '阅读单椅旁的弧形落地灯',
  star_lamp: '阅读边几上的星形磨砂灯',
  projector_screen: '西墙床头上方会亮起的星图',
  mezz_bookshelf: '半层书廊靠北的低矮书柜',
  wardrobe: '西墙四门衣柜打开后的秘境',
  wind_chime: '露台门边轻晃的玻璃风铃',
  tea_set: '露台圆桌上升着热气的茶具',
  window_curtain_wall: '东南转角半圆弧形玻璃幕墙',
  curtain_sheer_1: '玻璃幕墙旁的波浪白纱帘',
  rug_main: '房间中央云朵般的厚织地毯',
  mirror_surface: '落地镜深处藏着的水波纹',
  bookshelf_main: '南墙胡桃木书架的书脊之间',
  plant_01: '东墙边那株舒展绿叶的盆栽',
};

export function pureZh(input: unknown, fallback = '自在呼吸'): string {
  const s = String(input ?? '')
    .replace(/PRISM/g, '')
    .replace(/[A-Za-z]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s || fallback;
}

const TROPHY_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <linearGradient id="tg1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE8A8"/><stop offset="0.5" stop-color="#F3B4D9"/><stop offset="1" stop-color="#8CE0D8"/>
    </linearGradient>
    <radialGradient id="tg2" cx="50%" cy="45%" r="50%">
      <stop offset="0" stop-color="#FFF6D8" stop-opacity="0.9"/><stop offset="1" stop-color="#B49CFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="60" cy="60" r="52" fill="url(#tg2)"/>
  <circle cx="60" cy="60" r="44" fill="none" stroke="url(#tg1)" stroke-width="1.6" stroke-dasharray="5 4"/>
  <path d="M60 18 L69 45 L98 46 L75 63 L83 91 L60 74 L37 91 L45 63 L22 46 L51 45 Z" fill="url(#tg1)" stroke="#FFF5DC" stroke-width="1.5" stroke-linejoin="round"/>
  <circle cx="60" cy="58" r="11" fill="#FFF7E6" opacity="0.85"/>
  <path d="M38 104 Q60 94 82 104" fill="none" stroke="url(#tg1)" stroke-width="3" stroke-linecap="round"/>
</svg>`;

export class WorldUi {
  private root: HTMLElement;
  private cb: UiCallbacks;
  private baseUrl: string;
  private bubbleTimer = 0;
  private bubbleHideTimer = 0;
  private bubbleFullText = '';
  private toastTimer = 0;
  private transitionTimer = 0;
  private keysRendered = false;
  private lastEntries: PortfolioEntry[] = [];
  private lastUnlockState: Record<string, boolean> = {};
  private lastFocus: HTMLElement | null = null;
  private scopeOn = false;
  private keysOpen = false;
  onModalChange?: (open: boolean) => void;

  constructor(root: HTMLElement, cb: UiCallbacks) {
    this.root = root;
    this.cb = cb;
    this.baseUrl = root.dataset.base || '/';
    if (!this.baseUrl.endsWith('/')) this.baseUrl += '/';
    this.bind();
  }

  private el<T extends HTMLElement = HTMLElement>(sel: string): T {
    return this.root.querySelector(sel) as T;
  }

  private bind() {
    this.root.querySelectorAll<HTMLElement>('[data-scene-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sceneBtn as SceneId;
        if (id) this.cb.onScene(id);
      });
    });

    this.el('[data-sound-toggle]')?.addEventListener('click', () => this.cb.onSoundToggle());
    this.el('[data-scope-toggle]')?.addEventListener('click', () => {
      this.scopeOn = !this.scopeOn;
      this.setScopeState(this.scopeOn);
      this.cb.onScopeToggle(this.scopeOn);
    });

    this.root.querySelectorAll<HTMLElement>('[data-collapse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('.world-scene-panel, .world-pet-panel, .world-vault-panel');
        if (!panel) return;
        const collapsed = panel.classList.toggle('is-collapsed');
        btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-cam-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.camPreset || 'overview';
        this.setCameraPresetActive(id);
        this.cb.onCameraPreset(id);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-action-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.actionBtn || '';
        this.cb.onAction(id);
      });
    });

    this.el('[data-pet-pat]')?.addEventListener('click', () => this.cb.onPetPat());
    this.el('[data-pet-talk]')?.addEventListener('click', () => this.cb.onPetTalk());
    this.el('[data-pet-wish]')?.addEventListener('click', () => this.cb.onPetWish());
    this.el('[data-monologue-bubble]')?.addEventListener('click', () => this.cb.onBubbleClick());

    this.el('[data-keys-toggle]')?.addEventListener('click', () => {
      this.keysOpen = !this.keysOpen;
      this.el('[data-keys-toggle]')?.setAttribute('aria-expanded', this.keysOpen ? 'true' : 'false');
      const panel = this.el('[data-keys-panel]');
      if (panel) panel.hidden = !this.keysOpen;
      if (this.keysOpen) this.refreshKeysList();
      this.cb.onKeysToggle(this.keysOpen);
    });
    this.el('[data-clue-pulse]')?.addEventListener('click', () => this.cb.onCluePulse());
    this.el('[data-lock-reset]')?.addEventListener('click', () => this.cb.onLockReset());

    this.el('[data-reveal-close]')?.addEventListener('click', () => this.closeReveal());
    this.el('[data-reveal-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeReveal();
    });
    this.el('[data-reveal-replay]')?.addEventListener('click', () => this.cb.onRevealReplay());
    this.el('[data-reveal-next]')?.addEventListener('click', () => this.cb.onRevealNext());

    this.el('[data-help-open]')?.addEventListener('click', () => this.openHelp());
    this.el('[data-help-close]')?.addEventListener('click', () => this.closeHelp());
    this.el('[data-help-close-btn]')?.addEventListener('click', () => this.closeHelp());
    this.el('[data-help-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeHelp();
    });

    this.root.querySelectorAll<HTMLElement>('[data-move-dir]').forEach((btn) => {
      const dir = btn.dataset.moveDir || '';
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cb.onMoveStart(dir);
      });
      btn.addEventListener('pointerup', () => this.cb.onMoveEnd(dir));
      btn.addEventListener('pointerleave', () => this.cb.onMoveEnd(dir));
      btn.addEventListener('pointercancel', () => this.cb.onMoveEnd(dir));
      btn.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.stopPropagation();
          e.preventDefault();
          if (!e.repeat) this.cb.onMoveStart(dir);
        }
      });
      btn.addEventListener('keyup', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.stopPropagation();
          this.cb.onMoveEnd(dir);
        }
      });
    });

    window.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      if (this.isRevealOpen()) this.closeReveal();
      else if (this.isHelpOpen()) this.closeHelp();
      else if (this.keysOpen) {
        this.keysOpen = false;
        const p = this.el('[data-keys-panel]');
        if (p) p.hidden = true;
        this.el('[data-keys-toggle]')?.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    if (e.code === 'Tab') {
      const dialog = this.isRevealOpen()
        ? this.el('[data-reveal-dialog]')
        : this.isHelpOpen()
          ? this.el('.world-help')
          : null;
      if (!dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]')).filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  private isRevealOpen(): boolean {
    const b = this.el('[data-reveal-backdrop]');
    return Boolean(b && !b.hidden);
  }

  private isHelpOpen(): boolean {
    const b = this.el('[data-help-backdrop]');
    return Boolean(b && !b.hidden);
  }

  isModalOpen(): boolean {
    return this.isRevealOpen() || this.isHelpOpen();
  }

  setProgress(pct: number, label: string) {
    const bar = this.el('[data-loader-bar]');
    bar?.setAttribute('aria-valuenow', String(Math.round(pct)));
    const fill = this.el<HTMLElement>('[data-loader-fill]');
    if (fill) fill.style.width = `${Math.max(2, Math.min(100, pct))}%`;
    const step = this.el('[data-loader-step]');
    if (step) step.textContent = pureZh(label, '正在准备场景');
  }

  finishLoading() {
    this.setProgress(100, '秘境已经准备好，欢迎你推开云海的门');
    const loader = this.el('[data-world-loader]');
    loader?.classList.add('is-done');
    setTimeout(() => {
      if (loader) loader.hidden = true;
    }, 900);
    const status = this.el('[data-world-status]');
    if (status) status.textContent = '三维世界已加载完成';
  }

  setScenesMeta(list: SceneDef[], currentId: SceneId) {
    const current = list.find((s) => s.id === currentId) || list[0];
    list.forEach((s) => {
      const btn = this.root.querySelector<HTMLElement>(`[data-scene-btn="${s.id}"]`);
      if (!btn) return;
      btn.classList.toggle('is-active', s.id === currentId);
      btn.setAttribute('aria-pressed', s.id === currentId ? 'true' : 'false');
      btn.setAttribute('aria-label', `切换至${pureZh(s.nameZh, '清晨')}场景，快捷键${s.numeralZh}`);
      const label = btn.querySelector<HTMLElement>('.world-scene-label');
      if (label) label.textContent = pureZh(s.nameZh, '清晨');
      const num = btn.querySelector<HTMLElement>('.world-scene-num');
      if (num) num.textContent = s.numeralZh;
    });
    if (current) {
      const sub = this.el('[data-scene-subtitle]');
      if (sub) sub.textContent = `${pureZh(current.subtitleZh, '光影流转')}，${pureZh(current.descZh, '场景特征已切换')}`;
      const time = this.el('[data-scene-time]');
      if (time) time.textContent = pureZh(current.timeLabelZh, '辰时');
      const name = this.el('[data-scene-name]');
      if (name) name.textContent = pureZh(current.nameZh, '清晨');
      const rootShell = this.root;
      rootShell.style.setProperty('--w-accent', current.fx.accent);
      rootShell.style.setProperty('--w-accent2', current.fx.secondary);
    }
  }

  playSceneTransition(s: SceneDef) {
    const overlay = this.el('[data-scene-transition]');
    if (!overlay) return;
    overlay.dataset.style = s.fx.transitionStyle || 'mist';
    const t = this.el('[data-transition-time]');
    const n = this.el('[data-transition-name]');
    const d = this.el('[data-transition-desc]');
    if (t) t.textContent = pureZh(s.timeLabelZh, '此时');
    if (n) n.textContent = pureZh(s.nameZh, '场景');
    if (d) d.textContent = pureZh(s.fx.transitionNameZh || s.subtitleZh, '光影流转');
    overlay.classList.remove('is-active');
    void overlay.offsetWidth;
    overlay.classList.add('is-active');
    window.clearTimeout(this.transitionTimer);
    this.transitionTimer = window.setTimeout(() => overlay.classList.remove('is-active'), 1700);
  }

  setSoundState(muted: boolean, unlocked: boolean) {
    const label = this.el('[data-sound-label]');
    const btn = this.el('[data-sound-toggle]');
    const active = !muted && unlocked;
    if (label) label.textContent = muted ? '已静音' : active ? '声音已开启' : '开启声音';
    btn?.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  setScopeState(on: boolean) {
    this.scopeOn = on;
    const btn = this.el('[data-scope-toggle]');
    btn?.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  setCameraPresetActive(id: string) {
    this.root.querySelectorAll<HTMLElement>('[data-cam-preset]').forEach((b) => {
      const active = b.dataset.camPreset === id;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  setPetStatus(stateNameZh: string, needs: number[], monologue?: string, nowMs?: number) {
    const st = this.el('[data-pet-state]');
    if (st) st.textContent = pureZh(stateNameZh, '自在呼吸');
    for (let i = 0; i < 6; i += 1) {
      const bar = this.root.querySelector<HTMLElement>(`[data-pet-bar="${i}"]`);
      if (bar) {
        const v = Number.isFinite(needs[i]) ? Math.max(0, Math.min(100, needs[i])) : 50;
        bar.style.width = `${v.toFixed(1)}%`;
      }
    }
    if (monologue && pureZh(monologue, '')) {
      this.showMonologue(pureZh(monologue, ''), nowMs ?? performance.now(), false);
    }
  }

  showMonologue(text: string, nowMs = performance.now(), immediate = false, durationMs?: number) {
    const clean = pureZh(text, '');
    if (!clean) return;
    const bubble = this.el('[data-monologue-bubble]');
    const p = this.el('[data-monologue-text]');
    if (!bubble || !p) return;
    bubble.hidden = false;
    window.clearInterval(this.bubbleTimer);
    window.clearTimeout(this.bubbleHideTimer);
    this.bubbleFullText = clean;
    if (immediate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      p.textContent = clean;
    } else {
      p.textContent = '';
      let idx = 0;
      this.bubbleTimer = window.setInterval(() => {
        idx += 1;
        p.textContent = this.bubbleFullText.slice(0, idx);
        if (idx >= this.bubbleFullText.length) window.clearInterval(this.bubbleTimer);
      }, 42);
    }
    const life = durationMs ?? Math.max(5200, clean.length * 150);
    this.bubbleHideTimer = window.setTimeout(() => {
      if (!this.isModalOpen()) bubble.hidden = true;
    }, life);
    void nowMs;
  }

  hideBubble() {
    const bubble = this.el('[data-monologue-bubble]');
    if (bubble) bubble.hidden = true;
    window.clearInterval(this.bubbleTimer);
    window.clearTimeout(this.bubbleHideTimer);
  }

  updateBubblePosition(x: number, y: number) {
    const bubble = this.el('[data-monologue-bubble]');
    if (!bubble || bubble.hidden) return;
    const bw = bubble.offsetWidth || 240;
    const bh = bubble.offsetHeight || 64;
    let left = x - bw * 0.35;
    let top = y - bh - 26;
    if (left < 318 && left + bw > 12) left = 324;
    if (left + bw > window.innerWidth - 322 && top < 420) left = Math.min(window.innerWidth - bw - 14, x + 30);
    left = Math.max(12, Math.min(window.innerWidth - bw - 12, left));
    top = Math.max(78, Math.min(window.innerHeight - bh - 152, top));
    bubble.style.left = `${left.toFixed(1)}px`;
    bubble.style.top = `${top.toFixed(1)}px`;
  }

  setHoverTip(text: string | null, x = 0, y = 0) {
    const tip = this.el('[data-hover-tip]');
    if (!tip) return;
    if (!text) {
      tip.hidden = true;
      return;
    }
    tip.textContent = pureZh(text, '轻触互动');
    tip.hidden = false;
    const w = tip.offsetWidth || 140;
    const left = Math.min(window.innerWidth - w - 12, x + 20);
    const top = Math.min(window.innerHeight - 40, y + 22);
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  }

  showToast(text: string, ms = 2800) {
    const t = this.el('[data-world-toast]');
    if (!t) return;
    t.textContent = pureZh(text, '光影已回应');
    t.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      t.hidden = true;
    }, ms);
  }

  updateUnlockProgress(entries: PortfolioEntry[], state: Record<string, boolean>) {
    this.lastEntries = entries;
    this.lastUnlockState = { ...state };
    let total = 0;
    const counts = { work: [0, 0], honor: [0, 0], archive: [0, 0] };
    entries.forEach((e) => {
      total += 1;
      const c = counts[e.kind];
      if (c) {
        c[1] += 1;
        if (state[e.id]) c[0] += 1;
      }
    });
    const unlocked = counts.work[0] + counts.honor[0] + counts.archive[0];
    const countEl = this.el('[data-unlock-count]');
    if (countEl) countEl.textContent = `已唤醒 ${unlocked} / ${total}`;
    const subEl = this.el('[data-unlock-breakdown]');
    if (subEl) subEl.textContent = `作品 ${counts.work[0]}/${counts.work[1]} · 荣誉 ${counts.honor[0]}/${counts.honor[1]} · 归档 ${counts.archive[0]}/${counts.archive[1]}`;
    this.refreshKeysList();
  }

  private refreshKeysList() {
    const list = this.el('[data-keys-list]');
    if (!list) return;
    list.innerHTML = '';
    const kindLabel = { work: '作品线索', honor: '荣誉线索', archive: '画框与光影线索' };
    this.lastEntries.forEach((e) => {
      const unlocked = Boolean(this.lastUnlockState[e.id]);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `world-chip-btn world-key-item${unlocked ? ' is-unlocked' : ''}`;
      btn.dataset.keyId = e.id;
      const span = document.createElement('span');
      span.className = 'fx-text';
      const hint = CONTAINER_HINT_ZH[e.containerNode] || '藏在房间陈设里的秘境角落';
      span.textContent = unlocked
        ? `已唤醒 · ${pureZh(e.titleZh, '秘境藏品')}`
        : `${kindLabel[e.kind]} · ${hint}`;
      btn.appendChild(span);
      btn.addEventListener('click', () => this.cb.onUnlockViaKey(e.id));
      list.appendChild(btn);
    });
    this.keysRendered = true;
  }

  openReveal(opts: {
    entry: PortfolioEntry;
    effectNameZh: string;
    intensity: number;
    previewUrl?: string | null;
    imageUrl?: string | null;
  }) {
    const { entry, effectNameZh, intensity } = opts;
    const backdrop = this.el('[data-reveal-backdrop]');
    if (!backdrop) return;
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const kindZh = { work: '作品档案', honor: '荣誉星章', archive: '灵感归档' }[entry.kind];
    const setText = (sel: string, val: string) => {
      const el = this.el(sel);
      if (el) el.textContent = val;
    };
    setText('[data-reveal-kind]', kindZh);
    setText('[data-reveal-effect]', `共鸣 · ${pureZh(effectNameZh, '星尘绽放')}`);
    setText('[data-reveal-title]', pureZh(entry.titleZh, '秘境藏品'));
    setText('[data-reveal-meta]', pureZh(entry.metaZh, kindZh));
    setText('[data-reveal-summary]', pureZh(entry.summaryZh, '这是一份被封存于卧室角落的个人作品集档案，触碰对应的陈设即可唤醒它的光影。'));
    setText('[data-reveal-bonus]', `${pureZh(entry.bonusDescZh, '在不同天象中唤醒会有额外光影回应')}${intensity > 1.2 ? ' · 当前天象共鸣加成已触发' : ''}`);
    const note = entry.kind === 'honor'
      ? '荣誉档案保留作品集模板的占位标识，未虚构真实奖项名称；可在荣誉档案页查看完整字段结构。'
      : '条目中的占位标记来自作品集原始模板数据，保留原貌如实展示，不替换为虚构内容。';
    setText('[data-reveal-note]', note);

    const link = this.el<HTMLAnchorElement>('[data-reveal-link]');
    if (link) {
      const raw = String(entry.targetUrl || '/');
      const clean = raw.replace(/^\/+/, '');
      link.href = `${this.baseUrl}${clean}`;
    }

    const media = this.el('[data-reveal-media]');
    if (media) {
      media.innerHTML = '';
      const src = opts.imageUrl || opts.previewUrl || null;
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = entry.kind === 'work' ? '作品封面预览图' : '灵感归档作品图';
        img.decoding = 'async';
        media.appendChild(img);
      } else {
        media.innerHTML = TROPHY_SVG;
      }
    }

    backdrop.hidden = false;
    this.hideBubble();
    this.onModalChange?.(true);
    setTimeout(() => this.el('[data-reveal-close]')?.focus(), 30);
  }

  closeReveal() {
    const backdrop = this.el('[data-reveal-backdrop]');
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    this.onModalChange?.(this.isModalOpen());
    this.cb.onRevealClose();
    if (this.lastFocus && document.contains(this.lastFocus)) this.lastFocus.focus();
  }

  openHelp() {
    const backdrop = this.el('[data-help-backdrop]');
    if (!backdrop) return;
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    backdrop.hidden = false;
    this.onModalChange?.(true);
    setTimeout(() => this.el('[data-help-close]')?.focus(), 30);
  }

  closeHelp() {
    const backdrop = this.el('[data-help-backdrop]');
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    this.onModalChange?.(this.isModalOpen());
    if (this.lastFocus && document.contains(this.lastFocus)) this.lastFocus.focus();
  }

  getRevealTitle(): string {
    return this.el('[data-reveal-title]')?.textContent || '';
  }

  auditDom(): { latinViolations: string[]; textEffectViolations: number; visibleTextCount: number; effectSampleSelectors: string[] } {
    const latinViolations: string[] = [];
    let visibleTextCount = 0;
    const effectSampleSelectors: string[] = [];
    let textEffectViolations = 0;
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT);
    const seenEls = new Set<HTMLElement>();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const txt = (node.textContent || '').trim();
      if (!txt) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest('[hidden], script, style')) continue;
      if (parent.closest('.world-sr-status')) continue;
      const cs = getComputedStyle(parent);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parent.getClientRects().length === 0) continue;
      const stripped = txt.replace(/PRISM/g, '');
      if (/[A-Za-z]/.test(stripped) && latinViolations.length < 20) latinViolations.push(txt.slice(0, 60));

      if (!seenEls.has(parent)) {
        seenEls.add(parent);
        visibleTextCount += 1;
        const hasShadow = cs.textShadow && cs.textShadow !== 'none';
        const hasAnim = cs.animationName && cs.animationName !== 'none';
        const hasFilter = cs.filter && cs.filter !== 'none';
        if (!hasShadow && !hasAnim && !hasFilter) {
          textEffectViolations += 1;
          if (effectSampleSelectors.length < 10) effectSampleSelectors.push(`${parent.tagName.toLowerCase()}.${parent.className}`);
        }
      }
    }
    void this.keysRendered;
    return { latinViolations, textEffectViolations, visibleTextCount, effectSampleSelectors };
  }
}
