// The live address of the game. In the film and in the gallery pictures the QR code opens it, as on the live page itself,
// so a viewer can scan the picture.
import fs from 'node:fs';
import path from 'node:path';

export const LIVE = 'https://midknight56.github.io/cloud9-2026-gullpost-regatta';
export const boothFile = (folder) => ({ ...JSON.parse(fs.readFileSync(path.join(folder, 'booth.json'), 'utf8')), siteUrl: LIVE });
