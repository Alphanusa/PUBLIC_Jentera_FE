import type { Session } from '../api/client';
import { runState, sessionStatus } from '../labels';

/** What the lists say about a session: what its agent is doing, when it has one that still runs. */
export function sessionLook(session: Session) {
	return session.status === 'running' && session.agent ? runState[session.agent.state] : sessionStatus[session.status];
}
