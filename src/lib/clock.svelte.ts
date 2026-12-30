import { createSubscriber } from 'svelte/reactivity';
import { serverNow } from './api/client';

const tick = createSubscriber((update) => {
	const timer = setInterval(update, 1000);
	return () => clearInterval(timer);
});

/** Jentera's current time in ms. Reading it in a component updates that component every second. */
export function now(): number {
	tick();
	return serverNow();
}
