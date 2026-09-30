// Records demo/justincase-demo.webm by driving the real built app. Usage: node demo/record.mjs
import { createRequire } from 'node:module';
import { mkdtempSync, copyFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire('/opt/node22/lib/node_modules/');
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const url = 'file://' + path.join(root, 'dist/justincase.html');
const tmp = mkdtempSync(path.join(tmpdir(), 'jic-demo-'));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: tmp, size: { width: 1280, height: 720 } }, acceptDownloads: true });
await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);width:max-content;max-width:94%;background:rgba(18,26,26,.94);color:#fff;font:600 21px/1.3 system-ui,sans-serif;padding:10px 22px;border-radius:14px;z-index:99999;opacity:0;transition:opacity .35s;text-align:center;pointer-events:none;box-shadow:0 8px 30px rgba(0,0,0,.35)';
  document.documentElement.append(c); window.__cap = (t) => { c.textContent = t; c.style.opacity = t ? 1 : 0; };
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;width:26px;height:26px;border-radius:50%;background:rgba(224,90,60,.45);border:3px solid #e05a3c;z-index:99999;pointer-events:none;transform:translate(-50%,-50%);left:-60px;top:-60px';
  document.documentElement.append(d);
  addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
}));
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);
const cap = async (t, ms = 2200) => { await page.evaluate((t) => window.__cap?.(t), t); await wait(ms); };
const click = async (sel) => { const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 22 }); await wait(160); await el.click(); };
const type = async (sel, text, d = 32) => { await click(sel); await page.keyboard.type(text, { delay: d }); };
const saved = () => page.waitForFunction(() => /Saved/.test(document.querySelector('#savestate')?.textContent || ''));

// 1. create
await page.goto(url); await wait(600);
const pass = (await page.textContent('#c-pass-show')).trim();
await cap('Just In Case: a private, offline binder for the people who’d have to sort things out.', 3200);
await type('#c-name', 'Ada Rivera'); 
await cap('A strong passphrase is generated on-device. No account. No server. No sign-up.', 3000);
await click('#c-ack'); await click('#c-go');
await page.waitForSelector('.ring'); await wait(900);
await cap('Readiness: 0. Let’s fill in what matters most, guided section by section.', 2600);

// 2. fill sections
await click('a.tile[href="#/s/people"]'); await wait(500);
await click('[data-quick="Closest family member"]'); await wait(400);
await type('.entry:last-child [data-k=relation]', 'Sister');
await type('.entry:last-child [data-k=phone]', '555-0142');
await type('.entry:last-child [data-k=notes]', 'Has the spare key. Please call her first.', 24);
await cap('Quick-add prompts remove the blank-page problem.', 1800);

await click('a[href="#/"]'); await wait(300);
await click('a.tile[href="#/s/health"]'); await wait(400);
await click('[data-quick="Medications & allergies"]'); await wait(300);
await type('.entry:last-child [data-k=notes]', 'Lisinopril 10mg daily. Allergic to penicillin.', 24);

await click('a[href="#/"]'); await wait(300);
await click('a.tile[href="#/s/digital"]'); await wait(400);
await click('[data-quick="Password manager"]'); await wait(300);
await type('.entry:last-child [data-k=service]', '1Password');
await type('.entry:last-child [data-k=secret]', 'correct-horse-battery');
await cap('Secrets stay masked on screen. Everything is encrypted with AES-256 before it touches storage.', 3200);
await click('.entry:last-child [data-reveal]'); await wait(900); await click('.entry:last-child [data-reveal]');
await type('.entry:last-child [data-k=notes]', 'Emergency kit is in the fireproof box.', 24);
await saved();

await click('a[href="#/"]'); await wait(1600);
await cap('Readiness climbs as real gaps close. Not a checklist for its own sake.', 2600);

// 3. binder
await click('a[href="#/binder"]'); await wait(700);
await type('#at', 'Sealed file on the blue USB stick, fireproof box', 20);
await cap('This is what your people will actually read. Print it, or save as PDF.', 2600);
await page.mouse.wheel(0, 520); await wait(1300); await page.mouse.wheel(0, 700); await wait(1500);
await cap('Passwords are left off the printout unless you choose otherwise.', 2600);
await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await wait(700);

// 4. share the key
await click('a[href="#/share"]'); await wait(700);
await cap('The hard problem: who holds the passphrase? Split it, so no single person can open it.', 3400);
await page.fill('#n', '5'); await page.fill('#k', '3'); await page.dispatchEvent('#n', 'input'); await page.dispatchEvent('#k', 'input'); await wait(700);
await cap('Any 3 of 5 trusted people can open it. Two or fewer learn nothing. Not a hint, nothing.', 3400);
await type('#pp', pass, 18);
await click('#make'); await page.waitForSelector('.sc'); await wait(600);
await cap('Five printable share cards. Shown once. Never stored anywhere.', 2600);
await page.mouse.wheel(0, 420); await wait(1200);
const shares = await page.$$eval('.sc .code', (els) => els.map((e) => e.textContent.trim()));
await click('#test');
await page.fill('#test', shares.slice(0, 2).join('\n')); await click('#dotest'); await wait(600);
await cap('Test recovery: two shares are not enough…', 2600);
await page.fill('#test', [shares[4], shares[0], shares[2]].join('\n')); await click('#dotest'); await wait(600);
await cap('…three, in any combination, open the binder.', 2800);

// 5. seal
await click('a[href="#/settings"]'); await wait(700);
await cap('One more step: a sealed copy. The whole app plus your encrypted data in a single file.', 3200);
const [dl] = await Promise.all([page.waitForEvent('download'), click('#seal')]);
const sealed = path.join(tmp, dl.suggestedFilename()); await dl.saveAs(sealed); await wait(1200);
await click('a[href="#/"]'); await wait(1800);
await cap('Readiness now reflects the whole loop: content, sealed copy, shared key.', 2800);

// 6. the heir's view
await page.evaluate(() => window.__cap?.(''));
await page.goto('file://' + sealed); await wait(800);
await cap('Years later. A family member double-clicks the sealed file. No install, no internet, no account.', 3600);
await click('#u-toggle'); await wait(300);
await page.fill('#u-shares', [shares[1], shares[3], shares[4]].join('\n')); await wait(700);
await cap('Three of Ada’s trusted people bring their shares.', 2200);
await click('#u-go'); await page.waitForSelector('.paper'); await wait(900);
await cap('The binder opens, read-only. Everything they need, in the order they need it.', 3600);
await page.mouse.wheel(0, 600); await wait(1500);

// 7. end card
await page.evaluate(() => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:#1f6f5c;color:#fff;display:grid;place-items:center;text-align:center;z-index:100000;font-family:Georgia,serif;opacity:0;transition:opacity .8s';
  d.innerHTML = '<div><div style="font-size:64px;font-weight:700">Just In Case</div><div style="font:500 26px system-ui;margin-top:16px;opacity:.9">Make it easy for the people who love you.</div><div style="font:500 19px system-ui;margin-top:34px;opacity:.75">Private · Offline · Encrypted · One file · 62 KB</div></div>';
  document.body.append(d); requestAnimationFrame(() => (d.style.opacity = 1));
});
await wait(4200);
const vid = page.video(); await ctx.close();
mkdirSync(path.join(root, 'demo'), { recursive: true });
copyFileSync(await vid.path(), path.join(root, 'demo/justincase-demo.webm'));
await browser.close(); console.log('recorded demo/justincase-demo.webm');
