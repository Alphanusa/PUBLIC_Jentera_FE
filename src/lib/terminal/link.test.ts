import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../api/client';
import { TerminalLink } from './link';

class FakeSocket {
	static readonly OPEN = 1;
	static all: FakeSocket[] = [];
	readyState = 0;
	sent: (string | Uint8Array)[] = [];
	onopen?: () => void;
	onmessage?: (event: { data: unknown }) => void;
	onclose?: (event: { code: number }) => void;
	constructor(readonly url: URL) {
		FakeSocket.all.push(this);
	}
	send(data: string | Uint8Array) {
		this.sent.push(data);
	}
	close() {
		this.readyState = 3;
	}
	open() {
		this.readyState = 1;
		this.onopen?.();
	}
	drop(code: number) {
		this.readyState = 3;
		this.onclose?.({ code });
	}
	json(value: object) {
		this.onmessage?.({ data: JSON.stringify(value) });
	}
	output(offset: number, text: string) {
		const body = new TextEncoder().encode(text);
		const data = new Uint8Array(8 + body.length);
		new DataView(data.buffer).setBigUint64(0, BigInt(offset));
		data.set(body, 8);
		this.onmessage?.({ data: data.buffer });
	}
}

let shown: string[];
const events = { onsession: vi.fn(), onerror: vi.fn(), onstate: vi.fn(), onclosed: vi.fn() };
const session = { id: 's1' } as Session;
const hello = (extra: object) => ({ type: 'hello', stream: 'a', offset: 0, reset: false, session, ...extra });

function connect() {
	const link = new TerminalLink(
		's1',
		{
			write: (data, replay) => shown.push(`${replay ? 'replay' : 'live'}:${new TextDecoder().decode(data)}`),
			reset: () => shown.push('reset')
		},
		events
	);
	const socket = FakeSocket.all.at(-1)!;
	socket.open();
	return { link, socket };
}

beforeEach(() => {
	shown = [];
	FakeSocket.all = [];
	vi.clearAllMocks();
	vi.useFakeTimers();
	vi.stubGlobal('WebSocket', FakeSocket);
	vi.stubGlobal('location', { href: 'https://jentera.test/sesi/s1' });
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('output', () => {
	it('separates replayed output from live output, also inside one chunk', () => {
		const { socket } = connect();
		socket.json(hello({ end: 5 }));
		socket.output(0, 'abc');
		socket.output(3, 'deFG');
		socket.output(7, 'H');
		expect(shown).toEqual(['replay:abc', 'replay:de', 'live:FG', 'live:H']);
	});

	it('does not show bytes twice when chunks overlap', () => {
		const { socket } = connect();
		socket.json(hello({}));
		socket.output(0, 'abcd');
		socket.output(2, 'cdef');
		socket.output(1, 'bc');
		expect(shown).toEqual(['live:abcd', 'live:ef']);
	});

	it('clears the screen on reset and continues from the given offset', () => {
		const { socket } = connect();
		socket.json(hello({}));
		socket.output(0, 'ab');
		socket.json({ type: 'reset', offset: 100, end: 102 });
		socket.output(100, 'xyz');
		expect(shown).toEqual(['live:ab', 'reset', 'replay:xy', 'live:z']);
	});
});

describe('reconnecting', () => {
	it('resumes after the last byte shown', async () => {
		const { socket } = connect();
		socket.json(hello({}));
		socket.output(0, 'abc');
		socket.drop(1006);
		await vi.advanceTimersByTimeAsync(1000);
		const next = FakeSocket.all.at(-1)!;
		expect(next).not.toBe(socket);
		expect(next.url.href).toBe('wss://jentera.test/v1/sessions/s1/terminal?stream=a&after=3');
	});

	it('clears the screen when the backend has a different stream', async () => {
		const { socket } = connect();
		socket.json(hello({}));
		socket.drop(1001);
		await vi.advanceTimersByTimeAsync(1000);
		FakeSocket.all.at(-1)!.json(hello({ stream: 'b' }));
		expect(shown).toEqual(['reset']);
	});

	it.each([
		[4401, 'signed_out'],
		[4403, 'forbidden'],
		[4404, 'gone']
	])('stops on close code %i', async (code, reason) => {
		connect().socket.drop(code);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(events.onclosed).toHaveBeenCalledWith(reason);
		expect(FakeSocket.all).toHaveLength(1);
	});
});

describe('input', () => {
	it('is dropped while disconnected instead of being sent later', async () => {
		const { link, socket } = connect();
		socket.drop(1006);
		expect(link.input('rm -r build\r')).toBe(false);
		await vi.advanceTimersByTimeAsync(1000);
		FakeSocket.all.at(-1)!.open();
		expect(FakeSocket.all.flatMap((s) => s.sent)).toEqual([]);
	});

	it('is split into messages the backend accepts', () => {
		const { link, socket } = connect();
		link.input('x'.repeat(150_000));
		expect(socket.sent.map((m) => m.length)).toEqual([65_536, 65_536, 18_928]);
	});

	it('keeps the terminal size inside the allowed range', () => {
		const { link, socket } = connect();
		link.resize(900, 0);
		expect(socket.sent).toEqual(['{"type":"resize","cols":500,"rows":1}']);
	});
});
