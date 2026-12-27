// Records the film takes for Gullpost Regatta from the packaged 0.5.0 build, and the drawn scenes of scene.html.
// Real hidden Chrome, 1920 x 1080, every page recorded picture by picture (Chrome screencast, at most 30 a second), and the
// game's own sound, taken from the page. Two guests really play. Nothing on the game, the board or the phone page is staged.
// Run: node docs/film/capture.mjs <output folder>
// Only some drawn scenes again, the rest of the take stays: node docs/film/capture.mjs <output folder> offline fault
import fs from 'node:fs';
import path from 'node:path';
import { GUEST_1, GUEST_2, ORIGIN, PIN, PRACTICE, TAP, ferry, landed, linkOf, openStage, play, ranked, scene, sleep } from './stage.mjs';

if (!process.argv[2]) throw new Error('Usage: node docs/film/capture.mjs <output folder>');
const out = path.resolve(process.argv[2]), again = process.argv.slice(3);
// empty the output folder (not the folder itself: Windows refuses to delete a folder that a shell stands in)
fs.mkdirSync(out, { recursive: true });
if (!again.length) for (const entry of fs.readdirSync(out)) fs.rmSync(path.join(out, entry), { recursive: true, force: true });

const SOUND = () => {
  const connect = AudioNode.prototype.connect;
  window.__streams = [];
  AudioNode.prototype.connect = function (dest, ...rest) {
    const result = connect.call(this, dest, ...rest);
    try {
      if (dest instanceof AudioDestinationNode) {
        const ctx = this.context;
        if (!ctx.__tap) { ctx.__tap = ctx.createMediaStreamDestination(); window.__streams.push(ctx.__tap.stream); }
        connect.call(this, ctx.__tap);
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
// An unseen dot that changes ten times a second: a page that stands still still sends pictures, so a gap means that the recorder stopped.
const BEAT = () => addEventListener('DOMContentLoaded', () => {
  const dot = document.createElement('i'); let on = false;
  dot.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;background:#888;opacity:.01;pointer-events:none;z-index:2147483646';
  document.body.append(dot); setInterval(() => { on = !on; dot.style.opacity = on ? '.02' : '.01'; }, 100);
});

const stage = await openStage(out, { init: [SOUND, BEAT] });
const clock0 = Date.now(), now = () => (Date.now() - clock0) / 1000;
const takes = {}, mark = {}, gaps = {};
let restarts = 0;

async function record(name, page) {
  const dir = path.join(out, 'frames', name), cdp = await page.context().newCDPSession(page), list = [];
  fs.mkdirSync(dir, { recursive: true });
  let last = -1, came = Date.now();
  // Each picture keeps the time Chrome made it, not the time it came in. On a busy PC an older picture can come in late: it is left out.
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const t = metadata.timestamp - clock0 / 1000; came = Date.now();
    if (t - last >= 1 / 30 - 0.002) {
      if (last > 0) gaps[name] = Math.max(gaps[name] || 0, +(t - last).toFixed(2));
      last = t; const file = String(list.length).padStart(6, '0') + '.jpg';
      fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64')); list.push([+t.toFixed(3), file]);
    }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const cast = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
  await cast();
  // No picture for 0.7 seconds means that the recorder stands still. Then it starts again.
  const watch = setInterval(async () => {
    if (Date.now() - came < 700) return;
    came = Date.now(); restarts++; await cdp.send('Page.stopScreencast').catch(() => {}); await cast().catch(() => {});
  }, 200);
  takes[name] = { dir, list, stop: async () => { clearInterval(watch); await cdp.send('Page.stopScreencast').catch(() => {}); fs.writeFileSync(path.join(out, name + '.frames.json'), JSON.stringify({ frames: list })); } };
}
const picture = (name, at, file) => { const f = takes[name].list.filter(([t]) => t <= at).at(-1) || takes[name].list[0]; fs.copyFileSync(path.join(takes[name].dir, f[1]), path.join(out, file)); };

async function booth() {
  const board = await stage.open(ORIGIN + '/board.html');
  const game = await stage.game();
  await sleep(1500);

  // ---- the booth: two guests, the board, a practice turn (about 145 s) ----
  await record('game', game);
  await record('board', board);
  await game.evaluate(() => window.__startRec());
  mark.sound = mark.title = now();
  const until = async (t) => { const wait = t - now(); if (wait > 0) await sleep(wait * 1000); };
  await until(mark.title + 15);
  const run1 = await play(game, GUEST_1, { pressed: () => { mark.press1 = now(); } });
  mark.results1 = now();
  await ranked(game);
  const old = await linkOf(game, run1);      // what the code holds before the guest adds initials
  await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
  await until(mark.results1 + 4.7);
  await game.locator('#initials-input').pressSequentially('AB', { delay: 330 });
  await until(mark.results1 + 6.2);
  await game.locator('#initials button[type=submit]').click();
  mark.saved = now();
  await until(mark.saved + 2.5);
  const link = await linkOf(game, run1);     // and what it holds after
  await until(mark.results1 + 12);
  const run2 = await play(game, GUEST_2, { pressed: () => { mark.press2 = now(); } });
  mark.results2 = now();
  await game.waitForFunction(() => Gullpost.state().phase === 'attract', null, { timeout: 20000 });   // the title comes back by itself
  mark.reset = now();
  await until(mark.reset + 4.5);
  await game.mouse.click(...PRACTICE);
  mark.practice = now();
  for (const stop of [0, 1]) { await ferry(game, stop); await sleep(GUEST_1[stop] - 30); await game.mouse.click(...TAP); await landed(game); }   // the same drops as guest 1, now with the path drawn
  await until(mark.practice + 13.5);
  fs.writeFileSync(path.join(out, 'game.webm'), Buffer.from(await game.evaluate(() => window.__stopRec()), 'base64'));
  await takes.game.stop();
  const requests = stage.outside.length;

  // ---- the end of the day: the staff page clears the board with the PIN ----
  const staff = await stage.open(ORIGIN + '/board.html?operator=1');
  await staff.locator('#standings tr').nth(1).waitFor();
  await staff.waitForFunction((pin) => JSON.parse(Gullpost.config()).pin === pin, PIN, { timeout: 5000 });
  await record('staff', staff);
  await sleep(300); mark.staff = now();
  await sleep(1100); await staff.locator('#reset').click();
  await staff.locator('#pin-input').waitFor(); await sleep(500);
  await staff.locator('#pin-input').pressSequentially(PIN, { delay: 210 });
  await sleep(1500); await staff.locator('#pin-check').click();
  await staff.locator('#confirm').waitFor(); await sleep(1300);
  await staff.locator('#confirm').getByRole('button', { name: 'Clear scores' }).click();
  mark.cleared = now();
  await staff.waitForFunction(() => document.querySelectorAll('#standings tr').length === 0, null, { timeout: 3000 });
  await sleep(3600);
  await takes.staff.stop(); await takes.board.stop();
  picture('game', mark.results2 + 2, 'shot-game.jpg'); picture('board', mark.results2 + 3, 'shot-board.jpg');
  return { run1, run2, old, link, requests };
}

try {
  const kept = again.length ? JSON.parse(fs.readFileSync(path.join(out, 'marks.json'), 'utf8')) : null;
  if (kept) { Object.assign(mark, kept.mark); Object.assign(gaps, kept.gaps); for (const name of again) fs.rmSync(path.join(out, 'frames', name), { recursive: true, force: true }); }
  const { run1, run2, old, link, requests } = kept || await booth();

  // ---- the drawn scenes ----
  const page = await stage.main.newPage(); page.on('pageerror', (e) => stage.errors.push(e.message));
  const scenes = { story: [scene('story', { hold: 1 }), 10], phone: [scene('phone', { hold: 1, link }), 7], deck: [scene('deck', { hold: 1 }), 7], frames: [scene('frames', { hold: 1 }), 7.5], offline: [scene('offline', { hold: 1, requests }), 12.5], outside: [scene('outside', { hold: 1 }), 7.5],
    tools: [scene('tools', { hold: 1 }), 12], fault: [scene('fault', { hold: 1, old }), 7.5], fixed: [scene('fault', { hold: 1, fixed: 1, old, link }), 7] };
  for (const [name, [url, seconds]] of Object.entries(scenes)) {
    if (kept && !again.includes(name)) continue;
    await page.goto(url);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 9000 });
    await record(name, page);
    await sleep(350); await page.evaluate(() => document.documentElement.classList.add('go')); mark[name] = now();
    await sleep(seconds * 1000); await takes[name].stop();
  }
  fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify({ mark, run1, run2, link, old, requests, errors: stage.errors, gaps, restarts }, null, 2));
  console.log(JSON.stringify({ requests, errors: stage.errors.length, restarts, gaps }));
} finally {
  await stage.close();
}
