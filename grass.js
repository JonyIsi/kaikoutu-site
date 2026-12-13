// Keep the reader's text and controls in HTML. Only the grass moves.
async function drawReaderGrass() {
  const reader = document.querySelector('.reader');
  const canvas = reader.querySelector('#grass');
  const mascot = document.querySelector('.mascot');
  const { width, height } = canvas;
  // Reserve more than half the longest stroke so the tips can sway freely.
  const bleed = 32;
  canvas.width = width + bleed * 2;
  canvas.height = height + bleed * 2;
  canvas.style.width = canvas.width / width * 100 + '%';
  canvas.style.height = canvas.height / height * 100 + '%';

  const bubble = new Image();
  bubble.src = 'art/welcome-bubble.svg';
  await Promise.all([bubble.decode(), document.fonts.ready]);
  const buffer = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  buffer.drawImage(bubble, -68, -316, 856, 668.084);
  buffer.globalCompositeOperation = 'destination-in';
  buffer.beginPath();
  buffer.roundRect(0, 0, width, 304, 72);
  buffer.rect(288, 300, 144, height - 300);
  buffer.fill();

  const moveTail = renderWelcomeGrass(canvas, buffer, null, { target: reader, bleed });
  // Measure the fixed SVG viewport, not the moving ears and face inside it.
  function alignTail() {
    const box = reader.getBoundingClientRect();
    const rabbit = mascot.getBoundingClientRect();
    const center = rabbit.left + rabbit.width / 2 - box.left;
    moveTail(center * width / box.width);
  }
  alignTail();
  const layout = new ResizeObserver(alignTail);
  layout.observe(reader);
  layout.observe(document.querySelector('h1'));
  layout.observe(mascot);
  reader.classList.add('grass-ready');
}

drawReaderGrass().catch(console.error);
