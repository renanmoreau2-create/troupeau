/* TROUPEAU — moteur de jeu (un seul téléphone, sans serveur) */
(() => {
'use strict';
const C = window.TROUPEAU_CARDS;
const $app = document.getElementById('app');

/* ---------- Stockage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('tp_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('tp_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('tp_' + k); } catch (e) {} }
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rand = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/« /g, '«&nbsp;').replace(/ ([»?!:;])/g, '&nbsp;$1');

/* Pioche sans répétition, mémorisée d'une partie à l'autre */
function draw(key) {
  const len = C[key].length;
  let d = store.get('deck_' + key, null);
  if (!d || d.len !== len || d.pos >= len) d = { len, pos: 0, order: shuffle([...Array(len).keys()]) };
  const i = d.order[d.pos++];
  store.set('deck_' + key, d);
  return C[key][i];
}

/* ---------- Configuration ---------- */
const DEFAULT_NAMES = ['Les Laineux', 'Les Tondus', 'Les Bêlants', 'Les Moutons Noirs'];
const COLORS = ['#ff5b4f', '#3f7cf0', '#22a861', '#8e5cf0'];
let cfg = Object.assign({ mode: 'equipes', nTeams: 2, names: DEFAULT_NAMES.slice(), target: 10, think: 15, events: true, sound: true, trio: ['Joueur 1', 'Joueur 2', 'Joueur 3'] }, store.get('cfg', {}));
const saveCfg = () => store.set('cfg', cfg);
let G = store.get('game', null);
const save = () => store.set('game', G);

const TYPES = {
  agneau:   { label: 'Agneau',  pts: 1, cls: 't-agneau',  hint: 'Tous la même réponse.' },
  dilemmes: { label: 'Dilemme', pts: 1, cls: 't-dilemme', hint: 'Choisissez tous la même option.' },
  brebis:   { label: 'Brebis',  pts: 2, cls: 't-brebis',  hint: 'Tous la même réponse.' },
  chiffres: { label: 'Chiffre', pts: 2, cls: 't-chiffre', hint: 'Répondez tous le même nombre.' },
  belier:   { label: 'Bélier',  pts: 3, cls: 't-belier',  hint: 'Tous la même réponse. Bon courage.' },
  eclairs:  { label: 'Éclair',  pts: 2, cls: 't-eclair',  hint: '4 thèmes, du tac au tac.' }
};
const EVENTS = {
  double:    { title: 'Double ou rien', text: 'Cette carte vaut le double de points.' },
  choix:     { title: 'Le loup choisit', text: 'L’équipe adverse choisit votre thème parmi trois.' },
  mime:      { title: 'Bouche cousue', text: 'Interdit de parler : répondez en mimant, tous en même temps.' },
  chrono:    { title: 'Chrono', text: 'Pas le temps de réfléchir : 3 secondes.' },
  lettre:    { title: 'Lettre imposée', text: 'Votre réponse doit commencer par une lettre imposée.' },
  razzia:    { title: 'Razzia', text: 'Réussissez et l’équipe en tête perd 1 point.' },
  transfert: { title: 'Mouton prêté', text: 'Choisissez un joueur adverse : il répond avec vous pour cette carte.' },
  general:   { title: 'Troupeau général', text: 'Toutes les équipes répondent au même thème. Chaque équipe synchro gagne 1 point.' }
};
const THEME_EVENTS = ['double', 'choix', 'mime', 'chrono', 'lettre', 'razzia', 'transfert', 'general'];
const SAFE_EVENTS = ['double', 'choix', 'chrono', 'razzia', 'transfert'];

/* ---------- Son & vibration ---------- */
let actx = null;
function ac() { if (!cfg.sound) return null; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch (e) { return null; } }
function tone(f, d = 0.12, type = 'sine', vol = 0.2, delay = 0) {
  const a = ac(); if (!a) return; const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.03);
}
function bleat() {
  const a = ac(); if (!a) return; const t = a.currentTime;
  const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(), f = a.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(430, t); o.frequency.linearRampToValueAtTime(350, t + 0.65);
  lfo.frequency.value = 12; lg.gain.value = 30; lfo.connect(lg).connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.1;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.05); g.gain.setValueAtTime(0.32, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
  o.connect(f).connect(g).connect(a.destination); o.start(t); lfo.start(t); o.stop(t + 0.8); lfo.stop(t + 0.8);
}
const sfx = {
  tick: () => tone(700, 0.07, 'square', 0.07),
  count: () => tone(520, 0.15, 'triangle', 0.25),
  go: () => bleat(),
  ok: () => { tone(523, 0.12, 'triangle', 0.22); tone(659, 0.12, 'triangle', 0.22, 0.1); tone(784, 0.25, 'triangle', 0.22, 0.2); },
  ko: () => { tone(300, 0.2, 'sawtooth', 0.12); tone(190, 0.4, 'sawtooth', 0.12, 0.18); },
  bank: () => { tone(880, 0.08, 'sine', 0.18); tone(1175, 0.18, 'sine', 0.18, 0.08); },
  event: () => { tone(196, 0.3, 'triangle', 0.22); tone(294, 0.3, 'triangle', 0.22, 0.15); tone(233, 0.6, 'triangle', 0.22, 0.32); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.22, i * 0.13)); setTimeout(bleat, 650); }
};
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------- Rendu ---------- */
let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t; };
function clearTimers() { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; }
let current = null;
function show(fn, ...args) { current = () => fn(...args); clearTimers(); fn(...args); }
function render(html, cls = '') { $app.className = 'app ' + cls; $app.innerHTML = html; window.scrollTo(0, 0); }

