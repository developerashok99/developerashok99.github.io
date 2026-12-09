import type { BrowserContext, Page } from "@playwright/test";

/**
 * A pretend account server for the e2e tests, so they never touch the real Firebase project.
 * It keeps its "database" in this browser's localStorage under __fake_server; tests read or seed it with serverState().
 * Two accounts exist: ravi@example.com / secret1 and sita@example.com / secret2.
 */
export async function useFakeAccount(target: Page | BrowserContext) {
  await target.addInitScript(() => {
    const USERS: Record<string, { uid: string; pw: string; name: string }> = {
      "ravi@example.com": { uid: "u1", pw: "secret1", name: "Ravi" },
      "sita@example.com": { uid: "u2", pw: "secret2", name: "Sita" },
    };
    type Server = { progress: Record<string, unknown>; profiles: Record<string, unknown>; session: string | null; mcqs?: Record<string, { author: string }> };
    const load = (): Server => JSON.parse(localStorage.getItem("__fake_server") ?? '{"progress":{},"profiles":{},"session":null}') as Server;
    const save = (s: Server) => localStorage.setItem("__fake_server", JSON.stringify(s));
    const userOf = (email: string) => ({ uid: USERS[email].uid, email, name: USERS[email].name });
    const fail = (code: string) => Object.assign(new Error(code), { code });
    const shared = (op: string, ...args: unknown[]) =>
      (window as unknown as { __fakeShared?: (op: string, ...a: unknown[]) => Promise<unknown> }).__fakeShared?.(op, ...args) ?? Promise.resolve(op.startsWith("list") ? [] : null);
    /** who is signed in on this browser, for the checks the database rules would make */
    const me = () => {
      const s = load();
      return s.session ? { uid: USERS[s.session].uid, email: s.session } : null;
    };
    /** a refused write comes back as { denied: true }, like Firestore's permission-denied */
    const check = async (p: Promise<unknown>) => {
      const v = await p;
      if (v && typeof v === "object" && (v as { denied?: boolean }).denied) throw fail("permission-denied");
      return v;
    };
    /** like Firestore's live listeners: calls back whenever the answer changes */
    const poll = (get: () => Promise<unknown>, cb: (v: never) => void) => {
      let last = "";
      const tick = () => void get().then((v) => {
        const j = JSON.stringify(v);
        if (j !== last) {
          last = j;
          cb(v as never);
        }
      }).catch(() => {});
      tick();
      const t = setInterval(tick, 250);
      return () => clearInterval(t);
    };
    (window as unknown as { __mlsAccountBackend: unknown }).__mlsAccountBackend = {
      onUser(cb: (u: unknown) => void) {
        // a test can make the account report "signed out" for a moment, as Firebase can at start-up
        (window as unknown as { __fakeAuthReport?: (u: unknown) => void }).__fakeAuthReport = cb;
        const s = load();
        setTimeout(() => cb(s.session ? userOf(s.session) : null), 50);
      },
      async signIn(email: string, pw: string) {
        const u = USERS[email.trim()];
        if (!u || u.pw !== pw) throw fail("auth/invalid-credential");
        const s = load();
        s.session = email.trim();
        save(s);
        return userOf(email.trim());
      },
      async signOut() {
        const s = load();
        s.session = null;
        save(s);
      },
      async resetPassword() {},
      async changePassword(current: string, next: string) {
        const s = load();
        const u = s.session ? USERS[s.session] : undefined;
        if (!u || u.pw !== current) throw fail("auth/invalid-credential");
        u.pw = next;
      },
      async setName() {},
      async getProgress(uid: string) {
        return load().progress[uid] ?? null;
      },
      async putProgress(uid: string, snap: unknown) {
        const s = load();
        s.progress[uid] = JSON.parse(JSON.stringify(snap));
        save(s);
      },
      async putProfile(uid: string, p: unknown) {
        const s = load();
        s.profiles[uid] = p;
        save(s);
      },
      async listProfiles(uids: string[]) {
        return Object.entries(load().profiles).filter(([uid]) => uids.includes(uid)).map(([uid, p]) => ({ ...(p as object), uid }));
      },
      async listMcqs() {
        return Object.entries(load().mcqs ?? {}).map(([id, d]) => ({ ...d, id }));
      },
      async saveMcq(id: string | null, d: { author: string }) {
        const s = load();
        s.mcqs ??= {};
        const uid = s.session ? USERS[s.session].uid : "";
        // like the Firestore rules: only your own questions, and the author must be you
        if (d.author !== uid || (id && s.mcqs[id] && s.mcqs[id].author !== uid)) throw fail("permission-denied");
        const key = id ?? `m${Object.keys(s.mcqs).length + 1}`;
        s.mcqs[key] = d;
        save(s);
        return key;
      },
      async deleteMcq(id: string) {
        const s = load();
        const uid = s.session ? USERS[s.session].uid : "";
        if (s.mcqs?.[id]?.author !== uid) throw fail("permission-denied");
        delete s.mcqs[id];
        save(s);
      },
      // who's online and invites: kept in the test process (window.__fakeShared, see sharedDb) so two browsers see each other
      async setPresence(p: unknown) {
        await shared("setPresence", p);
      },
      watchPresence(uids: string[], cb: (all: unknown) => void) {
        // like the rules: you get only the people you ask for, and only if they're you or your friends
        return poll(() => shared("listPresence", me(), uids), cb);
      },
      // friends by invitation: kept in the test process too, with the same checks as firestore.rules
      watchFriends(uid: string, email: string, cb: (s: unknown) => void) {
        return poll(() => shared("friendsState", uid, email), cb);
      },
      async listFriends(uid: string) {
        return ((await shared("friendsState", uid, "")) as { friends: unknown[] } | null)?.friends ?? [];
      },
      async sendFriendRequest(r: unknown) {
        await check(shared("sendFriendRequest", me(), r));
      },
      async acceptFriendRequest(r: unknown, f: unknown) {
        await check(shared("acceptFriendRequest", me(), r, f));
      },
      async declineFriendRequest(id: string) {
        await check(shared("declineFriendRequest", me(), id));
      },
      async deleteFriendRequest(id: string) {
        await check(shared("deleteFriendRequest", me(), id));
      },
      async removeFriend(id: string) {
        await check(shared("removeFriend", me(), id));
      },
      async sendInvite(i: unknown) {
        return (await check(shared("sendInvite", i, me()))) as string;
      },
      watchInvites(uid: string, cb: (all: unknown) => void) {
        return poll(() => shared("listInvites", uid), cb);
      },
      async answerInvite(id: string, status: string) {
        await shared("answerInvite", id, status);
      },
      async deleteInvite(id: string) {
        await shared("deleteInvite", id);
      },
      // the test build is encrypted with this key (package.json build:test, scripts/protect.mjs)
      async getSiteKey() {
        return load().session ? "dGVzdC1zaXRlLWtleS1mb3ItZTJlLXRlc3RzLW9ubHk=" : null;
      },
    };
  });
}

