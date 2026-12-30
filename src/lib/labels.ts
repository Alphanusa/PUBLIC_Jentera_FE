import type { AuditEvent, Environment, Server, Session } from './api/client';
import type { IconName } from './ui/icons';
import type { Tone } from './ui/tone';

type Look = { label: string; tone: Tone; icon: IconName };

export const environments: Record<Environment, string> = {
	development: 'Development',
	staging: 'Staging',
	production: 'Production'
};

export const serverStatus: Record<Server['status'], Look> = {
	pending: { label: 'Belum terhubung', tone: 'warning', icon: 'hourglass_top' },
	connected: { label: 'Terhubung', tone: 'success', icon: 'check_circle' },
	disconnected: { label: 'Terputus', tone: 'danger', icon: 'link_off' },
	host_key_changed: { label: 'Identitas berubah', tone: 'danger', icon: 'error' },
	disabled: { label: 'Dinonaktifkan', tone: 'neutral', icon: 'pause' }
};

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
	'server.host_key_changed': 'Identitas server berubah',
	'session.create': 'Membuka terminal',
	'session.control_take': 'Mengambil alih terminal',
	'session.control_release': 'Melepas kendali terminal',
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
	'settings.update': 'Mengubah pengaturan'
};
