// End-to-end: drives the built file in real Chromium. Usage: node test/e2e.mjs
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire('/opt/node22/lib/node_modules/');
const { chromium } = require('playwright');
import assert from 'node:assert/strict';

const dist = path.resolve(import.meta.dirname, '../dist/justincase.html');
const url = 'file://' + dist;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const dl = mkdtempSync(path.join(tmpdir(), 'jic-'));
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console ' + m.text()); });
const requests = [];
page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.push(r.url()); });

await page.goto(url);
await page.fill('#c-name', 'Ada Rivera');
const pass = (await page.textContent('#c-pass-show')).trim();
assert.match(pass, /^[a-z]{5}(-[a-z]{5}){4}$/);
assert.ok(await page.isDisabled('#c-go'));
await page.check('#c-ack');
await page.click('#c-go');
await page.waitForSelector('.ring');
assert.match(await page.textContent('h1'), /Ada, here is/);

// fill a section via quick-add
await page.click('a.tile[href="#/s/people"]');
await page.click('[data-quick="Closest family member"]');
await page.fill('.entry .title', 'Grace Rivera');
await page.fill('.entry [data-k=phone]', '555-0100');
await page.fill('.entry [data-k=notes]', 'Has the spare key. Call my sister next.');
await page.waitForFunction(() => document.querySelector('#savestate').textContent.includes('Saved'));
// secret masking toggle
await page.click('a[href="#/s/digital"]', { timeout: 500 }).catch(() => {});
await page.goto(url + '#/s/digital');
await page.click('#add');
await page.fill('.entry .title', 'Email');
await page.fill('.entry [data-k=secret]', 'hunter2-secret');
assert.equal(await page.getAttribute('.entry [data-k=secret]', 'type'), 'password');
await page.click('[data-reveal]');
assert.equal(await page.getAttribute('.entry [data-k=secret]', 'type'), 'text');
await page.waitForFunction(() => document.querySelector('#savestate').textContent.includes('Saved'));

// stored data must be ciphertext
const raw = await page.evaluate(() => localStorage.getItem('justincase.vault.v1'));
assert.ok(raw && !raw.includes('Grace') && !raw.includes('hunter2') && !raw.includes('Ada'));

// XSS safety
await page.goto(url + '#/s/wishes'); await page.click('#add');
await page.fill('.entry .title', '<img src=x onerror=window.__pwned=1>');
await page.waitForTimeout(700);
await page.goto(url + '#/binder');
assert.equal(await page.evaluate(() => window.__pwned), undefined);

// binder hides secrets by default, shows on toggle
let paper = await page.textContent('.paper');
assert.ok(paper.includes('Grace Rivera') && paper.includes('Has the spare key'));
assert.ok(!paper.includes('hunter2-secret'));
await page.check('#sec');
assert.ok((await page.textContent('.paper')).includes('hunter2-secret'));

// reload -> locked; wrong pw rejected; right pw opens with data intact
await page.reload();
await page.waitForSelector('#unlock');
await page.fill('#u-pass', 'wrong-passphrase'); await page.click('#u-go');
await page.waitForSelector('#u-err:not([hidden])');
await page.fill('#u-pass', pass); await page.click('#u-go');
await page.waitForSelector('.ring');

// key shares
await page.goto(url + '#/share');
await page.fill('#n', '4'); await page.fill('#k', '3');
await page.fill('#pp', 'not-my-passphrase'); await page.click('#make');
await page.waitForSelector('#err:not([hidden])');
await page.fill('#pp', pass); await page.click('#make');
await page.waitForSelector('.sc');
const shares = await page.$$eval('.sc .code', (els) => els.map((e) => e.textContent.trim()));
assert.equal(shares.length, 4);
await page.fill('#test', shares.slice(0, 2).join('\n')); await page.click('#dotest');
await page.waitForSelector('#testres .warm');
await page.fill('#test', [shares[3], shares[0], shares[2]].join('\n')); await page.click('#dotest');
await page.waitForSelector('#testres .pill:not(.warm)');

// sealed copy export
await page.goto(url + '#/settings');
const [download] = await Promise.all([page.waitForEvent('download'), page.click('#seal')]);
const sealedPath = path.join(dl, download.suggestedFilename()); await download.saveAs(sealedPath);
const sealedHtml = readFileSync(sealedPath, 'utf8');
assert.ok(sealedHtml.startsWith('<!doctype html>') && sealedHtml.includes('"app":"justincase"'));
assert.ok(!sealedHtml.includes('Grace Rivera') && !sealedHtml.includes('hunter2'));

// open sealed copy in a fresh context (no localStorage): unlock with SHARES, read-only binder
const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage();
p2.on('pageerror', (e) => errors.push('sealed pageerror ' + e.message));
await p2.goto('file://' + sealedPath);
await p2.waitForSelector('#unlock');
assert.match(await p2.textContent('.pill'), /Sealed/);
await p2.click('#u-toggle');
await p2.fill('#u-shares', [shares[1], shares[2], shares[3]].join('\n'));
await p2.click('#u-go');
await p2.waitForSelector('.paper');
assert.ok((await p2.textContent('.paper')).includes('Grace Rivera'));
assert.equal(await p2.textContent('#savestate'), 'Read-only');
assert.equal(await p2.$('a[href="#/settings"]'), null);
// second-generation sealed copies still work: nothing to save in sealed mode
assert.equal(await p2.evaluate(() => localStorage.getItem('justincase.vault.v1')), null);

// erase
await page.fill('#erase-in', 'ERASE'); await page.click('#erase');
await page.waitForSelector('#create');

assert.deepEqual(requests, [], 'no network requests');
assert.deepEqual(errors, [], 'no console/page errors');
await browser.close();
console.log('e2e OK');
