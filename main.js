import { Game } from './game.js';

window.__booted = true;
window.addEventListener('contextmenu', (e) => e.preventDefault());

try {
  window.zirzamin = new Game(document.getElementById('view')); // برای اشکال‌زدایی در کنسول
} catch (error) {
  console.error(error);
  document.getElementById('loading-text').textContent =
    `بازی اجرا نشد. مطمئن شوید مرورگر از WebGL پشتیبانی می‌کند. (${error.message})`;
}
