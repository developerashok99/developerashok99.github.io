# Day 32 Deep dive: rate limits, spike control, caching and threat protection, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the instructor's drawings of windows, tiers and caches, in the order they were taught. This page explains the topic. It shows **what each policy really counts**, **what happens to the request it refuses**, **how to choose** between them, and the defaults and limits from MuleSoft's documentation that the class didn't cover. Day 32 was theory only; the hands-on is on [Day 37](../super-detailed-notes/day37.md) and [Day 38](../super-detailed-notes/day38.md). For the class drawings, follow the links to the [super-detailed notes](../super-detailed-notes/day32.md).

## 1. The problem in one minute

Day 31's policies answer *who* may call. Day 32's answer *how much* and *what shape*.

Picture `hr-employees-sapi` after go-live. A partner's batch job has a bug and calls it in a loop, 3,000 times a minute. Your two workers manage 100 a minute, so the app slows, then runs out of memory, and every other consumer goes down with it. The next week someone posts a 40 MB JSON body with 100,000 fields, and the same thing happens, this time on purpose. Meanwhile the payroll screen asks for last month's leavers 500 times a day, and you pay a third-party verification API ₹10 for every call even though the answer hasn't changed.

None of that is a bug in your flow. It's **traffic** you didn't plan for. These policies handle it at the gateway, before the request uses your app's memory or money.

## 2. First, a correction: 400 or 401?

The class opened with a rule from the day before: wrong credentials give **401 Unauthorized**, and credentials **not sent at all** give **400 Bad Request**. The detailed and simple notes repeat it. The first half is right; **the second half isn't**, for these policies.

- In HTTP, **401 means "you need to authenticate, and you haven't done it successfully"**. That covers *missing* credentials as well as wrong ones. A 401 response carries a `WWW-Authenticate` header telling the client how to log in. That's how a browser knows to show its login box when you open a Basic-protected page without a password.
- MuleSoft's pages for **Basic Authentication - Simple** and **Client ID Enforcement** list **401** for unauthorized requests on HTTP APIs, with no separate 400 case. Send no `Authorization` header to a Basic-protected API and you get 401, not 400.
- OAuth bearer tokens follow the same rule (RFC 6750): no token, or an expired or invalid one, gives **401**. **400** (`invalid_request`) is for a request that is broken, for example the token sent twice in different places. **403** (`insufficient_scope`) is for a valid token that isn't allowed to do this.

Where **400** really appears on Day 32's list: **JSON Threat Protection** rejects an oversized body with 400, and APIkit returns 400 when a body or header breaks the RAML. So the useful version of the class rule is: **401 = who are you? 403 = I know you, but no. 400 = your request itself is wrong. 429 = too many.** If an auth problem ever gives you 400, test it on your own gateway version rather than assume.

## 3. The idea that makes everything else make sense

Every traffic policy on Day 32 answers two questions:

1. **What is being counted, or checked?** All requests to the API together, requests per client, or the size and shape of one request.
2. **What happens to a request that fails?** It's **refused at once**, it **waits briefly** and tries again, or it's **answered from memory** without reaching your flow.

Answer those two, and the right policy falls out:

```mermaid
flowchart TD
  Q["What are you protecting against?"] -->|too many calls in total| RL[Rate Limiting]
  Q -->|each client has its own quota| SLA[Rate Limiting SLA]
  Q -->|short bursts, let them wait| SC[Spike Control]
  Q -->|same question asked again and again| HC[HTTP Caching]
  Q -->|huge or deeply nested bodies| JT[JSON Threat Protection]
```

What follows from it:

- **Rate Limiting and Rate Limiting SLA enforce a contract.** "You may send N per window." Going over it is the caller's fault, so the answer is **429 Too Many Requests**, a 4xx code.
- **Spike Control is not a quota.** MuleSoft says so plainly: it protects the gateway from bursts and doesn't enforce quotas. If you need a hard limit you can hold a client to, use Rate Limiting or Rate Limiting SLA.
- **HTTP Caching changes the answer's source, not the count.** It doesn't reject anything; it skips your flow for repeat questions.
- **Threat protection checks one request, not traffic.** One request is enough to trigger it.
- **You'll often combine them.** A typical public API has an identity policy (Client ID or OAuth), then a per-client or overall limit, then threat protection. Their order matters ([Day 37 §10](../super-detailed-notes/day37.md#10-order-of-policies)).

## 4. Rate Limiting: one quota, fixed windows

