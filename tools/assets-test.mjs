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

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
