// Copied into the temporary consumer by CI. Check the actual installed graph before reading its record.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, realpathSync} from 'node:fs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const {packages} = read('package-lock.json');
const versions = {'footprint-story': process.argv[4], footprintjs: process.argv[2], foottrace: process.argv[3]};
assert.ok([
  '14.11.0 3.3.1 0.47.0',
  '15.0.0 3.3.1 0.47.0',
  '15.2.0 4.0.0 0.47.0',
  '15.3.0 4.2.0 0.47.0',
  '16.0.0 4.6.2 0.50.1'
].includes([versions.footprintjs, versions.foottrace, versions['footprint-story']].join(' ')));
assert.deepEqual(read('owners.json').map(p => p.location).sort(), Object.keys(versions).map(name => 'node_modules/' + name));
for (const [name, version] of Object.entries(versions)) {
  const root = 'node_modules/' + name;
  const pkg = read(root + '/package.json');
  assert.equal(realpathSync(root), process.cwd() + '/' + root);
  assert.equal(pkg.name, name);
  assert.equal(pkg.version, version);
  assert.equal(packages[root].version, version);
  const sri = execFileSync('npm', ['view', name + '@' + version, 'dist.integrity'], {encoding: 'utf8'}).trim();
  assert.match(sri, /^sha512-[A-Za-z0-9+/]{86}==$/);
  assert.equal(packages[root].integrity, sri);
  console.log(name, version, sri);
}

// Reopen the saved run from a separate process. Keep all outputs in this temporary host.
const run = (...args) => execFileSync(process.execPath, ['node_modules/footprint-storydeck/dist/deck/bin.js', ...args], {
  encoding: 'utf8', env: {...process.env, STORYDECK_HOME: process.cwd() + '/history'}
});
run('init', 'talk');
run('build', 'talk');
const why = key => run('log', 'talk', '--run', '1', '--why', key);
const verdict = why('verdict');
assert.match(verdict, /^verdict = "clean"/);
assert.match(verdict, /count problems .*via errors/);
assert.match(verdict, /read deck .*via problems/);
assert.match(why('nothing'), /no stage of this run wrote it/);
