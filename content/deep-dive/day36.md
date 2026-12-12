# Day 36 Deep dive: the CloudHub 2.0 fix, Basic Authentication and Client ID Enforcement, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the rename that unstuck the deployment, then two policies tested in Postman. This page explains **why** the rename worked, what a 401 is telling you, and how the two policies differ in what they can and can't prove about a caller. It also covers what the class didn't: building the headers with `curl` on Linux, every common failure with its fix, and how real teams hand credentials to consumers. For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day36.md).

## 1. The problem in one minute

Your API has five consumers: a web shop, a mobile app, a partner, and two internal teams. You protect it with one username and password and give it to all five. Six months later, someone hammers the API with bad requests from a leaked password. Which of the five leaked it? You can't tell. To stop it you change the password, and **all five** break at once, including the four that did nothing wrong.

Now give each consumer its **own** client ID and secret. The bad traffic carries one client ID. You revoke that one contract; the other four don't notice. That is the whole difference between the two policies in this lesson. Basic Authentication proves "someone who knows the password"; Client ID Enforcement proves "**this** registered application".

Before either policy works, though, the app has to pair with API Manager, which on Day 35 it didn't. That's the first half of the day.

## 2. The idea that makes everything else make sense

**A policy checks the request before your flow exists for it.** The check runs in the gateway layer of the same Mule runtime. If the check fails, the runtime answers the caller itself, and the request never enters your flow.

```mermaid
sequenceDiagram
  participant C as Consumer
  participant G as Policy layer
  participant F as Your flow
  C->>G: Request with credentials
  G->>G: Check against policy or contracts
  G-->>C: 401 if wrong or missing
  G->>F: Forward if valid
  F-->>C: 200 with the response
```

What follows from it:

