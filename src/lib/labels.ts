import type { AIAccountServer, AIProvider, AIResult, AIRun, AuditEvent, ChatNotice, GitApp, MCP, MCPRule, Server, Session, SkillWorker, Task, TaskList } from './api/client';
import type { IconName } from './ui/icons';
import type { Tone } from './ui/tone';

export type Look = { label: string; tone: Tone; icon: IconName };

const serverStatus: Record<Server['status'], Look> = {
	pending: { label: 'Belum terhubung', tone: 'warning', icon: 'hourglass_top' },
	connected: { label: 'Terhubung', tone: 'success', icon: 'check_circle' },
	disconnected: { label: 'Terputus', tone: 'danger', icon: 'link_off' },
	host_key_changed: { label: 'Identitas berubah', tone: 'danger', icon: 'error' },
	disabled: { label: 'Dinonaktifkan', tone: 'neutral', icon: 'pause' }
};

/** A computer is often switched off, so that is not shown as a fault. */
export const serverLook = (server: Pick<Server, 'agent' | 'status'>): Look =>
	server.agent && server.status === 'disconnected' ? { label: 'Offline', tone: 'neutral', icon: 'cloud_off' } : serverStatus[server.status];

export const statusReason: Record<NonNullable<Server['status_reason']>, string> = {
	unreachable: 'Server tidak bisa dihubungi. Cek alamat, port SSH, dan jaringan atau VPN.',
	login_rejected: 'Server menolak login Jentera. Jalankan perintah instalasi sampai selesai.',
	connection_lost: 'Koneksi putus. Jentera mencoba menyambung lagi.'
};

export const sessionStatus: Record<Session['status'], Look> = {
	running: { label: 'Berjalan', tone: 'success', icon: 'play_arrow' },
	disconnected: { label: 'Terputus', tone: 'danger', icon: 'link_off' },
	ended: { label: 'Selesai', tone: 'info', icon: 'check' }
};

export const endedReason: Record<NonNullable<Session['ended_reason']>, string> = {
	exited: 'Shell sudah selesai.',
	terminated: 'Diakhiri oleh user.',
	connection_lost: 'Koneksi putus, dan server ini tidak punya tmux.',
	backend_restarted: 'Jentera dimulai ulang, dan server ini tidak punya tmux.',
	not_found: 'Terminal sudah tidak ada di server saat Jentera menyambung lagi.'
};

export const outcomes: Record<AuditEvent['outcome'], Look> = {
	success: { label: 'Berhasil', tone: 'success', icon: 'check' },
	denied: { label: 'Ditolak', tone: 'danger', icon: 'close' },
	failed: { label: 'Gagal', tone: 'danger', icon: 'error' }
};

