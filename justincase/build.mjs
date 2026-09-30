// Inline CSS + JS into one self-contained HTML file: dist/justincase.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = (f) => readFileSync(new URL(`./src/${f}`, import.meta.url), 'utf8');
const js = ['crypto.js', 'model.js', 'app.js'].map(r)
  // strip the Node export shims; they are dead code in a browser and keep the inline script tidy
  .map((s) => s.replace(/^if \(typeof module.*$/m, ''))
  .join('\n');
if (js.includes('</script')) throw new Error('inline JS contains </script');
const html = r('template.html').replace('/*CSS*/', () => r('style.css')).replace('/*JS*/', () => js);
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/justincase.html', import.meta.url), html);
console.log(`dist/justincase.html  ${(html.length / 1024).toFixed(1)} KB`);
