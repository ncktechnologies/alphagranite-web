// Who did a Session History action (P2-08). SlabSmith and Final Programming
// record the user on each action; Drafting and CNC sessions belong to one
// drafter, whose name comes on the session.
interface ActionUser {
  user_name?: string | null;
}

interface SessionUser {
  user_name?: string | null;
  drafter_name?: string | null;
}

export const sessionActionUserName = (action: ActionUser, session: SessionUser): string | null =>
  action.user_name || session.user_name || session.drafter_name || null;
