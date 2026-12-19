import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { checkClosing, checkFlight } from './flight.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const failures = [];
const phone = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const prints = ['dawn', 'edo', 'crossing', 'night'];
const measurements = [];
const output = 'artifacts/coming-soon';
await mkdir(output, { recursive: true });

async function open(options, simulate) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !simulate) failures.push(message.text());
  });
  page.on('requestfailed', request => {
    if (!simulate && !request.failure().errorText.includes('ABORTED')) failures.push(request.url());
  });
  page.on('response', response => {
    if (response.status() >= 400) failures.push(response.url());
  });
  if (simulate) await simulate(page);
  await page.addInitScript(() => {
    window.lab = { lcp: null, cls: 0, longTasks: [] };
    for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask']) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (type === 'largest-contentful-paint') window.lab.lcp = entry.startTime;
          if (type === 'layout-shift' && !entry.hadRecentInput) window.lab.cls += entry.value;
          if (type === 'longtask') window.lab.longTasks.push(Math.round(entry.duration));
        }
      }).observe({ type, buffered: true });
    }
  });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  assert.match(await page.title(), /ORIZORA.*The Three Paths.*Coming soon/);
  assert.equal(await page.locator('#dawn .status').innerText().then(s => s.toLowerCase()), 'coming soon');
  assert.ok(await page.getByRole('heading', { name: /Orizora.*The Three Paths/i }).isVisible());
  assert.deepEqual(await page.locator('main h2').evaluateAll(nodes => nodes.map(h => h.textContent.trim())), ['Kagemichi', 'Yetgil', 'Zeeweg']);
  assert.equal(await page.locator('main .status').filter({ hasText: /Concept/ }).count(), 2);
  assert.deepEqual(await page.locator('figure figcaption').allTextContents(),
    ['Origami Crane', 'Kage', 'Joseon Witness', 'Dutch Sailor', 'Temple Storyteller']);
  assert.equal(await page.locator('figure blockquote').filter({ hasText: /“.+”/ }).count(), 5);
  assert.equal(await page.locator('.actor[role="img"][aria-label]').count(), 4);
  assert.equal(await page.locator('.arrows, [aria-label$=" scene"]').count(), 0);
  assert.ok(await page.evaluate(() => [...document.links].every(link =>
    link.hash && document.querySelector(link.hash) && link.origin === location.origin)));
  return page;
}

async function settle(page) {
  await page.evaluate(async () => {
    let previous;
    for (let idle = 0; idle < 4;) {
      await new Promise(requestAnimationFrame);
      const pose = document.querySelector('.fly').style.cssText;
      idle = pose === previous ? idle + 1 : 0;
      previous = pose;
    }
  });
}

async function checkSize(page, label) {
  const problems = await page.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth) bad.push('horizontal scroll');
    for (const element of document.querySelectorAll('h1, h2, p, a, button, blockquote, figcaption')) {
      const box = element.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1) bad.push(element.outerHTML.slice(0, 60));
    }
    const header = document.querySelector('header').getBoundingClientRect();
    const copy = document.querySelector('.copy').getBoundingClientRect();
    if (scrollY === 0 && header.bottom > copy.top) bad.push('overlapping header');
    return bad;
  });
  assert.deepEqual(problems, [], label + ' ' + problems);
}

async function capture(page, name) {
  await settle(page);
  await page.screenshot({ path: output + '/' + name + '.png', scale: 'css' });
}