export const auditActions: Record<AuditEvent['action'], string> = {
	'auth.login': 'Masuk ke Jentera',
	'auth.logout': 'Keluar dari Jentera',
	'auth.access_revoked': 'Akses dicabut',
	'server.create': 'Mendaftarkan server',
	'server.update': 'Mengubah server',
	'server.delete': 'Menghapus server',
	'server.enrollment_create': 'Membuat link instalasi',
	'server.enrollment_use': 'Link instalasi dipakai',
	'server.connect': 'Menghubungkan server',
	'server.ai_accounts': 'Mengatur akun AI di server',
	'server.ai_install': 'Memasang Codex atau Claude Code',
	'server.host_key_changed': 'Identitas server berubah',
	'session.create': 'Membuka terminal',
	'session.control_take': 'Mengambil alih terminal',
	'session.control_release': 'Melepas kendali terminal',
	'session.input': 'Mengetik di terminal',
	'session.interrupt': 'Mengirim Ctrl+C',
	'session.terminate': 'Mengakhiri terminal',
	'session.end': 'Terminal berakhir',
	'sudo.request': 'Meminta izin sudo',
	'sudo.approve': 'Mengizinkan sudo',
	'sudo.deny': 'Menolak sudo',
	'sudo.expire': 'Permintaan sudo kedaluwarsa',
	'sudo.cancel': 'Permintaan sudo dibatalkan',
	'sudo.rule_create': 'Selalu mengizinkan command',
	'sudo.rule_revoke': 'Mencabut izin permanen',
	'settings.update': 'Mengubah pengaturan',
	'server.agent_key': 'Mendaftarkan kunci komputer',
	'emergency.stop': 'Menghentikan semua AI',
	'emergency.resume': 'Mengizinkan AI lagi',
	'file.read': 'Membaca file',
	'file.write': 'Menyimpan file',
	'file.mkdir': 'Membuat folder',
	'file.move': 'Memindahkan file',
	'file.copy': 'Menyalin file',
	'file.chmod': 'Mengubah izin file',
	'file.delete': 'Menghapus file',
	'recording.read': 'Melihat rekaman',
	'recording.delete': 'Menghapus rekaman',
	'connection.create': 'Menyambungkan aplikasi AI',
	'connection.update': 'Mengubah izin aplikasi AI',
	'connection.revoke': 'Memutus aplikasi AI',
	'connection.token_reuse': 'Token lama dipakai lagi, koneksi diputus',
	'access.request': 'AI meminta akses',
	'access.approve': 'Memberi akses ke AI',
	'access.deny': 'Menolak akses AI',
	'chat.register': 'Chat mendaftar',
	'project.references': 'Mengubah referensi project',
	'session.handover': 'Menyerahkan terminal ke AI',
	'command.run': 'Menjalankan command lewat AI',
	'task_list.create': 'Membuat daftar tugas',
	'task_list.update': 'Mengubah daftar tugas',
	'task_list.pause': 'Menjeda daftar tugas',
	'task_list.resume': 'Melanjutkan daftar tugas',
	'task_list.cancel': 'Membatalkan daftar tugas',
	'task_list.handover': 'Menyerahkan daftar tugas ke chat lain',
	'task.cancel': 'Membatalkan tugas',
	'task.review': 'Memeriksa hasil tugas',
	'task.retry': 'Mengulang tugas',
	'agent.start': 'Memulai Codex atau Claude Code',
	'agent.prompt': 'Memberi perintah ke agent',
	'mcp.create': 'Menambah MCP',
	'mcp.update': 'Mengubah MCP',
	'mcp.delete': 'Menghapus MCP',
	'mcp.login': 'Login MCP',
	'mcp.call': 'Memakai tool MCP',
	'mcp.restore_point': 'Menyimpan titik balik',
	'git.connect': 'Menghubungkan GitHub',
	'git.disconnect': 'Memutus GitHub',
	'git.token': 'Membuka repo GitHub',
	'skill.create': 'Menambah skill',
	'skill.update': 'Mengubah skill',
	'skill.delete': 'Menghapus skill',
	'skill.enable': 'Mengaktifkan skill',
	'skill.disable': 'Menonaktifkan skill',
	'skill.propose': 'Mengusulkan skill',
	'skill.reject': 'Menolak usulan skill',
	'ai_account.create': 'Menambah akun AI',
	'ai_account.update': 'Mengubah akun AI',
	'ai_account.delete': 'Menghapus akun AI',
	'ai_account.login_start': 'Membuka login akun AI',
	'ai_account.login': 'Login akun AI',
	'ai_account.logout': 'Logout akun AI',
	'ai_account.key_install': 'Memasang API key',
	'ai_account.key_remove': 'Menghapus API key'
};

export const resultKinds: Record<AIResult['kind'], string> = { commit: 'Commit', pr: 'Pull request', file: 'File', test: 'Tes' };

export const providers: Record<AIProvider, string> = { codex: 'Codex', claude: 'Claude Code' };

/** The model the CLI reported, else the one asked for, else the one the CLI picks by itself. */
export const modelName = (run: { model: string; model_used: string | null }): string => run.model_used ?? (run.model || 'Bawaan CLI');