### 4.1 How the window really works

The policy counts requests in a **fixed window**: a block of time of the length you set. Each request uses one unit of the quota. When the window ends, the quota is back in full and a new window of the same length starts.

The class made a point of *when* the first window starts, and it's right that it isn't a clock boundary. MuleSoft's wording is slightly more precise than "the first request after a deploy": **the window starts with the first request after the policy is successfully applied**. A redeploy or a restart re-applies the policy, which is why the class saw it restart then.

Worked example: limit **3 requests per 10 seconds**, policy applied at 10:00:00, first request at 10:00:04.

```text
10:00:04  request 1   window 10:00:04–10:00:14 starts   → 200   (2 left)
10:00:05  request 2                                     → 200   (1 left)
10:00:09  request 3                                     → 200   (0 left)
10:00:11  request 4                                     → 429
10:00:14  window ends; next window starts with the quota full
10:00:15  request 5                                     → 200   (2 left)
```

### 4.2 What the consumer sees

With **Expose Headers** switched on (it's off by default), each response tells the consumer where they stand:

```text
HTTP/1.1 200 OK
X-Ratelimit-Limit: 3
X-Ratelimit-Remaining: 1
X-Ratelimit-Reset: 5000
```

`X-Ratelimit-Reset` is the number of **milliseconds** until the next window. A well-behaved client that receives a 429 waits that long and tries again, instead of hammering. Rejected requests never reach your flow.

### 4.3 The fixed window's weak spot

A fixed window can let through **almost twice the limit in a short time**. With 100 per minute: 100 requests in the last second of one window and 100 in the first second of the next means 200 in two seconds, and the policy is happy. If your backend truly can't take 200 at once, set the limit with that in mind, or add Spike Control in front to smooth bursts.

### 4.4 One quota for everyone, unless you add an identifier

The class said the limit is shared by all consumers. That's the **default**. Newer versions of the policy have an optional **Identifier** (a DataWeave expression) that splits the quota into separate buckets. With `#[attributes.method]`, GETs and POSTs each get their own quota. With `#[attributes.headers['client_id']]`, each client ID gets one. MuleSoft warns that the identifier should resolve to a **small, fixed set of values**, because every distinct value gets its own counter in memory. For limits per paying client, Rate Limiting SLA (§5) is the cleaner tool.

### 4.5 Several replicas

With two replicas, each one counts on its own, so a limit of 100 lets 200 through in total. The policy's **Distributed** option shares the count, but MuleSoft documents it only for runtimes in a high-availability cluster. On CloudHub with several replicas, check what your target supports, or set the per-replica limit to your total divided by the replica count.

## 5. Rate Limiting SLA: limits per client

Plain Rate Limiting can't say "gold gets 2 a minute and silver gets 1". Rate Limiting SLA can, because it knows **who** is calling.

How the pieces fit:

1. You create **SLA tiers** on the API instance: `silver` 1 per minute, `gold` 2, `diamond` 5. Each tier is approved automatically or needs your approval.
2. A consumer requests access in Exchange and **picks a tier**. That creates a **contract** between their client application and your API, at that tier ([Day 37 §9.2](../super-detailed-notes/day37.md#92-attaching-a-tier-to-a-consumer)).
3. The policy reads the **client ID** from each request (by default `#[attributes.headers['client_id']]`, secret optional), finds the contract, and applies that contract's limit.

So it's **Client ID Enforcement and Rate Limiting in one policy**, as the class's drawing put it. That has consequences:

- **No contract, no entry.** A client with no contract is rejected, whatever its credentials. Wrong credentials give **401**; exceeding the tier gives **429**, for that client only.
- **Changing a client's tier means a new contract.** The tier is part of the contract, which is why Day 37 had to revoke and request access again.
- **A tier can have more than one limit**, for example 10 per second **and** 1,000 per hour. A request must fit inside all of them.

## 6. Spike Control: wait a moment instead of failing

### 6.1 What it does

Spike Control also has "N requests per time period", but a request over the limit **waits** and tries again instead of failing at once. You set:

- **Number of requests** and **Time period** (in milliseconds): the allowed rate.
- **Delay time** (ms): how long a waiting request sleeps before trying again.
- **Delay attempts**: how many times it tries.
- **Queuing limit** (optional): how many requests may wait at once. Beyond that, they're rejected at once.

A request that still finds no room after its attempts gets **429**.

### 6.2 Sliding window, in one sentence

Instead of fixed blocks, the policy looks back **one time period from now** and counts the requests in that span. A slot frees up the moment an old request drops out of the look-back, not at the next block boundary. That's why it smooths bursts and doesn't have the fixed window's "twice the limit at the boundary" gap.

### 6.3 The numbers have to be small

Worked example: 5 requests per 1,000 ms, delay 500 ms, 2 attempts. Seven requests arrive in the same 100 ms:

```text
requests 1–5   → processed at once
requests 6–7   → wait 500 ms, try again → still full (look-back holds 1–5)
               → wait 500 ms, try again → requests 1–5 have left the 1,000 ms look-back → processed
worst case added delay ≈ attempts × delay = 1 second
```

The extra wait a caller can suffer is roughly **delay × attempts**. That's what the class meant by "short time frames": with a delay of 60 seconds and 3 attempts, a phone app would wait three minutes and time out long before. Keep the worst case well under your consumers' timeout (often 10–30 seconds, and less for mobile apps).

### 6.4 Two facts the class didn't mention

- **It protects one gateway instance.** MuleSoft's documentation says the policy protects a gateway instance, so in a cluster or with several replicas each one applies it separately.
- **"Throttling" is the general name.** Spike Control is MuleSoft's name for its throttling policy. Interviewers use both.

## 7. HTTP Caching: answer repeat questions from memory

### 7.1 What it does

The first time a request comes in, it goes through to your flow and the response is stored, under a **key**, in an object store. The next request with the same key gets the stored response without reaching your flow, until the entry's **time to live** runs out.

### 7.2 The defaults, from MuleSoft's documentation

- **Caching key:** `#[attributes.requestPath]`, the path only.
- **Entry time to live:** **600 seconds** (10 minutes).
- **Maximum cache entries:** 10,000. When full, the oldest entry goes first.
- **Which requests:** `GET` and `HEAD` only (`#[attributes.method == 'GET' or attributes.method == 'HEAD']`).
- **Which responses:** a list of status codes including 200, 203, 204 and 404.
- **Follow HTTP caching directives:** on, so `Cache-Control` headers from the client or your app are respected.
- **Distributed** and **Persistent** are off. On CloudHub a shared cache uses Object Store v2, which has to be enabled for the app.
- Each entry can be up to **1 MB**.

### 7.3 The trap in the PAN example

The class's PAN-verification example is a good use of caching, with two catches the defaults hide:

- **The key is the path only.** If the PAN travels as a query parameter (`/pan/verify?pan=ABCDE1234F`), every PAN has the **same** path, so the second customer would get **the first customer's result**. Put what makes the answer different into the key, for example `#[attributes.requestPath ++ '?' ++ (attributes.queryParams.pan default '')]`, or design the API so the PAN is in the path (`/pans/ABCDE1234F`).
- **Only GET is cached.** If verification is a `POST` with the PAN in the body, the default caches nothing. Caching a POST needs a changed request condition **and** a key built from the body, and it's easy to get wrong. Usually the better fix is a `GET` resource.

### 7.4 How long to keep entries

The class suggested 1–2 days. The policy's default is 10 minutes, and the right value comes from **how stale an answer may be**, not from memory size. PAN details that change a few times a year can be cached for a day. A list of employees who resigned in a closed month can be kept until something changes it. The current month's list (the class's December example) should get a short TTL, or no caching at all. If the data changes at a known moment, the **invalidation header** option lets an admin call clear one entry or the whole cache.

### 7.5 Never cache personal answers under a shared key

If a response depends on **who** is asking (their profile, their orders), the key must include the caller's identity, or the cache will hand one user's data to another. When in doubt, don't cache that resource.

## 8. JSON Threat Protection: refuse dangerous bodies at the door

### 8.1 The five limits

All five default to **-1**, which means "no limit". You set the ones you need:

- **Maximum container depth**: how deep objects and arrays may nest.
- **Maximum string value length**.
- **Maximum object entry name length**: how long a key may be.
- **Maximum object entry count**: how many keys one object may have.
- **Maximum array element count**.

A body that breaks any limit is rejected with **400 Bad Request** before it reaches your app. (Multipart form requests and SOAP aren't covered by this policy.)

### 8.2 Worked example

Your create-employee body has 6 fields and no nesting. Sensible limits: depth 3, string length 500, entry name length 50, entry count 20, array count 100. Then:

```json
{ "empName": "Ravi", "empSalary": 52000, "x1": 1, "x2": 2, "...": "...", "x99999": 99999 }
```

gets **400** at the gateway (entry count over 20), and so does `{"a":{"a":{"a":{"a":"deep"}}}}` (depth 4). Your app never parses them.

### 8.3 Why the RAML isn't enough

The class's argument is the right one: APIkit validates the body only **after** the Listener has accepted it and Mule has started to read it. A 50 MB body has already used memory by then. A RAML type can also allow extra fields (`additionalProperties` is true by default), which a gateway limit can still cap. Use both: the RAML says what a **valid** body looks like; threat protection says what a **dangerous** one looks like, more cheaply and earlier.

**How to choose values:** start from your largest real request, add a generous margin (two to five times), and look at a few days of real traffic before tightening. Too tight a limit rejects real customers, and the error doesn't say which limit was hit.

**XML Threat Protection** does the same for XML bodies (element depth, attribute counts, text length and so on).

## 9. IP allowlist and blocklist in practice

- **Allowlist:** only listed addresses or ranges (CIDR, like `10.1.25.0/24`) get in. Good for a partner with fixed outgoing IPs, or for internal APIs that only your own network should call.
- **Blocklist:** listed addresses are refused, everyone else gets in. Useful in an emergency to cut off one abusive caller, but weak as a long-term defence, because an attacker can change address.
- **Which address is checked matters.** Behind a load balancer, the app sees the balancer's address, so the policy reads the caller's address from a header such as `X-Forwarded-For` (that was the default in class, [Day 37 §4.3](../super-detailed-notes/day37.md#43-how-the-ip-is-identified)). A client can write that header itself, so trust it only when a load balancer you control sets it.

## 10. Misconceptions to drop

**"Rate limiting protects each consumer's fair share."**
- *Really:* By default it protects the **API**: one shared quota. One greedy client can use it up for everyone. For fair shares, use Rate Limiting SLA or an identifier per client.

**"Spike Control never rejects."**
- *Really:* It rejects with 429 when the attempts run out or the queue is full. It only delays the rejection.

**"The 429s show up in my app's logs."**
- *Really:* They're answered by the gateway; your flow never runs. Look at API Manager's analytics.

**"Caching is always safe for GET."**
- *Really:* Only if the key includes everything that changes the answer, and stale data is acceptable for the TTL.

**"RAML validation already protects me from big payloads."**
- *Really:* RAML runs after the body has entered the app. Threat protection runs before.

**"Missing credentials give 400."**
- *Really:* For Basic Authentication and Client ID Enforcement, missing credentials give 401 (§2).

## 11. The doubts you will have

### 11.1 Rate Limiting or Spike Control?

Ask what the consumer should experience when you're busy. If **"try later"** is fine and you need a firm number (a contract, a third-party cap, a cost limit), use Rate Limiting. If short bursts are normal and you'd rather **slow** callers by a second than fail them, use Spike Control. Many APIs use Spike Control for bursts plus a per-client SLA limit for fairness.

### 11.2 How do I pick the number?

From a **load test**, as the class said: find the rate at which response times or errors go bad, and set the limit below it. If you call a third party with its own cap (the class's 10,000 per hour), your limit must keep you under theirs, counting retries.

### 11.3 Doesn't CloudHub just scale, so why limit at all?

Scaling costs money and takes time, and your database or the third party behind you doesn't scale with you. A limit protects everything behind the API, not only the Mule worker.

### 11.4 If a client gets 429, should they retry at once?

No. They should wait, ideally for `X-Ratelimit-Reset` milliseconds, or back off a little longer each time. Retrying immediately just burns the next window too.

### 11.5 Can Rate Limiting SLA work without Client ID Enforcement?

Yes: the SLA policy reads and checks the client ID itself, and rejects clients without a contract. A separate Client ID Enforcement policy on the same API is usually unnecessary.

### 11.6 Does caching help when my flow calls a slow third party?

Yes, that's its best use, as long as the answer is the same for everyone with that key. Inside a flow you can also cache one step instead of the whole response, with the **Cache scope** or an **Object Store**; the policy caches the whole HTTP response.

### 11.7 Which policies are used most?

The class's list matches what you'll see in jobs: Client ID Enforcement and OAuth or JWT validation for identity, Rate Limiting or SLA for limits, Spike Control for bursts. Threat protection and IP allowlists are common on anything exposed to the internet.

## 12. How real projects do it

- **Limits sit next to identity.** On partner APIs it's normal to apply Rate Limiting SLA with tiers that match the commercial agreement, so a support person can see each partner's tier in API Manager.
- **Limits are written in the API's documentation.** Consumers are told the limit, that 429 is the answer, and how long to wait. Exposing the `X-Ratelimit-*` headers lets consumers pace themselves; some teams show them only to trusted or internal consumers, since they also tell an attacker exactly how hard to push.
- **Threat protection on every public API.** It costs little, and the defaults of -1 mean "off", so somebody has to set real values.
- **Cache keys are reviewed like code.** A wrong key is a data leak, so the key expression goes through the same review as a DataWeave change.
- **Several replicas change the maths.** Teams note in the runbook whether a limit is per replica or shared, so scaling from 2 to 4 replicas doesn't silently double it.
- **Watch the numbers.** API Manager's analytics show rejected calls by policy. A sudden rise in 429s is usually a consumer's retry bug, not real demand.

## 13. Interview corner

These go beyond the eleven questions in the super-detailed notes:

1. **When does the Rate Limiting window start?** With the first request after the policy is successfully applied, not at a clock boundary. A redeploy re-applies the policy, so the window starts again.
2. **What is the weakness of a fixed window?** A burst at the end of one window plus one at the start of the next can let nearly twice the limit through in a short time. A sliding window doesn't have that gap.
3. **Which headers tell a client its remaining quota?** `X-Ratelimit-Limit`, `X-Ratelimit-Remaining` and `X-Ratelimit-Reset` (milliseconds to the next window), when Expose Headers is on.
4. **Can Rate Limiting count per client without SLA?** Newer versions accept an identifier expression that splits the quota into buckets, for example by a header. It should resolve to a small set of values.
5. **What's the worst extra wait Spike Control adds?** About delay × number of attempts. Keep it far below the consumer's timeout.
6. **What is the HTTP Caching policy's default key, and why does it matter?** The request path. Query parameters aren't part of it, so two different queries on the same path would share one cached answer unless you change the key.
7. **What status does JSON Threat Protection return, and what are its defaults?** 400 Bad Request. All limits default to -1, meaning no limit.
8. **Why is 401 correct for missing credentials, not 400?** 401 means "authenticate first", whether credentials are missing or wrong, and comes with `WWW-Authenticate`. 400 is for a malformed request.

## 14. Try it yourself

1. **Window by hand.** Limit 4 per 60 seconds, policy applied at 09:00:00. Requests at 09:00:20, :25, :30, :50, 09:01:10, 09:01:25. *Expected:* the first window is 09:00:20–09:01:20. The requests at :20, :25, :30 and :50 pass. 09:01:10 is the fifth in that window and gets 429. 09:01:25 falls in the next window, which starts at 09:01:20, and passes.
2. **Spot the cache bug.** A `GET /customers/profile` returns the caller's own profile, using a token to know who's asking. The cache key is the default. *Expected:* every caller gets the first caller's profile for 10 minutes. Fix: don't cache it, or add the caller's identity to the key.
3. **Choose threat limits.** Take one real request body from your project, count its depth, longest string and largest object and array, and set limits at roughly three times each. *Expected:* a set of five numbers you could defend in a review, none of them left at -1.

## 15. Where to read more

- The class drawings and examples: [Day 32 §3 Rate Limiting](../super-detailed-notes/day32.md#3-rate-limiting-policy), [§5 SLA](../super-detailed-notes/day32.md#5-rate-limiting-sla), [§6 Spike Control](../super-detailed-notes/day32.md#6-spike-control), [§7 HTTP Caching](../super-detailed-notes/day32.md#7-http-caching-policy), [§8 JSON Threat Protection](../super-detailed-notes/day32.md#8-json-threat-protection).
- The 400-vs-401 rule as taught: [Day 32 §2](../super-detailed-notes/day32.md#2-recap--error-codes-from-authentication-policies).
- Hands-on: [Day 37 §6 JSON Threat Protection](../super-detailed-notes/day37.md#6-json-threat-protection), [§8 Rate Limiting](../super-detailed-notes/day37.md#8-rate-limiting), [§9 Rate Limiting SLA](../super-detailed-notes/day37.md#9-rate-limiting-sla), [§11 Spike Control](../super-detailed-notes/day37.md#11-spike-control), and [Day 38 §3 HTTP Caching fields](../super-detailed-notes/day38.md#3-configuration-fields).
- Who may call in the first place: [Day 31's Deep dive](../deep-dive/day31.md#5-basic-authentication-and-client-id-enforcement-side-by-side).
