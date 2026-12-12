# Day 37 Deep dive: IP lists, threat protection, rate limits, SLA tiers and spike control, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: six policies applied one after another to the demo API, each with its screen and its error. This page explains what each policy really checks, **which status code tells you which policy said no**, how to choose sensible limits, and the traps that only show up with real traffic (load balancers, several replicas). For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day37.md).

## 1. The problem in one minute

Your employee API is live and protected with client IDs. Three things happen in the same week:

1. A partner's misconfigured job calls it 50 times a second for an hour. Your database slows down for every other consumer.
2. Someone posts a JSON body with one field nested 10,000 levels deep. The app spends its memory parsing it before any validation runs.
3. Security asks you to make sure only the partner's data centre can call a sensitive resource at all.

Client ID Enforcement helped with none of these: every request had a valid client ID. You need policies that look at **how much**, **what shape** and **from where**, not just **who**. That is today's set:

- **From where:** IP Allowlist, IP Blocklist.
- **What shape:** JSON Threat Protection, XML Threat Protection.
- **How much:** Rate Limiting, Rate Limiting SLA, Spike Control.

## 2. The idea that makes everything else make sense

**Every policy is a gate with its own "no", and the status code tells you which gate closed.** The policies on an API run in the order they are listed, and the first one that says no answers the caller. Your flow runs only if every gate says yes.

```mermaid
flowchart TD
  In[Request arrives] --> IP{"IP allowed?"}
  IP -->|no| R403["403 Forbidden"]
  IP -->|yes| ID{"Known client?"}
  ID -->|no| R401["401 Unauthorized"]
  ID -->|yes| Q{"Quota left?"}
  Q -->|no| R429["429 Too Many Requests"]
  Q -->|yes| Flow[Your flow runs]
```

What follows from it:

- **Read the status code first, the message second.** 403 means an IP policy, 401 means credentials, 429 means a rate or spike limit, 400 means threat protection (or a missing token, Day 38). You know which policy to open before you read a log.
- **Order decides what a rejected caller costs you.** A gate placed early rejects cheaply; a gate placed late runs only for requests that passed the others. §4.6 covers how to choose.
- **Only listed requests are counted.** A policy applied to "specific methods and resources" ignores everything else. A rate limit on `POST /employees` doesn't slow `GET /employees`.
- **None of these runs in your flow.** As with Day 36, rejected requests leave nothing in your app's logs. In class the errors still showed up in Runtime Manager's logs when filtered by level, because the policy layer logs there too.

## 3. Build it, with a check after each step

