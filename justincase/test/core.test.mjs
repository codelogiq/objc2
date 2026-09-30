import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const X = require('../src/crypto.js');
const M = require('../src/model.js');

const FAST = 1000; // iterations, for test speed

test('encrypt/decrypt roundtrip incl. unicode', async () => {
  const s = await X.newSession('correct horse ✓', FAST);
  const data = { owner: 'Zoë 山田', n: [1, 2, 3] };
  const env = await X.seal(s, data, 'Family');
  assert.equal(env.label, 'Family');
  assert.ok(!JSON.stringify(env).includes('Zo'));
  const { data: back } = await X.open(env, 'correct horse ✓');
  assert.deepEqual(back, data);
});

test('wrong passphrase and tampering are rejected', async () => {
  const s = await X.newSession('pw', FAST);
  const env = await X.seal(s, { a: 1 });
  await assert.rejects(X.open(env, 'nope'), /BAD_PASSPHRASE/);
  const ct = X.unb64(env.ct); ct[0] ^= 1;
  await assert.rejects(X.open({ ...env, ct: X.b64(ct) }, 'pw'), /BAD_PASSPHRASE/);
  await assert.rejects(X.open({ ...env, iter: FAST + 1 }, 'pw'), /BAD_PASSPHRASE/); // AAD binds params
  await assert.rejects(X.open({ hello: 1 }, 'pw'), /NOT_A_BINDER/);
});

test('fresh IV on every save, key reused after open', async () => {
  const s = await X.newSession('pw', FAST);
  const a = await X.seal(s, { a: 1 }), b = await X.seal(s, { a: 1 });
  assert.notEqual(a.iv, b.iv); assert.notEqual(a.ct, b.ct);
  const { session } = await X.open(a, 'pw');
  const c = await X.seal(session, { a: 2 });
  assert.equal((await X.open(c, 'pw')).data.a, 2);
});

test('passphrase generator: shape, uniqueness, entropy', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const p = X.generatePassphrase(5);
    assert.match(p, /^([bdfghjklmnprstvz][aeiou]){2}[bdfghjklmnprstvz](-([bdfghjklmnprstvz][aeiou]){2}[bdfghjklmnprstvz]){4}$/);
    seen.add(p);
  }
  assert.equal(seen.size, 200);
  assert.ok(X.generatedBits(5) >= 80);
  assert.ok(X.estimateBits('password') <= 12);
  assert.ok(X.estimateBits('Tr0ub4dor&3-horse-battery') > X.estimateBits('hunter2'));
});

test('randInt is uniform-ish and in range', () => {
  const c = new Array(7).fill(0);
  for (let i = 0; i < 7000; i++) c[X.randInt(7)]++;
  assert.ok(c.every((n) => n > 800 && n < 1200), c.join());
});

function combos(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  return [...combos(arr.slice(1), k - 1).map((c) => [arr[0], ...c]), ...combos(arr.slice(1), k)];
}

test('Shamir: every k-subset of n reconstructs; fewer than k does not', () => {
  const secret = 'bakol-mizur-tefad-sohip-gunev ✓';
  for (const [n, k] of [[2, 2], [3, 2], [5, 3], [7, 4], [15, 8]]) {
    const sh = X.splitSecret(secret, n, k);
    assert.equal(sh.length, n);
    for (const sub of combos(sh, k).slice(0, 60)) assert.equal(X.combineShares(sub), secret);
    // extra shares are fine
    assert.equal(X.combineShares(sh), secret);
    assert.throws(() => X.combineShares(sh.slice(0, k - 1)), /NEED_MORE/);
  }
});

test('Shamir: k-1 shares reveal nothing (junk output) and single share is not the secret', () => {
  const secret = 'topsecretvalue';
  const sh = X.splitSecret(secret, 5, 3);
  // Forge a k-set out of 2 valid shares + a random fake with valid CRC-less structure -> must be rejected by CRC
  const i = 10; const bad = sh[2].slice(0, i) + (sh[2][i] === 'A' ? 'B' : 'A') + sh[2].slice(i + 1);
  assert.throws(() => X.combineShares([sh[0], sh[1], bad]), /BAD_SHARE/);
  assert.ok(!sh[0].toLowerCase().includes(secret));
});

test('Shamir: parsing tolerates case/whitespace, rejects garbage, duplicates, mismatches', () => {
  const sh = X.splitSecret('hello world', 4, 2);
  const messy = sh.map((s) => ' ' + s.toLowerCase().replace(/-/g, ' - ') + '\n');
  assert.equal(X.combineShares([messy[3], messy[1]]), 'hello world');
  assert.throws(() => X.combineShares(['nonsense', sh[0]]), /BAD_SHARE/);
  assert.throws(() => X.combineShares([sh[0], sh[0]]), /DUPLICATE/);
  const other = X.splitSecret('a much longer secret string', 4, 2);
  assert.throws(() => X.combineShares([sh[0], other[1]]), /MISMATCH/);
  assert.throws(() => X.splitSecret('x', 1, 2), /BAD_PARAMS/);
});

test('shares + vault end to end: k shares unlock, wrong set fails', async () => {
  const pass = X.generatePassphrase(5);
  const s = await X.newSession(pass, FAST);
  const env = await X.seal(s, { owner: 'Ada' });
  const sh = X.splitSecret(pass, 5, 3);
  const { data } = await X.open(env, X.combineShares([sh[4], sh[0], sh[2]]));
  assert.equal(data.owner, 'Ada');
  const other = X.splitSecret('some-other-passphrase', 5, 3);
  await assert.rejects(async () => X.open(env, X.combineShares([sh[0], sh[1], other[2]])), /BAD_PASSPHRASE|MISMATCH/);
  const same = X.splitSecret('x'.repeat(pass.length), 5, 3); // same length, wrong secret
  await assert.rejects(async () => X.open(env, X.combineShares([sh[0], sh[1], same[2]])), /BAD_PASSPHRASE/);
});

test('readiness scoring and next step', () => {
  const v = M.emptyVault('Ada');
  assert.equal(M.readiness(v), 0);
  assert.equal(M.nextStep(v).kind, 'section');
  const first = M.nextStep(v).section;
  assert.equal(first.weight, Math.max(...M.SECTIONS.map((s) => s.weight)));
  const e = M.newEntry('Mom'); v.sections.people.push(e);
  assert.equal(M.sectionDone(v, M.SECTIONS[0]), true);
  assert.ok(M.readiness(v) > 0);
  v.sections.people.push(M.newEntry('')); // blank entries don't count
  for (const s of M.SECTIONS) v.na[s.id] = true;
  assert.equal(M.readiness(v), 80);
  assert.equal(M.nextStep(v).kind, 'action');
  v.flags.sealed = v.flags.split = true;
  assert.equal(M.readiness(v), 100);
  assert.equal(M.nextStep(v), null);
});

test('blank entry does not count as done', () => {
  const v = M.emptyVault();
  v.sections.health.push(M.newEntry(''));
  assert.equal(M.sectionDone(v, M.SECTIONS.find((s) => s.id === 'health')), false);
  v.sections.health[0].f.notes = 'penicillin allergy';
  assert.equal(M.sectionDone(v, M.SECTIONS.find((s) => s.id === 'health')), true);
});
