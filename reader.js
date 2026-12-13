// Each full sentence is pre-rendered in one Kokoro af_heart call at speed 0.75.
// Lookups only use the words in these examples; no selection leaves this page.
const examples = [
  ['Somewhere, something incredible is waiting to be known.', 'incredible', '在某个地方，有件不可思议的事正等着我们去发现。'],
  ['The morning light spilled across the kitchen table.', 'spilled', '晨光洒满了厨房里的餐桌。'],
  ['A tiny rabbit disappeared into the tall grass.', 'disappeared', '一只小兔子钻进高高的草丛里，不见了。'],
  ['I could hear the ocean through the open window.', 'ocean', '透过敞开的窗户，我能听见海浪声。'],
];
const words = {
  somewhere: ['ˈsʌmwer', '在某处'], something: ['ˈsʌmθɪŋ', '某件事'],
  incredible: ['ɪnˈkredəbəl', '不可思议的'], is: ['ɪz', '是；这里构成进行时'],
  waiting: ['ˈweɪtɪŋ', '等待'], to: ['tuː', '用于动词原形前'],
  be: ['biː', '是；这里构成被动语态'], known: ['noʊn', '为人所知的'],
  the: ['ðə', '定冠词，表示特指'], morning: ['ˈmɔːrnɪŋ', '早晨'],
  light: ['laɪt', '光线'], spilled: ['spɪld', '洒落，倾泻'],
  across: ['əˈkrɔːs', '横过，遍及'], kitchen: ['ˈkɪtʃən', '厨房'], table: ['ˈteɪbəl', '桌子'],
  a: ['ə', '一只，一个'], tiny: ['ˈtaɪni', '很小的'], rabbit: ['ˈræbɪt', '兔子'],
  disappeared: ['ˌdɪsəˈpɪrd', '消失了'], into: ['ˈɪntuː', '进入'],
  tall: ['tɔːl', '高的'], grass: ['ɡræs', '草，草丛'],
  i: ['aɪ', '我'], could: ['kʊd', '能够'], hear: ['hɪr', '听见'],
  ocean: ['ˈoʊʃən', '海洋，大海'], through: ['θruː', '穿过，透过'],
  open: ['ˈoʊpən', '敞开的'], window: ['ˈwɪndoʊ', '窗户'],
};

const find = selector => document.querySelector(selector);
const card = find('.reader');
const sentence = find('#sentence');
const definition = find('#definition');
const play = find('#play');
const show = find('#show');
const meaning = find('#meaning');
const error = find('#error');
const cursor = find('.cursor');
let index = 0;
let audio;

const mascot = find('.mascot');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let gazeFrame, speechFrame;
function resetGaze() {
  cancelAnimationFrame(gazeFrame);
  mascot.style.removeProperty('--look-x');
  mascot.style.removeProperty('--look-y');
}
document.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
  if (pointerType === 'touch' || reducedMotion.matches) return;
  cancelAnimationFrame(gazeFrame);
  gazeFrame = requestAnimationFrame(() => {
    // Measure the stationary SVG, so the moving layers never chase themselves.
    const box = mascot.getBoundingClientRect();
    const limit = n => Math.max(-1, Math.min(1, n));
    mascot.style.setProperty('--look-x', limit((clientX - box.left - box.width / 2) / 160));
    mascot.style.setProperty('--look-y', limit((clientY - box.top - box.height * .6) / 180));
  });
});
document.documentElement.addEventListener('pointerleave', resetGaze);
window.addEventListener('blur', resetGaze);
reducedMotion.addEventListener('change', resetGaze);

function animateSpeech(clip, name) {
  if (audio !== clip) return;
  const level = Number(mouthCues[name]?.[Math.floor(clip.currentTime * 25)]) || 0;
  const opening = reducedMotion.matches ? .6 : level / 9;
  mascot.style.setProperty('--opening', opening);
  mascot.classList.toggle('talking', opening > 0);
  speechFrame = requestAnimationFrame(() => animateSpeech(clip, name));
}

