import { SvelteMap } from 'svelte/reactivity';
import {
	api,
	call,
	ApiError,
	messageOf,
	type AccessRequest,
	type AIAccount,
	type Approval,
	type Emergency,
	type Server,
	type Session,
	type Skill,
	type TaskList
} from './api/client';
import { now } from './clock.svelte';
import { Socket } from './socket';
import { stillSignedIn, toSignIn, user } from './user.svelte';

type LiveEvent =
	| { type: 'ready' }
	| { type: 'server.updated'; data: Server }
	| { type: 'server.deleted'; data: { id: string } }
	| { type: 'session.updated'; data: Session }
	| { type: 'approval.updated'; data: Approval }
	| { type: 'emergency.updated'; data: Emergency }
	| { type: 'task_list.updated'; data: TaskList }
	| { type: 'ai_account.updated'; data: Omit<AIAccount, 'can_manage' | 'can_use'> & Partial<AIAccount> }
	| { type: 'ai_account.deleted'; data: { id: string } }
	| { type: 'project.updated' | 'connection.updated' | 'connection.deleted' | 'access_request.updated' | 'mcp.updated' | 'git.updated' | 'skill.updated'; data: { id: string } };

/** Things that differ per user, so an event only says that they changed. */
export type Topic = 'project' | 'connection' | 'access_request' | 'mcp' | 'git' | 'skill';

const servers = new SvelteMap<string, Server>();
const sessions = new SvelteMap<string, Session>();
const approvals = new SvelteMap<string, Approval>();
const accounts = new SvelteMap<string, AIAccount>();
const taskLists = new SvelteMap<string, TaskList>();
const accessRequests = new SvelteMap<string, AccessRequest>();
const skills = new SvelteMap<string, Skill>();
const watchers = new Set<{ topic: Topic; reload: () => void }>();
let emergency = $state.raw<Emergency>();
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
			break;
		case 'emergency.updated':
			emergency = event.data;
			break;
		case 'task_list.updated':
			taskLists.set(event.data.id, event.data);
			break;
		case 'ai_account.updated': {
			// The event goes to everyone, so what this user may do comes from the last answer.
			const known = accounts.get(event.data.id);
			if (known) accounts.set(known.id, { ...known, ...event.data });
			else void loadAccounts();
			break;
		}
		case 'ai_account.deleted':
			accounts.delete(event.data.id);
			break;
		case 'access_request.updated':
			void loadAccessRequests();
			notify('access_request');
			break;
		case 'project.updated':
			notify('project');
			break;
		case 'mcp.updated':
			notify('mcp');
			break;
		case 'git.updated':
			notify('git');
			break;
		case 'skill.updated':
			void loadSkills();
			notify('skill');
			break;
		case 'connection.updated':
		case 'connection.deleted':
			notify('connection');
	}
}

function notify(topic: Topic) {
	for (const watcher of watchers) if (watcher.topic === topic) watcher.reload();
}

/** A missed refresh is repaired by the next event or reload, so it never blocks the screen. */
async function loadAccounts() {
	const data = await call(api.GET('/v1/ai/accounts')).then((r) => r.data, () => undefined);
	if (data) replace(accounts, data);
}

async function loadAccessRequests() {
	if (!user.can('mcp:manage')) return;
	const data = await call(api.GET('/v1/access-requests')).then((r) => r.data, () => undefined);
	if (data) replace(accessRequests, data);
}

async function loadSkills() {
	if (!user.can('mcp:manage')) return;
	const data = await call(api.GET('/v1/skills')).then((r) => r.data, () => undefined);
	if (data) replace(skills, data.skills);
}

function replace<T extends { id: string }>(map: SvelteMap<string, T>, items: T[]) {
	const ids = new Set(items.map((item) => item.id));
	for (const id of map.keys()) if (!ids.has(id)) map.delete(id);
	for (const item of items) map.set(item.id, item);
}

