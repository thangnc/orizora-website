import assert from 'node:assert/strict';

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
    async function stop(top) {
      window.scrollTo({ top, behavior: 'instant' });
      let count = -1;
      for (let idle = 0; idle < 4;) {
        await new Promise(requestAnimationFrame);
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
      const back = await stop(0);
      return { first, second, back, samples };
    } finally {
      gl.drawArrays = draw;
    }
  });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const { first, second, back, samples } = trace;
  const largestStep = Math.max(...samples.slice(1).map((p, i) => distance(p, samples[i])));
  console.log('Crane movement in viewport units', { betweenStops: distance(first,second), largestStep });
  assert.ok(distance(first, second) > .08, 'crane stays pinned across scenes');
  assert.ok(largestStep < .075, 'crane jumps following abrupt scroll input');
  assert.ok(distance(first, back) < .002, 'reversing scroll must restore the starting pose');
  assert.ok(first.hit && second.hit && back.hit, 'crane must stay inside its touch target');
}