The class applied these to `policies-demo-api`, with Client ID Enforcement still on ([super-detailed §4–11](../super-detailed-notes/day37.md#4-ip-allowlist)). Here they are with what each one really checks.

### Step 1: IP Allowlist

Configure the **IP expression** (the class used `#[attributes.headers['x-forwarded-for']]`) and one or more entries. An entry can be:

- one address: `122.169.236.221`
- a CIDR range: `10.1.25.0/24` (the 256 addresses `10.1.25.0` to `10.1.25.255`)
- leading octets: `192.168` (everything from `192.168.0.0` to `192.168.255.255`)

**Why the header and not "the caller's address"?** On CloudHub the TCP connection your app sees comes from the **load balancer**, not from the consumer. The load balancer passes the original address on in `X-Forwarded-For`. If a request went through several proxies, the header holds a comma-separated list, and the policy uses the **first** (starting) address.

**You should see:** 403 with `The IP Address is invalid: <your address>` for an address not on the list; 200 once you add it.

**Which address is "yours"?** Not the one `ipconfig` (or `ip addr` on Linux) shows. That's your machine's private address inside your home or office network. The API sees your network's **public** address, the one your router presents to the internet. The class read it from the error message, which is a reliable way to find it. See On Linux for a command.

### Step 2: IP Blocklist

The same fields, opposite meaning: listed addresses get 403, everyone else passes. Use it to shut out a known bad source quickly. Don't rely on it as protection: an attacker changes address far more easily than you update a list.

### Step 3: JSON Threat Protection

Five limits, all **-1 by default**, which means "no limit". Applied with defaults, the policy does nothing.

How **container depth** is counted: the outer object is depth 1; each object or array inside it adds one. MuleSoft's own example is an object holding a `Players` array of player objects: the fields inside each player are at depth **3**. The class's request with an `addresses` array inside the main object had depth 2, which is why a limit of 1 rejected it.

```json
{
  "name": "Suresh",
  "addresses": [ { "city": "Hyderabad" } ]
}
```

That body is depth 3: the outer object (1), the array (2), the object in it (3).

**You should see:** 400 Bad Request with `Container depth has been exceeded. Maximum allowed is: 1` when a limit is broken; 200 when the body fits.

**How to choose the limits:** start from your RAML or example payloads, then add headroom. The class set entry count to exactly 6 and string length to 25 to make the test easy. In production, a value that exact breaks the first time someone adds an optional field or enters a long email address. Typical real choices are a depth a little above your deepest real payload, string lengths in the thousands, and entry counts in the tens or hundreds. The aim is to stop absurd input, not to validate business rules; RAML validation in APIkit still does that.

### Step 4: XML Threat Protection

The same idea for XML bodies: node depth, attribute count, child count, text length, attribute and comment lengths. Use it when the API accepts XML (SOAP or REST with XML). Apply the JSON policy to JSON APIs, the XML one to XML APIs, both if you accept both.

### Step 5: Rate Limiting

Number of requests, time period, time unit. The class used 3 per minute.

**You should see:** requests 1–3 get 200, the 4th gets **429** with `Quota has been exceeded`, and calls work again once the window ends.

Three details the class didn't show:

- **It is a fixed window.** The window starts with the first request after the policy is applied and resets when it ends. So a client can send 3 requests at 0:59 and 3 more at 1:01: six requests in two seconds without breaking a "3 per minute" rule.
- **Expose Headers** (off by default) adds `X-Ratelimit-Limit`, `X-Ratelimit-Remaining` and `X-Ratelimit-Reset` (milliseconds until the window resets) to responses. Well-behaved clients use them to slow down before they hit 429.
- **Identifier** (optional) splits the quota into buckets. Empty means one quota shared by **everyone**; an expression such as a header value gives each distinct value its own quota.

### Step 6: Rate Limiting SLA

This policy does two jobs: it identifies the client application (like Client ID Enforcement) and limits it by the **SLA tier** on its contract.

1. API Manager → the API → **SLA Tiers**: create `silver` (2 per 30 s), `gold` (3 per 30 s), `diamond` (5 per 30 s), each with automatic or manual approval.
2. A consumer picks a tier when it **requests access** in Exchange. That creates a contract with the tier.
3. Apply **Rate Limiting SLA** with the same client ID and secret expressions as before.

**You should see:** each consumer limited by its own tier: silver's 3rd request in 30 s gets 429, while gold can still make its 3rd. An application with **no** contract is rejected outright, and wrong credentials get 401.

The class removed Client ID Enforcement first because API Manager flagged the two as conflicting. That makes sense: Rate Limiting SLA already checks the client ID, so the second policy adds nothing.

### Step 7: Spike Control

Number of requests, time period (ms), delay time (ms), delay attempts, queuing limit. Class values: 5 per 10,000 ms, delay 1000 ms, 2 attempts.

**You should see:** a burst of extra requests answered with 200, only **slower**: they waited in a queue until the window had room. Only when the queue is full or the attempts run out does a request get 429.

It uses a **sliding window**: at any moment it counts the requests in the last *time period*, so there is no "reset" moment to exploit, unlike Rate Limiting.

## 4. The doubts you will have

### 4.1 Rate Limiting or Spike Control?

They answer different questions.

- **Rate Limiting** enforces an **agreement**: "you may make 1,000 calls per hour". Extra calls are refused at once with 429, so the caller knows to back off.
- **Spike Control** protects **your backend** from bursts: "never more than 5 per second reaches the database". Extra calls wait a little and usually succeed.

Many APIs use both: SLA-based rate limits per consumer, and spike control in front of a fragile backend.

### 4.2 Why does spike control use only short delays?

Because the caller is waiting with an open connection. A delay of 1 second with 2 attempts adds at most about 2 seconds. Delays of minutes would hit the caller's timeout and also hold memory and threads for every queued request. If the backend can't keep up for minutes, the answer is a queue (Anypoint MQ) and an asynchronous design, not a longer delay.

### 4.3 I have two replicas. Is my limit 3 per minute or 6?

Possibly 6. MuleSoft's docs say Rate Limiting and Rate Limiting SLA share their quota across nodes **only** when the runtime runs in cluster mode with the *Distributed* option on; otherwise **each node keeps its own count**. On CloudHub 2.0 that means enabling runtime cluster mode for the app. Spike Control never shares: it protects each instance on its own, so its limit is per replica by design. Test with your real replica count.

### 4.4 Why use JSON Threat Protection if the RAML has `maxLength`?

Because of **when** each check runs. APIkit validates after the listener has received the body and Mule has parsed it into memory. The threat protection policy rejects the body before your flow, at the start of request processing. Both are useful: the policy stops absurd input cheaply, the RAML enforces your real rules.

### 4.5 Can a caller fake `X-Forwarded-For`?

Yes, a caller can send that header with any value, and proxies **append** to it rather than check it. Whether the first address is trustworthy depends on what sits in front of your app and how it treats an incoming header. Treat IP lists as one layer that narrows who can reach you, always combined with authentication, never instead of it. In a private space you can also restrict addresses at the network level (firewall rules), which a header can't fake.

### 4.6 What order should the policies be in?

There is no single correct order, but there is a logic: **put the cheapest rejection first, and put anything that needs to know the client after the policy that identifies the client.**

- **IP lists first.** Checking an address costs almost nothing.
- **Identification next** (Client ID Enforcement, JWT, or Rate Limiting SLA, which identifies and limits in one step).
- **A plain Rate Limiting with no identifier** can go before identification to protect the API from floods of bad credentials. The cost: anonymous junk uses up the same shared quota as real clients.
- **Threat protection** before anything that reads the body.

The class suggested rate limiting → threat protection → authentication. That is a defensible order for a public API under attack. For a partner API where every caller is known, identification first is more common. Whatever you choose, write down why.

### 4.7 Why did API Manager show an error rate of 48%?

Because 401s, 403s and 429s count as errors. Most of the class's calls were deliberate failures. In real monitoring, separate 4xx from policies (the client's problem) from 5xx (your problem) before you raise an alarm.

### 4.8 Is the VM connector really not supported on CloudHub 2.0?

More precisely: **persistent** VM queues aren't supported on CloudHub 2.0 or Runtime Fabric. MuleSoft's migration guide says to replace them with Anypoint MQ when you rely on them for reliability or for sharing work between replicas. The class put this as "VM is not supported", which is too broad.

### 4.9 Changing a consumer's SLA tier

The class revoked and deleted the old contract, then requested access again with the new tier. That works, but the consumer is cut off in between. Plan tier changes with the consumer, and check whether your API Manager version offers a tier change on the existing contract before deleting anything.

## 5. When it breaks

**403 `The IP Address is invalid: …` for a caller you allowed**
- *Why:* The list has their private address, not the public one the API sees; or their cloud host's outbound address changed
- *Fix:* Add the address from the error message; ask cloud consumers for their fixed (static) outbound addresses or range

**The IP policy blocks or allows the wrong caller behind a proxy**
- *Why:* The expression reads the wrong header, or `X-Forwarded-For` holds several addresses
- *Fix:* Log `attributes.headers['x-forwarded-for']` from a test flow to see what really arrives, then adjust the expression or the list

**400 `Container depth has been exceeded. Maximum allowed is: 1`**
- *Why:* Every nested object or array adds a level, counted from the outer object as 1
- *Fix:* Count the levels in your deepest real payload and set the limit above it

**JSON Threat Protection applied, nothing is rejected**
- *Why:* All limits are still -1, or the body isn't JSON, or it's a multipart form (not supported by the policy)
- *Fix:* Set real limits; send `Content-Type: application/json`

**429 `Quota has been exceeded` sooner than expected**
- *Why:* No identifier, so all callers share one quota; or the fixed window started earlier than you think
- *Fix:* Add an identifier, or use Rate Limiting SLA for per-consumer limits; turn on Expose Headers to see the remaining quota and reset time

**More requests get through than the limit allows**
- *Why:* Several replicas each count separately
- *Fix:* Enable Distributed with runtime cluster mode, or divide the limit by the replica count

**Rate Limiting SLA rejects every call from a valid application**
- *Why:* The application has no contract with this API instance, or its contract is still Pending (manual tier)
- *Fix:* Check Contracts; approve it, or request access with a tier

**Spike Control requests are slow but never fail**
- *Why:* That's spike control working: requests wait in the queue and are retried
- *Fix:* Nothing to fix; lower the queuing limit or attempts if callers should fail faster

## 6. How real projects do it

### Typical policy sets

- **External partner API:** IP Allowlist (partner's published ranges), Rate Limiting SLA with tiers per partner agreement, JSON Threat Protection, and spike control in front of a fragile backend.
- **Public consumer API:** JWT or OAuth (Day 38), rate limiting with an identifier per client, threat protection.
- **Internal process or system API:** Client ID Enforcement, and often nothing else. Network isolation in a private space does more than an IP list.

### SLA tiers mirror contracts

Tiers usually match commercial or internal agreements ("Bronze: 10 per second, auto-approved; Gold: 100 per second, manual approval"). Manual approval for the higher tiers lets the API owner check that the consumer is entitled to them.

### Limits come from measurements

Load-test the backend, find the rate where it slows, set spike control below that, and give consumers rate limits that add up to less than that rate. A limit chosen without a test is a guess.

### CloudHub 1.0 vs 2.0 vs Runtime Fabric for this lesson

- **IP policies:** on all of them the policy sees the load balancer's connection, so use `X-Forwarded-For`. In a CloudHub 2.0 private space or Runtime Fabric you can also filter at the network level.
- **Shared quotas:** a rate limit is per node unless the runtime is in cluster mode and the policy is set to Distributed. CloudHub 2.0 and Runtime Fabric both have a cluster mode for multi-replica apps.
- **Spike Control:** per instance everywhere.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **Is Rate Limiting a fixed or a sliding window?** Fixed: it starts with the first request and resets when it ends. Spike Control uses a sliding window.
2. **How does a client know how much quota it has left?** Turn on Expose Headers: `X-Ratelimit-Limit`, `X-Ratelimit-Remaining`, `X-Ratelimit-Reset`.
3. **What does the Identifier field in Rate Limiting do?** It splits the quota into buckets, one per distinct value (for example per client or per header value). Empty means one shared quota.
4. **With three replicas, is a rate limit shared?** Only in cluster mode with Distributed on; otherwise each replica counts on its own.
5. **What does Rate Limiting SLA return for an app without a contract, and for an app over its tier?** It rejects the first (401 for invalid credentials, and an app with no contract is never let through) and returns 429 for the second.
6. **Which status code does each policy family use?** IP lists 403, client credentials 401, rate and spike limits 429, threat protection 400.
7. **Why is an IP allowlist weak on its own?** `X-Forwarded-For` can be set by the caller and proxies only append to it, and cloud consumers' addresses change. Combine it with authentication.
8. **How do you count JSON container depth?** The outer object or array is 1; each nested object or array adds 1.

## 8. Try it yourself

1. **Watch a fixed window.** Rate Limiting at 3 per minute with Expose Headers on. Send 4 requests and read the headers. *Expected:* `X-Ratelimit-Remaining` counts 2, 1, 0, then a 429; `X-Ratelimit-Reset` tells you how many milliseconds to wait.
2. **Count depth.** JSON Threat Protection with max depth 2. Send `{"a":1}`, `{"a":{"b":1}}` and `{"a":[{"b":1}]}`. *Expected:* the first two pass; the third is depth 3 and gets 400.
3. **Compare the two limiters.** Same numbers (5 per 10 seconds) on Rate Limiting, then on Spike Control with delay 1000 ms and 2 attempts. Fire 8 requests at once. *Expected:* rate limiting gives five 200s and three 429s at once; spike control gives more 200s, some of them a second or two late.

## 9. Where to read more

- The exact screens and errors: [super-detailed notes for Day 37](../super-detailed-notes/day37.md), especially [§6.4 on testing depth](../super-detailed-notes/day37.md#64-testing) and [§11.2 on the sliding window](../super-detailed-notes/day37.md#112-how-it-works-sliding-window).
- Client IDs and contracts, which SLA tiers build on: [Day 36 Deep dive](../deep-dive/day36.md#2-the-idea-that-makes-everything-else-make-sense).
- The last two policies, HTTP Caching and JWT Validation: [Day 38 Deep dive](../deep-dive/day38.md#1-the-problem-in-one-minute).

## On Linux

The class tested from Postman on Windows. On Linux, these are the only things that change for this lesson:

- **Your public address** (the one IP policies see): `curl -s https://checkip.amazonaws.com`. `ip -4 addr` shows only your private address.
- **Check a CIDR range:** `sudo apt install ipcalc`, then `ipcalc 10.1.25.0/24` prints the first and last address.
- **Send several requests and print only status codes:** `for i in 1 2 3 4; do curl -s -o /dev/null -w '%{http_code}\n' -H "client_id: $CID" -H "client_secret: $CSECRET" https://<app-url>/policy; done`
- **Fire a burst at the same moment** (for spike control): put `&` after the `curl` inside the loop and `wait` after it; add `-w '%{http_code} %{time_total}\n'` to see which requests were delayed.
- **See the rate-limit headers:** `curl -si … | grep -i '^x-ratelimit'`.
- **Send a JSON body from a file:** `curl -s -H 'Content-Type: application/json' --data @body.json https://<app-url>/policy`. Check the depth of your file first with `jq . body.json`.
