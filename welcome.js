// Shared defaults for both surfaces. Tune at /tools/grass/ and sync this file to site/.
// Distances use the 720 × 378 artwork, angles are radians except *Deg, time is in seconds except *Ms.
const grassSettings = {
  seed: 38605, density: 10700, length: 19, lengthSpread: 46, thickness: 3, thicknessSpread: 7,
  angle: .78, angleWave: .28, angleX: .024, angleY: .016, scatter: .33,
  taper: .7, roughness: 1.5, gaps: .14, wax: .38,
  grain: 3200, grainAlpha: .37, grainWidth: .6, grainSpread: 1.4, grainHeight: .4,
  wind: .33, windX: .014, windY: .009, windSpeed: 2.1,
  ripple: .12, rippleX: -.018, rippleY: .036, rippleSpeed: 3,
  gust: 1.52, gustArea: 11100, decayMs: 500, frameMs: 32,
  brightness: 1.7, gradient: .008, contrast: 2.2, frequency: .006, phase: .25, tint: 1,
  shadowSeed: 516, shadowAngleDeg: 0, shadow: 1, shadowY: 0, shadowArea: 50000,
  sunlight: 1.39, lightX: -.025, lightY: .018, lightWind: 1.63,
  patch: .75, patchX: .032, patchY: -.017, patchSpeed: .72,
  fleck: .45, fleckX: .045, fleckY: .062, fleckSpeed: .53,
  greens: ['#1e713e', '#1e8044', '#2a8d3e', '#439f3d', '#70b840', '#99ca44', '#c3d94f', '#e8e863', '#fff08a'],
  highlights: ['#d8ebcb', '#e6f4d7', '#f4fadf', '#ffffea'],
  sampleStep: 3, textThreshold: 255,
  // Website only
  textColor: '#ffffea', litAlpha: .45, detailAlpha: .89, textBend: 4, strip: 4,
  buttonShadow: 0, blur: 0, offsetY: 1, tailLean: -14, corner: 91,
};

