#!/usr/bin/env node
// Runs the browser end-to-end scenarios (tests/e2e/scenarios.mjs) in headless Edge or Chrome.
// The browser is driven over a pipe (--remote-debugging-pipe), so no network port is opened.
// Screenshots and DOM snapshots go to tests/e2e/out/.  Options:
//   --only=<scenario>   run one scenario        --firefox   also render the snapshots in Firefox
//   --docs              regenerate the README screenshots in docs/screenshots/ (fictional data, no tests)
//   CAREOPS_BROWSER=<path to chrome/edge>       CAREOPS_FIREFOX=<path to firefox>
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PAGES } from './scenarios.mjs';
import { DOCS_PAGES } from './docs-scenarios.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const OUT = path.join(here, 'out');
const args = process.argv.slice(2);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
const withFirefox = args.includes('--firefox');
const docsMode = args.includes('--docs');
const DOCS_OUT = path.join(root, 'docs', 'screenshots');
const fileUrl = (rel) => pathToFileURL(path.join(root, rel)).href;

function findBrowser() {
  const env = process.env.CAREOPS_BROWSER;
  const candidates = env ? [env] : [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}
function findFirefox() {
  const env = process.env.CAREOPS_FIREFOX;
  return [env, 'C:\\Program Files\\Mozilla Firefox\\firefox.exe', '/Applications/Firefox.app/Contents/MacOS/firefox', '/usr/bin/firefox'].find((p) => p && fs.existsSync(p));
}

// ---------- a minimal DevTools-protocol client over the pipe ----------
class Browser {
  constructor(exe) {
    this.profile = fs.mkdtempSync(path.join(os.tmpdir(), 'careops-e2e-'));
    this.proc = spawn(exe, [
      '--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + this.profile,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking',
      '--disable-component-update', '--disable-features=Translate,msEdgeSidebarV2,EdgeCollections', '--hide-scrollbars', '--mute-audio',
      // Test-only: let file:// pages load modules and WebAssembly from the repo. Never browse the web with these.
      '--allow-file-access-from-files', '--disable-web-security',
      // CI runners (Linux VMs) often cannot start Chrome's sandbox; only local test files are opened.
      ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
      'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
    this.stderr = '';
    this.proc.stderr.on('data', (d) => { this.stderr = (this.stderr + d).slice(-4000); });
    this.out = this.proc.stdio[3];
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Set();
    let buf = Buffer.alloc(0);
    this.proc.stdio[4].on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      let i;
      while ((i = buf.indexOf(0)) >= 0) {
        const msg = JSON.parse(buf.subarray(0, i).toString('utf8'));
        buf = buf.subarray(i + 1);
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(p.method + ': ' + msg.error.message)); else p.resolve(msg.result);
        } else for (const fn of this.listeners) fn(msg);
      }
    });
    this.closed = new Promise((r) => this.proc.on('exit', r));
  }
  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.out.write(JSON.stringify(msg) + '\0');
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(method + ': no reply (browser stderr: ' + this.stderr.slice(-300) + ')')); } }, 30000);
    });
  }
  async page({ width, height, mobile, bypassCSP, scale }) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => this.send(m, p, sessionId);
    await S('Page.enable');
    await S('Runtime.enable');
    await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale || 1, mobile: !!mobile });
    await S('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Kolkata' });
    if (bypassCSP) await S('Page.setBypassCSP', { enabled: true });
    const page = { targetId, sessionId, S, events: [], size: { width, height, mobile: !!mobile, scale: scale || 1 }, close: () => this.send('Target.closeTarget', { targetId }) };
    const fn = (m) => {
      if (m.sessionId !== sessionId) return;
      // "Leave site?" prompts (unsaved changes) would block a reload in a test, so accept them.
      if (m.method === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
      page.events.push(m);
      if (page.onEvent) page.onEvent(m);
    };
    this.listeners.add(fn);
    page.detach = () => this.listeners.delete(fn);
    return page;
  }
  async close() {
    try { await this.send('Browser.close'); } catch (e) { this.proc.kill(); }
    await Promise.race([this.closed, new Promise((r) => setTimeout(r, 5000))]);
    try { fs.rmSync(this.profile, { recursive: true, force: true }); } catch (e) { /* the browser may still hold files */ }
  }
}