export const serverState = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("__fake_server") ?? '{"progress":{},"profiles":{},"session":null}') as {
    progress: Record<string, { data: Record<string, unknown>; at: Record<string, number> }>;
    profiles: Record<string, { name: string; completed: number }>;
    session: string | null;
  });

export const seedServer = (page: Page, state: unknown) => page.evaluate((s) => localStorage.setItem("__fake_server", JSON.stringify(s)), state);

/** Signed in from the start, as Ravi unless told otherwise (once per test: signing out in a test stays signed out). */
export async function startSignedIn(target: Page | BrowserContext, who: "ravi" | "sita" = "ravi") {
  const u = who === "ravi" ? { uid: "u1", email: "ravi@example.com", name: "Ravi" } : { uid: "u2", email: "sita@example.com", name: "Sita" };
  await target.addInitScript((u) => {
    if (localStorage.getItem("__e2e_seeded")) return;
    localStorage.setItem("__e2e_seeded", "1");
    localStorage.setItem("mls.account", JSON.stringify(u));
    localStorage.setItem("mls.authAt", String(Date.now()));
    localStorage.setItem("mls.siteKey", "dGVzdC1zaXRlLWtleS1mb3ItZTJlLXRlc3RzLW9ubHk=");
    localStorage.setItem("__fake_server", JSON.stringify({ progress: {}, profiles: {}, session: u.email }));
  }, u);
}

