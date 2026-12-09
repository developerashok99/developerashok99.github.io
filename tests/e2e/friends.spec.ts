import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "./test";
import { seedServer, serverState, sharedDb, startSignedIn, useFakeAccount, type SharedDb } from "./fake-account";

const width = (page: Page) => page.viewportSize()?.width ?? 0;
const local = (page: Page) => page.addInitScript(() => ((window as unknown as { __mlsTogetherTransport: string }).__mlsTogetherTransport = "local"));

/** Sita, signed in in a browser of her own, sharing the pretend database with Ravi's. */
async function sita(browser: Browser, db: SharedDb, page: Page) {
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  await sharedDb(ctx, db);
  await useFakeAccount(ctx);
  await startSignedIn(ctx, "sita");
  const p = await ctx.newPage();
  await local(p);
  return p;
}
const SITA_PROFILE = { name: "Sita", completed: 3, bookmarks: 0, cardsLearned: 0, quizRight: 0, lastTitle: "", lastHref: "", updated: Date.now() };

test.describe("friends online and invites", () => {
  test.beforeEach(({ page }) => {
    test.skip(width(page) !== 390 && width(page) !== 1440, "one phone and one desktop size");
  });

  test("you see who's online and what they're watching, and can join their room without a link", async ({ page, browser, db }) => {
    const s = await sita(browser, db, page);
    await s.goto("videos/day02/");
    await s.getByRole("button", { name: "Watch together" }).click();
    await expect(s.getByRole("region", { name: "Watch together" })).toBeVisible();

    await local(page);
    await page.goto("account/");
    await seedServer(page, { ...(await serverState(page)), profiles: { u2: SITA_PROFILE } });
    await page.reload();
    if (width(page) > 800) {
      await expect(page.locator("[data-side-online]")).toContainText("1 online");
      await expect(page.locator("[data-side-online]")).toContainText("Sita");
    }
    const row = page.locator('.friend[data-uid="u2"]');
    await expect(row).toHaveAttribute("data-online", "true");
    await expect(row).toContainText(/Online · watching .* together/);
    await row.getByRole("button", { name: /Join Sita/ }).click();
    await expect(page).toHaveURL(/videos\/day02\/\?room=/);
    await s.context().close();
  });

  test("invite a friend: they get a pop-up, join with one tap, and you're told they're coming", async ({ page, browser, db }) => {
    const s = await sita(browser, db, page);
    await s.goto("");
    await local(page);
    await page.goto("videos/day03/");
    await page.getByRole("button", { name: "Watch together" }).click();
    const panel = page.getByRole("region", { name: "Watch together" });
    await panel.getByRole("button", { name: "Invite Sita to watch together" }).click();
    await expect(panel.getByRole("button", { name: "Invite Sita to watch together" })).toHaveText("Invited");

    const pop = s.getByRole("region", { name: "Invitation to watch together" });
    await expect(pop).toContainText("Ravi invites you to watch");
    // the pop-up fades in; check its colours once it's fully shown (mid-fade, every colour looks paler)
    await pop.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect((await new AxeBuilder({ page: s }).include("[data-invite-pop]").analyze()).violations).toEqual([]);
    await pop.getByRole("button", { name: "Join" }).click();
    await expect(s).toHaveURL(/videos\/day03\/\?room=/);
    await expect(pop).toBeHidden();
    await expect(page.locator("[data-toast]")).toHaveText("Sita is joining you.");
    await s.context().close();
  });

  test("“Not now” closes the pop-up and tells the inviter", async ({ page, browser, db }) => {
    const s = await sita(browser, db, page);
    await s.goto("courses/");
    await local(page);
    await page.goto("podcasts/day01/");
    await page.getByRole("button", { name: "Watch together" }).click();
    await page.getByRole("button", { name: "Invite Sita to watch together" }).click();
    const pop = s.getByRole("region", { name: "Invitation to watch together" });
    await pop.getByRole("button", { name: "Not now" }).click();
    await expect(pop).toBeHidden();
    await expect(s).toHaveURL(/courses\/$/);
    await expect(page.locator("[data-toast]")).toHaveText("Sita can't join right now.");
    await s.context().close();
  });
});

