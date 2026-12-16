// Render the images the viewer shows on the canvas, one part at a time. Run after tools/build_data.py.
//   PLAYWRIGHT_BROWSERS_PATH=... node tools/shoot.cjs --status        parts and pictures left (exit 1 if any left)
//   PLAYWRIGHT_BROWSERS_PATH=... node tools/shoot.cjs --part <name>   shoot one part; "all" shoots every part
// Parts: "ds" (Design System cards, 1x) and one per canvas page ("screens-iphone", "paywalls-ipad", ...),
// each frame at micro (0.15x), thumb (0.5x) and full (1x).
// Each picture is written to a temporary file and renamed when complete; a picture that exists is skipped.
// So a stopped part continues from its last saved picture. A part stops by itself after SHOOT_MAX_MINUTES
// (default 20) and prints what is left.
// Only local files load. Every other request is blocked and listed (no network, no Apple host).
const fs = require('fs'), path = require('path');
const ROOT = path.dirname(__dirname);
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'viewer/data.json'), 'utf8'));
const LEVELS = [['micro', 0.15, 70], ['thumb', 0.5, 72], ['full', 1, 84]];
const MAX_MS = Number(process.env.SHOOT_MAX_MINUTES || 20) * 60000;

// Every part and its pictures, in the order to shoot them.
const PARTS = new Map();
PARTS.set('ds', data.ds.groups.flatMap(g => g.cards).map(c =>
  ({ id: 'ds:' + c.id, file: c.file, w: c.w, h: c.h, dsf: 1, q: 84, out: path.join(ROOT, 'shots/ds', c.id + '.jpg') })));
for (const p of data.pages) {
  PARTS.set(p.id, LEVELS.flatMap(([dir, dsf, q]) => p.boards.map(b =>
    ({ id: b.id, file: b.file, w: b.w, h: b.h, dsf, q, out: path.join(ROOT, 'shots', dir, b.id + '.jpg') }))));
}
const left = jobs => jobs.filter(j => !fs.existsSync(j.out));

function status() {
  let open = 0;
  console.log(`Commit ${data.source.commit}. Part: pictures left / total`);
  for (const [name, jobs] of PARTS) {
    const n = left(jobs).length;
    if (n) open++;
    console.log(`  ${name.padEnd(16)} ${String(n).padStart(4)} / ${String(jobs.length).padStart(4)}  ${n ? 'TO DO: tools/update.sh --part ' + name : 'done'}`);
  }
  console.log(open ? `${open} part(s) left.` : 'All parts done. Ready to publish.');
  return open;
}

async function pool(items, k, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: k }, async (_, w) => { while (i < items.length) { const it = items[i++]; await fn(it, w); } }));
}
async function newContext(browser, dsf, blocked) {
  const ctx = await browser.newContext({ deviceScaleFactor: dsf });
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    blocked.add(u.split('?')[0]);
    return route.abort();
  });
  return ctx;
}
async function shoot(page, j) {
  fs.mkdirSync(path.dirname(j.out), { recursive: true });
  await page.setViewportSize({ width: j.w, height: j.h });
  await page.goto('file://' + path.join(ROOT, j.file), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const tmp = j.out + '.tmp';
  await page.screenshot({ path: tmp, type: 'jpeg', quality: j.q });
  fs.renameSync(tmp, j.out);
  return page.evaluate(() => document.documentElement.scrollWidth);
}

async function runPart(name) {
  const { chromium } = require(process.env.PW || '/usr/lib/node_modules/playwright');
  const todo = left(PARTS.get(name));
  const start = Date.now(), blocked = new Set(), wide = new Set();
  console.log(`${name}: ${todo.length} of ${PARTS.get(name).length} pictures to shoot (start ${new Date(start).toISOString()})`);
  if (!todo.length) return 0;
  // Local files may read local files (the Lottie cards fetch their JSON); the network stays blocked.
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  let done = 0, stopped = false;
  for (const dsf of [...new Set(todo.map(j => j.dsf))]) {
    if (stopped) break;
    const ctx = await newContext(browser, dsf, blocked);
    const pages = await Promise.all([0, 1, 2, 3].map(() => ctx.newPage()));
    await pool(todo.filter(j => j.dsf === dsf), 4, async (j, w) => {
      if (Date.now() - start > MAX_MS) { stopped = true; return; }
      if (await shoot(pages[w], j) > j.w) wide.add(j.id);
      if (++done % 50 === 0) console.log(`  ${done} / ${todo.length}`);
    });
    await ctx.close();
  }
  await browser.close();
  const rest = left(PARTS.get(name)).length;
  console.log(`${name}: shot ${done}, left ${rest} (end ${new Date().toISOString()}, ${((Date.now() - start) / 60000).toFixed(1)} min)`);
  if (rest) console.log(`STOPPED at the time limit. Run "tools/update.sh --part ${name}" again; it continues from the last saved picture.`);
  if (wide.size) console.log('WIDER than the board (page-level sideways scroll):', [...wide].join(', '));
  if (blocked.size) { console.log('BLOCKED requests (not local files):', [...blocked].join(', ')); return 3; }
  return rest ? 4 : 0;
}

(async () => {
  const [flag, name] = process.argv.slice(2);
  if (flag === '--status') { process.exitCode = status() ? 1 : 0; return; }
  if (flag !== '--part' || !(name === 'all' || PARTS.has(name))) {
    console.error(`usage: node tools/shoot.cjs --status | --part <${[...PARTS.keys(), 'all'].join('|')}>`);
    process.exitCode = 2; return;
  }
  for (const n of name === 'all' ? PARTS.keys() : [name]) {
    const code = await runPart(n);
    if (code) { process.exitCode = code; return; }
  }
})().catch(e => { console.error(e); process.exit(1); });
