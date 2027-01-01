import type { AccessRequest } from '../api/client';

const name = (ref: { name: string } | null) => ref?.name ?? 'yang sudah dihapus';

type Description = { title: string; effect: string; /** Of the buttons, when these are not "Izinkan" and "Tolak". */ yes?: string; no?: string };

/** What an AI asks for, and what changes when it is allowed. */
export function describeRequest(request: AccessRequest): Description {
	switch (request.kind) {
		case 'server':
			return { title: `Minta membuka server ${name(request.server)}`, effect: 'Server ini ditambahkan ke izin aplikasinya, untuk semua chat di sana.' };
		case 'folder':
			return {
				title: `Minta membuka folder ${request.folder ?? ''}`,
				effect: 'Folder ini ditambahkan ke izin aplikasinya, di semua server yang boleh dibukanya.'
			};
		case 'session':
			return { title: `Minta membuka sesi ${name(request.session)}`, effect: 'Hanya sesi itu yang dibuka untuk chat ini.' };
		case 'task_list':
			return { title: `Minta membuka daftar tugas ${name(request.task_list)}`, effect: 'Hanya daftar tugas itu yang dibuka untuk chat ini.' };
		case 'account':
			return {
				title: `Minta memakai profil AI ${name(request.account)} di ${name(request.server)}`,
				effect: request.task ? `Hanya untuk tugas ${request.task.name}.` : `Hanya untuk satu sesi di ${request.folder ?? 'folder kerjanya'}, dalam 24 jam.`
			};
		case 'handover':
			return {
				title: `Minta mengendalikan sesi ${name(request.session)}`,
				effect: 'Kendali pindah ke AI, dan ketikan kamu berhenti masuk ke terminal itu.'
			};
		case 'mcp':
			return { title: `Minta memakai MCP ${name(request.mcp)}`, effect: 'MCP ini ditambahkan ke izin aplikasinya, untuk semua chat di sana. Aturan setiap tool tetap berlaku.' };
		case 'repo':
			return { title: `Minta membuka repo ${request.repo ?? ''}`, effect: 'Git di sana sedang menunggu jawabanmu. Repo ini ditambahkan ke izin aplikasinya, untuk semua chat di sana.' };
		case 'mcp_call':
			return { title: `Mau memakai ${request.tool} di ${name(request.mcp)}`, effect: 'Yang dijalankan persis isi di atas, satu kali.' };
		case 'mcp_pause':
			return {
				title: `${request.session ? `Agent ${request.session.name}` : 'AI di chat ini'} dijeda di ${name(request.mcp)}`,
				effect: request.session ? 'Hentikan mengakhiri sesi agent itu.' : 'Hentikan membuat chat ini tidak bisa memakai MCP lagi untuk tujuan ini.',
				yes: 'Lanjutkan',
				no: 'Hentikan'
			};
	}
}
