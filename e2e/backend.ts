import { test as base, type Page, type WebSocketRoute } from '@playwright/test';
import type { Approval, AuditEvent, Me, Server, Session } from '../src/lib/api/client';

/** Stand-in for the backend. The data below exists only in these tests. */
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const everything: Me['permissions'] = [
	'server:read', 'server:write', 'session:read', 'session:control', 'sudo:approve', 'mcp:manage', 'settings:manage', 'admin'
];
export const me: Me = { id: uuid(1), name: 'Dana Contoh', email: 'dana@contoh.test', permissions: everything };
export const other = { id: uuid(2), name: 'Raka Contoh' };

export const server = (change: Partial<Server> = {}): Server => ({
	id: uuid(10), name: 'dev-jkt-01', host: '192.0.2.11', port: 22, username: 'jentera', environment: 'development',
	tags: [], description: '', enabled: true, status: 'connected', status_reason: null,
	host_key: { algorithm: 'ssh-ed25519', fingerprint: 'SHA256:contoh' }, enrollment: null,
	agent_version: '1.0.0', latest_agent_version: '1.0.0', sudo: 'active', sudo_held_reason: null,
	readiness: {
		checked_at: at(-1),
		tools: [
			{ name: 'codex', path: null }, { name: 'claude', path: '/home/jentera/.local/bin/claude' },
			{ name: 'tmux', path: '/usr/bin/tmux' }, { name: 'git', path: '/usr/bin/git' }, { name: 'sftp', path: '/usr/lib/openssh/sftp-server' }
		],
		files: [
			{ path: '/etc/ssh/jentera/authorized_keys', ok: true, detail: 'root:root 644' },
			{ path: '/etc/sudoers.d/jentera', ok: true, detail: 'root:root 440' }
		]
	},
	active_sessions: 1, last_connected_at: at(-5), created_at: at(-600), updated_at: at(-5), ...change
});

export const session = (change: Partial<Session> = {}): Session => ({
	id: uuid(20), server: { id: uuid(10), name: 'dev-jkt-01' }, name: 'Backend booking',
	purpose: 'Menolak booking yang jadwalnya bentrok', working_directory: '/srv/contoh/api', origin: 'manual',
	status: 'running', ended_reason: null, persistent: true, cols: 80, rows: 24,
	control: { holder: { id: me.id, name: me.name }, since: at(-3) }, created_by: { id: me.id, name: me.name },
	created_at: at(-20), last_activity_at: at(-1), ended_at: null, ...change
});

export const approval = (change: Partial<Approval> = {}): Approval => ({
	id: uuid(30), server: { id: uuid(10), name: 'dev-jkt-01' }, username: 'jentera',
	session: { id: uuid(20), name: 'Backend booking' }, session_check: 'match',
	argv: ['systemctl', 'reload', 'caddy'], exe: '/usr/bin/systemctl', command: 'systemctl reload caddy',
	has_hidden_characters: false, reason: 'Memuat konfigurasi port yang baru', writable_args: [], can_always_allow: true,
	status: 'pending', rule_id: null, decided_by: null, decided_at: null, delivered_at: null,
	created_at: at(-1), expires_at: at(9), ...change
});

export const event = (n: number, change: Partial<AuditEvent> = {}): AuditEvent => ({
	id: uuid(100 + n), created_at: at(-n), action: 'session.create', outcome: 'success',
	actor: { id: me.id, name: me.name }, server: { id: uuid(10), name: 'dev-jkt-01' },
	session: { id: uuid(20), name: 'Backend booking' }, details: {}, ip: '192.0.2.1', request_id: 'r', ...change
});

type Answer = { status?: number; body: unknown };
type Handler = (body: Record<string, unknown>, url: URL) => Answer;

