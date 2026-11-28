// Rootrise — the DOM layer: ember goal, rot reach, hotbar, toasts, and the title,
// pause, fall and victory screens. The 3D canvas sits behind all of it.

import { BLOCKS, HOTBAR, TUNING } from './config.js';
import { drawTileIcon } from './textures.js';

const GOAL = TUNING.goalEmbers;

export class Hud {
  constructor(atlas) {
    this.hud = document.getElementById('hud');
    this.screenEl = document.getElementById('screen');
    this.toastEl = document.getElementById('toast');
    this.emberEl = document.getElementById('emberCount');
    this.goalEl = document.getElementById('emberGoal');
    this.barEl = document.getElementById('barFill');
    this.rotEl = document.getElementById('rotDist');
    this.hotbarEl = document.getElementById('hotbar');
    this.slots = [];
    this.toastTimer = 0;
    this.goalEl.textContent = String(GOAL);
    this.buildHotbar(atlas);
  }

  buildHotbar(atlas) {
    for (let i = 0; i < HOTBAR.length; i++) {
      const item = HOTBAR[i];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.index = String(i);
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      drawTileIcon(canvas, atlas, BLOCKS[item.block].tiles.top, 48);
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = item.key;
      const count = document.createElement('span');
      count.className = 'count';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = item.label;
      slot.append(canvas, key, count, name);
      this.hotbarEl.append(slot);
      this.slots.push({ el: slot, count, item });
    }
  }

  show(on) {
    this.hud.classList.toggle('show', on);
  }

  setStock(stock, selected) {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      const n = stock[s.item.block] ?? 0;
      s.count.textContent = String(n);
      s.el.classList.toggle('active', i === selected);
      s.el.classList.toggle('empty', n <= 0);
    }
  }

  pulse(index) {
    const s = this.slots[index];
    if (!s) return;
    s.el.classList.remove('used');
    void s.el.offsetWidth;
    s.el.classList.add('used');
  }

  setEmbers(n) {
    this.emberEl.textContent = String(n);
    this.barEl.style.width = `${Math.min(100, (n / GOAL) * 100)}%`;
  }

  setRot(radius) {
    const metres = Math.max(0, Math.round(radius));
    this.rotEl.textContent = `${metres}m`;
    this.rotEl.classList.toggle('warn', metres < 18);
  }

  toast(text, ms = 1900) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  hideToast() {
    this.toastEl.classList.remove('show');
  }

  hideScreen() {
    this.screenEl.className = 'hidden';
    this.screenEl.innerHTML = '';
  }

  screen(kind, html) {
    this.screenEl.className = kind;
    this.screenEl.innerHTML = `<div class="backdrop"></div>${html}`;
    return this.screenEl;
  }

  showTitle(onStart) {
    this.screen('title', `
      <div class="panel">
        <div class="title-mark">a voxel garden above the void</div>
        <h1>Root<em>rise</em></h1>
        <p class="tagline">Plant what you climb. Harvest what you stand on.</p>
        <p class="twist">Spores root in loam and rise into <b>climbable stalks</b>; their blooms are the only embers that wake the beacon. Cut a stalk and everything above it comes down. Meanwhile the island's rim <b>rots inward</b> — the ground you farm is the ground you lose.</p>
        <div class="controls">
          <span><kbd>WASD</kbd>walk</span>
          <span><kbd>Space</kbd>jump</span>
          <span><kbd>LMB</kbd>break</span>
          <span><kbd>RMB</kbd>plant</span>
          <span><kbd>1–4</kbd>hotbar</span>
          <span><kbd>Esc</kbd>pause</span>
        </div>
        <button class="cta" id="btnStart">Enter the garden</button>
        <div class="fineprint">Gather ${GOAL} embers · do not fall</div>
      </div>`);
    const start = this.screenEl.querySelector('#btnStart');
    start.addEventListener('click', () => onStart());
    return start;
  }

  showPause({ embers, onResume, onRestart }) {
    this.screen('pause', `
      <div class="panel">
        <div class="title-mark">paused</div>
        <h2>The garden waits</h2>
        <p class="lede">${embers} / ${GOAL} embers gathered. The rot keeps its own time while you stand still.</p>
        <div class="buttons">
          <button class="cta" id="btnResume">Resume</button>
          <button class="cta ghost" id="btnRestart">Start over</button>
        </div>
        <div class="fineprint">click Resume to take the mouse again</div>
      </div>`);
    this.screenEl.querySelector('#btnResume').addEventListener('click', () => onResume());
    this.screenEl.querySelector('#btnRestart').addEventListener('click', () => onRestart());
  }

  showFall({ embers, blooms, seconds, onRestart }) {
    this.screen('fail', `
      <div class="panel">
        <div class="title-mark">the void keeps what it catches</div>
        <h2 class="fail">The island let you go</h2>
        <p class="lede">You slipped past the roots. Somewhere above, the beacon is still dark.</p>
        <div class="stat-row">
          <div class="stat"><b>${embers}</b><span>embers</span></div>
          <div class="stat"><b>${blooms}</b><span>blooms cut</span></div>
          <div class="stat"><b>${seconds}s</b><span>aloft</span></div>
        </div>
        <div class="buttons"><button class="cta" id="btnRetry">Grow again</button></div>
        <div class="fineprint">or press R</div>
      </div>`);
    this.screenEl.querySelector('#btnRetry').addEventListener('click', () => onRestart());
  }

  showWin({ embers, blooms, seconds, onRestart }) {
    this.screen('win', `
      <div class="panel">
        <div class="title-mark">the beacon takes the light</div>
        <h2 class="win">The garden wakes</h2>
        <p class="lede">Fifteen embers burn in the beacon, and Rootrise answers with a dawn of its own.</p>
        <div class="stat-row">
          <div class="stat"><b>${embers}</b><span>embers</span></div>
          <div class="stat"><b>${blooms}</b><span>blooms cut</span></div>
          <div class="stat"><b>${seconds}s</b><span>aloft</span></div>
        </div>
        <div class="buttons"><button class="cta" id="btnAgain">Rise again</button></div>
        <div class="fineprint">or press R</div>
      </div>`);
    this.screenEl.querySelector('#btnAgain').addEventListener('click', () => onRestart());
  }
}
