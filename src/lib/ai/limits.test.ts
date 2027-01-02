import { describe, expect, it } from 'vitest';
import { isOld, limitsOf, tightest } from './limits';

const now = Date.parse('2027-01-02T10:00:00Z');
const limit = (used_percent: number, resets_at: string | null = null) => ({ used_percent, resets_at });
const limits = (change: object) => ({ limits: { five_hour: null, seven_day: null, measured_at: '2027-01-02T09:00:00Z', ...change } });

describe('limitsOf', () => {
	it('lists the limits for all models, then those of one model', () => {
		const found = limitsOf(limits({ five_hour: limit(79.6), seven_day: limit(12), models: [{ name: 'Opus', five_hour: null, seven_day: limit(64) }] }), now);
		expect(found.map((l) => [l.label, l.used, l.high])).toEqual([['5 jam', 80, true], ['7 hari', 12, false], ['Opus, 7 hari', 64, false]]);
		expect(tightest(found)?.label).toBe('5 jam');
	});
	it('does not claim a percentage after the reset', () => {
		const found = limitsOf(limits({ five_hour: limit(100, '2027-01-02T09:30:00Z'), seven_day: limit(0, '2027-01-05T00:00:00Z') }), now);
		expect(found.map((l) => [l.used, l.high])).toEqual([[undefined, false], [0, false]]);
		expect(tightest(found)?.label).toBe('7 hari');
	});
	it('is empty when nothing is known', () => expect(limitsOf({ limits: null }, now)).toEqual([]));
});

describe('isOld', () => {
	const on = (status: string, checked_at: string | null) => ({ status, checked_at }) as Parameters<typeof isOld>[0]['servers'][number];
	it.each([
		['one server was just checked', [on('logged_in', '2027-01-02T09:55:00Z'), on('logged_in', null)], false],
		['the last check is long ago', [on('logged_in', '2027-01-02T09:40:00Z')], true],
		['no server can answer', [on('disconnected', '2027-01-01T09:00:00Z')], false],
		['it is on no server', [], false]
	])('%s', (_, servers, old) => expect(isOld({ servers }, now)).toBe(old));
});
