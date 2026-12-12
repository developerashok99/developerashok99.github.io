# Day 52 Deep dive: the Object Store, and what it costs to forget

> **How this page differs from the other notes.** The super-detailed notes record the class: the slide, the two use cases and the drawings. This page explains the topic: **where** an object store keeps its values, **who can see them**, and the one question that decides transient or persistent. It also covers what the class didn't: what changes on CloudHub (Object Store v2 and its limits), expiring tokens before the API rejects them, and the mistakes people make with both use cases. For what was said in class, follow the links to the [super-detailed notes](../super-detailed-notes/day52.md). The hands-on part is [Day 53](../deep-dive/day53.md).

## 1. The problem in one minute

A Mule flow forgets everything when it finishes. The payload, the attributes and every variable belong to **one event**, and they vanish when that event ends. That is usually what you want: request 2 shouldn't see request 1's data.

But some facts must outlive a request:

- **"Here is the access token, valid until 11:00."** Without somewhere to keep it, every request fetches a new token, and the token server sees 25 calls an hour instead of one. Some token servers rate-limit you for that.
- **"Last night's run stopped at employee 108."** Without somewhere to keep it, every run starts from the beginning and sends everything again.

You could keep these in a database table, but that means a table, a schema, credentials and a network call for one small value. The **Object Store** is Mule's built-in place for small facts that must survive between events: a key, a value, and a choice of how long and how safely to keep it.

## 2. The idea that makes everything else make sense

Choose the storage by asking **one question: if this value disappeared right now, what would it cost me?**

```mermaid
flowchart TD
  V[A value to remember] --> Q{Lost on restart: what breaks?}
  Q -->|one extra call| T[Transient store]
  Q -->|wrong or duplicate data| P[Persistent store]
  T --> TM[Kept in app memory]
  P --> PD[Disk, or OSv2 on CloudHub]
```

What follows from it:

- **A token is cheap to lose.** You ask the token server again and carry on. So a transient store is fine, and it is faster.
- **A watermark is expensive to lose.** The next run falls back to the default, resends everything, and creates duplicates or errors in the target. So it must be persistent.
- **"Persistent" means different things on different platforms.** On your laptop or your own server, it is a folder on the server's disk. On CloudHub, it is **Object Store v2**, a MuleSoft cloud service reached over the network (§4). That changes its speed, its limits and how long values live.
- **"Transient" means one copy per running instance.** Two CloudHub workers or two cluster nodes each have their own transient store. That's fine for a token (each worker fetches its own) and wrong for anything that must be shared.

## 3. Where the values live, and who sees them

### Not a variable

A variable belongs to one event. The class's explanation is right: when request 1 finishes, its `vars.token` is gone, and request 2 starts with no variables at all. An object store belongs to the **application**, so every event and every flow in the app can read what another one stored.

### Not other applications

An object store created in your app belongs to your app. Another Mule app can't read it through the Object Store connector. (On CloudHub there is a REST API for reaching another app's Object Store v2, but MuleSoft itself recommends a messaging service for sharing data between apps.) If two apps need the same value, they need a shared system: a database, a cache service or a queue.

### Not forever, depending on settings

A private object store has optional **Max entries** and **Entry TTL** settings. Out of the box both are empty, which means **no limit and no expiry** on your own runtime. Day 53 explains them, and why the class's "around 30 days" is true on CloudHub but not on your laptop.

### The Cache scope uses one too

The Cache scope (and HTTP caching built on it) stores its cached responses in an object store. That's why the same transient/persistent and TTL questions come up when you configure a caching strategy.

## 4. Transient and persistent on each platform

### Studio and your own Mule server

- *Transient:* in the app's memory. Gone when the app or the runtime restarts, or when you redeploy.
- *Persistent:* files under the runtime's working folder for that app. Survives restarts and redeploys.

### CloudHub 1.0 and CloudHub 2.0

- *Transient:* in the memory of each worker or replica. Gone on restart, and not shared between workers.
- *Persistent:* stored in **Object Store v2**, shared by all workers of the app, and survives restarts and redeploys. Every read and write is a network call to the service in the app's region.

