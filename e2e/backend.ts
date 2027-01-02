import { test as base, type Page, type WebSocketRoute } from '@playwright/test';
import type {
	AccessRequest, Activity, AIAccount, AIRun, Approval, AuditEvent, Connection, Emergency, GitApp, MCP, Me, Project, RemoteFile, Server, ServerAI, Session, SkillDetail, Task, TaskList
} from '../src/lib/api/client';

/** Stand-in for the backend. The data below exists only in these tests. */
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const everything: Me['permissions'] = [
	'server:read', 'server:write', 'session:read', 'session:control', 'sudo:approve', 'mcp:manage', 'settings:manage', 'admin'
];
export const me: Me = { id: uuid(1), name: 'Dana Contoh', email: 'dana@contoh.test', local: false, permissions: everything };
export const other = { id: uuid(2), name: 'Raka Contoh' };

export const server = (change: Partial<Server> = {}): Server => ({
	id: uuid(10), name: 'dev-jkt-01', platform: 'linux', agent: false, host: '192.0.2.11', port: 22, username: 'jentera',
	tags: [], description: '', project_folder: '/home/jentera/projects', heavy_limit: 0, enabled: true, status: 'connected', status_reason: null,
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
	control: { holder: { id: me.id, name: me.name }, kind: 'user', since: at(-3), local: false },
	connection: null, chat: null, project: null, agent: null, recording: true, created_by: { id: me.id, name: me.name },
	created_at: at(-20), last_activity_at: at(-1), ended_at: null, ...change
});

export const approval = (change: Partial<Approval> = {}): Approval => ({
	id: uuid(30), server: { id: uuid(10), name: 'dev-jkt-01' }, username: 'jentera',
	session: { id: uuid(20), name: 'Backend booking' }, session_check: 'match', connection: null, chat: null,
	argv: ['systemctl', 'reload', 'caddy'], exe: '/usr/bin/systemctl', command: 'systemctl reload caddy',
	has_hidden_characters: false, reason: 'Memuat konfigurasi port yang baru', writable_args: [], terminal: false, can_always_allow: true,
	status: 'pending', rule_id: null, decided_by: null, decided_at: null, delivered_at: null,
	created_at: at(-1), expires_at: at(9), ...change
});

export const event = (n: number, change: Partial<AuditEvent> = {}): AuditEvent => ({
	id: uuid(100 + n), created_at: at(-n), action: 'session.create', outcome: 'success',
	actor: { id: me.id, name: me.name }, server: { id: uuid(10), name: 'dev-jkt-01' },
	session: { id: uuid(20), name: 'Backend booking' }, activity_id: null, step_id: null, notable: false, details: {}, ip: '192.0.2.1', request_id: 'r', ...change
});

const ref = (id: number, name: string) => ({ id: uuid(id), name });
export const usage = (total: number) => ({
	input_tokens: total, output_tokens: 0, cached_tokens: null, total_tokens: total, cost_usd: null, measured_at: at(-1)
});

export const account = (change: Partial<AIAccount> = {}): AIAccount => ({
	id: uuid(40), provider: 'claude', label: 'Kantor', email: 'kantor@contoh.test', kind: 'subscription', note: '', ask_first: false, machine: null, managed: false, plan: null,
	owner: { id: me.id, name: me.name }, can_manage: true, can_use: true, max_sessions: 1,
	models: [{ id: 'sonnet', efforts: [] }], default_model: 'sonnet',
	servers: [{
		server: ref(10, 'dev-jkt-01'), priority: 1, status: 'logged_out', email: null, method: null, expires_at: null, key_last4: null,
		installed_by: null, installed_at: null, checked_at: at(-1), token_command: 'jentera-login claude --profil kantor'
	}],
	active: [], queued: 0, chat_connections: [], limits: null, today: null, created_at: at(-600), ...change
});

export const run = (change: Partial<AIRun> = {}): AIRun => ({
	id: uuid(50), session: ref(20, 'Backend booking'), server: ref(10, 'dev-jkt-01'), provider: 'codex', account: ref(41, 'Kantor'),
	model: 'gpt-contoh', model_used: null, effort: null, state: 'working', chat: ref(61, 'Booking API'), task: null, mcps: [], results: [],
	started_by: ref(61, 'Booking API'), usage: usage(412_000), started_at: at(-20), ended_at: null, ...change
});

export const aiSession = (change: Partial<Session> = {}): Session =>
	session({
		origin: 'ai', connection: ref(60, 'ChatGPT'), chat: ref(61, 'Booking API'), project: ref(62, 'Grumin'), agent: run(),
		control: { holder: ref(61, 'Booking API'), kind: 'ai', since: at(-20), local: false }, ...change
	});

