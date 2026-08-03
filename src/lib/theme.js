// Resolves each source's light/dark hex (see sources.config.json) against
// whichever mode is actually active — OS preference, overridden by an
// in-app [data-theme] toggle if one is ever added.
export function isDarkMode() {
  if (document.documentElement.getAttribute('data-theme') === 'dark') return true;
  if (document.documentElement.getAttribute('data-theme') === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function colorFor(source) {
  return isDarkMode() ? source.colorDark ?? source.color : source.color;
}

export function onThemeChange(callback) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', callback);

  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return () => {
    media.removeEventListener('change', callback);
    observer.disconnect();
  };
}
