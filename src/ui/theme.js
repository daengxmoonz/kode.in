// Loaded synchronously in <head> so the page never flashes the wrong theme.
try {
  const theme = localStorage.getItem('kodein-theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // ignore
}