export const connection = (change: Partial<Connection> = {}): Connection => ({
	id: uuid(60), app: { name: 'ChatGPT', host: 'chatgpt.com' }, label: 'ChatGPT', owner: { id: me.id, name: me.name }, status: 'active',
	access: {
		all_servers: false, servers: [ref(10, 'dev-jkt-01')], folders: ['/srv'], capabilities: ['terminal', 'files'], all_accounts: true, accounts: [],
		all_mcps: false, mcps: [], all_repos: false, repos: []
	},
	chat_account: null, chats: 1, active_sessions: 1, last_used_at: at(-1), created_at: at(-600), ...change
});

export const accessRequest = (change: Partial<AccessRequest> = {}): AccessRequest => ({
	id: uuid(70), connection: ref(60, 'ChatGPT'), chat: ref(61, 'Booking API'), kind: 'server', server: ref(10, 'dev-jkt-01'), folder: null,
	session: null, task_list: null, account: null, task: null, mcp: null, tool: null, repo: null, arguments: null, purpose: null, step: null, reason: 'Memeriksa log deploy', status: 'pending', decided_by: null, decided_at: null, created_at: at(-1), ...change
});

export const task = (n: number, change: Partial<Task> = {}): Task => ({
	id: uuid(80 + n), list_id: uuid(80), title: `Tugas ${n}`, instructions: 'Kerjakan bagian ini', criteria: 'Semua test lolos', check_command: null,
	server: ref(10, 'dev-jkt-01'), working_directory: '/srv/contoh/api', branch: null, provider: 'codex', account: ref(41, 'Kantor'), account_reason: '',
	backup_account: null, model: 'gpt-contoh', model_used: null, model_reason: '', effort: null, mcps: [], skills: [], max_minutes: 60, depends_on: [], status: 'queued', waiting_for: null,
	attempt: 0, session: null, summary: '', links: [], results: [], error: null, check: null, usage: null, position: n, started_at: null, ended_at: null,
	created_at: at(-30), ...change
});

export const taskList = (tasks: Task[], change: Partial<TaskList> = {}): TaskList => ({
	id: uuid(80), title: 'Booking API', status: 'active', max_parallel: 2, connection: ref(60, 'ChatGPT'), chat: ref(61, 'Booking API'),
	project: ref(62, 'Grumin'), tasks, usage: null, created_at: at(-30), ended_at: null, ...change
});

export const project = (change: Partial<Project> = {}): Project => ({
	id: uuid(62), name: 'Grumin', original_name: 'grumin', app: { name: 'ChatGPT', host: 'chatgpt.com' },
	chats: [{
		id: uuid(61), label: 'Booking API', connection: ref(60, 'ChatGPT'), app: { name: 'ChatGPT', host: 'chatgpt.com' },
		project: ref(62, 'Grumin'), active_sessions: 1, last_active_at: at(-1), created_at: at(-600)
	}],
	servers: [ref(10, 'dev-jkt-01')],
	folders: [{ server: ref(10, 'dev-jkt-01'), path: '/srv/contoh/api', branch: 'feat/bentrok', chat: ref(61, 'Booking API'), last_used_at: at(-1) }],
	references: [], active_sessions: 1, last_active_at: at(-1), ...change
});

export const file = (path: string, change: Partial<RemoteFile> = {}): RemoteFile => ({
	name: path.slice(path.lastIndexOf('/') + 1), path, type: 'file', size: 12, mode: '0644', modified_at: at(-60), target: null, target_type: null, ...change
});

export const serverAI = (change: Partial<ServerAI> = {}): ServerAI => ({
	clis: [
		{ provider: 'codex', installed: false, version: null, outdated: false, min_version: '0.50.0', install_command: 'curl -fsSL https://contoh.test/install.sh | sh' },
		{ provider: 'claude', installed: true, version: '2.1.0', outdated: false, min_version: '2.0.0', install_command: 'curl -fsSL https://contoh.test/claude.sh | bash' }
	],
	accounts: [{ id: uuid(40), provider: 'claude', label: 'Kantor', kind: 'subscription', note: '', ask_first: false, managed: false, enabled: true, can_manage: true, can_use: true, status: 'logged_out' }],
	default_codex_id: null, default_claude_id: null, ...change
});

export const mcp = (change: Partial<MCP> = {}): MCP => ({
	id: uuid(90), name: 'Penpot', url: 'https://penpot.contoh.test/mcp', note: '', owner: { id: me.id, name: me.name }, auth: 'none', key_in_url: true, header: null,
	status: 'ready', problem: null, checked_at: at(-1), changing: 'ask', call_limit: null, restore_points: true,
	tools: [
		{ name: 'get_shape', title: '', description: 'Membaca satu bentuk', read_only: true, destructive: false, rule: 'allow', chosen: false },
		{ name: 'execute_code', title: 'Jalankan kode', description: 'Menjalankan kode plugin di file yang sedang terbuka', read_only: false, destructive: true, rule: 'ask', chosen: false }
	],
	created_at: at(-600), ...change
});

