// Records the film takes for Gullpost Regatta from the packaged 0.5.0 build.
// Real headless Chrome, 1920x1080, every page recorded frame by frame (Chrome screencast, kept at 30 per second),
// plus the game's own sound (taken from the page's audio graph). Nothing is staged: two visitors really play.
// Run: node docs/film/capture.mjs <output folder>   (needs dist/extract-0.5.0 from `python tests/package_check.py --extract`)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { LIVE, boothFile } from './live.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(repo, 'tests', 'package.json'));
const { chromium } = require('playwright');
if (!process.argv[2]) throw new Error('Usage: node docs/film/capture.mjs <output folder>');
const out = path.resolve(process.argv[2]);
const extract = path.join(repo, 'dist', 'extract-0.5.0');
const ORIGIN = 'http://127.0.0.1:8765';
const VIEWER = 'http://127.0.0.1:8790';
const DROPS = [2000, 750, 2460, 950, 635, 3100, 2190, 2210]; // ms after each ferry appears (the same timing the tests use)
const NAMES = ['Breakwater', 'Old Lantern', 'Sunward Shoal', 'East Lock', 'Salt Wharf', 'Tern Channel', 'Signal Point', 'Outer Light'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// empty the output folder (not the folder itself: Windows refuses to delete a folder that a shell stands in)
fs.mkdirSync(out, { recursive: true });
for (const entry of fs.readdirSync(out)) fs.rmSync(path.join(out, entry), { recursive: true, force: true });

// A tiny viewer for repo files: large plain text that scrolls slowly, so the film shows the real files.
const viewerServer = http.createServer((req, res) => {
  const url = new URL(req.url, VIEWER);
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(import.meta.dirname, 'viewer.html')));
  }
  const file = path.resolve(repo, url.pathname.slice(1));
  if (!file.startsWith(repo) || !fs.existsSync(file)) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(fs.readFileSync(file));
}).listen(8790, '127.0.0.1');
const server = spawn('python', [path.join(extract, 'serve.py')], { cwd: extract, stdio: 'ignore', windowsHide: true });
await sleep(2000);

const AUDIO_HOOK = () => {
  const origConnect = AudioNode.prototype.connect;
  window.__streams = [];
  AudioNode.prototype.connect = function (dest, ...rest) {
    const result = origConnect.call(this, dest, ...rest);
    try {
      if (dest instanceof AudioDestinationNode) {
        const ctx = this.context;
        if (!ctx.__tap) { ctx.__tap = ctx.createMediaStreamDestination(); window.__streams.push(ctx.__tap.stream); }
        origConnect.call(this, ctx.__tap);
      }
    } catch { /* the game keeps its own sound path */ }
    return result;
  };
  window.__startRec = () => {
    const chunks = (window.__chunks = []);
    const mix = new AudioContext(); const dst = mix.createMediaStreamDestination();
    for (const s of window.__streams) mix.createMediaStreamSource(s).connect(dst);
    window.__rec = new MediaRecorder(dst.stream, { mimeType: 'audio/webm;codecs=opus' });
    window.__rec.ondataavailable = (e) => chunks.push(e.data);
    window.__rec.start(250);
  };
  window.__stopRec = () => new Promise((resolve) => {
    window.__rec.onstop = async () => {
      const bytes = new Uint8Array(await new Blob(window.__chunks).arrayBuffer());
      let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      resolve(btoa(s));
    };
    window.__rec.stop();
  });
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
await context.addInitScript(AUDIO_HOOK);
const outside = [];
await context.route('**/*', (route) => {
  const u = route.request().url();
  if (u.startsWith(ORIGIN + '/') || u.startsWith(VIEWER + '/')) return route.continue();
  outside.push(u); return route.abort('internetdisconnected');
});

await context.route(ORIGIN + '/booth.json', (route) => route.fulfill({ json: boothFile(extract) }));

const clock0 = Date.now();
const now = () => (Date.now() - clock0) / 1000;
const takes = {};

async function recorder(name, page) {
  const dir = path.join(out, 'frames', name);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const list = []; let last = -1; let n = 0;
  // Each picture keeps the time Chrome made it, not the time it came in. On a busy PC an older picture can come in late: it is left out.
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const t = metadata.timestamp - clock0 / 1000;
    if (t - last >= 1 / 30 - 0.002) {
      last = t; const file = path.join(dir, String(n++).padStart(6, '0') + '.jpg');
      fs.writeFileSync(file, Buffer.from(data, 'base64')); list.push([+t.toFixed(3), path.basename(file)]);
    }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 });
  takes[name] = { dir, list, cdp };
}
async function stopRecorder(name) {
  await takes[name].cdp.send('Page.stopScreencast').catch(() => {});
  fs.writeFileSync(path.join(out, name + '.frames.json'), JSON.stringify({ frames: takes[name].list }));
}

