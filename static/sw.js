// Shows notifications while Jentera is closed. It never caches pages and never answers requests.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
	let message = {};
	try {
		message = event.data.json();
	} catch {
		// Browsers require a notification for every push, so an unreadable one still shows.
	}
	event.waitUntil(
		self.registration.showNotification(message.title || 'Jentera', {
			body: message.body || '',
			icon: '/icon-192.png',
			badge: '/icon-192.png',
			// A newer message about the same thing replaces the older one.
			tag: `${message.type || 'jentera'}:${message.id || ''}`,
			data: { path: message.path || '/' }
		})
	);
});

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	let target = new URL('/', self.location.origin);
	try {
		const wanted = new URL(event.notification.data.path, self.location.origin);
		if (wanted.origin === self.location.origin) target = wanted;
	} catch {
		// An address that cannot be read opens the dashboard.
	}
	event.waitUntil(
		(async () => {
			const windows = await self.clients.matchAll({ type: 'window' });
			const open = windows[0];
			if (!open) return self.clients.openWindow(target.href);
			await open.focus();
			// The page moves there itself, which keeps its terminals and uploads alive.
			open.postMessage({ type: 'open', path: target.pathname + target.search });
		})()
	);
});
