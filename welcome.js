// Paint the wax grain once. Each band is the same broken stroke in a different
// shade, so wind can change its direction and colour without flickering noise.
function crayonBrush(random) {
  const colors = ['#196938', '#19773d', '#258638', '#439f3d', '#70b840',
    '#99ca44', '#c3d94f', '#e8e863', '#fff08a',
    '#d8ebcb', '#e6f4d7', '#f4fadf', '#ffffea'];
  const brush = document.createElement('canvas');
  brush.width = 48;
  brush.height = 12 * colors.length;
  const ink = brush.getContext('2d');
  for (let x = 0; x < brush.width; x++) {
    const radius = 5 * Math.sin(Math.PI * x / brush.width) ** .7;
    for (let y = 0; y < 12; y++) {
      const distance = Math.abs(y - 5.5);
      if (distance > radius + random() * 1.5 || random() < .14) continue;
      ink.globalAlpha = .4 + .6 * random();
      colors.forEach((color, index) => {
        ink.fillStyle = color;
        ink.fillRect(x, index * 12 + y, 1, 1);
      });
    }
  }
  return brush;
}

// Sample the lettering along each resting blade. The coloured sections
// then rotate with that blade, including when the pointer bends it.
function welcomeLight(ctx, title, scale) {
  const x = Math.round(title.offsetLeft * scale);
  const y = Math.round(title.offsetTop * scale);
  const width = Math.round(title.offsetWidth * scale);
  const height = Math.round(title.offsetHeight * scale);
  ctx.drawImage(title, x, y, width, height);
  const mask = ctx.getImageData(x, y, width, height).data;
  ctx.clearRect(x, y, width, height);
  return (u, v) => {
    const col = Math.floor(u) - x;
    const row = Math.floor(v) - y;
    return col >= 0 && col < width && row >= 0 && row < height
      && mask[4 * (row * width + col) + 3] >= 128;
  };
}

function bladeSections(blade, inLight) {
  const { x, y, angle, length } = blade;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const sections = [];
  // Let fine strokes run farther across the edge than broad ones.
  const count = Math.ceil(length / (14 - blade.thickness));
  for (let i = 0; i < count; i++) {
    const offset = ((i + .5) / count - .5) * length;
    const lit = inLight(x + offset * cos, y + offset * sin);
    const last = sections[sections.length - 1];
    if (last && last.lit === lit) last.end = (i + 1) / count;
    else sections.push({ start: i / count, end: (i + 1) / count, lit });
  }
  return sections;
}

async function drawWelcomeGrass(canvas, title) {
  const bubble = new Image();
  bubble.src = 'art/welcome-bubble.svg';
  await Promise.all([bubble.decode(), title.decode()]);
  if (!canvas.getClientRects().length) return;
  const { width, height } = canvas;
  const maskCtx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  const inLight = welcomeLight(maskCtx, title, width / canvas.clientWidth);
  maskCtx.drawImage(bubble, -68, -316, 856, 668.084);
  return renderWelcomeGrass(canvas, maskCtx, inLight);
}

