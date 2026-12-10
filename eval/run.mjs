// Commute app eval: runs typed questions through the real index.html code with live BART + OSRM data
// and checks every plan. Usage: node eval/run.mjs [filter]   (exit code 1 if any case fails)
// Places come from SETUP-LINK.txt (git-ignored) or the COMMUTE_SETUP env var (a setup link).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const dir = path.dirname(new URL(import.meta.url).pathname), root = path.join(dir, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const setup = process.env.COMMUTE_SETUP || (fs.existsSync(path.join(root, 'SETUP-LINK.txt')) ? fs.readFileSync(path.join(root, 'SETUP-LINK.txt'), 'utf8') : '');
const token = (setup.match(/(?:import|s)=([A-Za-z0-9_-]+)/) || [])[1];
if (!token) { console.error('No setup link: create SETUP-LINK.txt or set COMMUTE_SETUP'); process.exit(2); }
const cases = JSON.parse(fs.readFileSync(path.join(dir, 'cases.json'), 'utf8')).filter(c => !process.argv[2] || c.q.includes(process.argv[2]));

// ---- minimal browser ----
function el() { const e = { value: '', innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {},
  classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, setAttribute() {}, scrollIntoView() {},
  showModal() {}, close() {}, focus() {}, blur() {}, closest() { return null }, appendChild() {} }; return e; }
function makeWindow(hash) {
  const els = new Map(), store = new Map(), toasts = [];
  const document = { querySelector: s => (els.has(s) || els.set(s, el()), els.get(s)), querySelectorAll: () => [],
    getElementById: id => document.querySelector('#' + id), createElement: el, head: el(), visibilityState: 'hidden', addEventListener() {} };
  const w = { document, toasts, console: { log() {}, warn() {}, error: (...a) => toasts.push('ERR ' + a.join(' ')) },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    location: { hash, pathname: '/commute-app/', origin: 'https://example.test', protocol: 'http:' },
    history: { replaceState() {} }, navigator: {}, matchMedia: () => ({ matches: true }), CSS: { escape: s => s },
    setTimeout: (f, ms) => (ms ? 0 : (f(), 0)), clearTimeout() {}, setInterval() { return 0 },
    fetch, URL, Date, Math, JSON, Promise, Map, Set, Array, Object, String, Number, RegExp, Intl, Error,
    atob, btoa, escape, unescape, encodeURIComponent, decodeURIComponent, isNaN, parseFloat, parseInt };
  w.window = w; w.self = w; w.globalThis = w;
  vm.createContext(w);
  vm.runInContext(code.replace(/\}\s*$/, ';globalThis.__t={parseAsk,plan,S,fav,get mode(){return mode}};}'), w);
  return w;
}

// ---- checks ----
const fmt = d => d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
const ymd = d => d.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
function expectedDay(c) { if (!c.day) return null; const d = new Date(); d.setDate(d.getDate() + parseInt(c.day)); return ymd(d); }

let failed = 0;
for (const c of cases) {
  const w = makeWindow('#import=' + token), t = w.__t, problems = [];
  await new Promise(r => setTimeout(r, 50));
  t.parseAsk(c.q);
  const mode = t.mode, wt = w.document.querySelector('#whenTime').value, wd = w.document.querySelector('#whenDate').value;
  if (c.mode && mode !== c.mode) problems.push(`mode ${mode}, want ${c.mode}`);
  if (c.time && wt !== c.time) problems.push(`time ${wt}, want ${c.time}`);
  const eday = expectedDay(c); if (eday && wd !== eday) problems.push(`date ${wd}, want ${eday}`);
  await t.plan();
  const status = w.document.querySelector('#status').textContent, res = w.document.querySelector('#results').innerHTML;
  const lp = w.__lastPlan, top = lp?.opts?.top || [];
  if (/Couldn't reach|Add an address|Pick where/.test(res + status)) problems.push('error shown: ' + (res + status).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120));
  if (top.length < (c.minOptions || 1)) problems.push(`${top.length} options, want ≥${c.minOptions || 1}`);
  const when = lp?.when;
  for (const o of top) {
    const tag = `[${o.title} ${fmt(o.leave)}]`;
    if (when && mode === 'leave' && o.leave < new Date(when - 60000)) problems.push(`${tag} leaves before ${fmt(when)}`);
    if (when && mode === 'arrive' && o.arrive > when) problems.push(`${tag} arrives ${fmt(o.arrive)}, after ${fmt(when)}`);
    if (when && mode !== 'now' && ymd(o.leave) !== ymd(when)) problems.push(`${tag} on ${ymd(o.leave)}, asked ${ymd(when)}`);
    if (o.total < 10 || o.total > 180) problems.push(`${tag} total ${o.total} min`);
    o.segs.forEach((s, i) => { if (s.b < s.a) problems.push(`${tag} step ${i} ends before it starts`);
      const n = o.segs[i + 1]; if (n && n.a < new Date(s.b - 60000)) problems.push(`${tag} step ${i + 1} starts before step ${i} ends`); });
  }
  // a park-and-ride with far more driving than the closest one must buy real time (≥8 min) to be shown
  const pnr = top.filter(o => o.kind === 'pnr'), dmin = o => o.segs.filter(s => s.k === 'drive').reduce((t, s) => t + (s.b - s.a) / 60000, 0);
  const all = lp?.opts?.all?.filter(o => o.kind === 'pnr') || [], closest = all.length ? Math.min(...all.map(dmin)) : 0;
  for (const o of pnr) if (dmin(o) - closest > 20) {
    const near = all.filter(x => dmin(x) - closest <= 10), gain = mode === 'arrive' ? (o.leave - Math.max(...near.map(x => x.leave))) / 60000 : (Math.min(...near.map(x => x.arrive)) - o.arrive) / 60000;
    if (near.length && gain < 8) problems.push(`[${o.title} ${fmt(o.leave)}] drives ${Math.round(dmin(o) - closest)} extra min to save ${Math.round(gain)} min`);
  }
  // preferred stations (Settings): the top pick should board/alight there unless the case says otherwise
  if (c.pref && top[0]) {
    const f = t.fav(w.__lastPlan.from.id), to = t.fav(w.__lastPlan.to.id), legs = top[0].trip?.legs || [];
    const o = legs[0]?.o, d = legs[legs.length - 1]?.d, want = [f.stn, to.stn];
    if (!legs.length) problems.push('top pick has no train');
    else { if (want[0] && o !== want[0]) problems.push(`top pick boards at ${o}, preferred ${want[0]}`); if (want[1] && d !== want[1]) problems.push(`top pick gets off at ${d}, preferred ${want[1]}`); }
  }
  if (when && top.length && mode === 'leave') { const gap = (Math.min(...top.map(o => o.leave)) - when) / 60000; if (gap > 45) problems.push(`first option leaves ${Math.round(gap)} min after asked time`); }
  if (when && top.length && mode === 'arrive') { const gap = (when - Math.max(...top.map(o => o.arrive))) / 60000; if (gap > 45) problems.push(`best option arrives ${Math.round(gap)} min early`); }
  w.toasts.filter(x => x.startsWith('ERR')).forEach(x => problems.push(x.slice(0, 120)));
  const ok = !problems.length; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.q}\n      ${status.replace(/\s+/g, ' ')}`);
  for (const o of top) console.log(`      · ${o.title.padEnd(24)} leave ${fmt(o.leave).padEnd(14)} arrive ${fmt(o.arrive).padEnd(14)} ${o.total} min`);
  for (const p of problems) console.log(`      ✗ ${p}`);
}
console.log(`\n${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
