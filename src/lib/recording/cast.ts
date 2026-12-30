type Size = { cols: number; rows: number };
export type CastEvent = { at: number } & ({ output: string } | { size: Size });
export type Cast = { size: Size; duration: number; events: CastEvent[] };

/** A longer silence is cut to this many seconds, so nobody waits through an idle hour. */
const longestPause = 2;

function readSize(value: unknown): Size | undefined {
	const [cols, rows] = String(value).split('x').map(Number);
	return cols > 0 && rows > 0 && cols <= 1000 && rows <= 1000 ? { cols, rows } : undefined;
}

/** Reads an asciicast v2. A line that is cut off, as in a running recording, is skipped. */
export function parseCast(text: string): Cast {
	const [first, ...lines] = text.split('\n');
	const head = JSON.parse(first);
	if (head.version !== 2) throw new Error('unknown recording format');
	const events: CastEvent[] = [];
	let real = 0;
	let at = 0;
	for (const line of lines) {
		if (!line) continue;
		let event: unknown;
		try {
			event = JSON.parse(line);
		} catch {
			continue;
		}
		if (!Array.isArray(event) || typeof event[0] !== 'number') continue;
		at += Math.min(longestPause, Math.max(0, event[0] - real));
		real = event[0];
		if (event[1] === 'o') events.push({ at, output: String(event[2]) });
		else if (event[1] === 'r') {
			const size = readSize(event[2]);
			if (size) events.push({ at, size });
		}
	}
	return { size: readSize(`${head.width}x${head.height}`) ?? { cols: 80, rows: 24 }, duration: at, events };
}

/** "4:05", or "1:02:09" from an hour on. */
export function clock(seconds: number): string {
	const total = Math.floor(seconds);
	const parts = [Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, '0'));
	const hours = Math.floor(total / 3600);
	return hours ? `${hours}:${parts.join(':')}` : `${Number(parts[0])}:${parts[1]}`;
}
