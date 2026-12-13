// The welcome page's crayon brush, adapted to the responsive reader bubble.
(() => {
  const canvas = document.getElementById('grass');
  const reader = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, time: -Infinity };
  const colors = ['#196938', '#19773d', '#258638', '#439f3d', '#70b840',
    '#99ca44', '#c3d94f', '#e8e863', '#fff08a'];
  let seed = 329;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // Cache the grain so it stays on each blade as it moves.
  const brush = document.createElement('canvas');
  brush.width = 48;
  brush.height = 12 * colors.length;
  const ink = brush.getContext('2d');
  for (let x = 0; x < brush.width; x++) {
    const radius = 5 * Math.sin(Math.PI * x / brush.width) ** .7;
    for (let y = 0; y < 12; y++) {
      if (Math.abs(y - 5.5) > radius + random() * 1.5 || random() < .14) continue;
      ink.globalAlpha = .4 + .6 * random();
      colors.forEach((color, index) => {
        ink.fillStyle = color;
        ink.fillRect(x, index * 12 + y, 1, 1);
      });
    }
  }

  const blades = [];
  let scale, shape, frame, visible = false, last = -Infinity;
  function layout() {
    const bounds = canvas.getBoundingClientRect();
    const css = getComputedStyle(reader, '::before');
    const rim = -parseFloat(css.left);
    const radius = parseFloat(css.borderTopLeftRadius);
    const tip = parseFloat(css.getPropertyValue('--tip'));
    const width = bounds.width - 32;
    const height = bounds.height - 32 - tip;
    scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(bounds.width * scale);
    canvas.height = Math.round(bounds.height * scale);
    ctx.resetTransform();

    // Point the welcome bubble towards the rabbit on both title layouts.
    const rabbit = document.querySelector('.mascot').getBoundingClientRect();
    const x = Math.max(16 + radius + tip, rabbit.left + rabbit.width / 2 - bounds.left);
    const y = 16 + height;
    shape = new Path2D();
    shape.roundRect(16, 16, width, height, radius);
    shape.moveTo(x - 1.35 * tip, y - 1);
    shape.bezierCurveTo(x - .48 * tip, y, x - .38 * tip, y + tip, x, y + tip);
    shape.bezierCurveTo(x + .38 * tip, y + tip, x + .48 * tip, y, x + 1.35 * tip, y - 1);
    shape.closePath();

    // Skip strokes hidden behind the white panel.
    const panel = new Path2D();
    const inset = 16 + rim + 12;
    panel.roundRect(inset, inset, bounds.width - 2 * inset, bounds.height - tip - 2 * inset, radius - rim - 12);
    seed = 329;
    blades.length = 0;
    const size = Math.min(1, rim / 24);
    const count = bounds.width * bounds.height / (17 * size * size);
    for (let i = 0; i < count; i++) {
      const u = random() * bounds.width;
      const v = random() * bounds.height;
      if (!ctx.isPointInPath(shape, u, v) || ctx.isPointInPath(panel, u, v)) continue;
      blades.push({
        x: u, y: v, length: (10 + random() * 18) * size, thickness: (1.5 + random() * 3.5) * size,
        angle: -.78 + .25 * Math.sin(u * .048 + v * .032) + (random() - .5) * .48,
        tint: (random() - .5) * 3 + 1.4 * Math.cos(u * .016 + v * .012)
      });
    }
    restart();
  }

  function paint(now) {
    if (visible && !reduced.matches) frame = requestAnimationFrame(paint);
    if (now - last < 32) return;
    last = now;
    const time = now / 1000;
    const gust = Math.exp((pointer.time - now) / 420);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#439f3d';
    ctx.fill(shape);
    for (const { x, y, angle, length, thickness, tint } of blades) {
      const wind = Math.sin(x * .028 + y * .018 - time * 2.1);
      const ripple = Math.sin(y * .072 - x * .036 + time * 3);
      const distance = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
      const tilt = angle + .14 * wind + .08 * ripple + gust * Math.exp(-distance / 1200);
      const light = Math.sin(x * .036 + y * .052 + .7 * wind) + .75 * Math.sin(x * .064 - y * .034 + time * .72);
      const band = Math.max(0, Math.min(8, Math.round(3.6 + light * 1.4 + tint)));
      const cos = Math.cos(tilt) * scale;
      const sin = Math.sin(tilt) * scale;
      ctx.setTransform(cos, sin, -sin, cos, x * scale, y * scale);
      ctx.drawImage(brush, 0, band * 12, 48, 12, -length / 2, -thickness / 2, length, thickness);
    }
  }

  function restart() {
    cancelAnimationFrame(frame);
    last = -Infinity;
    if (visible && shape) paint(performance.now());
  }
  reader.closest('main').addEventListener('pointermove', event => {
    if (reduced.matches || !visible) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.time = performance.now();
  });
  reduced.addEventListener('change', restart);
  new ResizeObserver(layout).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    restart();
  }).observe(canvas);
})();