const board = await context.newPage();
await board.goto(ORIGIN + '/board.html');
const game = await context.newPage();
await game.goto(ORIGIN + '/');
await game.locator('#canvas').waitFor({ state: 'visible', timeout: 30000 });
await game.waitForFunction(() => document.documentElement.dataset.lease === 'active', null, { timeout: 8000 });
await game.mouse.move(960, 900);
await sleep(1500);
const pageErrors = [];
for (const p of [game, board]) p.on('pageerror', (e) => pageErrors.push(e.message));

// ---- take 1: both visitors, the board, the postcard page, practice (about 119 s) ----
const t0 = now();
await recorder('game', game);
await recorder('board', board);
await game.evaluate(() => window.__startRec());
const mark = {};
const at = async (seconds) => { const wait = seconds - (now() - t0); if (wait > 0) await sleep(wait * 1000); };

async function visitor(startAt, label, initials) {
  await at(startAt);
  await game.locator('#canvas').focus();
  await game.keyboard.press('Space');
  mark[label + '-start'] = now() - t0;
  await game.waitForFunction(() => Gullpost.state().phase === 'cue', null, { timeout: 4000 });
  for (const [stop, name] of NAMES.entries()) {
    await game.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), name, { timeout: 7000 });
    const seen = performance.now();
    await sleep(Math.max(0, DROPS[stop] - 30));
    await game.keyboard.press('Space');
    await game.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 4000 });
  }
  await game.waitForFunction(() => Gullpost.state().phase === 'results', null, { timeout: 8000 });
  mark[label + '-results'] = now() - t0;
  await game.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 3000 });
  const run = await game.evaluate(() => Gullpost.state().run);
  if (initials) {
    await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
    await sleep(900);
    await game.locator('#initials-input').pressSequentially(initials, { delay: 260 });
    await sleep(700);
    await game.locator('#initials button[type=submit]').click();
    mark[label + '-initials'] = now() - t0;
  }
  return run;
}