/** "Codex, Kantor". One provider can have several accounts, so the label is always shown. */
export function accountName(account: { provider: AIProvider; label: string; machine?: { name: string } | null }): string {
	return `${providers[account.provider]}, ${account.label}${account.machine ? ` di ${account.machine.name}` : ''}`;
}

/** What the owner of an account wants everyone, and every AI, to know before using it. */
export function accountRule(account: { note: string; ask_first: boolean }): string {
	return [account.ask_first ? 'AI tanya dulu sebelum memakainya' : '', account.note].filter(Boolean).join('. ');
}

/** Where an account that belongs to a computer is changed. */
export const managedHint = (machine: string | undefined) => `Diatur di aplikasi Jentera di ${machine ?? 'komputernya'}, halaman Komputer ini.`;

export const loginStatus: Record<AIAccountServer['status'], Look> = {
	logged_in: { label: 'Sudah login', tone: 'success', icon: 'check_circle' },
	other_account: { label: 'Akun tidak cocok', tone: 'warning', icon: 'person_alert' },
	logged_out: { label: 'Belum login', tone: 'warning', icon: 'logout' },
	expired: { label: 'Login habis', tone: 'warning', icon: 'schedule' },
	cli_missing: { label: 'CLI belum ada', tone: 'neutral', icon: 'download' },
	disconnected: { label: 'Server terputus', tone: 'danger', icon: 'link_off' },
	unknown: { label: 'Belum dicek', tone: 'neutral', icon: 'help' }
};

export const mcpStatus: Record<MCP['status'], Look> = {
	ready: { label: 'Siap dipakai', tone: 'success', icon: 'check_circle' },
	login_needed: { label: 'Perlu login', tone: 'warning', icon: 'login' },
	failed: { label: 'Belum bisa dipakai', tone: 'danger', icon: 'error' }
};

export const gitStatus: Record<GitApp['status'], Look> = {
	ready: { label: 'Terhubung', tone: 'success', icon: 'check_circle' },
	not_installed: { label: 'Repo belum dipilih', tone: 'warning', icon: 'hourglass_top' },
	failed: { label: 'Tidak bisa dipakai', tone: 'danger', icon: 'error' }
};

export const skillWorker: Record<SkillWorker, { label: string; detail: string }> = {
	chosen: { label: 'Leader yang memilih', detail: 'Worker hanya mendapatnya kalau tugasnya membutuhkannya. Paling hemat konteks.' },
	always: { label: 'Selalu dipakai', detail: 'Setiap worker membacanya sebelum mulai. Cocok untuk skill yang pendek.' },
	never: { label: 'Tidak untuk worker', detail: 'Misalnya skill yang hanya untuk leader.' }
};

export const mcpRules: Record<MCPRule, string> = { allow: 'Langsung boleh', ask: 'Tanya dulu', off: 'Mati' };

export const runState: Record<AIRun['state'], Look> = {
	starting: { label: 'Memulai', tone: 'neutral', icon: 'hourglass_top' },
	working: { label: 'Bekerja', tone: 'success', icon: 'play_arrow' },
	waiting_input: { label: 'Menunggu kamu', tone: 'warning', icon: 'front_hand' },
	idle: { label: 'Menunggu perintah', tone: 'neutral', icon: 'pause' },
	logged_out: { label: 'Akun logout', tone: 'warning', icon: 'logout' },
	limited: { label: 'Kena limit', tone: 'warning', icon: 'schedule' },
	finished: { label: 'Selesai', tone: 'info', icon: 'check' },
	failed: { label: 'Gagal', tone: 'danger', icon: 'error' },
	unknown: { label: 'Tidak pasti', tone: 'neutral', icon: 'help' }
};

