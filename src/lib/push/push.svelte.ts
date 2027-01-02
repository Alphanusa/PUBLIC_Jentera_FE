import { api, ApiError, call, type PushDevice, type PushKind } from '../api/client';
import { connection } from '../connection';

export type Support = 'yes' | 'insecure' | 'missing' | 'desktop';

/** Push needs HTTPS, and on an iPhone a Jentera that was added to the Home Screen. The desktop app shows notifications itself. */
export function support(): Support {
	if (connection.editor) return 'desktop';
	if (!isSecureContext) return 'insecure';
	return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'yes' : 'missing';
}

/** Follows a pressed notification inside the open page, so its terminals and uploads survive. */
export function followNotifications(open: (path: string) => void): () => void {
	if (!('serviceWorker' in navigator)) return () => {};
	const listen = ({ data }: MessageEvent) => {
		if (data?.type === 'open' && /^\/(?![/\\])/.test(data.path)) open(data.path);
	};
	navigator.serviceWorker.addEventListener('message', listen);
	navigator.serviceWorker.startMessages();
	return () => navigator.serviceWorker.removeEventListener('message', listen);
}

function deviceName(): string {
	const agent = navigator.userAgent;
	const system =
		['Android', 'iPhone', 'iPad', 'Windows', 'Mac', 'Linux'].find((name) => agent.includes(name)) ?? 'perangkat ini';
	const browser = agent.includes('Edg/')
		? 'Edge'
		: agent.includes('Firefox/')
			? 'Firefox'
			: agent.includes('Chrome/')
				? 'Chrome'
				: agent.includes('Safari/')
					? 'Safari'
					: 'Browser';
	return `${browser} di ${system}`;
}

/** The notification settings of this user, for this browser and their other devices. */
export class Push {
	devices = $state.raw<PushDevice[]>([]);
	loaded = $state(false);
	#endpoint = $state<string>();
	#key = '';

	/** This browser, when it still holds the subscription Jentera knows. */
	get here() {
		return this.devices.find((device) => device.endpoint === this.#endpoint);
	}

	get others() {
		return this.devices.filter((device) => device !== this.here);
	}

	async load() {
		const { data } = await call(api.GET('/v1/push'));
		this.#key = data.public_key;
		this.devices = data.subscriptions;
		if (support() === 'yes') {
			const worker = await navigator.serviceWorker.getRegistration();
			this.#endpoint = (await worker?.pushManager.getSubscription())?.endpoint;
		}
		this.loaded = true;
	}

	async enable(kinds: PushKind[]) {
		if ((await Notification.requestPermission()) !== 'granted') {
			throw new ApiError(0, 'push_blocked', 'Browser menolak notifikasi. Izinkan notifikasi untuk alamat ini di pengaturan browser, lalu coba lagi.');
		}
		await navigator.serviceWorker.register('/sw.js');
		const { pushManager } = await navigator.serviceWorker.ready;
		// A subscription made with an older key cannot receive anything from this Jentera.
		await (await pushManager.getSubscription())?.unsubscribe();
		let made: PushSubscription;
		try {
			made = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.#key });
		} catch {
			throw new ApiError(0, 'push_unavailable', 'Layanan notifikasi browser ini tidak bisa dihubungi. Coba lagi, atau pakai browser lain.');
		}
		const { endpoint, keys } = made.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
		await call(
			api.POST('/v1/push/subscriptions', {
				body: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, name: deviceName(), kinds }
			})
		);
		// One sign-in has one subscription, so this may have replaced an older one.
		await this.load();
	}

	async choose(device: PushDevice, kinds: PushKind[]) {
		const params = { path: { id: device.id } };
		this.#put((await call(api.PATCH('/v1/push/subscriptions/{id}', { params, body: { kinds } }))).data);
	}

	async remove(device: PushDevice) {
		await call(api.DELETE('/v1/push/subscriptions/{id}', { params: { path: { id: device.id } } }));
		if (device === this.here) {
			const worker = await navigator.serviceWorker.getRegistration();
			await (await worker?.pushManager.getSubscription())?.unsubscribe();
		}
		this.devices = this.devices.filter((other) => other.id !== device.id);
	}

	async test(device: PushDevice) {
		try {
			await call(api.POST('/v1/push/subscriptions/{id}/test', { params: { path: { id: device.id } } }));
		} catch (error) {
			// Jentera forgets a subscription that the push service no longer knows.
			if (error instanceof ApiError && error.code === 'push_failed') await this.load();
			throw error;
		}
	}

	#put(device: PushDevice) {
		this.devices = [...this.devices.filter((other) => other.id !== device.id), device];
	}
}
