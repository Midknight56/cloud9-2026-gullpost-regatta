// Takes the gallery pictures for Gullpost Regatta from the packaged 0.5.0 build: real PNG screenshots at 1920x1080,
// not frames of the film. Real headless Chrome, muted, every request outside the local servers blocked.
// Two visitors really play, so the board and the postcard page show real scores.
// Run: node docs/film/stills.mjs <output folder>   (needs dist/extract-0.5.0 from `python tests/package_check.py --extract`)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { LIVE, boothFile } from './live.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(repo, 'tests', 'package.json'));
const { chromium } = require('playwright');
const out = path.resolve(process.argv[2] || path.join(repo, 'dist', 'stills'));
const extract = path.join(repo, 'dist', 'extract-0.5.0');
const ORIGIN = 'http://127.0.0.1:8765';
const VIEWER = 'http://127.0.0.1:8790';
const DROPS = [2000, 750, 2460, 950, 635, 3100, 2190, 2210]; // ms after each ferry appears (the same timing the tests use)
const NAMES = ['Breakwater', 'Old Lantern', 'Sunward Shoal', 'East Lock', 'Salt Wharf', 'Tern Channel', 'Signal Point', 'Outer Light'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(out, { recursive: true });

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

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--mute-audio'] });
const outside = [];
async function open(width, height, deviceScaleFactor) {
  const made = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, serviceWorkers: 'block' });
  await made.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(ORIGIN + '/') || u.startsWith(VIEWER + '/')) return route.continue();
    outside.push(u); return route.abort('internetdisconnected');
  });
  await made.route(ORIGIN + '/booth.json', (route) => route.fulfill({ json: boothFile(extract) }));
  return made;
}
const context = await open(1920, 1080, 1);
const shot = async (page, name) => { await page.screenshot({ path: path.join(out, name + '.png') }); console.log('saved', name); };

try {
  const board = await context.newPage();
  await board.goto(ORIGIN + '/board.html');
  const game = await context.newPage();
  await game.goto(ORIGIN + '/');
  await game.locator('#canvas').waitFor({ state: 'visible', timeout: 30000 });
  await game.waitForFunction(() => document.documentElement.dataset.lease === 'active', null, { timeout: 8000 });
  await game.mouse.move(960, 900);
  await sleep(2500);
  await shot(game, 'title');

  // one ranked run; a picture after the stops that show the three gull reactions
  async function visitor(initials, pictures) {
    await game.locator('#canvas').focus();
    await game.keyboard.press('Space');
    await game.waitForFunction(() => Gullpost.state().phase === 'cue', null, { timeout: 4000 });
    for (const [stop, name] of NAMES.entries()) {
      await game.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), name, { timeout: 7000 });
      await sleep(Math.max(0, DROPS[stop] - 30));
      await game.keyboard.press('Space');
      await game.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 4000 });
      if (pictures[stop]) { await sleep(650); await shot(game, pictures[stop]); }
    }
    await game.waitForFunction(() => Gullpost.state().phase === 'results', null, { timeout: 8000 });
    await game.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 3000 });
    const run = await game.evaluate(() => Gullpost.state().run);
    if (initials) {
      await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
      await sleep(900);
      await shot(game, 'postcard');
      await game.locator('#initials-input').pressSequentially(initials, { delay: 120 });
      await game.locator('#initials button[type=submit]').click();
    }
    return run;
  }

  const run1 = await visitor('AB', { 0: 'play-sealed', 1: 'deck-catch', 3: 'miss' });
  await sleep(1200);
  const link = await game.evaluate((id) => GullpostBoard.readBoard().then((rows) => {
    const r = rows.find((row) => row.id === id);
    return GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin,
      { day: r.day, alias: r.alias, points: r.points, centered: r.centered, caught: r.caught, distance: r.distance, stamps: r.stamps });
  }), run1);
  // the postcard page is taller than the picture: a window as tall as the page shows the whole card
  const probe = await context.newPage();
  await probe.goto(link.replace(LIVE, ORIGIN));
  await sleep(800);
  const tall = Math.ceil(await probe.evaluate(() => document.documentElement.scrollHeight) / 90) * 90;
  await probe.close();
  const whole = await open(tall * 16 / 9, tall, 1080 / tall);
  const card = await whole.newPage();
  await card.goto(link.replace(LIVE, ORIGIN));
  await sleep(1500);
  await shot(card, 'card-page');
  await whole.close();
  await game.bringToFront();
  await sleep(7500);                      // the score screen resets by itself
  await visitor(null, {});
  await board.bringToFront();
  await sleep(1500);
  await shot(board, 'board');
  await game.bringToFront();
  await sleep(8800);                      // reset again, then practice
  await game.evaluate(() => { Gullpost.receive('practice-down'); Gullpost.receive('up'); });
  await game.waitForFunction(() => Gullpost.state().label.startsWith('Breakwater'), null, { timeout: 9000 });
  await sleep(1300);
  await shot(game, 'practice');

  // the repo files the film shows
  const viewer = await context.newPage();
  async function file(name, rel, from = 0, to = 0) {
    await viewer.goto(`${VIEWER}/?file=${encodeURIComponent(rel)}&from=${from}&to=${to}&ms=1000`);
    await viewer.waitForFunction(() => window.__ready === true, null, { timeout: 5000 });
    await sleep(400);
    await shot(viewer, name);
  }
  await file('e2e', 'docs/E2E.md', 0, 17);
  await file('junie-log', 'docs/JETBRAINS-LOG.md', 0, 18);
  await file('rider', 'docs/RIDER.md', 0, 16);
  console.log(JSON.stringify({ outside: outside.length }));
} finally {
  await browser.close();
  server.kill();
  viewerServer.close();
}
