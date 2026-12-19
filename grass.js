// The HTML remains selectable and owns hit testing. Its text and icons form
// the light mask that the welcome page paints into the moving blades.
async function drawReaderGrass() {
  const reader = document.querySelector('.reader');
  const canvas = reader.querySelector('#grass');
  const play = reader.querySelector('#play');
  const mascot = document.querySelector('.mascot');
  const p = grassSettings;
  const { width, height } = canvas;
  const bubble = new Image();
  bubble.src = 'art/welcome-bubble.svg';
  const sprite = reader.querySelector('.controls use').href.baseVal.split('#')[0];
  const [source] = await Promise.all([
    fetch(sprite).then(response => {
      if (!response.ok) throw new Error('Reader icons unavailable');
      return response.text();
    }),
    bubble.decode(), document.fonts.ready
  ]);
  const icons = new DOMParser().parseFromString(source, 'image/svg+xml');
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  const detail = new OffscreenCanvas(width, height);
  const pen = detail.getContext('2d');
  const rows = [];

  // A single wax stroke is broader than many of the UI glyphs. Reinforce
  // their cores on the grass before the paper grain punches through. Each
  // narrow strip bends in the same wind as its surrounding blades.
  function fineStrokes(output, bend) {
    for (const { top, bottom } of rows) {
      const middle = (top + bottom) / 2;
      for (let x = 0; x < width; x += p.strip) {
        const offset = p.textBend * bend(x, middle);
        output.drawImage(detail, x, top, p.strip, bottom - top, x, top + offset, p.strip, bottom - top);
      }
    }
  }

  function text(node, bounds) {
    const style = getComputedStyle(node.parentElement);
    ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ctx.textBaseline = 'middle';
    const range = document.createRange();
    for (const match of node.data.matchAll(/[\u3400-\u9fff]|[^\s\u3400-\u9fff]+/gu)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      ctx.fillText(match[0], box.left - bounds.left, box.top - bounds.top + box.height / 2);
    }
  }

  function icon(svg, bounds) {
    const box = svg.getBoundingClientRect();
    if (!box.width) return;
    const id = svg.querySelector('use').href.baseVal.split('#')[1];
    ctx.save();
    ctx.translate(box.left - bounds.left, box.top - bounds.top);
    if (play.contains(svg)) ctx.fillStyle = getComputedStyle(play).color;
    ctx.scale(box.width / 24, box.height / 24);
    for (const path of icons.getElementById(id).querySelectorAll('path')) {
      const shape = new Path2D(path.getAttribute('d'));
      // The language icon has filled paths with a shared outline on the group.
      if (path.getAttribute('fill') !== 'none') ctx.fill(shape, path.getAttribute('fill-rule') || 'nonzero');
      const stroke = path.closest('[stroke]');
      if (stroke) {
        ctx.lineWidth = Number(stroke.getAttribute('stroke-width'));
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.stroke(shape);
      }
    }
    ctx.restore();
  }

  function lettering() {
    const bounds = reader.getBoundingClientRect();
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.scale(width / bounds.width, height / bounds.height);
    ctx.fillStyle = ctx.strokeStyle = p.textColor;
    pen.clearRect(0, 0, width, height);
    rows.length = 0;
    for (const el of reader.querySelectorAll('#sentence, #meaning, .controls, #error')) {
      if (!el.offsetHeight) continue;
      const box = el.getBoundingClientRect();
      const previous = rows.at(-1);
      const top = Math.round((box.top - bounds.top) * height / bounds.height);
      const bottom = Math.round((box.bottom - bounds.top) * height / bounds.height);
      if (previous) previous.bottom = Math.round((previous.bottom + top) / 2);
      rows.push({ top: previous?.bottom || 0, bottom });
      if (el.contains(play)) {
        const pill = play.getBoundingClientRect();
        ctx.save();
        ctx.fillStyle = getComputedStyle(play).backgroundColor;
        ctx.beginPath();
        ctx.roundRect(pill.left - bounds.left, pill.top - bounds.top, pill.width, pill.height, pill.height / 2);
        ctx.fill();
        ctx.restore();
      }
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      ctx.save();
      while (walker.nextNode()) {
        ctx.fillStyle = play.contains(walker.currentNode) ? getComputedStyle(play).color : p.textColor;
        text(walker.currentNode, bounds);
      }
      ctx.restore();
      for (const svg of el.querySelectorAll('svg')) icon(svg, bounds);
      // Cast a single soft shadow from the buttons before adding the divider.
      // Keep it out of the mask used to colour the individual blades.
      if (el.classList.contains('controls')) {
        const scale = height / bounds.height;
        pen.save();
        pen.shadowColor = `rgba(5, 48, 20, ${p.buttonShadow})`;
        pen.shadowBlur = p.blur * scale;
        pen.shadowOffsetY = p.offsetY * scale;
        pen.drawImage(mask, 0, top, width, bottom - top, 0, top, width, bottom - top);
        pen.restore();
      }
    }
    rows.at(-1).bottom = height;
    const show = reader.querySelector('#show');
    const divider = getComputedStyle(show, '::before');
    const box = show.getBoundingClientRect();
    const size = parseFloat(divider.height);
    ctx.fillRect(box.left - bounds.left + parseFloat(divider.marginLeft),
      box.top - bounds.top + (box.height - size) / 2, 1, size);
    for (const el of reader.querySelectorAll('.marked, button:hover, button:focus-visible, [aria-expanded=true]')) {
      if (el === play) continue;
      const box = (el.querySelector('span:last-child') || el).getBoundingClientRect();
      ctx.fillRect(box.left - bounds.left, box.bottom - bounds.top + 2, box.width, 2);
    }
    // Reinforce the fine strokes without changing the blade mask.
    pen.drawImage(mask, 0, 0);
    pen.drawImage(mask, 0, 0);
    const alpha = ctx.getImageData(0, 0, width, height).data;
    return (x, y) => x >= 0 && x < width && y >= 0 && y < height
      && alpha[4 * (Math.floor(y) * width + Math.floor(x)) + 3] >= p.textThreshold;
  }

  const buffer = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  // The popup is cropped by its window. Here only blade centres follow
  // the rounded silhouette, with the original speech tail below it.
  function prepareMask() {
    // Allow the longest stroke to turn in any direction without clipping.
    const bleed = Math.ceil(Math.hypot(p.length + p.lengthSpread, p.thickness + p.thicknessSpread) / 2) + 3;
    canvas.width = width + bleed * 2;
    canvas.height = height + bleed * 2;
    canvas.style.width = canvas.width / width * 100 + '%';
    canvas.style.height = canvas.height / height * 100 + '%';
    buffer.clearRect(0, 0, width, height);
    buffer.save();
    buffer.drawImage(bubble, -68, -316, 856, 668.084);
    buffer.globalCompositeOperation = 'destination-in';
    buffer.beginPath();
    buffer.roundRect(0, 0, width, 304, p.corner);
    buffer.rect(288, 300, 144, height - 300);
    buffer.fill();
    buffer.restore();
    return bleed;
  }
  // Measure the stationary SVG viewport independently of the moving face.
  function tailCenter() {
    const box = reader.getBoundingClientRect();
    const rabbit = mascot.getBoundingClientRect();
    return (rabbit.left + rabbit.width / 2 - box.left) * width / box.width;
  }

  const options = { target: reader, detail: fineStrokes, bleed: prepareMask(), tailCenter };
  const refresh = renderWelcomeGrass(canvas, buffer, lettering(), options);
  reader.classList.add('grass-ready');
  let pending;
  function update() {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => refresh(lettering()));
  }
  const layout = new ResizeObserver(update);
  layout.observe(reader);
  layout.observe(document.querySelector('h1'));
  layout.observe(mascot);
  new MutationObserver(update).observe(reader, {
    subtree: true, childList: true, attributeFilter: ['class', 'hidden', 'aria-expanded']
  });
  for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
    for (const button of reader.querySelectorAll('button')) button.addEventListener(event, update);
  }
  return () => {
    options.bleed = prepareMask();
    refresh.rebuild(lettering());
  };
}
const readerGrassReady = drawReaderGrass().catch(console.error);