/** The shared part of the pretend database (presence, invites), one per test, reachable from every browser in it. */
export type SharedDb = {
  presence: Record<string, unknown>;
  invites: Record<string, Record<string, unknown>>;
  friendRequests: Record<string, Record<string, unknown>>;
  friendships: Record<string, { members: string[] } & Record<string, unknown>>;
  n: number;
};
type Caller = { uid: string; email: string } | null;
/** Ravi and Sita start as friends, so tests about watching together don't each have to befriend them first */
export const RAVI_SITA = { members: ["u1", "u2"], names: { u1: "Ravi", u2: "Sita" }, emails: { u1: "ravi@example.com", u2: "sita@example.com" }, created: 0 };
export const newSharedDb = (): SharedDb => ({ presence: {}, invites: {}, friendRequests: {}, friendships: { u1_u2: { ...RAVI_SITA } }, n: 0 });
export async function sharedDb(context: BrowserContext, db: SharedDb) {
  const DENIED = { denied: true };
  const areFriends = (x: string, y: string) => !!db.friendships[[x, y].sort().join("_")];
  await context.exposeFunction("__fakeShared", (op: string, ...a: unknown[]) => {
    switch (op) {
      case "setPresence": {
        const p = a[0] as { uid: string };
        db.presence[p.uid] = p;
        return null;
      }
      case "listPresence": {
        const [who, uids] = a as [Caller, string[]];
        return Object.values(db.presence).filter((p) => {
          const uid = (p as { uid: string }).uid;
          return uids.includes(uid) && !!who && (uid === who.uid || areFriends(who.uid, uid));
        });
      }
      case "friendsState": {
        const [uid, email] = a as [string, string];
        return {
          friends: Object.entries(db.friendships).filter(([, f]) => f.members.includes(uid)).map(([id, f]) => ({ ...f, id })),
          incoming: Object.values(db.friendRequests).filter((r) => email && r.toEmail === email.toLowerCase() && r.status === "pending"),
          outgoing: Object.values(db.friendRequests).filter((r) => r.from === uid),
        };
      }
      case "sendFriendRequest": {
        const [who, r] = a as [Caller, { id: string; from: string; toEmail: string; status: string }];
        if (!who || r.from !== who.uid || r.id !== `${who.uid}_${r.toEmail}` || r.toEmail === who.email || r.status !== "pending") return DENIED;
        db.friendRequests[r.id] = { ...r };
        return null;
      }
      case "acceptFriendRequest": {
        const [who, r, f] = a as [Caller, { id: string }, { id: string; members: string[] }];
        const req = db.friendRequests[r.id];
        if (!who || !req || req.status !== "pending" || req.toEmail !== who.email || !f.members.includes(who.uid) || !f.members.includes(req.from as string)) return DENIED;
        if (f.id !== [...f.members].sort().join("_")) return DENIED;
        const { id, ...data } = f;
        db.friendships[id] = data as SharedDb["friendships"][string];
        delete db.friendRequests[r.id];
        return null;
      }
      case "declineFriendRequest": {
        const [who, id] = a as [Caller, string];
        const req = db.friendRequests[id];
        if (!who || !req || req.toEmail !== who.email) return DENIED;
        req.status = "declined";
        return null;
      }
      case "deleteFriendRequest": {
        const [who, id] = a as [Caller, string];
        const req = db.friendRequests[id];
        if (!who || !req || (req.from !== who.uid && req.toEmail !== who.email)) return DENIED;
        delete db.friendRequests[id];
        return null;
      }
      case "removeFriend": {
        const [who, id] = a as [Caller, string];
        if (!who || !db.friendships[id]?.members.includes(who.uid)) return DENIED;
        delete db.friendships[id];
        return null;
      }
      case "sendInvite": {
        const [inv, who] = a as [{ from: string; to: string }, Caller];
        if (!who || inv.from !== who.uid || !areFriends(inv.from, inv.to)) return DENIED;
        const id = `i${++db.n}`;
        db.invites[id] = { ...(a[0] as object), id };
        return id;
      }
      case "listInvites":
        return Object.values(db.invites).filter((i) => i.to === a[0] || i.from === a[0]);
      case "answerInvite":
        if (db.invites[a[0] as string]) db.invites[a[0] as string].status = a[1];
        return null;
      case "deleteInvite":
        delete db.invites[a[0] as string];
        return null;
    }
    return null;
  });
}