const SHEEP_PATH = '<circle cx="34" cy="46" r="19"/><circle cx="56" cy="34" r="21"/><circle cx="80" cy="38" r="19"/><circle cx="92" cy="58" r="17"/><circle cx="48" cy="64" r="19"/><circle cx="74" cy="66" r="19"/>';
function sheep(cls = '', wool = '#fff') {
  return `<svg class="sheep ${cls}" viewBox="0 0 120 108" aria-hidden="true">
  <g fill="#1d1836"><rect x="46" y="76" width="8" height="22" rx="4"/><rect x="74" y="76" width="8" height="22" rx="4"/></g>
  <g fill="#1d1836" stroke="#1d1836" stroke-width="9">${SHEEP_PATH}</g>
  <g fill="${wool}">${SHEEP_PATH}</g>
  <ellipse cx="20" cy="44" rx="10" ry="5.5" fill="#1d1836" transform="rotate(-25 20 44)"/>
  <ellipse cx="62" cy="40" rx="10" ry="5.5" fill="#1d1836" transform="rotate(25 62 40)"/>
  <ellipse cx="40" cy="56" rx="17" ry="21" fill="#1d1836"/>
  <circle cx="33" cy="52" r="5.5" fill="#fff"/><circle cx="47" cy="52" r="5.5" fill="#fff"/>
  <circle cx="34" cy="53" r="2.6" fill="#1d1836"/><circle cx="48" cy="53" r="2.6" fill="#1d1836"/>
  <ellipse cx="40" cy="68" rx="5" ry="2.5" fill="#ff8fa3"/></svg>`;
}
const icon = {
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
  wolf: '<svg viewBox="0 0 64 64"><path d="M10 8l12 14h20L54 8l-2 24c0 14-9 24-20 24S12 46 12 32z" fill="#1d1836"/><path d="M22 34l6 3M42 34l-6 3" stroke="#ffc83d" stroke-width="4" stroke-linecap="round"/><path d="M26 46l6 4 6-4" fill="none" stroke="#fff6e6" stroke-width="3" stroke-linecap="round"/></svg>'
};
function dots(n, cls = '') { return `<span class="dots ${cls}">${Array.from({ length: n }, () => '<i></i>').join('')}</span>`; }
const topbar = (extra = '') => `<header class="top"><button class="icon-btn" data-a="menu" aria-label="Menu">${icon.menu}</button>${extra}</header>`;

function scoreboard() {
  if (!G) return '';
  if (G.mode === 'trio') {
    return `<div class="board">${G.players.map((p, i) => `<div class="chip ${i === G.berger ? 'on' : ''}"><b>${esc(p.name)}</b><span class="pen">${Array.from({ length: 5 }, (_, k) => `<i class="${k < p.pen ? 'f' : ''}"></i>`).join('')}</span></div>`).join('')}</div>`;
  }
  return `<div class="board">${G.teams.map((t, i) => `<div class="chip ${i === G.active ? 'on' : ''}" style="--c:${t.color}"><b>${esc(t.name)}</b><span class="sc">${t.score}<small>/${G.target}</small></span></div>`).join('')}</div>`;
}
const reader = () => G.teams[(G.active + 1) % G.teams.length];

/* ---------- Écrans ---------- */
function screenHome() {
  const resume = G && !G.over;
  render(`
  <div class="home">
    <div class="hero">${sheep('bob')}${sheep('bob b2', '#ffe9b8')}${sheep('bob b3', '#ffd0d0')}</div>
    <h1 class="logo">TROU<span>PEAU</span></h1>
    <p class="tag">Pensez pareil. Gagnez ensemble.</p>
    <div class="stack">
      <button class="btn big sun" data-a="setup">Nouvelle partie</button>
      ${resume ? '<button class="btn" data-a="resume">Reprendre la partie</button>' : ''}
      <button class="btn ghost" data-a="rules">Règles du jeu</button>
    </div>
    <p class="foot">652 cartes · 3 à 12 joueurs · un seul téléphone</p>
  </div>`, 'bg-home');
}

