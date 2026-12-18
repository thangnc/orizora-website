import assert from 'node:assert/strict';

// Start on Path III and reverse before the epilogue has filled the viewport.
export async function checkClosing(page) {
  const result = await page.evaluate(async () => {
    const last = document.querySelector('#night');
    const caption = last.querySelector('.copy');
    const scene = document.querySelector('.stage');
    const navigator = last.querySelector('.traveller');
    const feet = () => navigator.getBoundingClientRect().bottom - scene.getBoundingClientRect().bottom;
    const footer = document.querySelector('#closing');
    const offset = () => caption.getBoundingClientRect().top - scene.getBoundingClientRect().top;
    const start = offset();
    let drift = 0;
    for (const fraction of [.35, .15, 0]) {
      scrollTo({ top: last.offsetTop + fraction * innerHeight, behavior: 'instant' });
      for (let frame = 0; frame < 3; frame++) {
        await new Promise(requestAnimationFrame);
        drift = Math.max(drift, Math.abs(offset() - start), Math.abs(feet()));
      }
    }
    return { path: last.offsetHeight, closing: footer.offsetHeight, drift };
  });
  console.log('Epilogue in CSS pixels', result);
  assert.equal(result.closing, result.path, 'Coming soon should fill the same screen as Path III');
  assert.ok(result.drift < 1, 'Path III text and navigator must move with the scene at the footer');
}

// Project the crane body's origin from the actual WebGL transforms. This also
// catches a fixed hit target drifting away from the moving artwork.
export async function checkFlight(page) {
  const trace = await page.evaluate(async () => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const draw = gl.drawArrays;
    const samples = [];
    gl.drawArrays = function (...args) {
      if (args[2] === 45) {
        const program = gl.getParameter(gl.CURRENT_PROGRAM);
        const matrix = name => gl.getUniform(program, gl.getUniformLocation(program, name));
        const view = matrix('modelViewMatrix');
        const lens = matrix('projectionMatrix');
        const x = .5 - .5 * view[12] * lens[0] / view[14];
        const y = .5 + .5 * view[13] * lens[5] / view[14];
        if (samples.at(-1)?.x !== x || samples.at(-1)?.y !== y) samples.push({ x, y });
      }
      return draw.apply(gl, args);
    };
    const offsets = Array.from(document.querySelectorAll('section'), s => s.offsetTop);
    const headings = [...document.querySelectorAll('#edo h2, #crossing h2')];
    const chapter = document.querySelector('#chapter');
    let largestTitleStep = 0;
    function sampleTitles() {
      return headings.map(heading => heading.getBoundingClientRect().top / innerHeight);
    }
    async function stop(top) {
      let previous = sampleTitles();
      window.scrollTo({ top, behavior: 'instant' });
      let count = -1;
      for (let idle = 0; idle < 4;) {
        await new Promise(requestAnimationFrame);
        const titles = sampleTitles();
        for (const [i, y] of titles.entries()) {
          const opacity = Number(getComputedStyle(headings[i].closest('.copy')).opacity);
          const speaker = headings[i].closest('section').querySelector('.traveller');
          if (Number(getComputedStyle(speaker).opacity) !== opacity) {
            throw new Error('speaker and dialogue faded on different frames');
          }
          if (opacity > .8 && chapter.textContent !== headings[i].closest('section').dataset.label) {
            throw new Error('path label switched ahead of the visible heading');
          }
          if (opacity > .35) {
            largestTitleStep = Math.max(largestTitleStep, Math.abs(y - previous[i]));
          }
        }
        previous = titles;
        idle = samples.length === count ? idle + 1 : 0;
        count = samples.length;
      }
      const box = document.querySelector('.fly').getBoundingClientRect();
      const point = samples.at(-1);
      return { ...point, hit: point && box.left <= point.x * innerWidth && point.x * innerWidth <= box.right
        && box.top <= point.y * innerHeight && point.y * innerHeight <= box.bottom };
    }
    try {
      await stop(offsets[1] * .42);
      const first = await stop(0);
      const second = await stop(offsets[1]);
      const span = offsets[2] - offsets[1];
      await stop(offsets[1] + .32 * span);
      await stop(offsets[2]);
      await stop(offsets[2] - .32 * span);
      await stop(offsets[1]);
      const back = await stop(0);
      return { first, second, back, samples, largestTitleStep };
    } finally {
      gl.drawArrays = draw;
    }
  });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const { first, second, back, samples, largestTitleStep } = trace;
  const largestStep = Math.max(...samples.slice(1).map((p, i) => distance(p, samples[i])));
  console.log('Movement in viewport units', { betweenStops: distance(first,second), largestStep, largestTitleStep });
  assert.ok(largestTitleStep < .02, 'path heading jumps following abrupt scroll input');
  assert.ok(distance(first, second) > .08, 'crane stays pinned across scenes');
  assert.ok(largestStep < .075, 'crane jumps following abrupt scroll input');
  assert.ok(distance(first, back) < .002, 'reversing scroll must restore the starting pose');
  assert.ok(first.hit && second.hit && back.hit, 'crane must stay inside its touch target');
}