**Object Store v2 limits worth knowing** (from MuleSoft's *Object Store v2 FAQ*):

- A value can be at most **10 MB**.
- An entry lives at most **30 days** (TTL 2,592,000 seconds). On Mule 4.2.1 and later the TTL is **rolling**: storing or retrieving the key extends it, so a value you use regularly doesn't expire.
- The base subscription allows **10 transactions per second per app** (100 with the premium add-on). Going over gets HTTP 429 errors.

That last limit changes the token decision on CloudHub. If the token is in a **persistent** store and your API takes 50 requests a second, each request's Retrieve is an Object Store v2 call, and you are far over 10 per second. In a transient store, the Retrieve is a memory lookup with no limit. So the class's choice (transient for tokens) is even more right on CloudHub than in class.

## 5. The access-token pattern, done well

The class's flow: Retrieve the token, if missing fetch and Store it, then call the API; on an "invalid token" error, fetch a new one and retry. It works. Three improvements make it production-ready.

### 5.1 Expire the token before the API does

A token server tells you how long the token lives, usually in an `expires_in` field (seconds). Instead of waiting for the API to reject an old token, give the token store an **Entry TTL a little shorter** than that, for example 55 minutes for a 60-minute token. The token then disappears from the store before it stops working, the next Retrieve finds nothing, and a fresh one is fetched. The retry-on-401 path from class stays as a safety net, but it is rarely used.

Entry TTL is set on the **object store**, not on each Store, so give tokens their own store and don't mix them with values that must never expire.

```xml
<os:object-store name="Token_Store"
    persistent="false"
    entryTtl="55" entryTtlUnit="MINUTES"
    expirationInterval="1" expirationIntervalUnit="MINUTES" />
```

### 5.2 Retrieve with a default, not an error

If the key doesn't exist and Retrieve has no default value, it raises `OS:KEY_NOT_FOUND`. You can catch that, but a default is cleaner: give Retrieve a default of an empty string, and use a Choice "token is empty → fetch it". Errors should be for things that are actually wrong.

### 5.3 Let the HTTP connector do it, when it can

If the API uses the standard OAuth 2.0 **client credentials** grant, Mule's HTTP Request can take care of the token itself: its authentication settings have an OAuth client-credentials option that fetches, keeps and refreshes the token. The hand-built object store flow from class is still worth knowing: for non-standard token servers, custom JWT logins, and interviews.

### 5.4 What a token in a store means for security

A token is a password with an expiry date. A transient store keeps it only in memory; a persistent one writes it to disk or to Object Store v2. One more reason transient suits tokens. Never log the token while debugging the flow.

## 6. The watermark pattern, before you build it

The class's worked example ([super-detailed §6.1](../super-detailed-notes/day52.md#61-worked-example)) is correct: default 99, then 104, then 108, then 111, each run asking for `employee ID > watermark`. Four things to get right before Day 53's demo:

1. **Store the watermark after the work succeeds, not before.** If you store 108 and then the Salesforce call fails, the next run starts after 108, and employees 105–108 are never sent. Storing after means a failure is retried instead of lost.
2. **Store the largest value you actually processed**, `max(...)` of what you sent, not "now" or the row count.
3. **The column must only ever grow**: an auto-increment ID, or a "last modified" timestamp. A column like a name or a random UUID can't be a watermark.
4. **Persistent, and with no expiry.** A watermark in a store with a short TTL disappears and the job starts again from the default.

What happens on failure in the middle of a run, and how to make the target safe to repeat, is covered in [Day 53 §2](../deep-dive/day53.md#2-the-idea-that-makes-everything-else-make-sense).

## 7. The doubts you will have

### 7.1 Is the object store a database?

No. It has no queries, no columns and no transactions across keys. You get a value by its exact key, and that's all. If you need to search, sort or join, use a database.

### 7.2 Can I store a whole JSON object?

Yes. The value can be any serialisable value, such as a String, a number or a JSON object. On CloudHub, keep it under 10 MB. Large or growing data (lists of thousands of records) belongs in a database or a file store, not here.

### 7.3 What if two requests store the same key at the same time?

The last write wins. For a token that's harmless: both are valid. For a counter ("read 5, add 1, store 6") two requests can both read 5 and both store 6, losing one increment. MuleSoft warns that multi-worker CloudHub apps can get such clashes on Object Store v2, and recommends a lock if you need strict updates. Design so that a value is written by one place at a time: a single scheduler, not every request.

### 7.4 Why not keep the token in a global variable in DataWeave or a Java static field?

Because you'd be rebuilding a transient object store with none of its features (TTL, max entries, a standard API) and with bugs of your own. The Object Store is the supported way.

### 7.5 Transient was faster. Is persistent slow?

On your own server, persistent means writing a small file, which is fast enough for a scheduler running every few minutes. On CloudHub, it means a network call, which costs a few milliseconds and counts against the request limit. For one watermark per run, neither matters. For something read on every API request, it does.

### 7.6 Does a redeploy clear a persistent store?

No, that is the point of it. Day 53's demo showed it: the watermark from an earlier run came back after the app was redeployed. If you need a fresh start (a new test, a resync), clear it on purpose: the Remove or Clear operations, a changed key name, or in Studio the run configuration's option to clear application data.

## 8. Common misconceptions

- **"The object store is for caching API responses."** That's one use, through the Cache scope. Its main jobs here are tokens and watermarks.
- **"Persistent means kept forever."** On CloudHub, entries live at most 30 days unless used (rolling TTL). On your own runtime, until removed or expired by your TTL.
- **"Transient is shared across CloudHub workers."** It isn't; each worker or replica has its own.
- **"A watermark can be any date."** It must be a value from the data, taken from what you processed, in a column that only grows. "The time the job ran" is a different thing and misses rows that were written during the run.

## 9. Interview corner

These go beyond the six questions in the super-detailed notes:

1. **Where does a persistent object store live on CloudHub?** In Object Store v2, a MuleSoft cloud service, shared by all workers of the app and kept across redeploys.
2. **Name two Object Store v2 limits.** 10 MB per value; 30 days maximum TTL (rolling from Mule 4.2.1, so use extends it); 10 transactions per second per app on the base subscription.
3. **How do you make a cached token expire before the API rejects it?** A separate store with an Entry TTL a little shorter than the token's `expires_in`.
4. **What does Retrieve do for a missing key?** Returns the default value if one is set (without storing it); otherwise raises `OS:KEY_NOT_FOUND`.
5. **Two CloudHub workers use a transient store for a token. What happens?** Each worker fetches and keeps its own token. That works, as long as the token server allows several valid tokens at once.
6. **Can app A read app B's object store?** Not through the connector. Object stores are per application; share data through a database or a queue instead.
7. **Why store the watermark after processing, not before?** So a failure causes a retry of the same records instead of skipping them.

## 10. Try it yourself

1. **Prove a variable doesn't survive.** In a flow on `/count`, Set Variable `count` to `(vars.count default 0) + 1` and return it. Call it three times. *Expected:* `1` every time. Now Retrieve `count` (default `0`) from an object store, add 1, Store it, return it. *Expected:* `1`, `2`, `3`.
2. **Transient vs persistent.** Run exercise 1 with a transient store, call it three times, then restart the app. *Expected:* the next call returns `1`. Switch to persistent and repeat. *Expected:* the next call returns `4`.
3. **A token that expires.** A store with Entry TTL 1 minute and expiration interval 10 seconds. Store `abc` under `token`, then Retrieve it every 15 seconds with a default of `none`. *Expected:* `abc` for about a minute, then `none`.

## 11. Where to read more

- The slide and the two use cases from class: [super-detailed §2–6](../super-detailed-notes/day52.md#2-what-is-the-object-store).
- The token flow with Try and On Error Continue: [super-detailed §3.2](../super-detailed-notes/day52.md#32-when-the-token-expires).
- Why persistent for the watermark: [super-detailed §6.3](../super-detailed-notes/day52.md#63-why-persistent-here).
- Building the watermark flow, TTL settings and failure mid-run: [Day 53 Deep dive](../deep-dive/day53.md).
- Duplicate-message checks that also use an object store: [Day 51 Deep dive §8](../deep-dive/day51.md#8-duplicates-making-the-consumer-safe-to-repeat).