function seg(name, options, value) {
  return `<div class="seg">${options.map(([v, l]) => `<button class="${String(v) === String(value) ? 'on' : ''}" data-a="set" data-v="${name}:${v}">${l}</button>`).join('')}</div>`;
}
function screenSetup() {
  const teamInputs = cfg.mode === 'equipes'
    ? `<label class="lbl">Équipes (2 ou 3 joueurs chacune)</label>${seg('nTeams', [[2, '2'], [3, '3'], [4, '4']], cfg.nTeams)}
       <div class="names">${Array.from({ length: cfg.nTeams }, (_, i) => `<div class="name" style="--c:${COLORS[i]}"><i></i><input data-name="${i}" maxlength="18" value="${esc(cfg.names[i] || DEFAULT_NAMES[i])}"></div>`).join('')}</div>
       <label class="lbl">Points pour gagner</label>${seg('target', [[7, '7'], [10, '10'], [15, '15']], cfg.target)}
       <label class="lbl">Événements du loup</label>${seg('events', [[true, 'Activés'], [false, 'Désactivés']], cfg.events)}`
    : `<label class="lbl">Les 3 joueurs (dans le sens des aiguilles d’une montre)</label>
       <div class="names">${cfg.trio.map((n, i) => `<div class="name" style="--c:${COLORS[i]}"><i></i><input data-trio="${i}" maxlength="18" value="${esc(n)}"></div>`).join('')}</div>`;
  render(`
  <header class="top"><button class="icon-btn" data-a="home" aria-label="Retour">${icon.cross}</button><h2>Nouvelle partie</h2></header>
  <div class="panel">
    <label class="lbl">Mode</label>${seg('mode', [['equipes', 'Équipes (4 à 12)'], ['trio', 'Trio (3 joueurs)']], cfg.mode)}
    ${teamInputs}
    <label class="lbl">Temps de réflexion</label>${seg('think', [[0, 'Libre'], [10, '10 s'], [15, '15 s'], [25, '25 s']], cfg.think)}
    <label class="lbl">Son</label>${seg('sound', [[true, 'Oui'], [false, 'Non']], cfg.sound)}
  </div>
  <div class="actions"><button class="btn big sun" data-a="start">C’est parti</button></div>`);
}

function screenWhoStarts() {
  render(`${topbar('<h2>Qui commence ?</h2>')}
  <div class="center">
    ${sheep('xl')}
    <p class="lead">L’équipe dont un joueur ressemble le plus à un berger commence.</p>
    <div class="stack">${G.teams.map((t, i) => `<button class="btn team" style="--c:${t.color}" data-a="first" data-v="${i}">${esc(t.name)}</button>`).join('')}
    <button class="btn ghost" data-a="first" data-v="r">Au hasard</button></div>
  </div>`);
}

function screenBet() {
  const t = G.teams[G.active], r = reader();
  render(`${topbar()}${scoreboard()}
  <div class="turn" style="--c:${t.color}">
    <p class="who">À vous,</p><h2 class="team-name">${esc(t.name)}</h2>
    ${G.pot > 0 ? `<div class="pot">En jeu : <b>${G.pot} pt${G.pot > 1 ? 's' : ''}</b> · série de ${G.streak}</div>` : ''}
    <p class="small">Choisissez votre mise, puis passez le téléphone à <b>${esc(r.name)}</b> : ils lisent le thème à voix haute et arbitrent.</p>
  </div>
  <div class="bets">
    <button class="bet t-agneau" data-a="bet" data-v="1"><span class="bt">Agneau</span>${dots(1)}<small>Facile · 1 pt</small></button>
    <button class="bet t-brebis" data-a="bet" data-v="2"><span class="bt">Brebis</span>${dots(2)}<small>Moyen · 2 pts</small></button>
    <button class="bet t-belier" data-a="bet" data-v="3"><span class="bt">Bélier</span>${dots(3)}<small>Corsé · 3 pts</small></button>
    <button class="bet t-eclair" data-a="bet" data-v="e"><span class="bt">Éclair ${icon.bolt}</span><small>4 thèmes chrono · 2 pts</small></button>
  </div>`);
}

function screenEvent() {
  const e = EVENTS[G.cur.ev];
  sfx.event(); buzz([80, 60, 80]);
  const extra = G.cur.ev === 'lettre' ? `<div class="letter">${G.cur.letter}</div>` : '';
  render(`<div class="event-screen">
    <div class="event-card pop">${icon.wolf}<p class="ev-k">Le loup rôde</p><h2>${e.title}</h2><p>${e.text}</p>${extra}</div>
    <div class="actions"><button class="btn big sun" data-a="afterEvent">${G.cur.ev === 'general' ? 'Lancer le thème' : 'Révéler la carte'}</button></div>
  </div>`, 'bg-dark');
}

