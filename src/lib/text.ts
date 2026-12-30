export type Segment = { text: string; hidden: boolean };

// Control characters, format characters (zero-width, bidirectional overrides, tags),
// line separators, and every space other than the plain one.
const unseen = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}]|[^\S ]|[\u115F\u1160\u3164\uFFA0\u2800\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u;

/**
 * Splits text so characters a reader cannot see, or that reorder what they see, are shown by
 * code point. A command must look exactly like what will run as root.
 */
export function revealHidden(value: string): Segment[] {
	const segments: Segment[] = [];
	for (const char of value) {
		if (unseen.test(char)) {
			const code = char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
			segments.push({ text: `U+${code}`, hidden: true });
			continue;
		}
		const last = segments.at(-1);
		if (last && !last.hidden) last.text += char;
		else segments.push({ text: char, hidden: false });
	}
	return segments;
}

/** "9 menit 41 detik", never negative. */
export function countdown(ms: number): string {
	const seconds = Math.max(0, Math.ceil(ms / 1000));
	const minutes = Math.floor(seconds / 60);
	if (minutes === 0) return `${seconds} detik`;
	const rest = seconds % 60;
	return rest === 0 ? `${minutes} menit` : `${minutes} menit ${rest} detik`;
}

/** Short age for session lists: "12 dtk", "4 mnt", "1 jam", "3 hari". */
export function age(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	if (seconds < 60) return `${seconds} dtk`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)} mnt`;
	if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam`;
	return `${Math.floor(seconds / 86400)} hari`;
}

const short = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
/** "412 rb", "1,2 jt". Usage that is not known is never shown as zero. */
export function tokens(count: number | null | undefined): string {
	return count == null ? 'Tidak diketahui' : short.format(count);
}

/** "2,1 KB". Units step by 1024, as `ls -h` does. */
export function size(bytes: number): string {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let step = 0;
	while (bytes >= 1024 && step < units.length - 1) {
		bytes /= 1024;
		step++;
	}
	return `${bytes.toLocaleString('id-ID', { maximumFractionDigits: 1 })} ${units[step]}`;
}

/** "30 Des 2026, 18.40" */
export function when(date: string): string {
	return new Date(date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