// Paint the wax grain once. Each band is the same broken stroke in a different
// shade, so wind can change its direction and colour without flickering noise.
function crayonBrush(random, p) {
  const colors = [...p.greens, ...p.highlights];
  const brush = document.createElement('canvas');
  brush.width = 48;
  brush.height = 12 * colors.length;
  const ink = brush.getContext('2d');
  for (let x = 0; x < brush.width; x++) {
    const radius = 5 * Math.sin(Math.PI * x / brush.width) ** p.taper;
    for (let y = 0; y < 12; y++) {
      const distance = Math.abs(y - 5.5);
      if (distance > radius + random() * p.roughness || random() < p.gaps) continue;
      ink.globalAlpha = p.wax + (1 - p.wax) * random();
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
      && mask[4 * (row * width + col) + 3] >= grassSettings.textThreshold;
  };
}

function bladeSections(blade, inLight) {
  const { x, y, angle, length } = blade;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const sections = [];
  // Let fine strokes run farther across the edge than broad ones.
  const count = Math.ceil(length / Math.max(1, grassSettings.sampleStep - blade.thickness));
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
function renderWelcomeGrass(canvas, maskCtx, inLight, options) {
  let current = startGrass(canvas, maskCtx, inLight, options);
  function refresh(light) {
    inLight = light;
    current.updateLight(light);
  }
  // The local tuning tool can replace the generated textures without adding animation loops.
  refresh.rebuild = (light = inLight) => {
    inLight = light;
    current.stop();
    current = startGrass(canvas, maskCtx, light, options, true);
  };
  return refresh;
}

function startGrass(canvas, maskCtx, inLight, { target = canvas, detail, bleed = 0, tailCenter } = {}, immediate = false) {
  const { width, height } = maskCtx.canvas;
  const mask = maskCtx.getImageData(0, 0, width, height).data;
  const p = grassSettings;
  // Independent phases reshape the canopy without consuming the blade/brush RNG.
  // Zero keeps the original light field. Limit drift so the title stays shaded.
  let shadowState = Math.imul(p.shadowSeed, 0x9e3779b1);
  function shadowPhase() {
    if (!p.shadowSeed) return 0;
    shadowState = (Math.imul(shadowState, 1664525) + 1013904223) >>> 0;
    return (shadowState / 4294967296 - .5) * 2 * Math.PI;
  }
  const canopyPhase = shadowPhase() * .2;
  const lightPhase = shadowPhase();
  const patchPhase = shadowPhase();
  const fleckPhase = shadowPhase();

  // Inverse-map the canopy about the bubble body centre. Positive degrees turn
  // clockwise on screen, leaving the vertical base gradient and wind in place.
  const rotation = p.shadowAngleDeg * Math.PI / 180;
  const shadowCos = Math.cos(rotation);
  const shadowSin = Math.sin(rotation);

  let seed = p.seed;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const brush = crayonBrush(random, p);
  const blades = [];
  const tail = [];
  const tailOrigin = 213.433 * 2 - 68;
  // Constrain only the centres. The pointed ends can sway outside the bubble.
  for (let i = 0; i < p.density; i++) {
    const x = random() * width;
    const y = random() * height;
    const alpha = 4 * (Math.floor(y) * width + Math.floor(x)) + 3;
    if (mask[alpha] < 128) continue;
    const blade = {
      x, y,
      length: p.length + random() * p.lengthSpread, thickness: p.thickness + random() * p.thicknessSpread,
      angle: p.angle - p.angleWave * Math.sin((width - x) * p.angleX + y * p.angleY) - (random() - .5) * p.scatter,
      tint: (random() - .5) * p.tint,
    };
    // Taper the website tail itself, leaving the wax tips free to sway.
    // The SVG body ends at row 303 and its rounded tail spans 48 rows.
    if (tailCenter && y >= 304) {
      const depth = (y - 304) / 48;
      const taper = 1 - .7 * depth;
      blade.length *= taper;
      blade.thickness *= 1 - .45 * depth;
      blade.y += 6 * depth;
      const spread = (x - tailOrigin) * (1 - depth ** 3);
      tail.push({ blade, offset: spread + p.tailLean * depth ** 2 * taper });
    }
    blades.push(blade);
  }

  // The tiny gaps where wax skips over the paper stay fixed as shadows move.
  const tooth = document.createElement('canvas');
  tooth.width = width;
  tooth.height = height;
  const paper = tooth.getContext('2d');
  for (let i = 0; i < p.grain; i++) {
    paper.globalAlpha = p.grainAlpha + (1 - p.grainAlpha) * random();
    paper.fillRect(random() * width, random() * height, p.grainWidth + random() * p.grainSpread, p.grainHeight);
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
  function bend(x, y, time, gust, wind = Math.sin((width - x) * p.windX + y * p.windY - time * p.windSpeed)) {
    const ripple = Math.sin(y * p.rippleY + (width - x) * p.rippleX + time * p.rippleSpeed);
    const distance = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
    return p.wind * wind + p.ripple * ripple + gust * Math.exp(-distance / p.gustArea);
  }

  function paint(now) {
    if (!canvas.getClientRects().length) {
      reduced.onchange = null;
      return;
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint);
    if (now - lastFrame < p.frameMs) return;
    lastFrame = now;
    const time = now / 1000;
    const gust = p.gust * Math.exp((pointer.time - now) / p.decayMs);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const blade of blades) {
      const { x, y, u, v, length, thickness } = blade;
      const wind = Math.sin((width - x) * p.windX + y * p.windY - time * p.windSpeed);
      const angle = blade.angle - bend(x, y, time, gust, wind);
      // Wind moves the patches of sunlight more slowly than the blades.
      const light = Math.sin(u * p.lightX + v * p.lightY + p.lightWind * wind + lightPhase)
        + p.patch * Math.sin(u * p.patchX + v * p.patchY + time * p.patchSpeed + patchPhase)
        + p.fleck * Math.sin(u * p.fleckX + v * p.fleckY + time * p.fleckSpeed + fleckPhase);
      const shade = p.brightness + y * p.gradient + p.contrast * Math.cos(u * p.frequency + p.phase + canopyPhase)
        + light * p.sunlight + blade.tint - p.shadow * Math.exp(-((v - p.shadowY) ** 2) / p.shadowArea);
      const band = Math.max(0, Math.min(p.greens.length - 1, Math.round(shade)));
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(cos, sin, -sin, cos, x + bleed, y + bleed);
      for (const { start, end, lit } of blade.sections) {
        const color = lit ? p.greens.length + Math.min(p.highlights.length - 1, band) : band;
        if (lit && detail) ctx.globalAlpha = p.litAlpha;
        ctx.drawImage(brush, start * 48, color * 12, (end - start) * 48, 12,
          (start - .5) * length, -thickness / 2, (end - start) * length, thickness);
        if (lit && detail) ctx.globalAlpha = 1;
      }
    }
    ctx.resetTransform();
    ctx.translate(bleed, bleed);
    if (detail) {
      ctx.globalAlpha = p.detailAlpha;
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
      const center = tailCenter();
      for (const { blade, offset } of tail) blade.x = center + offset;
    }
    for (const blade of blades) {
      const dx = blade.x - width / 2;
      const dy = blade.y - 304 / 2;
      // Mirror the light field with the strokes, without reversing the lettering.
      blade.u = width / 2 - dx * shadowCos - dy * shadowSin;
      blade.v = 304 / 2 - dx * shadowSin + dy * shadowCos;
      blade.sections = bladeSections(blade, light);
    }
  }
  sample(inLight);
  if (immediate) paint(performance.now());
  else frame = requestAnimationFrame(paint);
  function updateLight(nextLight) {
    sample(nextLight);
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      lastFrame = -Infinity;
      frame = requestAnimationFrame(paint);
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    reduced.onchange = null;
    target.onpointermove = null;
  }
  return { updateLight, stop };
}