function cardHTML(type, raw, pts, opts = {}) {
  const T = TYPES[type];
  const body = type === 'dilemmes'
    ? `<div class="dil"><span>${esc(raw[0])}</span><em>ou</em><span>${esc(raw[1])}</span></div>`
    : `<p class="theme">${esc(raw)}</p>`;
  return `<article class="card ${T.cls} ${opts.anim === false ? '' : 'flip'}">
    <div class="band"><span>${T.label}</span><span class="pts">${pts} pt${pts > 1 ? 's' : ''}</span></div>
    <div class="cbody">${body}</div>
    <div class="cfoot">${sheep('mini')}<small>${T.hint}</small></div>
  </article>`;
}
function banners() {
  const c = G.cur, out = [];
  if (c.ev === 'double') out.push('Double ou rien : points x2');
  if (c.ev === 'mime') out.push('Bouche cousue : réponse en mime');
  if (c.ev === 'lettre') out.push(`Lettre imposée : ${c.letter}`);
  if (c.ev === 'razzia') out.push('Razzia : l’équipe en tête perd 1 pt si vous réussissez');
  if (c.ev === 'transfert') out.push('Mouton prêté : un joueur adverse répond avec vous');
  if (c.ev === 'chrono') out.push('Chrono : 3 secondes');
  if (c.joker) out.push('Joker : un joueur annonce la première lettre de sa réponse');
  return out.map(b => `<div class="banner">${b}</div>`).join('');
}

function screenChoice() {
  const c = G.cur;
  render(`${topbar('<h2>Le loup choisit</h2>')}
  <p class="lead pad"><b>${esc(reader().name)}</b>, choisissez le thème le plus piégeux pour <b>${esc(G.teams[G.active].name)}</b>.</p>
  <div class="choices">${c.raws.map((r, i) => `<button class="choice ${TYPES[c.type].cls}" data-a="pick" data-v="${i}">${c.type === 'dilemmes' ? esc(r[0] + ' ou ' + r[1]) : esc(r)}</button>`).join('')}</div>`);
}

function thinkBar(sec, onEnd) {
  if (!sec) return '';
  later(onEnd, sec * 1000);
  for (let s = 3; s >= 1; s--) if (sec > s) later(sfx.tick, (sec - s) * 1000);
  return `<div class="bar"><i style="animation-duration:${sec}s"></i></div>`;
}

function screenCard() {
  const c = G.cur, t = G.teams[G.active];
  const think = c.ev === 'chrono' ? 3 : cfg.think;
  const canJoker = !c.joker && t.score >= 1 && ['agneau', 'brebis', 'belier'].includes(c.type) && c.ev !== 'mime';
  render(`${topbar(`<span class="pill" style="--c:${t.color}">${esc(t.name)} répond</span>`)}
  <div class="stage">${cardHTML(c.type, c.raw, c.pts)}</div>
  ${banners()}
  <p class="small pad">Réfléchissez en silence. Petite parlote tolérée (« Facile », « Vide ta tête »), aucun indice.</p>
  ${thinkBar(think, () => show(screenCountdown, screenJudge))}
  <div class="actions">
    <button class="btn big sun" data-a="go">Prêts ! 1, 2, 3</button>
    ${canJoker ? '<button class="btn ghost" data-a="joker">Joker : sacrifier 1 pt pour une première lettre</button>' : ''}
  </div>`);
}

function screenCountdown(next) {
  render(`<div class="count"><span id="cnt">1</span></div>`, 'bg-sun');
  const el = () => document.getElementById('cnt');
  sfx.count(); buzz(40);
  later(() => { el().textContent = '2'; el().className = 're'; sfx.count(); buzz(40); }, 750);
  later(() => { el().textContent = '3'; el().className = 're2'; sfx.count(); buzz(40); }, 1500);
  later(() => { el().textContent = 'BÊÊÊ !'; el().className = 'bee'; sfx.go(); buzz(150); }, 2250);
  later(() => show(next), 3100);
}

function screenJudge() {
  const c = G.cur;
  render(`${topbar()}
  <div class="stage small-card">${cardHTML(c.type, c.raw, c.pts, { anim: false })}</div>
  ${banners()}
  <h2 class="q">Tout le troupeau a dit la même chose ?</h2>
  <div class="duo">
    <button class="btn huge ok" data-a="ok">${icon.check}Synchro</button>
    <button class="btn huge ko" data-a="ko">${icon.cross}Raté</button>
  </div>`);
}

function screenSuccess(msg) {
  const t = G.teams[G.active];
  const wins = t.score + G.pot >= G.target;
  render(`${topbar()}${scoreboard()}
  <div class="center">
    <div class="burst pop">+${G.cur.pts}</div>
    <h2>Synchro !</h2>
    ${msg ? `<p class="note">${msg}</p>` : ''}
    <div class="pot big">En jeu : <b>${G.pot} pt${G.pot > 1 ? 's' : ''}</b></div>
    <p class="small">${wins ? 'Encaissez maintenant et vous gagnez la partie.' : `Encaissez pour sécuriser, ou tentez une autre carte : un raté et vous perdez les ${G.pot} pts en jeu.`}</p>
  </div>
  <div class="actions">
    <button class="btn big ok" data-a="bank">Encaisser ${G.pot} pt${G.pot > 1 ? 's' : ''}</button>
    <button class="btn big danger" data-a="risk">Tenter une autre carte</button>
  </div>`, 'bg-ok');
}

