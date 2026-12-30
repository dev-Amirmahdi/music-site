/** Offline structural audit. Complements, but does not replace, a Next.js build or visual regression tests. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const base = path.resolve(import.meta.dirname, '..');
let checked = 0,
  errors = 0;
function walk(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = path.join(dir, d.name);
    if (d.isDirectory()) {
      if (!['node_modules', '.next'].includes(d.name)) walk(name);
      continue;
    }
    if (!/\.tsx?$/.test(name)) continue;
    const source = fs.readFileSync(name, 'utf8'),
      sf = ts.createSourceFile(
        name,
        source,
        ts.ScriptTarget.Latest,
        true,
        name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
    checked++;
    for (const issue of sf.parseDiagnostics) {
      const pos = sf.getLineAndCharacterOfPosition(issue.start);
      console.error(
        'SYNTAX',
        path.relative(base, name),
        pos.line + 1,
        ts.flattenDiagnosticMessageText(issue.messageText, ' '),
      );
      errors++;
    }
  }
}
walk(base);
const routes = [
  '/',
  '/remixes',
  '/special-remixes',
  '/aboutUs',
  '/favorites',
  '/account',
  '/account/login',
  '/account/register',
  '/account/forgot-password',
  '/checkout',
  '/checkout/success',
  '/profile',
  '/profile/information',
  '/profile/orders',
  '/profile/changePassword',
  '/profile/wallet',
  '/parcel',
];
const router = fs.readFileSync(path.join(base, 'components/routes.tsx'), 'utf8');
for (const route of routes) {
  const segment = route.split('/').filter(Boolean)[0];
  if (segment && !new RegExp(`\\bfirst\\s*===\\s*['"]${segment}['"]`).test(router)) {
    console.error('MISSING ROUTE', route);
    errors++;
  }
}
const fixedAssets = ['/assets/placeholder.svg', '/assets/dj-puni-favicon.svg'];
for (const asset of fixedAssets) {
  if (!fs.existsSync(path.join(base, 'public', asset))) {
    console.error('MISSING ASSET', asset);
    errors++;
  }
}
const sheet = fs.readFileSync(path.join(base, 'styles/legacy.scss'), 'utf8');
for (const token of [
  '--color-background',
  '--color-primary',
  '--color-surface',
  '--color-accent',
  '--layout-page-padding-block',
]) {
  if (!sheet.includes(token)) {
    console.error('MISSING THEME TOKEN', token);
    errors++;
  }
}
console.log(
  `Audit: ${checked} TS/TSX source files parsed; ${routes.length} route references; ${fixedAssets.length} assets; ${errors} findings.`,
);
process.exitCode = errors ? 1 : 0;
