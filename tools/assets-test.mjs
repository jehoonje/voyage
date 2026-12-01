// The third-party asset: is the file really there, is it a glTF binary, does it carry the clips the
// automaton plays, and is its licence recorded where the credits can find it?
//
//   node tools/assets-test.mjs
import fs from 'node:fs';

const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
let failed = 0;

const PATH = 'public/assets/RobotExpressive.glb';
ok('the model file is in the project', fs.existsSync(PATH));
const buf = fs.existsSync(PATH) ? fs.readFileSync(PATH) : Buffer.alloc(0);
ok('it is a glTF binary (magic, version 2)', buf.length > 12 && buf.readUInt32LE(0) === 0x46546c67 && buf.readUInt32LE(4) === 2,
  `${(buf.length / 1024).toFixed(0)} kB`);
ok('its header length matches the file', buf.readUInt32LE(8) === buf.length);

let json = null;
if (buf.length > 20 && buf.readUInt32LE(12) === buf.readUInt32LE(12)) {
  const jsonLen = buf.readUInt32LE(12), type = buf.readUInt32LE(16);
  if (type === 0x4e4f534a) {
    try { json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8')); } catch { json = null; }
  }
}
ok('its JSON chunk parses', !!json);
const anims = (json?.animations || []).map((a) => a.name);
ok('it brings the clips the automaton plays', anims.includes('Idle') && anims.includes('Wave'), anims.join(', '));
ok('it has skinned meshes to move', (json?.meshes || []).length > 0 && (json?.skins || []).length > 0,
  `${(json?.meshes || []).length} meshes, ${(json?.skins || []).length} skins`);

const LIC = 'public/assets/LICENSES.md';
ok('the licence is written down beside it', fs.existsSync(LIC));
const lic = fs.existsSync(LIC) ? fs.readFileSync(LIC, 'utf8') : '';
ok('it is CC0 and names the creator', /CC0 1\.0/.test(lic) && /Tomás Laulhé|Quaternius/.test(lic) && /RobotExpressive/.test(lic));

/* ---------- the downloaded models: every one in the manifest is a real GLB and credited ---------- */
const MAN = 'public/assets/models/manifest.json';
ok('the model manifest is there', fs.existsSync(MAN));
let man = [];
try { man = JSON.parse(fs.readFileSync(MAN, 'utf8')); } catch { man = []; }
ok('it lists the models the game draws', man.length >= 30, `${man.length} models`);
let bad = [], missing = [], tris = 0, bytes = 0;
for (const m of man) {
  const p = `public/assets/models/${m.file}`;
  if (!fs.existsSync(p)) { missing.push(m.file); continue; }
  const b = fs.readFileSync(p);
  bytes += b.length;
  tris += m.triangles || 0;
  const magic = b.length > 12 && b.readUInt32LE(0) === 0x46546c67 && b.readUInt32LE(4) === 2;
  const lenOk = b.length > 20 && b.readUInt32LE(8) === b.length;
  const jsonOk = b.readUInt32LE(16) === 0x4e4f534a;
  if (!magic || !lenOk || !jsonOk) bad.push(m.file);
}
ok('every listed model file is on disk', missing.length === 0, missing.slice(0, 3).join(', '));
ok('and each one is a real glTF binary', bad.length === 0, bad.slice(0, 3).join(', '));
ok('the set is small enough for a phone', bytes < 8e6, `${(bytes / 1e6).toFixed(1)} MB, ${(tris / 1000).toFixed(1)}k triangles`);
const lic2 = fs.existsSync(LIC) ? fs.readFileSync(LIC, 'utf8') : '';
const named = man.filter((m) => lic2.includes(m.file) && lic2.includes(m.title)).length;
ok('each one is credited in LICENSES.md with its title', named === man.length, `${named}/${man.length}`);
ok('they are all CC0', man.every((m) => /CC0/.test(m.license)));

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