function screenFail(lost, why) {
  render(`${topbar()}${scoreboard()}
  <div class="center">
    ${sheep('xl sad', '#d9d4e8')}
    <h2>${why || 'Mouton égaré !'}</h2>
    <p class="lead">${lost ? `Les ${lost} pts en jeu sont perdus.` : 'La carte sort du jeu.'}</p>
  </div>
  <div class="actions"><button class="btn big sun" data-a="next">Équipe suivante</button></div>`, 'bg-ko');
}

/* Éclair */
function screenEclairIntro() {
  render(`${topbar()}
  <div class="stage">${cardHTML('eclairs', 'Quatre débuts de phrase à compléter (« Laurel et… »). Pas de 1, 2, 3 : répondez en chœur, du tac au tac.', G.cur.pts)}</div>
  <p class="small pad"><b>${esc(reader().name)}</b> lit chaque début à voix haute. Le sablier dure 5 secondes, puis c’est le lecteur qui juge. Articulez bien !</p>
  <div class="actions"><button class="btn big sun" data-a="eclairGo">Go !</button></div>`);
}
function screenEclair(i) {
  const c = G.cur;
  render(`<div class="eclair">
    <div class="eprog">${[0, 1, 2, 3].map(k => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"></i>`).join('')}</div>
    <p class="theme big pop">${esc(c.raw[i])}</p>
    <div class="bar fast"><i style="animation-duration:5s"></i></div>
    <p class="late-msg">Temps écoulé : à vous de juger</p>
    <div class="duo">
      <button class="btn huge ok" data-a="eclairOk" data-v="${i}">${icon.check}Synchro</button>
      <button class="btn huge ko" data-a="ko">${icon.cross}Raté</button>
    </div></div>`, 'bg-eclair');
  later(() => { const e = document.querySelector('.eclair'); if (e) e.classList.add('late'); tone(240, 0.35, 'square', 0.1); buzz(200); }, 5000);
}

/* Troupeau général */
function screenGeneral() {
  render(`${topbar('<h2>Troupeau général</h2>')}
  <div class="stage">${cardHTML('agneau', G.cur.raw, 1)}</div>
  <p class="small pad">Toutes les équipes répondent en même temps, chacune pour soi. <b>${esc(reader().name)}</b> lit.</p>
  <div class="actions"><button class="btn big sun" data-a="genGo">1, 2, 3</button></div>`);
}
function screenGeneralJudge() {
  render(`${topbar('<h2>Qui était synchro ?</h2>')}
  <p class="lead pad">Cochez les équipes dont tous les joueurs ont dit la même chose.</p>
  <div class="stack pad">${G.teams.map((t, i) => `<button class="btn toggle ${G.gen[i] ? 'on' : ''}" style="--c:${t.color}" data-a="genT" data-v="${i}">${esc(t.name)}</button>`).join('')}</div>
  <div class="actions"><button class="btn big sun" data-a="genDone">Valider</button></div>`);
}

/* Fin */
function screenWin(idx) {
  G.over = true; save();
  const w = G.teams[idx];
  const rank = G.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score);
  sfx.win(); buzz([100, 50, 100, 50, 300]);
  render(`<canvas id="confetti"></canvas>
  <div class="center win">
    <div class="crown">${sheep('xl bob', '#ffe9b8')}</div>
    <p class="who">Le troupeau gagnant</p>
    <h1 class="team-name" style="--c:${w.color}">${esc(w.name)}</h1>
    <table class="stats"><tr><th></th><th>Pts</th><th>Synchro</th><th>Ratés</th><th>Série max</th></tr>
    ${rank.map(t => `<tr><td><i style="background:${t.color}"></i>${esc(t.name)}</td><td>${t.score}</td><td>${t.ok}</td><td>${t.ko}</td><td>${t.best}</td></tr>`).join('')}</table>
  </div>
  <div class="actions"><button class="btn big sun" data-a="rematch">Revanche</button><button class="btn ghost" data-a="home">Menu principal</button></div>`, 'bg-win');
  confetti();
}

/* Trio */
function screenTrioTurn() {
  const b = G.players[G.berger], o = G.players.filter((_, i) => i !== G.berger);
  render(`${topbar()}${scoreboard()}
  <div class="turn"><p class="who">Berger</p><h2 class="team-name">${esc(b.name)}</h2>
  <p class="small">Il lit le thème à <b>${esc(o[0].name)}</b> et <b>${esc(o[1].name)}</b>. S’ils disent la même chose, le Berger prend une pénalité. 5 pénalités et c’est perdu.</p>
  ${G.pot ? `<div class="pot">Pénalités en jeu : <b>${G.pot}</b></div>` : ''}</div>
  <div class="actions"><button class="btn big sun" data-a="trioDraw">Piocher une carte</button></div>`);
}
function screenTrioCard() {
  const c = G.cur;
  render(`${topbar('<span class="pill">Trio</span>')}
  <div class="stage">${cardHTML(c.type, c.raw, 1).replace(/<span class="pts">.*?<\/span>/, '<span class="pts">1 pénalité</span>')}</div>
  ${thinkBar(cfg.think, () => show(screenCountdown, screenTrioJudge))}
  <div class="actions"><button class="btn big sun" data-a="trioGo">Prêts ! 1, 2, 3</button></div>`);
}
function screenTrioJudge() {
  render(`${topbar()}<h2 class="q">Même réponse ?</h2>
  <div class="duo"><button class="btn huge ok" data-a="trioOk">${icon.check}Même</button><button class="btn huge ko" data-a="trioKo">${icon.cross}Différent</button></div>`);
}
function screenTrioChoice() {
  const b = G.players[G.berger];
  const lose = b.pen + G.pot >= 5;
  render(`${topbar()}${scoreboard()}
  <div class="center"><div class="burst pop">+1</div><h2>Synchro contre le Berger !</h2>
  <div class="pot big">Pénalités en jeu : <b>${G.pot}</b></div>
  <p class="small">${lose ? `S’arrêter maintenant fait perdre ${esc(b.name)}.` : 'Arrêtez-vous pour lui infliger, ou tentez une autre carte. Un raté et il ne prend rien.'}</p></div>
  <div class="actions"><button class="btn big ok" data-a="trioStop">S’arrêter : ${esc(b.name)} prend ${G.pot}</button><button class="btn big danger" data-a="trioRisk">Tenter une autre carte</button></div>`, 'bg-ok');
}
function screenTrioEnd() {
  G.over = true; save();
  const l = G.players.find(p => p.pen >= 5), w = G.players.filter(p => p !== l);
  sfx.win();
  render(`<canvas id="confetti"></canvas><div class="center win">${sheep('xl sad', '#d9d4e8')}
  <h2>${esc(l.name)} perd la partie</h2><p class="lead"><b>${esc(w[0].name)}</b> et <b>${esc(w[1].name)}</b> sont déclarés vainqueurs.</p></div>
  <div class="actions"><button class="btn big sun" data-a="rematch">Revanche</button><button class="btn ghost" data-a="home">Menu principal</button></div>`, 'bg-win');
  confetti();
}

function screenMenu() {
  render(`<header class="top"><button class="icon-btn" data-a="back" aria-label="Fermer">${icon.cross}</button><h2>Pause</h2></header>
  <div class="center"><div class="stack">
    <button class="btn big sun" data-a="back">Reprendre</button>
    <button class="btn" data-a="rules">Règles</button>
    <button class="btn" data-a="soundToggle">Son : ${cfg.sound ? 'oui' : 'non'}</button>
    <button class="btn ghost" data-a="home">Menu principal</button>
    <button class="btn ghost danger-t" data-a="quit">Abandonner la partie</button>
  </div></div>`);
}

function screenRules() {
  render(`<header class="top"><button class="icon-btn" data-a="back" aria-label="Retour">${icon.cross}</button><h2>Règles</h2></header>
  <div class="rules">
    <h3>Le but</h3><p>Penser comme vos coéquipiers. Un thème est lu, chacun réfléchit en silence, puis tout le monde répond <b>en même temps</b> après « 1, 2, 3 ». Même réponse : vous marquez. Sinon : raté.</p>
    <h3>Les équipes</h3><p>De 4 à 12 joueurs, en équipes de 2 ou 3. Une équipe plus nombreuse que les autres dispense un de ses joueurs juste avant de répondre.</p>
    <h3>Votre tour</h3><p>1. Choisissez votre mise : <b>Agneau</b> (1 pt, facile, parfois un dilemme), <b>Brebis</b> (2 pts, parfois un nombre), <b>Bélier</b> (3 pts, corsé) ou <b>Éclair</b> (2 pts).<br>2. L’équipe suivante lit le thème à voix haute et arbitre.<br>3. Réussi : les points s’ajoutent à votre cagnotte. Vous pouvez <b>encaisser</b> (le tour passe) ou <b>tenter</b> une nouvelle carte. Un raté fait perdre toute la cagnotte du tour.</p>
    <h3>Éclair</h3><p>Quatre associations à compléter du tac au tac (« Laurel et… », « Sel et… »), sans décompte. Un sablier de 5 secondes met la pression ; à la fin, le lecteur juge : synchro ou raté. Les quatre réussies : 2 pts.</p>
    <h3>Joker</h3><p>Sacrifiez 1 point déjà encaissé : un joueur annonce la première lettre du mot qu’il s’apprête à dire. Interdit sur les dilemmes et les nombres.</p>
    <h3>Le loup rôde</h3><p>Parfois, un événement surgit : Double ou rien, Le loup choisit (l’adversaire choisit votre thème parmi trois), Bouche cousue (réponse mimée), Chrono, Lettre imposée, Razzia (vous volez 1 pt à l’équipe en tête), Mouton prêté (un adversaire joue avec vous) ou Troupeau général (toutes les équipes jouent).</p>
    <h3>La parlote</h3><p>Une petite parlote est tolérée entre coéquipiers (« Facile », « Vide ta tête », « Mode troupeau »). Jamais d’indice.</p>
    <h3>Fin de partie</h3><p>La première équipe à atteindre le score choisi (7, 10 ou 15) gagne.</p>
    <h3>Mode Trio</h3><p>Un joueur est le Berger et lit un thème aux deux autres. S’ils disent la même chose, le Berger prend une pénalité, et ils peuvent s’arrêter ou tenter une carte de plus. Un raté annule les pénalités en jeu. Le Berger passe ensuite au joueur à sa gauche. Le premier à 5 pénalités perd.</p>
  </div>`);
}

/* ---------- Logique ---------- */
function prepareCard(bet) {
  let type = bet === '1' ? (Math.random() < 0.25 ? 'dilemmes' : 'agneau')
           : bet === '2' ? (Math.random() < 0.25 ? 'chiffres' : 'brebis')
           : bet === '3' ? 'belier' : 'eclairs';
  let ev = null;
  if (cfg.events && type !== 'eclairs' && !G.lastEvent && Math.random() < 0.2) {
    ev = rand(['dilemmes', 'chiffres'].includes(type) ? SAFE_EVENTS : THEME_EVENTS);
    if (ev === 'transfert' && G.teams.length < 2) ev = 'double';
  }
  G.lastEvent = !!ev;
  const c = { type, ev, joker: false, pts: TYPES[type].pts * (ev === 'double' ? 2 : 1) };
  if (ev === 'general') { c.type = 'agneau'; c.pts = 1; c.raw = draw('agneau'); }
  else if (ev === 'choix') { c.raws = [draw(type), draw(type), draw(type)]; c.raw = null; }
  else c.raw = draw(type);
  if (ev === 'lettre') c.letter = rand('ABCDEFGLMPRST'.split(''));
  G.cur = c; save();
}
function nextTeam() { G.active = (G.active + 1) % G.teams.length; G.pot = 0; G.streak = 0; G.cur = null; save(); show(screenBet); }
function fail(why) {
  const t = G.teams[G.active]; t.ko++;
  const lost = G.pot; G.pot = 0; G.streak = 0; save();
  sfx.ko(); buzz([60, 40, 160]);
  show(screenFail, lost, why);
}
function success() {
  const t = G.teams[G.active], c = G.cur;
  G.pot += c.pts; G.streak++; t.ok++; t.best = Math.max(t.best, G.streak);
  let msg = '';
  if (c.ev === 'razzia') {
    const others = G.teams.filter(x => x !== t && x.score > 0);
    if (others.length) { const lead = others.reduce((a, b) => (b.score > a.score ? b : a)); lead.score--; msg = `Razzia : ${esc(lead.name)} perd 1 point.`; }
  }
  save(); sfx.ok(); buzz(120);
  show(screenSuccess, msg);
}
function trioDraw() {
  const type = rand(['agneau', 'agneau', 'brebis', 'brebis', 'dilemmes', 'chiffres']);
  G.cur = { type, raw: draw(type) }; save(); show(screenTrioCard);
}
function trioNext() { G.berger = (G.berger + 1) % 3; G.pot = 0; save(); show(screenTrioTurn); }

const A = {
  home: () => show(screenHome),
  setup: () => show(screenSetup),
  rules: () => { if (!A._back) A._back = current; clearTimers(); screenRules(); },
  menu: () => { A._back = current; clearTimers(); screenMenu(); },
  back: () => { const b = A._back || (() => screenHome()); A._back = null; current = b; clearTimers(); b(); },
  soundToggle: () => { cfg.sound = !cfg.sound; saveCfg(); screenMenu(); },
  quit: () => { G = null; store.del('game'); show(screenHome); },
  resume: () => show(G.mode === 'trio' ? screenTrioTurn : screenBet),
  set: v => {
    const [k, val] = v.split(':');
    cfg[k] = val === 'true' ? true : val === 'false' ? false : isNaN(+val) ? val : +val;
    saveCfg(); show(screenSetup);
  },
  start: () => {
    if (cfg.mode === 'trio') {
      G = { mode: 'trio', players: cfg.trio.map((n, i) => ({ name: n.trim() || `Joueur ${i + 1}`, pen: 0 })), berger: Math.floor(Math.random() * 3), pot: 0, cur: null, over: false };
      save(); show(screenTrioTurn); return;
    }
    G = { mode: 'equipes', target: cfg.target, active: 0, pot: 0, streak: 0, lastEvent: false, cur: null, over: false,
      teams: Array.from({ length: cfg.nTeams }, (_, i) => ({ name: (cfg.names[i] || '').trim() || DEFAULT_NAMES[i], color: COLORS[i], score: 0, ok: 0, ko: 0, best: 0 })) };
    save(); show(screenWhoStarts);
  },
  first: v => { G.active = v === 'r' ? Math.floor(Math.random() * G.teams.length) : +v; save(); show(screenBet); },
  bet: v => {
    prepareCard(v);
    if (G.cur.ev) show(screenEvent);
    else show(v === 'e' ? screenEclairIntro : screenCard);
  },
  afterEvent: () => {
    const c = G.cur;
    if (c.ev === 'general') { G.gen = G.teams.map(() => false); show(screenGeneral); }
    else if (c.ev === 'choix') show(screenChoice);
    else show(screenCard);
  },
  pick: v => { G.cur.raw = G.cur.raws[+v]; save(); show(screenCard); },
  joker: () => { const t = G.teams[G.active]; if (t.score < 1) return; t.score--; G.cur.joker = true; save(); sfx.bank(); show(screenCard); },
  go: () => show(screenCountdown, screenJudge),
  ok: () => success(),
  ko: () => fail(),
  bank: () => {
    const t = G.teams[G.active]; t.score += G.pot; G.pot = 0; G.streak = 0; save(); sfx.bank();
    if (t.score >= G.target) show(screenWin, G.active); else nextTeam();
  },
  risk: () => show(screenBet),
  next: () => nextTeam(),
  eclairGo: () => show(screenEclair, 0),
  eclairOk: v => { const i = +v; sfx.tick(); if (i >= 3) success(); else show(screenEclair, i + 1); },
  genGo: () => show(screenCountdown, screenGeneralJudge),
  genT: v => { G.gen[+v] = !G.gen[+v]; screenGeneralJudge(); },
  genDone: () => {
    G.teams.forEach((t, i) => { if (G.gen[i]) t.score++; });
    G.cur = null; save(); sfx.bank();
    const winners = G.teams.map((t, i) => ({ t, i })).filter(x => x.t.score >= G.target).sort((a, b) => b.t.score - a.t.score);
    if (winners.length) show(screenWin, winners[0].i); else show(screenBet);
  },
  rematch: () => {
    if (G.mode === 'trio') { G.players.forEach(p => (p.pen = 0)); G.pot = 0; G.over = false; save(); show(screenTrioTurn); return; }
    G.teams.forEach(t => { t.score = 0; t.ok = 0; t.ko = 0; t.best = 0; }); G.pot = 0; G.streak = 0; G.over = false; G.active = (G.active + 1) % G.teams.length; save(); show(screenBet);
  },
  trioDraw: () => trioDraw(),
  trioGo: () => show(screenCountdown, screenTrioJudge),
  trioOk: () => { G.pot++; save(); sfx.ok(); buzz(120); show(screenTrioChoice); },
  trioKo: () => { const lost = G.pot; sfx.ko(); buzz([60, 40, 160]); G.pot = 0; save(); show(screenFailTrio, lost); },
  trioRisk: () => trioDraw(),
  trioStop: () => {
    const b = G.players[G.berger]; b.pen += G.pot; G.pot = 0; save(); sfx.bank();
    if (b.pen >= 5) show(screenTrioEnd); else trioNext();
  },
  trioNext: () => trioNext()
};
function screenFailTrio(lost) {
  render(`${topbar()}${scoreboard()}<div class="center">${sheep('xl')}<h2>Réponses différentes</h2>
  <p class="lead">${lost ? `Le Berger échappe à ${lost} pénalité${lost > 1 ? 's' : ''}.` : 'Le tour s’arrête.'}</p></div>
  <div class="actions"><button class="btn big sun" data-a="trioNext">Berger suivant</button></div>`, 'bg-ko');
}

/* ---------- Confettis ---------- */
function confetti() {
  const cv = document.getElementById('confetti'); if (!cv) return;
  const ctx = cv.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const cols = ['#ffc83d', '#ff5b4f', '#3f7cf0', '#22a861', '#8e5cf0', '#ffffff'];
  const P = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: -Math.random() * H, w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr, vy: (2 + Math.random() * 3) * dpr, vx: (Math.random() - 0.5) * 2 * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.2, c: rand(cols) }));
  let n = 0;
  const step = () => {
    if (!document.getElementById('confetti')) return;
    ctx.clearRect(0, 0, W, H);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; if (p.y > H && n < 240) p.y = -20; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
    if (++n < 420) requestAnimationFrame(step);
  };
  step();
}

/* ---------- Événements DOM ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const fn = A[b.dataset.a]; if (!fn) return;
  ac(); fn(b.dataset.v, b);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.name != null) { cfg.names[+el.dataset.name] = el.value; saveCfg(); }
  if (el.dataset.trio != null) { cfg.trio[+el.dataset.trio] = el.value; saveCfg(); }
});

show(screenHome);
if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname.endsWith('github.io')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
