import { SvelteMap } from 'svelte/reactivity';
import { api, call, messageOf, type Approval, type Server, type Session } from './api/client';
import { now } from './clock.svelte';
import { Socket } from './socket';
import { stillSignedIn, toSignIn, user } from './user.svelte';

type LiveEvent =
	| { type: 'ready' }
	| { type: 'server.updated'; data: Server }
	| { type: 'server.deleted'; data: { id: string } }
	| { type: 'session.updated'; data: Session }
	| { type: 'approval.updated'; data: Approval };

const servers = new SvelteMap<string, Server>();
const sessions = new SvelteMap<string, Session>();
const approvals = new SvelteMap<string, Approval>();
let loaded = $state(false);
let connected = $state(false);
let failure = $state<string>();

let socket: Socket | undefined;
let loading = 0;
/** Events that arrive during a reload are newer than its answer, so they are applied after it. */
let held: LiveEvent[] = [];

function apply(event: LiveEvent) {
	switch (event.type) {
		case 'server.updated':
			servers.set(event.data.id, event.data);
			break;
		case 'server.deleted':
			servers.delete(event.data.id);
			for (const [id, session] of sessions) {
				if (session.server.id === event.data.id) sessions.delete(id);
			}
			break;
		case 'session.updated':
			sessions.set(event.data.id, event.data);
			break;
		case 'approval.updated':
			approvals.set(event.data.id, event.data);
	}
}

function replace<T extends { id: string }>(map: SvelteMap<string, T>, items: T[]) {
	const ids = new Set(items.map((item) => item.id));
	for (const id of map.keys()) if (!ids.has(id)) map.delete(id);
	for (const item of items) map.set(item.id, item);
}

async function reload() {
	const run = ++loading;
	held = [];
	try {
		const seesSessions = user.can('session:read');
		const [allServers, active, ended, pending] = await Promise.all([
			user.can('server:read') ? call(api.GET('/v1/servers')).then((r) => r.data) : [],
			seesSessions
				? call(api.GET('/v1/sessions', { params: { query: { active: true, size: 1000 } } })).then((r) => r.data)
				: [],
			seesSessions
				? call(api.GET('/v1/sessions', { params: { query: { active: false, size: 20 } } })).then((r) => r.data)
				: [],
			seesSessions
				? call(api.GET('/v1/approvals', { params: { query: { status: 'pending', size: 1000 } } })).then((r) => r.data)
				: []
		]);
		if (run !== loading) return;
		replace(servers, allServers);
		replace(sessions, [...active, ...ended]);
		replace(approvals, pending);
		loaded = true;
		failure = undefined;
	} catch (error) {
		if (run !== loading) return;
		failure = messageOf(error);
	}
	const later = held;
	held = [];
	loading = 0;
	later.forEach(apply);
}

export const live = {
	servers,
	sessions,
	/** Every request seen since the last reload, also the answered ones. */
	approvals,
	get loaded() {
		return loaded;
	},
	get connected() {
		return connected;
	},
	get failure() {
		return failure;
	},
	get pending(): Approval[] {
		return [...approvals.values()].filter(isPending);
	},
	reload,
	/** Puts the answer of a request in place without waiting for its event. */
	put: {
		server: (data: Server) => apply({ type: 'server.updated', data }),
		session: (data: Session) => apply({ type: 'session.updated', data }),
		approval: (data: Approval) => apply({ type: 'approval.updated', data }),
		removed: (id: string) => apply({ type: 'server.deleted', data: { id } })
	},
	start() {
		// Load over HTTP right away too, so the screen works when WebSocket is blocked.
		void reload();
		socket = new Socket({
			path: () => '/v1/events',
			onmessage(data) {
				if (typeof data !== 'string') return;
				const event: LiveEvent = JSON.parse(data);
				if (event.type === 'ready') void reload();
				else if (loading) held.push(event);
				else apply(event);
			},
			onstate: (state) => (connected = state === 'open'),
			onclosed: (reason) => {
				connected = false;
				if (reason === 'signed_out') toSignIn();
				else void stillSignedIn();
			},
			beforeRetry: stillSignedIn
		});
		return () => {
			socket?.close();
			loading++;
			loaded = connected = false;
			failure = undefined;
			servers.clear();
			sessions.clear();
			approvals.clear();
		};
	}
};

export function isPending(approval: Approval): boolean {
	return approval.status === 'pending' && Date.parse(approval.expires_at) > now();
}