const run1 = await visitor(1.0, 'v1', 'AB');
// the board page, then the postcard page opened from the game's own QR link
await at(mark['v1-results'] + 7);
const link = await game.evaluate((id) => {
  const row = GullpostBoard.readBoard().then((rows) => rows.find((r) => r.id === id));
  return row.then((r) => GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin,
    { day: r.day, alias: r.alias, points: r.points, centered: r.centered, caught: r.caught, distance: r.distance, stamps: r.stamps }));
}, run1);
const card = await context.newPage();
await card.goto(link.replace(LIVE, ORIGIN));   // the same page and the same link text, from this PC
mark['card-open'] = now() - t0;
// record only once the page shows its text, then force one repaint so the screencast sends the finished card
await card.waitForFunction(() => document.body.innerText.includes('AB'), null, { timeout: 8000 });
await sleep(900);
await recorder('card', card);
await card.evaluate(() => { document.body.style.opacity = '0.99'; requestAnimationFrame(() => requestAnimationFrame(() => { document.body.style.opacity = ''; })); });
const run2 = await visitor(56.0, 'v2', null);
// the score screen resets by itself after 8 s: the title stays on the film for two seconds before practice starts
await game.waitForFunction(() => Gullpost.state().phase === 'attract', null, { timeout: 12000 });
mark['v2-reset'] = now() - t0;
await at(mark['v2-results'] + 10.3);
await game.evaluate(() => { Gullpost.receive('practice-down'); Gullpost.receive('up'); });
mark['practice'] = now() - t0;
// two real drops in practice (the same timing as a ranked run), so the film shows the projected path and a landing
for (const stop of [0, 1]) {
  await game.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), NAMES[stop], { timeout: 9000 });
  await sleep(Math.max(0, DROPS[stop] - 30));
  await game.keyboard.press('Space');
  await game.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 4000 });
}
await at(mark['practice'] + 11);
mark['end-game'] = now() - t0;
const audio = await game.evaluate(() => window.__stopRec());
fs.writeFileSync(path.join(out, 'game.webm'), Buffer.from(audio, 'base64'));
await stopRecorder('game'); await stopRecorder('board'); await stopRecorder('card');
fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify({ t0, mark, run1, run2, outside, pageErrors, link }, null, 2));
// The code of visitor 1 once more, large, on a card like the ones in the game, for the scene with the page it opens.
const code = await game.evaluate((url) => {
  const rows = GullpostLogic.qrRows(url), dot = 7, edge = 44, side = rows.length * dot + edge * 2;
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = side; canvas.height = side + 9;
  const card = (color, x, y, size, radius) => { pen.fillStyle = color; pen.beginPath(); pen.roundRect(x, y, size, size, radius); pen.fill(); };
  card('#1B2B5A', 0, 9, side, 34); card('#1B2B5A', 0, 0, side, 34); card('#FFFFFF', 6, 6, side - 12, 28);
  pen.fillStyle = '#000000';
  rows.forEach((row, y) => [...row].forEach((dark, x) => { if (dark === '1') pen.fillRect(edge + x * dot, edge + y * dot, dot, dot); }));
  return canvas.toDataURL().split(',')[1];
}, link);
fs.writeFileSync(path.join(out, 'code.png'), code, 'base64');

// ---- take 2: the real files, on screen (about 45 s) ----
const viewer = await context.newPage();
async function show(name, file, seconds, { from = 0, to = 0 } = {}) {
  await viewer.goto(`${VIEWER}/?file=${encodeURIComponent(file)}&from=${from}&to=${to}&ms=${seconds * 1000}`);
  await viewer.waitForFunction(() => window.__ready === true, null, { timeout: 5000 });
  await recorder(name, viewer);
  const start = now();
  await viewer.evaluate(() => window.__scroll());
  await sleep(Math.max(0, seconds * 1000 - (now() - start) * 1000));
  await stopRecorder(name);
}
await show('v-e2e', 'docs/E2E.md', 9);
await show('v-outside', 'docs/OUTSIDE-CHECK.md', 6);
await show('v-task', 'docs/tasks/04-host-booth.md', 5.5);
await show('v-log', 'docs/JETBRAINS-LOG.md', 5);
await show('v-guidelines', '.junie/guidelines.md', 4);
const hunt = fs.readFileSync(path.join(repo, 'docs/AIR-FAULT-HUNT.md'), 'utf8').split('\n').findIndex((l) => l.startsWith('## The fault it fixed'));   // the fault and the failing test, not the wide table above them
await show('v-air', 'docs/AIR-FAULT-HUNT.md', 6.5, { from: hunt, to: hunt + 21 });
const runs = fs.readFileSync(path.join(repo, 'docs/RIDER.md'), 'utf8').split('\n').flatMap((l, i) => l.startsWith('## ') ? [i] : []);
await show('v-rider', 'docs/RIDER.md', 5.5, { from: 0, to: runs[1] });   // the newest run only: the older runs below it name older counts
await show('v-state', 'docs/STATUS.md', 5, { from: 0, to: 30 });

await browser.close(); server.kill(); viewerServer.close();
console.log(JSON.stringify({ marks: mark, outside: outside.length, pageErrors: pageErrors.length }));