// Both surfaces use the same 720 × 378 artwork. The website supplies a live
// lettering mask instead of a static SVG and forwards hit tests from the reader.
function renderWelcomeGrass(canvas, maskCtx, inLight, { target = canvas, detail, bleed = 0, tailCenter } = {}) {
  const { width, height } = maskCtx.canvas;
  const mask = maskCtx.getImageData(0, 0, width, height).data;
  let seed = 329;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const brush = crayonBrush(random);
  const blades = [];
  const tail = [];
  // Constrain only the centres. The pointed ends can sway outside the bubble.
  for (let i = 0; i < 10800; i++) {
    const x = random() * width;
    const y = random() * height;
    const alpha = 4 * (Math.floor(y) * width + Math.floor(x)) + 3;
    if (mask[alpha] < 128) continue;
    const blade = {
      x, y,
      length: 20 + random() * 36, thickness: 3 + random() * 7,
      angle: -.78 + .25 * Math.sin(x * .024 + y * .016) + (random() - .5) * .48,
      tint: (random() - .5) * 3,
    };
    // Row 303 still contains the body of the bubble. Move only the 48
    // rows below it, compensating for the leftward lean of the grass tips.
    if (tailCenter && y >= 304) {
      const depth = (y - 304) / 48;
      tail.push({ blade, x: x + 14 * depth ** 2 });
    }
    blades.push(blade);
  }

  // The tiny gaps where wax skips over the paper stay fixed as shadows move.
  const tooth = document.createElement('canvas');
  tooth.width = width;
  tooth.height = height;
  const paper = tooth.getContext('2d');
  for (let i = 0; i < 10500; i++) {
    paper.globalAlpha = .25 + .75 * random();
    paper.fillRect(random() * width, random() * height, .6 + random() * 1.4, 1);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, time: -Infinity };
  target.onpointermove = event => {
    if (target === canvas) {
      pointer.x = event.offsetX * 2;
      pointer.y = event.offsetY * 2;
    } else {
      const rect = target.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) * width / rect.width;
      pointer.y = (event.clientY - rect.top) * height / rect.height;
    }
    pointer.time = performance.now();
  };

  const ctx = canvas.getContext('2d');
  let frame;
  let lastFrame = -Infinity;
  // The fine strokes of the reader follow the same wind and pointer as the blades.
  function bend(x, y, time, gust, wind = Math.sin(x * .014 + y * .009 - time * 2.1)) {
    const ripple = Math.sin(y * .036 - x * .018 + time * 3);
    const distance = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
    return .14 * wind + .08 * ripple + gust * Math.exp(-distance / 4800);
  }

  function paint(now) {
    if (!canvas.getClientRects().length) {
      reduced.onchange = null;
      return;
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint);
    if (now - lastFrame < 32) return;
    lastFrame = now;
    const time = now / 1000;
    const gust = Math.exp((pointer.time - now) / 420);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const blade of blades) {
      const { x, y, length, thickness } = blade;
      const wind = Math.sin(x * .014 + y * .009 - time * 2.1);
      const angle = blade.angle + bend(x, y, time, gust, wind);
      // Wind moves the patches of sunlight more slowly than the blades.
      const light = Math.sin(x * .018 + y * .026 + .7 * wind)
        + .75 * Math.sin(x * .032 - y * .017 + time * .72)
        + .45 * Math.sin(x * .045 + y * .062 + time * .53);
      const shade = 1.7 + y * .013 + 2.4 * Math.cos(x * .0075 + .25)
        + light * 1.4 + blade.tint - 2.2 * Math.exp(-((y - 130) ** 2) / 6000);
      const band = Math.max(0, Math.min(8, Math.round(shade)));
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(cos, sin, -sin, cos, x + bleed, y + bleed);
      for (const { start, end, lit } of blade.sections) {
        const color = lit ? 9 + Math.min(3, band) : band;
        if (lit && detail) ctx.globalAlpha = .45;
        ctx.drawImage(brush, start * 48, color * 12, (end - start) * 48, 12,
          (start - .5) * length, -thickness / 2, (end - start) * length, thickness);
        if (lit && detail) ctx.globalAlpha = 1;
      }
    }
    ctx.resetTransform();
    ctx.translate(bleed, bleed);
    if (detail) {
      ctx.globalAlpha = .89;
      ctx.globalCompositeOperation = 'source-atop';
      detail(ctx, (x, y) => bend(x, y, time, gust));
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(tooth, 0, 0);
    if (bleed) {
      ctx.drawImage(tooth, 0, -height);
      ctx.drawImage(tooth, -width, 0);
      ctx.drawImage(tooth, width, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  reduced.onchange = () => {
    cancelAnimationFrame(frame);
    if (!reduced.matches) frame = requestAnimationFrame(paint);
  };
  function sample(light) {
    // Keep the same blades as the reader reflows or changes examples.
    if (tailCenter) {
      const offset = tailCenter() - (213.433 * 2 - 68);
      for (const { blade, x } of tail) blade.x = x + offset;
    }
    for (const blade of blades) blade.sections = bladeSections(blade, light);
  }
  sample(inLight);
  frame = requestAnimationFrame(paint);
  return function updateLight(nextLight) {
    sample(nextLight);
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      lastFrame = -Infinity;
      frame = requestAnimationFrame(paint);
    }
  };
}
