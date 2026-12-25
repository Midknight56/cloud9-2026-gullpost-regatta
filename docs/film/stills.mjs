// Takes the gallery pictures for Gullpost Regatta: real PNG screenshots at 1920 x 1080 of the packaged 0.5.0 build, and seven
// of the drawn scenes. Hidden Chrome, muted, every request outside the local servers blocked. Two guests really play, so the board,
// the postcard and the QR code show real scores.
// Run: node docs/film/stills.mjs <output folder>
import fs from 'node:fs';
import path from 'node:path';
import { GUEST_1, GUEST_2, ORIGIN, PRACTICE, ferry, linkOf, openStage, play, ranked, scene, sleep } from './stage.mjs';

if (!process.argv[2]) throw new Error('Usage: node docs/film/stills.mjs <output folder>');
const out = path.resolve(process.argv[2]);
fs.mkdirSync(out, { recursive: true });
const stage = await openStage(out);
const shot = async (page, name) => { await page.screenshot({ path: path.join(out, name + '.png') }); console.log('saved', name); };

try {
  const board = await stage.open(ORIGIN + '/board.html');
  const game = await stage.game();
  await game.mouse.move(960, 900);
  await sleep(2500);
  await shot(game, '05');                                              // the title

  const pictures = { 0: '01', 1: '02', 3: '03' };                       // a sealed hatch, a deck catch, a miss: the three faces of the gull
  const run1 = await play(game, GUEST_1, { after: async (stop) => { if (pictures[stop]) { await sleep(650); await shot(game, pictures[stop]); } } });
  await ranked(game);
  const old = await linkOf(game, run1);
  await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
  await sleep(900);
  await shot(game, '04');                                              // the postcard, before the guest adds initials
  await game.locator('#initials-input').pressSequentially('AB', { delay: 120 });
  await game.locator('#initials button[type=submit]').click();
  await sleep(1200);
  const link = await linkOf(game, run1);
  await play(game, GUEST_2);
  await ranked(game);
  await sleep(1500);
  await shot(board, '06');                                             // the board of the second screen
  await game.screenshot({ path: path.join(out, 'shot-game.jpg'), type: 'jpeg', quality: 92 });
  await board.screenshot({ path: path.join(out, 'shot-board.jpg'), type: 'jpeg', quality: 92 });
  await game.waitForFunction(() => Gullpost.state().phase === 'attract', null, { timeout: 20000 });
  await sleep(600);
  await game.mouse.click(...PRACTICE);
  await ferry(game, 0);
  await sleep(1300);
  await shot(game, '08');                                              // practice, with the path of the bag

  const page = await stage.main.newPage(); page.on('pageerror', (e) => stage.errors.push(e.message));
  const scenes = { '07': ['phone', { link }], '09': ['deck'], '10': ['frames'], '11': ['offline', { requests: stage.outside.length }], '12': ['outside'], '13': ['tools'], '14': ['fault', { fixed: 1, old, link }] };
  for (const [name, [which, more]] of Object.entries(scenes)) {
    await page.goto(scene(which, { still: 1, ...more }));
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 9000 });
    await sleep(500);
    await shot(page, name);
  }
  for (const name of ['shot-game.jpg', 'shot-board.jpg']) fs.unlinkSync(path.join(out, name));
  if (stage.errors.length) throw new Error('page errors: ' + stage.errors.join(' | '));
  console.log(JSON.stringify({ outside: stage.outside.length }));
} finally {
  await stage.close();
}
