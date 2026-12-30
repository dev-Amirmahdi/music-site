const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const sharp = require('sharp');

const sourcePath = path.resolve(__dirname, '../lib/page-images.ts');
const code = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
}).outputText;
const subject = new Module(sourcePath, module);
subject.filename = sourcePath;
subject.paths = module.paths;
const load = subject.require.bind(subject);
subject.require = (name) => {
  if (name === 'server-only') return {};
  if (name === './settings-store') return { settingsStore: () => ({}) };
  if (name === './page-images-schema') return {};
  return load(name);
};
subject._compile(code, sourcePath);
const { preparePageImage, ImageValidationError } = subject.exports;
async function image(width, height) {
  return sharp({ create: { width, height, channels: 3, background: '#785abc' } }).png().toBuffer();
}
(async () => {
  const valid = await image(1254, 1254);
  const output = await preparePageImage(valid, 'home', 'image/png');
  const metadata = await sharp(output).metadata();
  assert.equal(metadata.width, 1254);
  assert.equal(metadata.height, 1254);
  await assert.rejects(preparePageImage(await image(1253, 1254), 'home', 'image/png'), ImageValidationError);
  await assert.rejects(preparePageImage(valid, 'home', 'image/jpeg'), ImageValidationError);
  await assert.rejects(preparePageImage(Buffer.from('not an image'), 'home', 'image/png'), ImageValidationError);
  await assert.rejects(preparePageImage(await image(1199, 540), 'about', 'image/png'), ImageValidationError);
  await preparePageImage(await image(1200, 540), 'about', 'image/png');
  console.log('Page image validation checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
