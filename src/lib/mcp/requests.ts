import type { AccessRequest } from '../api/client';

const name = (ref: { name: string } | null) => ref?.name ?? 'yang sudah dihapus';

/** What an AI asks for, and what changes when it is allowed. */
export function describeRequest(request: AccessRequest): { title: string; effect: string } {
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
	}
}