export const gitApp = (change: Partial<GitApp> = {}): GitApp => ({
	id: uuid(95), provider: 'github', name: 'Jentera contoh 1a2b3c', account: 'contoh', organization: true, owner: { id: me.id, name: me.name }, status: 'ready', problem: null,
	all_repos: false, repos: [{ name: 'contoh/api', private: true }, { name: 'contoh/web', private: false }],
	install_url: 'https://github.com/apps/jentera-contoh-1a2b3c/installations/new', settings_url: 'https://github.com/organizations/contoh/settings/apps/jentera-contoh-1a2b3c',
	checked_at: at(-1), created_at: at(-600), ...change
});

export const skill = (change: Partial<SkillDetail> = {}): SkillDetail => ({
	id: uuid(90), name: 'ponytail', about: 'Kode sesederhana mungkin', needs: '', worker: 'chosen', leader: false, enabled: true, active: true, scripts: false, proposal: null,
	created_at: at(-600), updated_at: at(-60), content: { text: 'Tulis kode sesedikit mungkin.', files: [] }, proposed: null, ...change
});

export const activity = (n: number, change: Partial<Activity> = {}): Activity => ({
	id: uuid(200 + n), purpose: 'Desain halaman login', actor: { id: me.id, name: me.name }, connection: ref(60, 'ChatGPT'), chat: ref(61, 'Booking API'), parent: null, agent: null,
	step: null, started_at: at(-30), last_at: at(-1), open: true, ended_at: null, total: 0, failed: 0, notable: 0, summary: [], ...change
});

type Answer = { status?: number; body: unknown; headers?: Record<string, string> };
type Handler = (body: Record<string, unknown>, url: URL) => Answer;

export class Backend {
	me: Me | null = me;
	servers: Server[] = [server()];
	sessions: Session[] = [session()];
	approvals: Approval[] = [];
	accounts: AIAccount[] = [];
	taskLists: TaskList[] = [];
	accessRequests: AccessRequest[] = [];
	connections: Connection[] = [];
	projects: Project[] = [];
	mcps: MCP[] = [];
	gitApps: GitApp[] = [];
	skills: SkillDetail[] = [];
	activities: Activity[] = [];
	emergency: Emergency = { stopped: false, by: null, at: null, note: '', sessions: [] };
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
			const json = (request.headers()['content-type'] ?? '').includes('json');
			const body = json && request.postData() ? request.postDataJSON() : { raw: request.postData(), match: request.headers()['if-match'] };
			if (request.method() !== 'GET') this.calls.push({ route: key, body });
			const answer = this.#answer(key, body, url);
			const { status = 200, headers, body: content } = answer;
			await route.fulfill(typeof content === 'string' ? { status, headers, body: content } : { status, headers, json: content });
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
		if (key === 'GET /v1/settings') return { body: { message: 'ok', data: { sudo_confirmation: 'off', recording_days: 7 } } };
		if (key === 'GET /v1/emergency') return { body: { message: 'ok', data: this.emergency } };
		if (key === 'GET /v1/ai/accounts') return list(this.accounts);
		if (key === 'GET /v1/task-lists') return list(this.taskLists);
		if (key === 'GET /v1/access-requests') return list(this.accessRequests);
		if (key === 'GET /v1/connections') return list(this.connections);
		if (key === 'GET /v1/mcps') return list(this.mcps);
		if (key === 'GET /v1/git/apps') return list(this.gitApps);
		if (key === 'GET /v1/skills')
			return { body: { message: 'ok', data: { skills: this.skills.map(({ content: _, proposed: __, ...listed }) => listed), roles: { leader: 'You lead this work.', worker: 'You are a worker.' } } } };
		const asked = this.skills.find((s) => key === `GET /v1/skills/${s.id}`);
		if (asked) return { body: { message: 'ok', data: asked } };
		if (key === 'GET /v1/activities') return list(this.activities.filter((a) => (a.parent?.id ?? null) === url.searchParams.get('parent_id')));
		if (key === 'GET /v1/projects') return list(this.projects);
		if (key === 'GET /v1/ai-actions' || key === 'GET /v1/ai/runs' || key === 'GET /v1/auth/logins') return list([]);
		if (key === 'GET /v1/push') return { body: { message: 'ok', data: { public_key: 'BContoh', subscriptions: [] } } };
		if (key === 'GET /v1/info') return { body: { message: 'ok', data: { name: 'Jentera', api_version: '0.2.0', apps_url: '' } } };
		if (/^GET \/v1\/servers\/[^/]+\/ai$/.test(key)) return { body: { message: 'ok', data: serverAI() } };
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
