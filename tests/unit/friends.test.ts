import { describe, expect, it } from "vitest";
import { checkAdd, emptyFriends, friendIds, friendshipFrom, newRequest, normEmail, otherMember, pairId, requestId, type FriendsState } from "../../src/lib/friends";

const ravi = { uid: "u1", name: "Ravi", email: "Ravi@Example.com" };
const state = (over: Partial<FriendsState> = {}): FriendsState => ({ ...emptyFriends(), ...over });

describe("friends", () => {
  it("a friendship has the same id whichever side asks", () => {
    expect(pairId("u2", "u1")).toBe("u1_u2");
    expect(pairId("u1", "u2")).toBe("u1_u2");
  });

  it("requests are stored by lower-case email", () => {
    expect(normEmail("  Sita@Example.COM ")).toBe("sita@example.com");
    expect(requestId("u1", "Sita@Example.com")).toBe("u1_sita@example.com");
    const r = newRequest(ravi, "SITA@example.com", 5);
    expect(r).toEqual({ id: "u1_sita@example.com", from: "u1", fromName: "Ravi", fromEmail: "ravi@example.com", toEmail: "sita@example.com", created: 5, status: "pending" });
  });

  it("adding someone: a bad email, your own email, or a request you already sent does nothing", () => {
    expect(checkAdd("sita", ravi.email, state())).toEqual({ action: "none", reason: "Type your friend's email address." });
    expect(checkAdd("ravi@example.com", ravi.email, state())).toMatchObject({ action: "none", reason: "That's your own email." });
    const sent = newRequest(ravi, "sita@example.com");
    expect(checkAdd("Sita@example.com", ravi.email, state({ outgoing: [sent] }))).toMatchObject({ action: "none" });
    expect(checkAdd("sita@example.com", ravi.email, state())).toEqual({ action: "send" });
  });

  it("after they said no you can ask again", () => {
    const declined = { ...newRequest(ravi, "sita@example.com"), status: "declined" as const };
    expect(checkAdd("sita@example.com", ravi.email, state({ outgoing: [declined] }))).toEqual({ action: "send" });
  });

  it("adding someone who already asked you accepts their request", () => {
    const theirs = newRequest({ uid: "u2", name: "Sita", email: "sita@example.com" }, "ravi@example.com");
    expect(checkAdd("SITA@example.com", ravi.email, state({ incoming: [theirs] }))).toEqual({ action: "accept", request: theirs });
  });

  it("you can't add a friend twice", () => {
    const f = friendshipFrom(newRequest({ uid: "u2", name: "Sita", email: "sita@example.com" }, "ravi@example.com"), ravi);
    expect(checkAdd("Sita@example.com", ravi.email, state({ friends: [f] }))).toEqual({ action: "none", reason: "You're already friends." });
  });

  it("accepting makes a friendship both people can find", () => {
    const req = newRequest({ uid: "u9", name: "Sita", email: "sita@example.com" }, "ravi@example.com");
    const f = friendshipFrom(req, ravi, 7);
    expect(f).toEqual({ id: "u1_u9", members: ["u1", "u9"], names: { u9: "Sita", u1: "Ravi" }, emails: { u9: "sita@example.com", u1: "ravi@example.com" }, created: 7 });
    expect(otherMember(f, "u1")).toBe("u9");
    expect(otherMember(f, "u9")).toBe("u1");
    expect(friendIds(state({ friends: [f] }), "u9")).toEqual(["u1"]);
  });
});