async function checkStillCharacter(page, id) {
  const traveller = page.locator('#' + id + ' .traveller');
  assert.equal(await traveller.locator('button').count(), 0);
  assert.equal(await traveller.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  const actor = traveller.getByRole('img');
  assert.ok(await actor.isVisible());
  assert.match(await actor.evaluate(el => getComputedStyle(el).backgroundImage), /travellers(-small)?\.webp/);
}

async function navigate(page, key, index) {
  await page.keyboard.press(key);
  await page.waitForFunction(id => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 1, prints[index]);
  await settle(page);
  assert.equal(await page.locator('#chapter').textContent(), ['Prologue', 'Path I', 'Path II', 'Path III'][index]);
}

async function mobile() {
  const page = await open({ viewport: phone, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await page.waitForSelector('canvas');
  await page.waitForLoadState('networkidle');
  await settle(page);
  const result = await page.evaluate(() => {
    const entries = [...performance.getEntriesByType('resource'), ...performance.getEntriesByType('navigation')];
    if (entries.some(r => r.name.includes('/audio/'))) throw Error('Audio fetched before consent');
    function bytes(pattern) {
      return entries.filter(r => pattern.test(r.name)).reduce((n, r) => n + r.transferSize, 0);
    }
    return { ...window.lab, total: bytes(/./), hero: bytes(/dawn-tall.webp/),
      scripts: bytes(/\.js$/), layers: bytes(/\/prints\//), characters: bytes(/travellers-small\.webp$/),
      resolution: document.querySelector('canvas').width };
  });
  measurements.push(result);
  console.log('Cold phone load', result);
  assert.ok(result.total <= 1024 * 1024);
  assert.ok(result.scripts <= 150 * 1024);
  assert.ok(result.hero > 0 && result.hero <= 350 * 1024);
  assert.ok(result.layers <= 2 * 1024 * 1024);
  assert.ok(result.characters > 0 && result.characters < 70 * 1024);
  assert.ok(result.resolution <= phone.width * 1.5);
  if (measurements.length === 1) {
    await checkFlight(page);
    await capture(page, '390-dawn');
    await page.locator('.fly').tap();
    await page.waitForTimeout(2200);
    for (const id of prints.slice(1)) {
      await page.locator('.explore').tap();
      await page.waitForFunction(id => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 1, id);
      await capture(page, '390-' + id);
      await checkStillCharacter(page, id);
    }
    await checkClosing(page);
    await page.locator('.explore').tap();
    await page.waitForFunction(() => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight+1);
    await capture(page, '390-closing');
    await checkStillCharacter(page, 'closing');
    await page.locator('footer a').tap();
    await page.waitForFunction(() => scrollY === 0);
  }
  await page.close();
}

async function checkSound() {
  const page = await open({ viewport: phone, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const toggle = page.getByRole('button', { name: /Sound/ });
  // Observe real decoded sources, keeping the browser's playback path intact.
  await page.evaluate(() => {
    window.sources = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      window.sources.push(this);
    };
  });
  await toggle.tap();
  await page.waitForFunction(() => window.sources.some(s => s.loop && s.context.state === 'running'));
  const loop = await page.evaluate(() => {
    const source = window.sources[0];
    const { buffer, loopStart, loopEnd } = source;
    const at = time => Math.round(time * buffer.sampleRate);
    const signal = buffer.getChannelData(0);
    return {
      seconds: loopEnd - loopStart, duration: buffer.duration,
      seam: Math.abs(signal[at(loopStart)] - signal[at(loopEnd) - 1]),
    };
  });
  assert.ok(Math.abs(loop.seconds - 37.05) < .001 && loop.duration > loop.seconds);
  assert.ok(loop.seam < .04, 'avoid abrupt changes at the loop boundary');
  await page.locator('.explore').tap();
  await page.waitForFunction(() => window.sources.some(s => !s.loop && s.buffer.duration < 1));
  await toggle.tap();
  await page.waitForFunction(() => window.sources[0].context.state === 'suspended');
  await toggle.press('Space');
  await page.waitForFunction(() => window.sources[0].context.state === 'running');
  assert.equal(await page.evaluate(() => window.sources.filter(s => s.loop).length), 1);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/audio/')).length), 2);
  await page.close();
}

async function journey() {
  const page = await open({ viewport: desktop });
  await page.waitForSelector('canvas');
  await checkFlight(page);
  await capture(page, '1440-dawn');
  for (const selector of ['.brand', '#sound', '#motion', '.fly']) {
    await page.keyboard.press('Tab');
    assert.ok(await page.locator(selector).evaluate(el => el.matches(':focus-visible')));
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(2100);
  for (let i=1; i<prints.length; i++) {
    await navigate(page, 'ArrowRight', i);
    await capture(page, '1440-' + prints[i]);
    await checkStillCharacter(page, prints[i]);
  }
  await checkClosing(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight+1);
  await capture(page, '1440-closing');
  await checkStillCharacter(page, 'closing');
  await navigate(page, 'ArrowLeft', 3);
  await navigate(page, 'ArrowLeft', 2);
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#night');
  await page.locator('.brand').click();
  await page.waitForFunction(() => scrollY === 0);
  for (const state of ['true', 'false']) {
    await page.locator('#sound').click();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), state);
  }
  await page.locator('#motion').click();
  assert.equal(await page.locator('canvas').count(), 0);
  await page.locator('#motion').click();
  await page.waitForSelector('canvas');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('canvas', { state: 'detached' });
  await navigate(page, 'ArrowRight', 1);
  await checkStillCharacter(page, 'edo');
  await navigate(page, 'ArrowLeft', 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForSelector('canvas');
  for (const [width, height] of [[320,568],[390,844],[768,1024],[1024,768],[844,390],[1440,900]]) {
    await page.setViewportSize({ width, height });
    await settle(page);
    await checkSize(page, String(width));
    await page.waitForSelector('canvas');
    await capture(page, String(width));
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await settle(page);
    await checkSize(page, width + ' enlarged');
    if (width === 320) await capture(page, '320-large');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await settle(page);
  }
  await page.close();
}

async function fallbacks() {
  for (const options of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' }]) {
    console.log('Still print', options);
    const page = await open({ viewport: phone, ...options });
    assert.equal(await page.locator('canvas').count(), 0);
    assert.ok(await page.locator('#dawn img').evaluate(img => img.naturalWidth > 0));
    assert.ok(!(await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('/scene-')))));
    await checkSize(page, JSON.stringify(options));
    await page.setViewportSize({ width: 320, height: 568 });
    await checkSize(page, '320 ' + JSON.stringify(options));
    await page.close();
  }
  for (const [label, simulate] of Object.entries({
    noWebGL: page => page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }),
    textures: page => page.route('**/prints/*-2.webp', route => route.abort()),
    images: page => page.route('**/*.webp', async route => {
      await new Promise(resolve => setTimeout(resolve, 300));
      await route.abort();
    }),
  })) {
    console.log('Fallback', label);
    const page = await open({ viewport: phone }, simulate);
    await page.waitForFunction(() => document.documentElement.classList.contains('still'));
    assert.equal(await page.locator('canvas').count(), 0);
    await checkSize(page, label);
    await navigate(page, 'ArrowRight', 1);
    await page.close();
  }
}

try {
  console.log('Chromium', browser.version());
  await checkSound();
  for (let i = 0; i < 3; i++) await mobile();
  await writeFile(output + '/lab.json', JSON.stringify({ browser: browser.version(), measurements }, null, 2));
  await journey();
  await fallbacks();
  assert.deepEqual(failures, []);
  console.log('Passed sound, navigation, responsive, keyboard, touch, motion and fallback checks.');
} finally {
  await browser.close();
  await server.close();
}
