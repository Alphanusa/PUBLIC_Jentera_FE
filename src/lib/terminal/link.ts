import type { Session } from '../api/client';
import { Socket, type CloseReason } from '../socket';

/** What the link needs from the terminal on screen. */
export type Screen = {
	write(data: Uint8Array, replay: boolean): void;
	reset(): void;
};

type ServerMessage =
	| { type: 'hello'; stream: string; offset: number; end?: number; reset: boolean; session: Session }
	| { type: 'session'; session: Session }
	| { type: 'reset'; offset: number; end?: number }
	| { type: 'error'; code: string; message: string };

export type LinkEvents = {
	onsession: (session: Session) => void;
	onerror: (code: string, message: string) => void;
	onstate: (state: 'connecting' | 'open' | 'waiting', retryAt?: number) => void;
	onclosed: (reason: CloseReason) => void;
	beforeRetry?: () => Promise<boolean>;
};

const maxInput = 64 * 1024;

/** Speaks the terminal protocol described in docs/websocket.md of the backend. */
export class TerminalLink {
	#socket: Socket;
	#stream: string | undefined;
	/** Offset of the next output byte this screen has not shown. */
	#next = 0;
	/** Output before this offset was produced before we connected. */
	#replayEnd = 0;

	constructor(
		id: string,
		private screen: Screen,
		private events: LinkEvents
	) {
		this.#socket = new Socket({
			path: () => {
				const path = `/v1/sessions/${encodeURIComponent(id)}/terminal`;
				if (!this.#stream) return path;
				return `${path}?${new URLSearchParams({ stream: this.#stream, after: String(this.#next) })}`;
			},
			onmessage: (data) => {
				if (typeof data === 'string') this.#message(JSON.parse(data));
				else this.#output(data);
			},
			onstate: events.onstate,
			onclosed: events.onclosed,
			beforeRetry: events.beforeRetry
		});
	}

	input(data: string): boolean {
		const bytes = new TextEncoder().encode(data);
		for (let at = 0; at < bytes.length; at += maxInput) {
			if (!this.#socket.send(bytes.subarray(at, at + maxInput))) return false;
		}
		return true;
	}

	resize(cols: number, rows: number) {
		this.#socket.send(
			JSON.stringify({
				type: 'resize',
				cols: Math.min(500, Math.max(2, cols)),
				rows: Math.min(200, Math.max(1, rows))
			})
		);
	}

	retryNow() {
		this.#socket.retryNow();
	}

	close() {
		this.#socket.close();
	}

	#message(message: ServerMessage) {
		switch (message.type) {
			case 'hello':
				if (message.reset || (this.#stream && this.#stream !== message.stream)) this.screen.reset();
				this.#stream = message.stream;
				this.#next = message.offset;
				this.#replayEnd = message.end ?? 0;
				this.events.onsession(message.session);
				break;
			case 'reset':
				this.screen.reset();
				this.#next = message.offset;
				this.#replayEnd = message.end ?? 0;
				break;
			case 'session':
				this.events.onsession(message.session);
				break;
			case 'error':
				this.events.onerror(message.code, message.message);
		}
	}

	#output(buffer: ArrayBuffer) {
		if (buffer.byteLength < 8) return;
		const start = Number(new DataView(buffer).getBigUint64(0));
		const end = start + buffer.byteLength - 8;
		const from = Math.max(start, this.#next);
		if (end <= from) return;
		const bytes = new Uint8Array(buffer, 8 + from - start);
		this.#next = end;
		// A chunk can hold both; split it so an answer to a live query is not lost.
		const split = Math.min(Math.max(this.#replayEnd - from, 0), bytes.length);
		if (split > 0) this.screen.write(bytes.subarray(0, split), true);
		if (split < bytes.length) this.screen.write(bytes.subarray(split), false);
	}
}
