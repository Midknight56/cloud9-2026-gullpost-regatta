// What the film and the gallery pictures share: the packaged booth, the drawn scenes, a hidden Chrome, and guests who really play.
// Needs dist/extract-0.5.0 from `python tests/package_check.py --extract`.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const repo = path.resolve(import.meta.dirname, '..', '..');
const { chromium } = createRequire(path.join(repo, 'tests', 'package.json'))('playwright');
const extract = path.join(repo, 'dist', 'extract-0.5.0');
// The live address of the game. In the film and in the gallery pictures the QR code opens it, as on the live page itself,
// so a viewer can scan the picture.
export const LIVE = 'https://midknight56.github.io/cloud9-2026-gullpost-regatta';
export const ORIGIN = 'http://127.0.0.1:8765';
export const SCENES = 'http://127.0.0.1:8790';
export const PIN = '4821';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8', '.json': 'application/json' };
const NAMES = ['Breakwater', 'Old Lantern', 'Sunward Shoal', 'East Lock', 'Salt Wharf', 'Tern Channel', 'Signal Point', 'Outer Light'];
// Milliseconds after each ferry appears. Guest 1: 520 points with two misses. Guest 2 hits stops 4 and 5 too: 720 points.
export const GUEST_1 = [2000, 750, 2460, 950, 635, 3100, 2190, 2210];
export const GUEST_2 = [2000, 750, 2460, 2225, 1610, 3100, 2190, 2210];
// Places on the 1920 x 1080 picture of the game.
export const PLAY = [292, 999], PRACTICE = [627, 999], TAP = [1500, 610];

// Shows each press as a touch dot. The dot never takes the press itself.
const DOT = () => addEventListener('pointerdown', (e) => {
  const dot = document.createElement('i');
  dot.style.cssText = `position:fixed;left:${e.clientX - 46}px;top:${e.clientY - 46}px;width:92px;height:92px;border-radius:50%;background:rgba(255,255,255,.62);border:7px solid #1B2B5A;box-shadow:0 0 0 7px #FFD23F;pointer-events:none;z-index:2147483647`;
  document.body.append(dot);
  dot.animate([{ transform: 'scale(.55)', opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 620, easing: 'ease-out' }).onfinish = () => dot.remove();
}, true);

export async function openStage(take, { width = 1920, height = 1080, deviceScaleFactor = 1, init = [] } = {}) {
  const scenes = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, SCENES).pathname);
    const file = name.startsWith('/take/') ? path.join(take, name.slice(6)) : path.join(repo, name === '/scene.html' ? 'docs/film/scene.html' : name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  }).listen(8790, '127.0.0.1');
  const booth = spawn('python', [path.join(extract, 'serve.py')], { cwd: extract, stdio: 'ignore', windowsHide: true });
  await sleep(2000);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--mute-audio'] });
  const stage = { browser, outside: [], errors: [] };
  stage.context = async (size) => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor, serviceWorkers: 'block' });
    for (const hook of [DOT, ...init]) await context.addInitScript(hook);
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(ORIGIN + '/') || url.startsWith(SCENES + '/')) return route.continue();
      stage.outside.push(url); return route.abort('internetdisconnected');
    });
    await context.route(ORIGIN + '/booth.json', (route) => route.fulfill({ json: { ...JSON.parse(fs.readFileSync(path.join(extract, 'booth.json'), 'utf8')), siteUrl: LIVE, pin: PIN } }));
    return context;
  };
  stage.main = await stage.context({ width, height, deviceScaleFactor });
  stage.open = async (url) => { const page = await stage.main.newPage(); page.on('pageerror', (e) => stage.errors.push(e.message)); await page.goto(url); return page; };
  stage.game = async () => {
    const game = await stage.open(ORIGIN + '/');
    await game.locator('#canvas').waitFor({ state: 'visible', timeout: 30000 });
    await game.waitForFunction(() => document.documentElement.dataset.lease === 'active', null, { timeout: 8000 });
    return game;
  };
  stage.close = async () => { await browser.close(); booth.kill(); scenes.close(); };
  return stage;
}

/** One guest: a tap on the button, then one tap for each ferry. `after(stop)` runs after each landing. */
export async function play(game, times, { pressed = () => {}, after = async () => {} } = {}) {
  await game.mouse.click(...PLAY);
  pressed();
  await game.waitForFunction(() => Gullpost.state().phase === 'cue', null, { timeout: 4000 });
  for (const [stop, name] of NAMES.entries()) {
    await game.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), name, { timeout: 7000 });
    await sleep(Math.max(0, times[stop] - 30));
    await game.mouse.click(...TAP);
    await landed(game);
    await after(stop);
  }
  await game.waitForFunction(() => Gullpost.state().phase === 'results', null, { timeout: 8000 });
  return game.evaluate(() => Gullpost.state().run);
}
export const landed = (game) => game.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 4000 });
export const ferry = (game, stop) => game.waitForFunction((name) => Gullpost.state().label.startsWith(name), NAMES[stop], { timeout: 9000 });
export const ranked = (game) => game.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 3000 });

/** The link inside the QR code of one run, as the board knows that run at this moment. */
export const linkOf = (game, run) => game.evaluate((id) => GullpostBoard.readBoard().then((rows) => {
  const r = rows.find((row) => row.id === id);
  return GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin, { day: r.day, alias: r.alias, points: r.points, centered: r.centered, caught: r.caught, distance: r.distance, stamps: r.stamps });
}), run);

/** The address of one drawn scene. */
export const scene = (name, more = {}) => SCENES + '/scene.html?' + new URLSearchParams({ s: name, ...more });
