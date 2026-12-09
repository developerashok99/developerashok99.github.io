/**
 * Friends by invitation (pure logic; the database side is src/client/firebase.ts, the screens src/client/friends.ts).
 * You only see people you are friends with: their progress, whether they're online, and watch-together invites.
 *   friendRequests/{fromUid}_{toEmail}  "Ravi wants to be friends with sita@…": stored by email, so nobody can look up
 *                                       who has an account; the person with that email sees it when they sign in
 *   friendships/{uidA}_{uidB}           both uids sorted, so either side (and the database rules) can find it
 */

export interface FriendRequest {
  id: string;
  from: string;
  fromName: string;
  fromEmail: string;
  /** always lower case */
  toEmail: string;
  created: number;
  /** accepting deletes the request (and creates the friendship); declining keeps it so the sender can see the answer */
  status: "pending" | "declined";
}

export interface Friendship {
  id: string;
  /** the two uids, sorted */
  members: [string, string];
  /** each member's name when they became friends (profiles have the current one) */
  names: Record<string, string>;
  /** each member's email (lower case), so adding a friend twice can be caught */
  emails: Record<string, string>;
  created: number;
}

/** Everything about your friends that changes live. */
export interface FriendsState {
  friends: Friendship[];
  /** requests other people sent you (pending only) */
  incoming: FriendRequest[];
  /** requests you sent (pending or declined) */
  outgoing: FriendRequest[];
}

export const emptyFriends = (): FriendsState => ({ friends: [], incoming: [], outgoing: [] });

export const normEmail = (email: string) => email.trim().toLowerCase();

/** The friendship's id: the same whichever of the two asks. */
export function pairId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export const requestId = (fromUid: string, toEmail: string) => `${fromUid}_${normEmail(toEmail)}`;

/** The other person in a friendship. */
export const otherMember = (f: Friendship, me: string) => (f.members[0] === me ? f.members[1] : f.members[0]);

/** The uids of everyone you're friends with. */
export const friendIds = (s: FriendsState, me: string) => s.friends.map((f) => otherMember(f, me));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What adding this email would do: send a new request, accept the one they already sent you, or nothing (with why).
 * `myEmail` and the emails in the state are compared in lower case.
 */
export function checkAdd(
  email: string,
  myEmail: string,
  s: FriendsState,
): { action: "send" | "accept"; request?: FriendRequest } | { action: "none"; reason: string } {
  const e = normEmail(email);
  if (!EMAIL.test(e)) return { action: "none", reason: "Type your friend's email address." };
  if (e === normEmail(myEmail)) return { action: "none", reason: "That's your own email." };
  const theirs = s.incoming.find((r) => normEmail(r.fromEmail) === e);
  if (theirs) return { action: "accept", request: theirs };
  if (s.friends.some((f) => Object.values(f.emails ?? {}).includes(e))) return { action: "none", reason: "You're already friends." };
  const mine = s.outgoing.find((r) => r.toEmail === e);
  if (mine?.status === "pending") return { action: "none", reason: "You've already sent a request to this email." };
  return { action: "send" };
}

/** A new request from you to this email. */
export function newRequest(me: { uid: string; name: string; email: string }, toEmail: string, now = Date.now()): FriendRequest {
  const to = normEmail(toEmail);
  return { id: requestId(me.uid, to), from: me.uid, fromName: me.name, fromEmail: normEmail(me.email), toEmail: to, created: now, status: "pending" };
}

/** The friendship that accepting this request creates. */
export function friendshipFrom(r: FriendRequest, me: { uid: string; name: string; email: string }, now = Date.now()): Friendship {
  const members = [r.from, me.uid].sort() as [string, string];
  return {
    id: pairId(r.from, me.uid),
    members,
    names: { [r.from]: r.fromName, [me.uid]: me.name },
    emails: { [r.from]: normEmail(r.fromEmail), [me.uid]: normEmail(me.email) },
    created: now,
  };
}
