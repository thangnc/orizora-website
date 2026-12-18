import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', watch: null, hmr: false } });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1600, 555]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    // Preserve the drawing buffer only during offline artwork generation.
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return original.call(this, type, { ...options, preserveDrawingBuffer: true });
      };
    });
    await page.route(/^http:\/\/[^/]+\/\w+(-tall)?\.webp$/, route => route.abort());
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('canvas');
    const sections = await page.locator('section').all();
    for (const section of sections) {
      const id = await section.getAttribute('id');
      await section.evaluate(node => node.scrollIntoView({ behavior: 'instant' }));
      const data = await page.evaluate(async () => {
        const target = document.querySelector('.fly');
        let previous;
        for (let idle = 0; idle < 4;) {
          await new Promise(requestAnimationFrame);
          const pose = target.style.cssText;
          idle = pose === previous ? idle + 1 : 0;
          previous = pose;
        }
        return document.querySelector('canvas').toDataURL('image/webp', .94);
      });
      await writeFile('public/' + id + (width === 555 ? '-tall' : '') + '.webp',
        Buffer.from(data.split(',')[1], 'base64'));
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
