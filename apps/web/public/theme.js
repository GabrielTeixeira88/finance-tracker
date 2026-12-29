// Applies the saved light or dark mode before the page is first drawn, so it never flashes in
// the other one. It is a file of its own because the server allows no inline scripts, and it
// runs before the app, which takes over in src/theme.ts.
try {
  const theme = localStorage.getItem('finance-tracker:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage can be blocked, as in some private windows; the computer's setting is used.
}