function stop() {
  cancelAnimationFrame(speechFrame);
  mascot.classList.remove('talking');
  mascot.style.removeProperty('--opening');
  audio?.pause();
  audio = null;
  card.classList.remove('playing');
  play.lastElementChild.textContent = '试听朗读';
}

function listen(name) {
  stop();
  error.textContent = '';
  const clip = new Audio('audio/' + name + '.mp3' + (typeof name === 'number' ? '?v=2' : ''));
  audio = clip;
  card.classList.add('playing', 'engaged');
  play.lastElementChild.textContent = '停止朗读';
  clip.onended = () => { if (audio === clip) stop(); };
  clip.play().then(() => animateSpeech(clip, name)).catch(() => {
    if (audio !== clip) return;
    stop();
    error.textContent = '音频暂时无法播放，请稍后重试。';
  });
}

function hideWord() {
  definition.hidden = true;
  sentence.querySelector('.marked')?.classList.remove('marked');
  sentence.querySelector('[aria-describedby]')?.removeAttribute('aria-describedby');
}

function explain(word) {
  hideWord();
  card.classList.add('engaged');
  word.classList.add('marked');
  word.setAttribute('aria-describedby', 'definition');
  const [ipa, translation] = words[word.dataset.key];
  definition.firstElementChild.textContent = '/' + ipa + '/';
  definition.lastElementChild.textContent = translation;
  definition.hidden = false;
  const half = definition.offsetWidth / 2 + 8;
  const center = word.offsetLeft + word.offsetWidth / 2;
  definition.style.left = Math.max(half, Math.min(center, card.offsetWidth - half)) + 'px';
  definition.style.top = word.offsetTop - 10 + 'px';
}

function translate(visible) {
  meaning.hidden = !visible;
  show.setAttribute('aria-expanded', String(visible));
  show.lastElementChild.textContent = visible ? '收译文' : '看译文';
}

function render() {
  const [text, key, translation] = examples[index];
  stop();
  hideWord();
  translate(false);
  error.textContent = '';
  meaning.textContent = translation;
  card.classList.remove('engaged');
  sentence.replaceChildren();
  for (const part of text.split(/([a-z]+)/i)) {
    if (!/^[a-z]/i.test(part)) {
      sentence.append(part);
      continue;
    }
    const word = document.createElement('span');
    word.className = 'word';
    word.textContent = part;
    word.dataset.key = part.toLowerCase();
    word.tabIndex = 0;
    if (word.dataset.key === key) {
      word.classList.add('marked');
      word.append(cursor);
    }
    word.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && !event.buttons) explain(word);
    });
    word.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') hideWord();
    });
    word.addEventListener('focus', () => explain(word));
    word.addEventListener('blur', hideWord);
    word.addEventListener('click', () => {
      if (!window.getSelection().isCollapsed) return;
      explain(word);
      if (word.dataset.key === key) listen(key);
    });
    word.addEventListener('keydown', event => {
      if (event.key === 'Enter') word.click();
    });
    sentence.append(word);
  }
}
play.addEventListener('click', () => audio ? stop() : listen(index + 1));
show.addEventListener('click', () => translate(meaning.hidden));
find('#next').addEventListener('click', () => {
  index = (index + 1) % examples.length;
  render();
});
document.addEventListener('pointerdown', event => {
  if (!definition.hidden && !event.target.closest('.word')) hideWord();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    stop();
    hideWord();
  }
});
window.addEventListener('resize', () => { if (!definition.hidden) hideWord(); });
window.addEventListener('pagehide', stop);
for (const button of document.querySelectorAll('[data-dialog]')) {
  const dialog = document.getElementById(button.dataset.dialog);
  button.addEventListener('click', () => {
    stop();
    hideWord();
    dialog.showModal();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}
render();