export class Backend {
	me: Me | null = me;
	servers: Server[] = [server()];
	sessions: Session[] = [session()];
	approvals: Approval[] = [];
	audit: AuditEvent[] = [event(1), event(2, { action: 'sudo.approve', details: { command: 'systemctl reload caddy' } })];
	/** Every request that changes something, as "POST /v1/...". */
	calls: { route: string; body: Record<string, unknown> }[] = [];
	handlers = new Map<string, Handler>();
	events: WebSocketRoute | undefined;
	terminal: WebSocketRoute | undefined;
	terminalUrls: string[] = [];
	typed = '';
	sizes: { cols: number; rows: number }[] = [];
	greeting = 'jentera@dev-jkt-01:/srv/contoh/api$ ';

	on(route: string, handler: Handler) {
		this.handlers.set(route, handler);
	}

	push(type: string, data: unknown) {
		this.events?.send(JSON.stringify({ type, data }));
	}

	output(offset: number, text: string) {
		const body = Buffer.from(text);
		const head = Buffer.alloc(8);
		head.writeBigUInt64BE(BigInt(offset));
		this.terminal?.send(Buffer.concat([head, body]));
	}

	async install(page: Page) {
		await page.route('**/v1/**', async (route) => {
			const request = route.request();
			const url = new URL(request.url());
			const key = `${request.method()} ${url.pathname}`;
			const body = request.postData() ? request.postDataJSON() : {};
			if (request.method() !== 'GET') this.calls.push({ route: key, body });
			const answer = this.#answer(key, body, url);
			await route.fulfill({ status: answer.status ?? 200, json: answer.body });
		});
		await page.routeWebSocket(/\/v1\/events$/, (ws) => {
			this.events = ws;
			ws.onMessage(() => {});
			ws.send(JSON.stringify({ type: 'ready' }));
		});
		await page.routeWebSocket(/\/v1\/sessions\/[^/]+\/terminal/, (ws) => {
			this.terminal = ws;
			this.terminalUrls.push(ws.url());
			ws.onMessage((message) => {
				if (typeof message === 'string') this.sizes.push(JSON.parse(message));
				else this.typed += message.toString();
			});
			const id = new URL(ws.url()).pathname.split('/')[3];
			const found = this.sessions.find((s) => s.id === id);
			const end = Buffer.byteLength(this.greeting);
			ws.send(JSON.stringify({ type: 'hello', stream: 'a', offset: 0, end, reset: false, session: found }));
			this.output(0, this.greeting);
		});
	}

	#answer(key: string, body: Record<string, unknown>, url: URL): Answer {
		if (!this.me) return { status: 401, body: { message: 'Belum masuk', error: 'unauthenticated' } };
		const custom = this.handlers.get(key);
		if (custom) return custom(body, url);
		const list = (data: unknown[]) => ({
			body: { message: 'ok', data, meta: { total_count: data.length, total_page: 1, page: 1, count: data.length } }
		});
		if (key === 'GET /v1/auth/me') return { body: { message: 'ok', data: this.me } };
		if (key === 'GET /v1/servers') return list(this.servers);
		if (key === 'GET /v1/sessions') {
			const active = url.searchParams.get('active') === 'true';
			return list(this.sessions.filter((s) => (s.status !== 'ended') === active));
		}
		if (key === 'GET /v1/approvals') return list(this.approvals.filter((a) => a.status === 'pending'));
		if (key === 'GET /v1/audit') return list(this.audit);
		if (key === 'GET /v1/approval-rules') return list([]);
		if (key === 'GET /v1/settings') return { body: { message: 'ok', data: { sudo_confirmation: 'off' } } };
		const found = this.sessions.find((s) => key === `GET /v1/sessions/${s.id}`);
		if (found) return { body: { message: 'ok', data: found } };
		return { status: 404, body: { message: 'Tidak ditemukan', error: 'not_found' } };
	}
}

export const test = base.extend<{ backend: Backend }>({
	backend: async ({ page }, use) => {
		const backend = new Backend();
		await backend.install(page);
		await use(backend);
	}
});
export { expect } from '@playwright/test';
