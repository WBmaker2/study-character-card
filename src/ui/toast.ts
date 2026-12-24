let hideTimer: number | null = null;

export function toast(message: string, tone: 'info' | 'success' | 'error' = 'info'): void {
  const element = document.getElementById('toast');
  if (!element) return;
  element.textContent = message;
  element.dataset.tone = tone;
  element.classList.add('is-visible');
  if (hideTimer !== null) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    element.classList.remove('is-visible');
    hideTimer = null;
  }, 4200);
}
