const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');
const Module = require('node:module');
const sharp = require('sharp');
const { unzipSync, zipSync } = require('fflate');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'puni-archive-'));
process.env.SITE_SETTINGS_DIR = temp;
delete process.env.SITE_ARCHIVE_KEY;
const modules = new Map();
function load(name) {
  const file = path.resolve(__dirname, '../lib', name + '.ts');
  if (modules.has(file)) return modules.get(file);
  const subject = new Module(file, module);
  subject.filename = file;
  subject.paths = module.paths;
  const native = subject.require.bind(subject);
  subject.require = id => id === 'server-only' ? {} : id.startsWith('@/lib/') ? load(id.slice(6)) : id.startsWith('./') ? load(id) : native(id);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  subject._compile(code, file);
  modules.set(file, subject.exports);
  return subject.exports;
}

async function test() {
  const { exportSettings, importSettings, ArchiveError, RevisionConflict } = load('settings-archive');
  const { readSettings, saveSettings, dataDir } = load('site-settings');
  const { savePageImage, readPageImages } = load('page-images');
  const { readHome, saveHome } = load('home-settings');
  assert.equal(dataDir, temp);
  const original = await exportSettings();
  assert.equal(Object.keys(unzipSync(original.bytes)).length, 8);
  const png = await sharp({ create:{width:1254,height:1254,channels:3,background:'#788abb'} }).png().toBuffer();
  await savePageImage('home', 0, png);
  const logo = crypto.randomUUID() + '.png';
  fs.writeFileSync(path.join(temp,'assets',logo), png);
  await saveSettings({ ...await readSettings(), siteName:'Test', logoUrl:'/api/site-assets/' + logo });
  await saveHome({ ...await readHome(), showLatest:false });
  const backup = await exportSettings();
  const entries = unzipSync(backup.bytes);
  assert.equal(Object.keys(entries).length, 10);
  assert.equal(entries['signature.bin'].length, 32);
  assert.equal(entries['.archive-key'], undefined);
  const unsigned = { ...entries };
  delete unsigned['signature.bin'];
  await assert.rejects(importSettings(zipSync(unsigned,{level:0}),backup.version), ArchiveError);
  const badMac = { ...entries, 'signature.bin': new Uint8Array(32) };
  await assert.rejects(importSettings(zipSync(badMac,{level:0}),backup.version), ArchiveError);
  process.env.SITE_ARCHIVE_KEY = crypto.randomBytes(32).toString('hex');
  await assert.rejects(importSettings(backup.bytes,backup.version), ArchiveError);
  delete process.env.SITE_ARCHIVE_KEY;
  assert.deepEqual(Buffer.from(entries['home.png']),png);
  await assert.rejects(importSettings(original.bytes,original.version),RevisionConflict);
  for (const bad of [Buffer.from('bad'), backup.bytes.slice(0,-10),
    zipSync({...entries,'../evil':png},{level:0}), zipSync(entries,{level:6}),
    zipSync({...entries,'home.json':Buffer.from('{}')},{level:0})]) {
    await assert.rejects(importSettings(bad,backup.version), ArchiveError);
  }
  async function altered(key, value, sign = true) {
    const files = {...entries, [key]:value};
    files['manifest.json'] = Buffer.from(JSON.stringify({format:'puni-settings-v2',
      files:Object.keys(files).sort().filter(k=>k!=='manifest.json' && k!=='signature.bin').map(k=>[k,crypto.createHash('sha256').update(files[k]).digest('hex')])}));
    if (sign) files['signature.bin'] = await load('archive-signature').signManifest(files['manifest.json']);
    return zipSync(files,{level:0});
  }
  await assert.rejects(importSettings(await altered('home.json',originalHome(),false),backup.version), ArchiveError);
  function originalHome() { return unzipSync(original.bytes)['home.json']; }
  await assert.rejects(importSettings(await altered('home.png',Buffer.from('bad')),backup.version),ArchiveError);
  await assert.rejects(importSettings(await altered('home.json',Buffer.from('{}')),backup.version),ArchiveError);
  assert.equal((await exportSettings()).version,backup.version);
  assert.equal(fs.readdirSync(path.join(temp,'assets')).length,2);
  await importSettings(original.bytes,backup.version);
  assert.equal((await readHome()).showLatest,true);
  assert.equal((await readSettings()).logoUrl,'');
  const before = await readSettings();
  const latest = await exportSettings();
  await importSettings(backup.bytes,latest.version);
  assert.equal(await saveSettings(before),null);
  const restored = await readSettings();
  assert.equal(restored.siteName,'Test');
  assert.notEqual(restored.logoUrl,'/api/site-assets/'+logo);
  assert.equal((await readHome()).showLatest,false);
  assert.deepEqual(fs.readFileSync(path.join(temp,'assets',path.basename((await readPageImages()).home))),png);
  const results = await Promise.all([saveSettings(restored),saveSettings(restored)]);
  assert.equal(results.filter(Boolean).length,1);
  const { readBounded, readForm } = load('settings-http');
  const raw = (value, headers = {}) => new Request('https://test.invalid/',{method:'POST',body:value,headers});
  await assert.rejects(readBounded(raw('12345'), 4), {status:413});
  await assert.rejects(readBounded(raw('123'), 4, true), {status:411});
  await assert.rejects(readBounded(raw('123',{'content-length':'4'}), 4), {status:400});
  assert.equal((await readBounded(raw('1234'),4)).length,4);
  const sample = new FormData();
  sample.append('file', new Blob(['a']), 'sample.png');
  assert.equal((await readForm(raw(sample),4096,['file'])).get('file').size,1);
  sample.append('file', new Blob(['b']), 'other.png');
  await assert.rejects(readForm(raw(sample),4096,['file']), {status:400});
  const api = load('../app/api/settings-archive/route');
  const url = 'http://localhost/api/settings-archive';
  process.env.BACKEND_URL = 'https://test.invalid/api/v1';
  const headers = {authorization:'Bearer test'};
  global.fetch = async () => Response.json({isSuccess:true,value:{roles:[{id:2}]}});
  assert.equal((await api.GET(new Request(url,{headers}))).status,403);
  assert.equal((await api.PUT(new Request(url,{headers,method:'PUT'}))).status,403);
  global.fetch = async () => Response.json({isSuccess:true,value:{roles:[{id:1}]}});
  const general = load('../app/api/site-settings/route');
  const json = body => general.PUT(raw(body,{ ...headers, 'content-type':'application/json' }));
  assert.equal((await general.PUT(raw('{}'))).status,403);
  assert.equal((await general.PUT(raw('{}',headers))).status,415);
  assert.equal((await json('x'.repeat(4097))).status,413);
  assert.equal((await json('{')).status,400);
  const previous = await readSettings();
  assert.equal((await json(JSON.stringify(previous))).status,200);
  assert.equal((await json(JSON.stringify(previous))).status,409);
  const response = await api.GET(new Request(url,{headers}));
  assert.equal(response.status,200);
  const bytes = await response.arrayBuffer();
  const version = response.headers.get('x-settings-version');
  const put = (v, length = bytes.byteLength) => api.PUT(new Request(url,{method:'PUT',body:bytes,headers:{
    ...headers,'x-settings-version':v,'content-type':'application/zip','content-length':String(length),
  }}));
  assert.equal((await put('')).status,428);
  assert.equal((await put(version,1000000000)).status,413);
  assert.equal((await put(version)).status,200);
  assert.equal((await put(version)).status,409);
  console.log('PASS: archive endpoints, admin checks, size and stale request rejection');
  console.log('PASS: isolated archive round-trip, images, defaults, old forms, conflicts, invalid ZIP, schema, paths, cleanup and concurrent edits');
}
test().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
  if (path.dirname(temp) === os.tmpdir() && path.basename(temp).startsWith('puni-archive-'))
    fs.rmSync(temp,{recursive:true,force:true});
});
