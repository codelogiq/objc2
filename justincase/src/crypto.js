/* Just In Case — crypto + secret sharing. No dependencies. Works in browsers and Node 20+. */
const JICrypto = (() => {
  'use strict';
  const C = globalThis.crypto;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const ITER_DEFAULT = 600000; // OWASP 2023 guidance for PBKDF2-HMAC-SHA256

  // ---------- encoding helpers ----------
  const b64 = (buf) => {
    const u = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const b32enc = (bytes) => {
    let bits = 0, val = 0, out = '';
    for (const b of bytes) {
      val = (val << 8) | b; bits += 8;
      while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out;
  };
  const b32dec = (str) => {
    let bits = 0, val = 0; const out = [];
    for (const ch of str) {
      const i = B32.indexOf(ch);
      if (i < 0) throw new Error('BAD_SHARE');
      val = (val << 5) | i; bits += 5;
      if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return Uint8Array.from(out);
  };

  // ---------- secure random ----------
  const randInt = (n) => { // unbiased integer in [0, n)
    const lim = Math.floor(0x100000000 / n) * n;
    const a = new Uint32Array(1);
    do { C.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  };

  // ---------- passphrases ----------
  const CONS = 'bdfghjklmnprstvz', VOW = 'aeiou';
  const WORD_BITS = Math.log2(CONS.length ** 3 * VOW.length ** 2); // CVCVC
  const generatePassphrase = (words = 5) => {
    const out = [];
    for (let w = 0; w < words; w++) {
      let s = '';
      for (let i = 0; i < 5; i++) s += i % 2 ? VOW[randInt(5)] : CONS[randInt(CONS.length)];
      out.push(s);
    }
    return out.join('-');
  };
  const generatedBits = (words = 5) => Math.round(words * WORD_BITS);
  // Deliberately conservative estimate for user-chosen passphrases.
  const estimateBits = (p) => {
    if (!p) return 0;
    let pool = 0;
    if (/[a-z]/.test(p)) pool += 26;
    if (/[A-Z]/.test(p)) pool += 26;
    if (/\d/.test(p)) pool += 10;
    if (/[^A-Za-z0-9]/.test(p)) pool += 20;
    const uniq = new Set(p.toLowerCase()).size;
    let bits = Math.min(p.length, uniq * 2) * Math.log2(pool || 1) * 0.8;
    if (/^(password|qwerty|letmein|123456|iloveyou)/i.test(p)) bits = Math.min(bits, 12);
    if (/(.)\1{3,}/.test(p)) bits *= 0.6;
    return Math.round(bits);
  };

  // ---------- vault encryption (PBKDF2 -> AES-256-GCM) ----------
  const norm = (p) => enc.encode(String(p).normalize('NFKC'));
  const deriveKey = async (pass, salt, iter) => {
    const base = await C.subtle.importKey('raw', norm(pass), 'PBKDF2', false, ['deriveKey']);
    return C.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  const aad = (iter) => enc.encode(`justincase|1|${iter}`);

  const newSession = async (pass, iter = ITER_DEFAULT) => {
    const salt = C.getRandomValues(new Uint8Array(16));
    return { salt, iter, key: await deriveKey(pass, salt, iter) };
  };
  const seal = async (session, data, label = '') => {
    const iv = C.getRandomValues(new Uint8Array(12));
    const ct = await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(session.iter) },
      session.key, enc.encode(JSON.stringify(data)));
    return { app: 'justincase', v: 1, kdf: 'PBKDF2-SHA256', iter: session.iter, salt: b64(session.salt),
      alg: 'AES-256-GCM', iv: b64(iv), ct: b64(ct), label };
  };
  const open = async (env, pass) => {
    if (!env || env.app !== 'justincase' || env.v !== 1) throw new Error('NOT_A_BINDER');
    const salt = unb64(env.salt);
    const key = await deriveKey(pass, salt, env.iter);
    try {
      const pt = await C.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv), additionalData: aad(env.iter) },
        key, unb64(env.ct));
      return { session: { salt, iter: env.iter, key }, data: JSON.parse(dec.decode(pt)) };
    } catch { throw new Error('BAD_PASSPHRASE'); }
  };

  // ---------- Shamir secret sharing over GF(256) (AES field, poly 0x11b) ----------
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x ^= ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 0xff; // multiply by generator 3
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  const div = (a, b) => { if (!b) throw new Error('DIV0'); return a ? EXP[(LOG[a] - LOG[b] + 255) % 255] : 0; };

  const crc16 = (bytes) => {
    let crc = 0xffff;
    for (const b of bytes) {
      crc ^= b << 8;
      for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc;
  };

  /** Split a UTF-8 string into n shares, any k of which reconstruct it. */
  const splitSecret = (secret, n, k) => {
    if (!(k >= 2 && n >= k && n <= 15)) throw new Error('BAD_PARAMS');
    const s = enc.encode(secret);
    const shares = Array.from({ length: n }, (_, i) => [i + 1]);
    for (const byte of s) {
      const coef = [byte, ...C.getRandomValues(new Uint8Array(k - 1))];
      for (let i = 0; i < n; i++) {
        const x = i + 1; let y = 0;
        for (let d = coef.length - 1; d >= 0; d--) y = mul(y, x) ^ coef[d]; // Horner
        shares[i].push(y);
      }
    }
    return shares.map((body) => {
      const c = crc16(body);
      const full = Uint8Array.from([...body, c >> 8, c & 255]);
      const txt = b32enc(full).match(/.{1,5}/g).join('-');
      return `JIC1-${k.toString(16).toUpperCase()}-${txt}`;
    });
  };

  const parseShare = (str) => {
    const parts = String(str).trim().toUpperCase().replace(/\s+/g, '').split('-');
    if (parts[0] !== 'JIC1' || !/^[2-9A-F]$/.test(parts[1] || '') || parts.length < 3) throw new Error('BAD_SHARE');
    const bytes = b32dec(parts.slice(2).join(''));
    const body = bytes.subarray(0, bytes.length - 2);
    if (body.length < 2 || crc16(body) !== ((bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1])) throw new Error('BAD_SHARE');
    return { k: parseInt(parts[1], 16), x: body[0], y: body.subarray(1) };
  };

  /** Reconstruct the secret string from >= k share strings. Wrong/insufficient shares yield junk; verify by decrypting. */
  const combineShares = (list) => {
    const sh = list.map(parseShare);
    if (!sh.length) throw new Error('NEED_MORE');
    const k = sh[0].k, len = sh[0].y.length;
    if (sh.some((s) => s.k !== k || s.y.length !== len)) throw new Error('MISMATCH');
    if (new Set(sh.map((s) => s.x)).size !== sh.length) throw new Error('DUPLICATE');
    if (sh.length < k) { const e = new Error('NEED_MORE'); e.need = k; e.have = sh.length; throw e; }
    const use = sh.slice(0, k);
    const out = new Uint8Array(len);
    for (let j = 0; j < len; j++) {
      let acc = 0;
      for (let i = 0; i < k; i++) {
        let num = 1, den = 1;
        for (let m = 0; m < k; m++) if (m !== i) { num = mul(num, use[m].x); den = mul(den, use[m].x ^ use[i].x); }
        acc ^= mul(use[i].y[j], div(num, den));
      }
      out[j] = acc;
    }
    return dec.decode(out);
  };

  return { ITER_DEFAULT, newSession, seal, open, generatePassphrase, generatedBits, estimateBits,
    splitSecret, combineShares, parseShare, b64, unb64, randInt };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = JICrypto;
