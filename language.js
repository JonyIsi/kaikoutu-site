// The language is in the URL so a shared link or browser Back restores it.
const menu = document.querySelector('details');
const trigger = menu.querySelector('summary');
const labels = document.querySelectorAll('[data-en]');
for (const el of labels) el.dataset.zh = el.textContent;

function syncLanguage() {
  const english = location.hash === '#en';
  const hash = english ? '#en' : '#zh';
  document.documentElement.lang = english ? 'en' : 'zh-CN';
  document.title = document.querySelector(hash + ' h1').textContent + (english ? ' · Kaikoutu' : '');
  document.querySelector('nav').ariaLabel = english ? 'Legal' : '协议与政策';
  document.querySelector('.brand').ariaLabel = english ? 'Kaikoutu home' : '开口兔首页';
  for (const el of labels) el.textContent = english ? el.dataset.en : el.dataset.zh;
  for (const link of document.querySelectorAll('nav a, #back')) link.hash = hash;
  for (const link of menu.querySelectorAll('a')) {
    if (link.hash === hash) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

function dismiss() {
  menu.open = false;
  trigger.focus({ preventScroll: true });
}
menu.addEventListener('click', event => {
  if (event.target.closest('a')) dismiss();
});
document.addEventListener('keydown', event => {
  if (menu.open && event.key === 'Escape') dismiss();
});
for (const type of ['pointerdown', 'focusin']) {
  document.addEventListener(type, event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
}
window.addEventListener('hashchange', syncLanguage);
syncLanguage();