// ---------- screenshots and DOM snapshots ----------
// Full-page screenshot: grow the viewport to the page height so fixed bars sit at the bottom, then restore it.
async function screenshot(page, name, o) {
  o = o || {};
  const dir = o.dir === 'docs' ? DOCS_OUT : OUT;
  const dpr = page.size.scale;
  let height = page.size.height;
  if (o.full !== false) {
    const m = await page.S('Page.getLayoutMetrics');
    const size = m.cssContentSize || m.contentSize;
    height = Math.min(Math.max(Math.ceil(size.height), page.size.height), 4000);
  }
  if (height > page.size.height) {
    await page.S('Emulation.setDeviceMetricsOverride', { width: page.size.width, height, deviceScaleFactor: dpr, mobile: page.size.mobile });
    await new Promise((r) => setTimeout(r, 150));
  }
  const { data } = await page.S('Page.captureScreenshot', { format: 'png' });
  if (height > page.size.height) await page.S('Emulation.setDeviceMetricsOverride', { width: page.size.width, height: page.size.height, deviceScaleFactor: dpr, mobile: page.size.mobile });
  fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(data, 'base64'));
}
async function snapshot(page, name, pageRel) {
  const { result } = await page.S('Runtime.evaluate', { expression: 'document.documentElement.outerHTML', returnByValue: true });
  const base = pathToFileURL(path.join(root, path.dirname(pageRel)) + path.sep).href;
  const html = '<!doctype html>\n' + result.value
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<head>/i, '<head><base href="' + base + '">')
    .replace(/<html([^>]*)>/i, (m0, a) => '<html' + a.replace(/class="([^"]*)"/, 'class="$1 no-anim"') + (/class=/.test(a) ? '' : ' class="no-anim"') + '>');
  fs.writeFileSync(path.join(OUT, name + '.html'), html);
}

// ---------- one scenario ----------
async function runScenario(browser, name, pages) {
  const spec = pages[name];
  const page = await browser.page({ width: spec.width || (spec.mobile ? 412 : 1440), height: spec.height || 900, mobile: spec.mobile, bypassCSP: true, scale: spec.scale });
  await page.S('Runtime.addBinding', { name: '__e2eSend' });
  const errors = [];
  const shots = [];
  const done = new Promise((resolve) => {
    page.onEvent = async (m) => {
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errors.push((d.exception && d.exception.description) || d.text);
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        errors.push('console.error: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
      } else if (m.method === 'Runtime.bindingCalled' && m.params.name === '__e2eSend') {
        const msg = JSON.parse(m.params.payload);
        if (msg.type === 'shot') {
          try {
            await screenshot(page, msg.name, msg);
            if (msg.dir !== 'docs') { await snapshot(page, msg.name, spec.page); shots.push(msg.name); }
          }
          catch (e) { errors.push('screenshot ' + msg.name + ': ' + e.message); }
          await page.S('Runtime.evaluate', { expression: 'window.__e2eAck && window.__e2eAck()' });
        } else if (msg.type === 'done') resolve(msg.results);
      }
    };
  });
  await page.S('Page.navigate', { url: fileUrl(spec.page) + '?e2e=' + encodeURIComponent(name) + (spec.hash || '') });
  const timeout = new Promise((resolve) => setTimeout(() => resolve([{ title: 'finish within 180 s', ok: false, error: 'Timed out' }]), 180000));
  const results = await Promise.race([done, timeout]);
  page.detach();
  await page.close();
  return { name, results, errors, shots };
}

