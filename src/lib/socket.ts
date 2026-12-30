export type CloseReason = 'signed_out' | 'forbidden' | 'gone';

const final: Record<number, CloseReason> = {
	4401: 'signed_out',
	4403: 'forbidden',
	4404: 'gone'
};

type Options = {
	/** Built again for every attempt, so a resume position can be added. */
	path: () => string;
	onmessage: (data: string | ArrayBuffer) => void;
	onstate?: (state: 'connecting' | 'open' | 'waiting', retryAt?: number) => void;
	onclosed: (reason: CloseReason) => void;
	/** Runs before each retry. The browser hides why a handshake failed, so ask over HTTP. */
	beforeRetry?: () => Promise<boolean>;
};

/** A WebSocket that reconnects with a growing, randomised delay until the backend says to stop. */
export class Socket {
	#options: Options;
	#ws: WebSocket | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#failures = 0;
	#stopped = false;

	constructor(options: Options) {
		this.#options = options;
		this.#open();
	}

	/** False when not connected. Nothing is queued: stale keystrokes must not run later. */
	send(data: string | Uint8Array<ArrayBuffer>): boolean {
		if (this.#ws?.readyState !== WebSocket.OPEN) return false;
		this.#ws.send(data);
		return true;
	}

	retryNow() {
		if (this.#timer === undefined) return;
		clearTimeout(this.#timer);
		this.#timer = undefined;
		void this.#retry();
	}

	close() {
		this.#stopped = true;
		clearTimeout(this.#timer);
		this.#ws?.close();
	}

	#open() {
		this.#options.onstate?.('connecting');
		const url = new URL(this.#options.path(), location.href);
		url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
		const ws = new WebSocket(url);
		ws.binaryType = 'arraybuffer';
		this.#ws = ws;
		ws.onopen = () => this.#options.onstate?.('open');
		ws.onmessage = (event) => {
			if (this.#stopped) return;
			this.#failures = 0;
			this.#options.onmessage(event.data);
		};
		ws.onclose = (event) => {
			if (this.#stopped) return;
			const reason = final[event.code];
			if (reason) {
				this.#stopped = true;
				this.#options.onclosed(reason);
				return;
			}
			const base = Math.min(30_000, 1000 * 2 ** this.#failures++);
			const delay = base * (0.5 + Math.random() / 2);
			this.#options.onstate?.('waiting', Date.now() + delay);
			this.#timer = setTimeout(() => {
				this.#timer = undefined;
				void this.#retry();
			}, delay);
		};
	}

	async #retry() {
		const proceed = (await this.#options.beforeRetry?.()) ?? true;
		if (this.#stopped) return;
		if (proceed) this.#open();
		else this.close();
	}
}
