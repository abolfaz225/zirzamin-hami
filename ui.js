import { CHARACTERS } from './config.js';

const $ = (id) => document.getElementById(id);
const fa = (n) => Math.round(n).toLocaleString('fa-IR');

export class UI {
  constructor(settings, handlers) {
    this.settings = settings;
    this.toastTimer = null;
    this.current = 'loading';
    document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => handlers.action(b.dataset.action)));
    document.querySelectorAll('[data-setting]').forEach((input) => {
      input.value = settings[input.dataset.setting];
      input.addEventListener('input', () => {
        const v = input.type === 'range' ? Number(input.value) : input.value;
        handlers.setting(input.dataset.setting, v);
      });
    });
    $('btn-pause').addEventListener('click', () => handlers.action('pause'));
    this.buildCharacters(handlers);
  }

  buildCharacters(handlers) {
    const list = $('character-list');
    const max = (k) => Math.max(...CHARACTERS.map((c) => c[k]));
    for (const c of CHARACTERS) {
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset.id = c.id;
      card.innerHTML = `<b>${c.name}</b><p>${c.description}</p>
        <div class="stat"><span>سلامتی</span><i style="width:${(c.health / max('health')) * 55}%"></i></div>
        <div class="stat"><span>سرعت</span><i style="width:${(c.speed / max('speed')) * 55}%"></i></div>`;
      card.addEventListener('click', () => { handlers.setting('character', c.id); this.selectCharacter(c.id); });
      list.appendChild(card);
    }
    this.selectCharacter(this.settings.character);
  }

  selectCharacter(id) {
    document.querySelectorAll('.card').forEach((el) => el.classList.toggle('selected', el.dataset.id === id));
  }

  show(name) {
    this.current = name;
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
    $('hud').hidden = !['game', 'pause'].includes(name);
  }

  setupHud(player, touch) {
    $('touch').hidden = !touch;
    $('ability-desktop').hidden = touch;
    $('hud-name').textContent = player.data.name;
    $('toast').textContent = '';
    $('prompt').textContent = '';
  }

  updateHud({ player, objective, prompt, compass }) {
    const ratio = player.health / player.data.health;
    $('health-fill').style.width = `${ratio * 100}%`;
    $('health-text').textContent = `سلامتی: ${fa(Math.ceil(player.health))} از ${fa(player.data.health)}`;
    $('key-status').textContent = player.hasKey ? '🔑 کلید: داری' : '🔑 کلید: نداری';
    $('key-status').classList.toggle('has', player.hasKey);
    $('objective').textContent = objective;
    $('prompt').textContent = prompt;
    const a = player.data.ability, wait = Math.ceil(player.cooldown);
    $('btn-ability').textContent = wait ? fa(wait) : a.name;
    $('btn-ability').classList.toggle('cooling', wait > 0);
    $('ability-desktop').textContent = `Q: ${a.name} ${wait ? `(${fa(wait)} ثانیه)` : '(آماده)'}`;
    const el = $('compass');
    el.hidden = !compass;
    if (compass) {
      el.style.transform = `rotate(${compass.angle}rad)`;
      el.querySelector('small').textContent = `${fa(compass.distance)} متر`;
    }
  }

  toast(text) {
    $('toast').textContent = text;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2500);
  }

  flashHurt() {
    $('hurt').classList.add('on');
    setTimeout(() => $('hurt').classList.remove('on'), 120);
  }

  winText(seconds, name) { $('win-text').textContent = `${name} در ${fa(seconds)} ثانیه فرار کرد.`; }
  error(text) { this.show('loading'); $('loading-text').textContent = text; }
}