export const taskStatus: Record<Task['status'], Look> = {
	queued: { label: 'Antre', tone: 'neutral', icon: 'schedule' },
	running: { label: 'Dikerjakan', tone: 'success', icon: 'play_arrow' },
	waiting_input: { label: 'Menunggu kamu', tone: 'warning', icon: 'front_hand' },
	waiting_login: { label: 'Menunggu login', tone: 'warning', icon: 'pause' },
	checking: { label: 'Diperiksa', tone: 'info', icon: 'hourglass_top' },
	review: { label: 'Menunggu pemeriksaan', tone: 'warning', icon: 'visibility' },
	done: { label: 'Selesai', tone: 'info', icon: 'check' },
	failed: { label: 'Gagal', tone: 'danger', icon: 'error' },
	cancelled: { label: 'Dibatalkan', tone: 'neutral', icon: 'close' }
};

export const waitingFor: Record<NonNullable<Task['waiting_for']>, string> = {
	tasks: 'Menunggu tugas lain selesai',
	account: 'Akun AI-nya sedang penuh',
	parallel: 'Menunggu giliran',
	server: 'Server terputus',
	paused: 'Daftar tugas dijeda',
	stopped: 'AI sedang dihentikan',
	access: 'Izin aplikasi AI berubah, jadi tugas ini tidak boleh jalan',
	approval: 'Menunggu izinmu untuk memakai profil AI ini',
	heavy: 'Menunggu giliran, karena pekerjaan berat lain sedang berjalan di server ini'
};

export const listStatus: Record<TaskList['status'], Look> = {
	active: { label: 'Berjalan', tone: 'success', icon: 'play_arrow' },
	paused: { label: 'Dijeda', tone: 'warning', icon: 'pause' },
	done: { label: 'Selesai', tone: 'info', icon: 'check' },
	cancelled: { label: 'Dibatalkan', tone: 'neutral', icon: 'close' }
};

export const noticeState: Record<ChatNotice['state'], Look> = {
	waiting: { label: 'Belum diambil chat', tone: 'warning', icon: 'schedule' },
	taken: { label: 'Sampai ke chat', tone: 'success', icon: 'check_circle' },
	over: { label: 'Tidak berlaku lagi', tone: 'neutral', icon: 'close' }
};

const agentNotices: Record<string, string> = {
	idle: 'Agent selesai bekerja', waiting_input: 'Agent menunggu jawaban', limited: 'Agent kena limit akun', logged_out: 'Akun AI perlu login', failed: 'Agent gagal', unknown: 'Agent berakhir'
};

/** What a notice told its chat. */
export function noticeTopic({ about, status }: Pick<ChatNotice, 'about' | 'status'>): string {
	if (about === 'agent') return agentNotices[status] ?? `Agent: ${status}`;
	if (about === 'task_list') return 'Semua tugas selesai';
	return `Tugas: ${(taskStatus[status as Task['status']]?.label ?? status).toLowerCase()}`;
}

/** What happened with a notice, in a sentence. */
export function noticeEvent({ event, detail }: ChatNotice['history'][number]): string {
	switch (event) {
		case 'sent': return 'Dikirim, dan diterima aplikasi chat';
		case 'failed': return `Gagal dikirim: ${notSent[detail] ?? `aplikasi chat menolak (${detail})`}`;
		case 'given_up': return 'Berhenti dikirim. Chat masih bisa mengambilnya kalau diminta lanjut';
		case 'taken': return 'Diambil chat';
		case 'taken_again': return 'Diberikan sekali lagi, karena jawaban pertama mungkin tidak sampai';
		case 'moved': return `Dipindah dari chat ${detail}`;
		case 'over': return 'Tidak berlaku lagi, karena keadaannya sudah berubah';
	}
}

const notSent: Record<string, string> = {
	timeout: 'aplikasi chat tidak menjawab', connection_refused: 'aplikasi chat tidak bisa dihubungi', tls_error: 'sertifikat aplikasi chat bermasalah', http_5xx: 'aplikasi chat sedang bermasalah'
};