// ---------- pages opened without a backend (config.js ignored): they must load under the CSP and ask to connect ----------
async function runStatic(browser, item) {
  const page = await browser.page({ width: item.mobile ? 412 : 1280, height: 900, mobile: item.mobile, bypassCSP: false });
  const errors = [];
  page.onEvent = (m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  };
  await page.S('Log.enable');
  const csp = [];
  const prev = page.onEvent;
  page.onEvent = (m) => { prev(m); if (m.method === 'Log.entryAdded' && /Content Security Policy|Refused to/i.test(m.params.entry.text)) csp.push(m.params.entry.text); };
  await page.S('Page.navigate', { url: fileUrl(item.page) + '?e2e=unconfigured' });
  let text = '';
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const { result } = await page.S('Runtime.evaluate', { expression: 'document.readyState + "|" + (document.body ? document.body.innerText : "")', returnByValue: true });
    text = result.value || '';
    if (text.startsWith('complete|') && text.includes(item.expect)) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  await screenshot(page, item.name);
  await snapshot(page, item.name, item.page);
  page.detach();
  await page.close();
  const ok = text.includes(item.expect) && !errors.length && !csp.length;
  return { name: item.name, results: [{ title: 'shows “' + item.expect + '”', ok, error: ok ? undefined : [text.includes(item.expect) ? '' : 'text not found', ...errors, ...csp].filter(Boolean).join(' | ') }], errors: [], shots: [item.name] };
}
const STATIC = [
  { name: 'home', page: 'index.html', expect: 'Open the ops console' },
  { name: 'ops-0-connect', page: 'ops/index.html', expect: 'Connect your backend' },
  { name: 'parent-0-connect', page: 'parent/index.html', expect: 'Connect your backend', mobile: true },
  { name: 'caregiver-0-connect', page: 'caregiver/index.html', expect: 'Connect your backend', mobile: true },
];

// ---------- Firefox: render every snapshot to catch layout differences ----------
function firefoxRender(ff, names) {
  const dir = path.join(OUT, 'firefox');
  fs.mkdirSync(dir, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'careops-ff-'));
  const made = [];
  for (const n of names) {
    const mobile = /^(parent|caregiver)/.test(n);
    const png = path.join(dir, n + '.png');
    fs.rmSync(png, { force: true });
    spawnSync(ff, ['--headless', '--no-remote', '--profile', profile, '--window-size=' + (mobile ? '412,900' : '1440,900'), '--screenshot', png, pathToFileURL(path.join(OUT, n + '.html')).href], { timeout: 60000, stdio: 'ignore' });
    if (fs.existsSync(png)) made.push(n);
  }
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  return made;
}

// ---------- main ----------
const exe = findBrowser();
if (!exe) { console.error('No Chrome or Edge found. Set CAREOPS_BROWSER to the browser executable.'); process.exit(2); }
if (!fs.existsSync(path.join(here, '..', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'))) {
  console.error('PGlite is missing. Run "npm install" in the tests folder first.');
  process.exit(2);
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
if (docsMode) {
  fs.mkdirSync(DOCS_OUT, { recursive: true });
  for (const f of fs.readdirSync(DOCS_OUT)) if (f.endsWith('.png')) fs.rmSync(path.join(DOCS_OUT, f));
}
console.log('\n' + (docsMode ? 'README screenshots' : 'Browser end-to-end tests') + ' (' + path.basename(exe) + ')');
const browser = new Browser(exe);
const all = [];
try {
  await browser.send('Browser.getVersion');
  const pages = docsMode ? DOCS_PAGES : PAGES;
  if (!only && !docsMode) for (const item of STATIC) all.push(await runStatic(browser, item));
  for (const name of Object.keys(pages)) if (!only || only === name) all.push(await runScenario(browser, name, pages));
} finally {
  await browser.close();
}
let passed = 0, failed = 0;
for (const s of all) {
  console.log('  ' + s.name);
  for (const r of s.results) {
    if (r.skipped) { console.log('    - ' + r.title + ' (skipped)'); continue; }
    if (r.ok) passed++; else failed++;
    console.log('    ' + (r.ok ? '✓ ' : '✗ ') + r.title + (r.ok ? '' : '\n        ' + r.error));
  }
  if (s.errors.length) { failed++; console.log('    ✗ page errors:\n        ' + s.errors.join('\n        ')); }
}
if (withFirefox) {
  const ff = findFirefox();
  if (!ff) console.log('  Firefox not found; skipped the Firefox render check.');
  else {
    const names = all.flatMap((s) => s.shots);
    const made = firefoxRender(ff, names);
    console.log('  Firefox rendered ' + made.length + ' of ' + names.length + ' snapshots → tests/e2e/out/firefox/');
    if (made.length < names.length) failed++;
  }
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(all, null, 2));
console.log(`  ${passed} passed, ${failed} failed  ·  screenshots in tests/e2e/out/`);
process.exitCode = failed ? 1 : 0;