/** Nothing instead of an error, for a Jentera that is too old to have this part of the API. */
function missing(error: unknown): undefined {
	if (!(error instanceof ApiError) || error.status !== 404) throw error;
}

async function reload() {
	const run = ++loading;
	held = [];
	try {
		const seesSessions = user.can('session:read');
		const [allServers, active, ended, pending, stop, allAccounts, lists, asked, guides] = await Promise.all([
			user.can('server:read') ? call(api.GET('/v1/servers')).then((r) => r.data) : [],
			seesSessions
				? call(api.GET('/v1/sessions', { params: { query: { active: true, size: 1000 } } })).then((r) => r.data)
				: [],
			seesSessions
				? call(api.GET('/v1/sessions', { params: { query: { active: false, size: 20 } } })).then((r) => r.data)
				: [],
			seesSessions
				? call(api.GET('/v1/approvals', { params: { query: { status: 'pending', size: 1000 } } })).then((r) => r.data)
				: [],
			seesSessions ? call(api.GET('/v1/emergency')).then((r) => r.data).catch(missing) : undefined,
			seesSessions ? call(api.GET('/v1/ai/accounts')).then((r) => r.data).catch(missing) : [],
			seesSessions
				? call(api.GET('/v1/task-lists', { params: { query: { size: 50 } } })).then((r) => r.data).catch(missing)
				: [],
			user.can('mcp:manage') ? call(api.GET('/v1/access-requests')).then((r) => r.data).catch(missing) : [],
			user.can('mcp:manage') ? call(api.GET('/v1/skills')).then((r) => r.data.skills).catch(missing) : []
		]);
		if (run !== loading) return;
		replace(servers, allServers);
		replace(sessions, [...active, ...ended]);
		replace(approvals, pending);
		replace(accounts, allAccounts ?? []);
		replace(taskLists, lists ?? []);
		replace(accessRequests, asked ?? []);
		replace(skills, guides ?? []);
		emergency = stop;
		for (const { reload } of watchers) reload();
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
	accounts,
	/** The 50 newest lists, and every other one that changed since. */
	taskLists,
	/** Requests from AI for more access, still waiting. */
	accessRequests,
	/** The skills of this user, without their files. */
	skills,
	/** Skills that an AI wrote or changed, which count after this user agrees. */
	get proposals(): Skill[] {
		return [...skills.values()].filter((skill) => skill.proposal);
	},
	/** Whether AI is stopped, or undefined when this user may not see it. */
	get emergency() {
		return emergency;
	},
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
	/** Reads all AI accounts again, for one whose rights are not known yet. */
	reloadAccounts: loadAccounts,
	/** Runs `reload` whenever something under `topic` changed. Returns how to stop. */
	watch(topic: Topic, reload: () => void) {
		const watcher = { topic, reload };
		watchers.add(watcher);
		return () => void watchers.delete(watcher);
	},
	/** Puts the answer of a request in place without waiting for its event. */
	put: {
		server: (data: Server) => apply({ type: 'server.updated', data }),
		session: (data: Session) => apply({ type: 'session.updated', data }),
		approval: (data: Approval) => apply({ type: 'approval.updated', data }),
		emergency: (data: Emergency) => apply({ type: 'emergency.updated', data }),
		account: (data: AIAccount) => apply({ type: 'ai_account.updated', data }),
		taskList: (data: TaskList) => apply({ type: 'task_list.updated', data }),
		skill: (data: Skill) => void skills.set(data.id, data),
		removedSkill: (id: string) => void skills.delete(id),
		answered: (id: string) => void accessRequests.delete(id),
		removedAccount: (id: string) => apply({ type: 'ai_account.deleted', data: { id } }),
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
			failure = emergency = undefined;
			servers.clear();
			sessions.clear();
			approvals.clear();
			accounts.clear();
			taskLists.clear();
			accessRequests.clear();
			skills.clear();
		};
	}
};

export function isPending(approval: Approval): boolean {
	return approval.status === 'pending' && Date.parse(approval.expires_at) > now();
}