test.describe("friends by invitation", () => {
  test.beforeEach(({ page }) => {
    test.skip(width(page) !== 390 && width(page) !== 1440, "one phone and one desktop size");
  });

  test("people who aren't friends can't see each other; a request by email and a tap on Accept makes them friends", async ({ page, browser, db }) => {
    db.friendships = {}; // Ravi and Sita start as strangers
    const s = await sita(browser, db, page);
    await s.goto("videos/day02/");
    await s.getByRole("button", { name: "Watch together" }).click();

    await local(page);
    await page.goto("account/");
    await seedServer(page, { ...(await serverState(page)), profiles: { u2: SITA_PROFILE } });
    await page.reload();
    const friends = page.getByRole("region", { name: "Friends" });
    await expect(friends.getByText("No friends yet")).toBeVisible();
    await expect(page.locator('.friend[data-uid="u2"]')).toHaveCount(0);
    await expect(page.locator("[data-side-online]")).toBeHidden();

    // a wrong address and your own address are caught before anything is sent
    const email = friends.getByLabel("Add a friend by email");
    await email.fill("ravi@example.com");
    await friends.getByRole("button", { name: "Send friend request" }).click();
    await expect(friends.locator("[data-friend-add-msg]")).toHaveText("That's your own email.");

    await email.fill("Sita@Example.com");
    await friends.getByRole("button", { name: "Send friend request" }).click();
    await expect(friends.locator("[data-friend-add-msg]")).toContainText("Request sent.");
    await expect(friends.locator("[data-friend-sent]")).toContainText("sita@example.com");
    await expect(friends.locator("[data-friend-sent]")).toContainText("Waiting for them to accept");

    const pop = s.getByRole("region", { name: "Friend request" });
    await expect(pop).toContainText("Ravi (ravi@example.com) wants to be your friend.");
    await pop.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect((await new AxeBuilder({ page: s }).include("[data-friend-pop]").analyze()).violations).toEqual([]);
    await pop.getByRole("button", { name: "Accept" }).click();
    await expect(pop).toBeHidden();
    await expect(s.locator("[data-toast]")).toHaveText("You and Ravi are now friends.");

    // now they see each other: Ravi is told, Sita's progress shows, and she's online watching
    await expect(page.locator("[data-toast]")).toHaveText("Sita is now your friend.");
    await expect(friends.locator("[data-friend-sent]")).toBeHidden();
    const row = page.locator('.friend[data-uid="u2"]');
    await expect(row).toContainText("Sita");
    await expect(row).toHaveAttribute("data-online", "true");
    await expect(row).toContainText(/watching .* together/);
    if (width(page) > 800) await expect(page.locator("[data-side-online]")).toContainText("Sita");
    expect((await new AxeBuilder({ page }).include("[data-account-page]").analyze()).violations).toEqual([]);

    // and Ravi can invite her to watch together
    await page.goto("videos/day03/");
    await page.getByRole("button", { name: "Watch together" }).click();
    await expect(page.getByRole("button", { name: "Invite Sita to watch together" })).toBeVisible();
    await s.context().close();
  });

  test("a strange invite can't be sent: only friends can invite you to watch together", async ({ page, browser, db }) => {
    db.friendships = {};
    const s = await sita(browser, db, page);
    await s.goto("");
    await local(page);
    await page.goto("videos/day03/");
    await page.getByRole("button", { name: "Watch together" }).click();
    await expect(page.getByRole("region", { name: "Watch together" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Invite Sita/ })).toHaveCount(0);
    // even a hand-made invite is refused, as the database rules would
    const refused = await page.evaluate(() => window.__mlsAccountBackend!.sendInvite({ from: "u1", fromName: "Ravi", to: "u2", toName: "Sita", code: "abc", href: "videos/day03/", title: "x", created: Date.now(), status: "pending" }).then(() => "sent", (e: { code?: string }) => e.code));
    expect(refused).toBe("permission-denied");
    await s.context().close();
  });

  test("decline a request, cancel or clear your own, and remove a friend", async ({ page, browser, db }) => {
    db.friendships = {};
    const s = await sita(browser, db, page);
    await page.goto("account/");
    await seedServer(page, { ...(await serverState(page)), profiles: { u2: SITA_PROFILE } });
    await page.reload();
    const friends = page.getByRole("region", { name: "Friends" });
    await friends.getByLabel("Add a friend by email").fill("sita@example.com");
    await friends.getByRole("button", { name: "Send friend request" }).click();
    await expect(friends.locator("[data-friend-sent]")).toContainText("Waiting for them to accept");

    // Sita answers from her Account page (no pop-up there: the list is right in front of her)
    await s.goto("account/");
    await seedServer(s, { ...(await serverState(s)), profiles: { u1: { ...SITA_PROFILE, name: "Ravi" } } });
    await s.reload();
    const hers = s.getByRole("region", { name: "Friends" });
    await expect(hers.locator("[data-friend-requests]")).toContainText("Ravi");
    await expect(s.getByRole("region", { name: "Friend request" })).toBeHidden();
    await hers.getByRole("button", { name: "Decline Ravi's friend request" }).click();
    await expect(hers.locator("[data-friend-requests]")).toBeHidden();

    await expect(friends.locator("[data-friend-sent]")).toContainText("Not accepted");
    await friends.getByRole("button", { name: "Clear the request to sita@example.com" }).click();
    await expect(friends.locator("[data-friend-sent]")).toBeHidden();

    // ask again; this time Sita accepts from the list, then Ravi removes her
    await friends.getByLabel("Add a friend by email").fill("sita@example.com");
    await friends.getByRole("button", { name: "Send friend request" }).click();
    await hers.getByRole("button", { name: "Accept Ravi's friend request" }).click();
    await expect(hers.locator('.friend[data-uid="u1"]')).toBeVisible();
    const row = page.locator('.friend[data-uid="u2"]');
    await expect(row).toBeVisible();
    page.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: "Remove Sita from your friends" }).click();
    await expect(row).toHaveCount(0);
    await expect(hers.locator('.friend[data-uid="u1"]')).toHaveCount(0);
    expect(Object.keys(db.friendships)).toEqual([]);
    await s.context().close();
  });
});