- **No log lines for rejected calls.** Your loggers are in the flow; a 401 is produced before it. Empty logs during a "401 storm" are expected, not a sign that the app is down.
- **Credentials don't reach your code by default.** You don't write a single line of Mule code for either policy. You also can't fix a 401 by changing the flow.
- **The checks are only as private as the connection.** Both policies send secrets in headers on every request. That is safe over HTTPS (CloudHub 2.0's default) and unsafe over plain HTTP, where anyone on the path can read them.
- **Where the valid credentials live differs.** Basic Authentication – Simple keeps one username and password **in the policy configuration**. Client ID Enforcement keeps nothing in the policy: it checks the pair against the API's **contracts**, which API Manager sends down to the runtime.

## 3. Build it, with a check after each step

### Step 1: get the deployment through

The class found three problems behind Day 35's hang ([super-detailed §2](../super-detailed-notes/day36.md#2-why-the-deployment-hung-day-35-fix)). They aren't equally important:

- **Wrong property keys** (`clientid`). This was a real mistake, but a **correction**, not the cause of the hang. The keys are `anypoint.platform.client_id` and `anypoint.platform.client_secret`.
- **Stray digits in the instance ID.** Also real: with it, the app could never pair.
- **The name clash.** This is the one that kept the deployment stuck. MuleSoft's CloudHub 2.0 docs say an app can't be deployed if it has the same name as an asset in Exchange, and *Create new API* in API Manager had created an asset with exactly the app's name. CloudHub 1.0 never checked this, which is why the same steps had worked before.

So: rename the project, change `<artifactId>` in `pom.xml` to match, and deploy under the new name.

**You should see:** the deployment reach Running, the logs show the app starting and the autodiscovery lines for your instance ID, and API Manager switch to **Active**.

### Step 2: why the artifactId had to change too

Studio's **Refactor → Rename** changes the project's folder and `<name>`. It does **not** touch `<artifactId>`, which, with `<groupId>` and `<version>`, is the project's **Maven coordinates**: its identity in every repository, in Exchange and in the pipeline. Two projects with the same coordinates in one workspace get red marks on both: *Conflicting Maven coordinates with other projects*. Two projects with the same coordinates in a company repository overwrite each other's builds.

**You should see:** after editing `<artifactId>` and saving, the red marks disappear.

The class's rule of thumb, "keep the artifactId and the app name the same", is a good default. On CloudHub 2.0 add one more rule: the deployed **app** name must also differ from the API's **Exchange asset** name, for example by an environment suffix (see §6).

### Step 3: choose how a redeploy replaces the old version

- **Rolling update:** new replicas start and become healthy before the old ones stop. No gap for consumers. Needs spare capacity for a short time.
- **Recreate:** old replicas stop first, then new ones start. Faster and needs no extra resources, but consumers get errors in between.

**You should see:** with rolling update, calls keep answering during a redeploy. Use Recreate only when two versions must never run side by side, for example when both would process the same scheduled job.

### Step 4: Basic Authentication – Simple

API Manager → the API → Policies → Add policy → **Basic Authentication – Simple**, a username and password, apply to all methods and resources.

**You should see**, a minute or two later, a log line like `Applied policy http-basic-authentication … to API policies-demo-api (20129892)`. Then:

- no credentials → **401**
- wrong password → **401** with `{"error": "Authentication Attempt Failed"}` (what the class saw)
- right credentials → **200**

The 401 also carries a `WWW-Authenticate` header. That header is how HTTP tells a client "this resource wants Basic credentials"; browsers react to it by showing a login box.

### Step 5: build the header yourself

Postman's *Basic Auth* tab only builds one header:

```text
Authorization: Basic <Base64 of "username:password">
```

With `akash` and `akash@123`, the Base64 of `akash:akash@123` is `YWthc2g6YWthc2hAMTIz`, exactly what the class saw on screen. **Base64 is an encoding, not encryption.** Anyone who sees the header can turn it back into the password in one command (see On Linux). That's why HTTPS isn't optional with Basic.

**You should see:** the same 200 whether Postman builds the header or you paste it.

### Step 6: Client ID Enforcement

Add the policy. Then give a consumer credentials:

1. Exchange → the API → **Request access**.
2. Pick the API instance (the one in API Manager) and **create a new application** (`consumer-1`).
3. The screen shows the new **client ID and client secret**.

**You should see:** in API Manager → the API → **Contracts**, a contract for `consumer-1`, Approved. The contract is the link: "application X may call API instance Y". The policy accepts a client ID only if a contract for it exists and is approved.

The secret is not shown on the contract. It belongs to the **application**, not to the contract, so you find it in Exchange → **My applications** → the application.

### Step 7: send the credentials

The policy offers two places to read them from:

- **HTTP Basic Authentication Header:** client ID as the username, secret as the password, in `Authorization: Basic …`.
- **Custom Expression:** by default the headers `client_id` and `client_secret` (`#[attributes.headers['client_id']]`). The class renamed them to `c_id` / `c_secret` to show the expression decides the names.

**You should see:** 200 with consumer-1's pair, 200 with consumer-2's own pair, and **401** with `Invalid Client` for a missing or unknown pair. After the rename, the old `client_id` headers also get 401, because the policy no longer looks there.

## 4. The doubts you will have

### 4.1 Why did a rename fix a deployment that showed no error?

Because CloudHub 2.0 refused that name, and the class's deployment screen showed no clear message about why. When a CloudHub 2.0 deployment sits without logs, the name rules are the first thing to check: unique in the target, not the name of an Exchange asset, 3–42 characters, starting with a letter.

### 4.2 Is `basic` in lower case really wrong?

By the HTTP standard (RFC 7235) the scheme name is **case-insensitive**, so `basic` should be accepted. In class, the gateway rejected it. Don't argue with the gateway: always send `Basic` with a capital B, which every server accepts. Header **names** (`Authorization`, `authorization`) are case-insensitive in HTTP, and that worked in class.

### 4.3 Are `client_id` and `client_secret` header names case-sensitive?

In HTTP, header names never are. The class said these were; treat that as "send them exactly as documented" rather than as a rule of HTTP. Whatever names the policy's expression uses, write them in your API's documentation and send exactly those.

### 4.4 Which credentials option should I pick?

The **Basic header** option uses a standard that every HTTP client, gateway and log mask already understands, and it keeps the secret out of custom headers that some proxies log. The **custom headers** are the MuleSoft default and what most Mule consumers expect. Either is fine; don't rename the headers without a reason, because every consumer then has to learn your names.

### 4.5 Is the client secret required?

Not necessarily. MuleSoft's docs say you can leave the *Client Secret Expression* empty to make the secret optional. Then the client ID alone identifies the caller, which is identification, not authentication: anyone who sees the ID can use it. Keep the secret required for anything outside your company network.

### 4.6 What happens to a consumer when I revoke its contract?

Its next requests get 401 once the runtime receives the updated contracts from API Manager. Other consumers are untouched. That is the main operational reason to prefer Client ID Enforcement: you can cut off one caller.

### 4.7 Disable or remove a policy?

**Disable** keeps the policy and its settings listed but stops applying it; useful while you test something else, as the class did. **Remove** deletes it. A disabled policy is easy to forget; check the list before you go live.

### 4.8 Can I apply both policies at once?

Yes; every policy applied to the API runs, in the order listed. If both read the `Authorization` header, one header can't carry the Basic password and the client pair at the same time, so with both on, use custom headers for the client ID. In practice you choose one way of identifying callers.

### 4.9 Does 0.1 vCore really have 1.2 GB on CloudHub 2.0?

The class said 1.2 GB against 500 MB on CloudHub 1.0. MuleSoft's current CloudHub 2.0 table lists 0.1 vCore as **1.4 GB total memory with 480 MB heap**. The heap, which is what your flows use, is about the same as CloudHub 1.0's 0.1 worker; the larger figure is the whole container. The class also mentioned a 0.05 vCore size for paid orgs; the current CloudHub 2.0 replica table starts at 0.1, so check your own org's options before counting on it.

## 5. When it breaks

**`Conflicting Maven coordinates with other projects`**
- *Why:* Two projects in the workspace have the same groupId and artifactId, usually after a copy or a rename
- *Fix:* Give one of them a new `<artifactId>` in `pom.xml` and save

**A CloudHub 2.0 deployment waits with no logs**
- *Why:* The app name matches an Exchange asset, or is taken in that target
- *Fix:* Rename the project and the artifactId, deploy under a new name

**401 `{"error": "Authentication Attempt Failed"}` with Basic Authentication**
- *Why:* Wrong username or password, the scheme isn't written `Basic`, or the Base64 was built from a string with a trailing newline
- *Fix:* Let `curl -u` build it, or encode with `echo -n` / `printf '%s'` (see On Linux)

**401 `Invalid Client` with Client ID Enforcement**
- *Why:* The header names don't match the policy's expression, the pair is wrong, or the contract isn't approved yet
- *Fix:* Compare the header names with the policy configuration; check Contracts for Pending or Revoked; re-copy the secret from My applications

**The right credentials suddenly get 401**
- *Why:* The contract was revoked, the application's secret was reset, or someone changed the header names in the policy
- *Fix:* Check Contracts and the policy's configuration history before suspecting the client

**Postman ignores your manual `Authorization` header**
- *Why:* The Authorization tab is also set and overwrites the header
- *Fix:* Set *No Auth* on the tab when you send the header yourself

**Request access doesn't list your API instance**
- *Why:* You are looking at a different asset version or environment, or the API isn't set up in API Manager for that environment
- *Fix:* Match the asset and version in Exchange with the one in API Manager

**401 for everyone right after applying a policy, logs empty**
- *Why:* That's the policy doing its job; rejected calls never reach the flow
- *Fix:* Look in Postman's response body and headers, not in the app's logs

## 6. How real projects do it

### Naming that avoids the CloudHub 2.0 clash

API asset in Exchange: `hr-employees-sapi`. Deployed apps: `hr-employees-sapi-dev`, `hr-employees-sapi-uat`, `hr-employees-sapi-prod`, each in its own environment. The artifactId stays `hr-employees-sapi`; the pipeline sets the deployed name. The repository name never changes once created.

### Which policy where

- **Basic Authentication:** internal tools, quick protection of a non-production API, or a legacy consumer that can only send a username and password. Store the password in the policy only for low-risk cases; the LDAP variant checks real directory users.
- **Client ID Enforcement:** the default for APIs with several consumers. Each consuming system gets its own application in Exchange, so usage, errors and abuse can be traced per consumer in API Manager's analytics.
- **OAuth 2.0 or JWT (Day 38):** when a security team runs an identity provider, or callers act on behalf of end users.

### Handing credentials to a consumer

The consumer's own team requests access in Exchange (or the API owner does it for them), so the secret is created on their side. If it must be sent, send the client ID by email and the secret through a password manager or a one-time secret link, never in the same message. Ask them to keep it in their own secret store, not in code.

### Approval

Production APIs usually use **manual approval**: a request access creates a pending contract, and the API owner approves it after checking who is asking. Automatic approval is common in dev and sandbox.

### Redeploys

Rolling update with at least two replicas is the norm for anything consumers call. MuleSoft states two replicas as the minimum for high availability on CloudHub 2.0.

## 7. Interview corner

These go beyond the six questions in the super-detailed notes:

1. **Is Basic Authentication secure?** Only over HTTPS. The header is Base64, which anyone can decode; it isn't encrypted.
2. **Where are consumer client IDs validated?** In the runtime's policy layer, against the API's approved contracts that API Manager sends down. Your flow never sees the check.
3. **What is a contract?** The record that a client application may call an API instance, optionally with an SLA tier. Revoking it cuts off that one consumer.
4. **Why is the secret not shown on the contract?** The secret belongs to the client application, which can have contracts with many APIs. You see it under Exchange → My applications.
5. **What does a 401 from Client ID Enforcement come with?** A `WWW-Authenticate` header: `Client-ID-Enforcement` for the custom-header option, `Basic realm="mule-realm"` for the Basic option.
6. **Why did renaming an app fix a CloudHub 2.0 deployment?** CloudHub 2.0 doesn't deploy an app whose name matches an Exchange asset; *Create new API* had created one with that name.
7. **Rolling update needs what?** Enough capacity to run new and old replicas together for a short time; with one replica it still avoids a gap, but true high availability needs two or more.
8. **Can the client secret be optional?** Yes, by leaving the secret expression empty, but then the ID alone grants access. Don't do that for external consumers.

## 8. Try it yourself

1. **Decode a Basic header.** Take `YWthc2g6YWthc2hAMTIz` and decode it on the command line. *Expected:* `akash:akash@123`. Now you know why Basic needs HTTPS.
2. **Two consumers, one revoked.** Create `consumer-1` and `consumer-2` with Request access, call with both, then revoke consumer-2's contract in API Manager. *Expected:* consumer-1 still gets 200; consumer-2 gets 401 within a minute or two.
3. **Make the newline mistake.** Build the header with `echo 'user:pass' | base64` (no `-n`) and call the API. *Expected:* 401. Repeat with `echo -n`. *Expected:* 200.

## 9. Where to read more

- The exact screens and tests: [super-detailed notes for Day 36](../super-detailed-notes/day36.md), especially [§8 on the Basic header](../super-detailed-notes/day36.md#8-how-the-authorization-basic-header-is-built) and [§9 on Client ID Enforcement](../super-detailed-notes/day36.md#9-client-id-enforcement).
- How the app pairs with API Manager in the first place: [Day 35 Deep dive](../deep-dive/day35.md#2-the-idea-that-makes-everything-else-make-sense).
- SLA tiers on top of client IDs: [Day 37 Deep dive](../deep-dive/day37.md#1-the-problem-in-one-minute).

## On Linux

The class was taught on Windows with Postman. On Linux, these are the only things that change for this lesson:

- **Call with Basic and let curl build the header:** `curl -i -u 'akash:akash@123' https://<app-url>/policy`. Single quotes stop bash from changing `$` or `!` in a password.
- **Build the header yourself:** `printf '%s' 'akash:akash@123' | base64` prints `YWthc2g6YWthc2hAMTIz`. Use `printf '%s'` or `echo -n`; plain `echo` adds a newline that becomes part of the password.
- **Decode one:** `echo 'YWthc2g6YWthc2hAMTIz' | base64 -d; echo`.
- **Send it:** `curl -i -H "Authorization: Basic YWthc2g6YWthc2hAMTIz" https://<app-url>/policy`.
- **Client ID Enforcement with custom headers:** `curl -i -H "client_id: $CID" -H "client_secret: $CSECRET" https://<app-url>/policy`. With the Basic option, `curl -u "$CID:$CSECRET"` does it.
- **See the 401 details:** `-i` prints the status line and headers, including `WWW-Authenticate`. Add `-v` to see exactly what curl sent.
- **Keep the secret out of history:** `read -rs CSECRET` and type it, instead of writing it on the command line.
