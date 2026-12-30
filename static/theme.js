// Runs before the first paint so the page does not flash in the wrong mode.
// Without a saved choice, theme.css follows the operating system.
try {
	const mode = localStorage.getItem('jentera:mode');
	if (mode === 'light' || mode === 'dark') document.documentElement.dataset.theme = mode;
} catch {
	// Storage can be blocked; the system preference still applies.
}
