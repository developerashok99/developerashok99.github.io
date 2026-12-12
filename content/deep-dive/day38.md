# Day 38 Deep dive: the HTTP Caching policy and JWT Validation with Auth0, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the caching test that never worked, and a JWT from Auth0 that did. This page explains **why the caching test failed** (and how to make it work), what each part of a JWT proves, which settings of the JWT policy matter in production, and the security traps in the class's quick Auth0 setup. It ends with decoding a token on the Linux command line, without pasting it into a website. For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day38.md).

## 1. The problem in one minute

Two separate problems, one policy each.

**Repeated work.** A report screen calls `GET /resigned-employees?date=2024-11-25` every time someone opens it. The answer for a past date never changes, but each call runs the flow and queries the database. A thousand people open the screen in an hour; the database answers the same question a thousand times. The **HTTP Caching** policy keeps the first answer and returns it for the next calls, without running the flow.

**Who is calling, without asking anyone.** Client ID Enforcement checks each request against contracts that API Manager knows about. Now your company's security team runs **Auth0** (or Okta) and wants every API to accept the tokens it issues. You can't call Auth0 on every request to ask "is this token real?": that doubles the latency and makes Auth0 a single point of failure. The **JWT Validation** policy checks the token **itself**, with nothing but a public key, in microseconds.

## 2. HTTP Caching: the idea, and why the class test failed

**The cache is keyed by an expression, and the client can tell it not to look.** On each request the policy computes a key (by default `#[attributes.requestPath]`). If an entry for that key exists and hasn't expired, it returns the stored response. Otherwise the request goes on to the flow, and the response may be stored for next time. But with *Follow HTTP Caching directives* on (the default), the policy also obeys the standard `Cache-Control` headers.

```mermaid
flowchart TD
  In[GET request arrives] --> NC{"Cache-Control: no-cache?"}
  NC -->|yes| Flow[Flow runs]
  NC -->|no| Hit{"Entry for this key?"}
  Hit -->|yes| Cached["Stored copy, with Age"]
  Hit -->|no| Flow
  Flow --> Store["Stored if status matches"]
```

What follows from it:

- **Postman defeats the cache by default.** Postman's setting *Send no-cache header* is on out of the box, so every request carries `Cache-Control: no-cache`. MuleSoft's docs say that, for such a request, the response is not searched for in the cache; it is fetched and stored. So every request in class reached the flow and printed both loggers, which is exactly what the class saw. Turn that Postman setting off, or test with `curl` (which sends no such header), and the second request is answered from the cache.
- **A cache hit carries an `Age` header.** The policy adds `Age` (seconds since the stored response was created) to every response it serves from the cache. That is a better check than counting log lines.
- **The default key ignores the query string.** `attributes.requestPath` is the path only, for example `/policy`. With the default key, `/policy?empid=1000` and `/policy?empid=2000` share **one** cache entry, and the second caller gets the first caller's data. When the answer depends on query parameters, include them: `#[attributes.requestUri]` (path and query) or a specific parameter.
- **The key must include anything that changes the answer.** If two consumers get different data for the same URL (different permissions, different tenants), the key must include who they are, or one consumer will see another's data. When in doubt, don't cache personalised responses at the gateway.

The warning in the class logs, *"The HTTP listener does not define a star in its path…"*, is about how the policy matches **resources** when you apply it to specific methods and resources. It wasn't the reason caching failed.

## 3. Build HTTP Caching, with a check after each step

### Step 1: choose the key

`#[attributes.queryParams.empid]` works for the class's demo, where one parameter decides the answer. For a real API with several resources, combine the path and the parameter so `/employees?id=1` and `/departments?id=1` don't collide:

```dataweave
#[attributes.requestPath ++ ':' ++ (attributes.queryParams.empid default '')]
```

### Step 2: size and lifetime

- **Maximum cache entries:** what fits in memory comfortably. Each entry holds a whole response; 10,000 entries of 50 KB is 500 MB, the whole heap of a small replica.
- **Entry time to live** (seconds): as long as a stale answer is acceptable. For "resigned on a past date", hours are fine. For anything that changes during the day, minutes or none.

### Step 3: what may be stored

The default request condition is GET or HEAD. The default response condition is the list 200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501. That list wasn't invented by MuleSoft: it is the set of status codes the HTTP standard (RFC 7231) calls cacheable by default. Caching a 404 can be useful ("this employee doesn't exist" doesn't need a database trip each time), but if the resource can be created later, a cached 404 hides it until the entry expires. The class's suggestion to cache only 200 is a safe choice for most APIs:

```dataweave
#[attributes.statusCode == 200]
```

### Step 4: distributed and persistent

- **Distributed:** all replicas share one cache. Without it, each replica has its own, so with two replicas the first call on each replica goes to the flow.
- **Persistent:** entries survive a restart of the runtime.
- On CloudHub, both need **Object Store v2**, and MuleSoft's docs note that a distributed cache there is always persistent.

### Step 5: test it properly

Apply the policy with TTL 60, then call the same URL twice with `curl` or with Postman's *Send no-cache header* off.

**You should see:** the first call prints both loggers; the second prints nothing and its response has an `Age` header. After 60 seconds, the loggers print again. A different `empid` (if it's in the key) goes to the flow.

### When HTTP Caching breaks

**Every request reaches the flow**
- *Why:* The client sends `Cache-Control: no-cache` (Postman's default) and *Follow HTTP Caching directives* is on; or the method isn't GET/HEAD; or the status isn't in the response condition
- *Fix:* Test with curl or turn off Postman's no-cache header; check the method and status conditions

**Different callers get each other's data**
- *Why:* The key doesn't include what varies (query parameters, caller identity)
- *Fix:* Put every input that changes the answer in the key, or don't cache that resource

**A deleted or updated record is still returned**
- *Why:* The entry hasn't expired
- *Fix:* Shorter TTL, or configure an *Invalidation Header*: a request carrying that header invalidates the entry or the whole cache

**The cache seems to "forget" after redeploys, or differs between replicas**
- *Why:* Not persistent, or not distributed
- *Fix:* Turn both on (Object Store v2 on CloudHub) if it matters; often it doesn't

### A note on the class's credentials API

The class's story of an API that hands out database credentials, cached for 48 hours, solved a real pain (one password change, twenty APIs). But it means a password travels over the network on request and sits in caches. Most teams solve the same problem with a **secrets manager** or with **deployment properties** set once per environment by the pipeline (Day 14 Deep dive), and a restart after the change. Know the story as an example of caching, not as a pattern to copy.

## 4. JWT Validation: the idea that makes it work

**A JWT is a signed note, not a secret.** Three Base64url-encoded parts joined by dots: a header, a payload of **claims**, and a signature. Anyone can read the header and payload: they are encoded, not encrypted. What nobody can do without the issuer's **private key** is change a single character and still have a valid signature. So the gateway doesn't need to ask Auth0 anything per request. It only needs Auth0's **public key**, which Auth0 publishes as a JWKS.

```mermaid
sequenceDiagram
  participant C as Consumer
  participant A as Auth0
  participant G as JWT policy
  participant F as Your flow
  C->>A: POST /oauth/token with client credentials
  A-->>C: access_token signed with RS256
  G->>A: GET jwks.json, cached 60 min
  C->>G: Request with the token
  G->>G: Check signature, exp and aud
  G->>F: Forward if all checks pass
  F-->>C: 200 response
```

What follows from it:

- **Never put secrets in a JWT.** The payload is readable by anyone who sees the token. It may hold IDs and scopes, not passwords or personal data you wouldn't print in a log.
- **A valid signature isn't enough.** A real, correctly signed token may be expired, or issued for a different API. The policy must also check `exp` and `aud` (§5, Step 4).
- **Key rotation is automatic only with JWKS.** Each token's header has a `kid` (key ID). The class said to ignore it, but it is how the gateway knows **which** key in the JWKS signed the token. During a rotation Auth0 publishes old and new keys side by side, and `kid` picks the right one. With a pasted key, a rotation breaks every request until someone pastes the new one.
- **Tokens can't be revoked one by one.** Once issued, a JWT is valid until `exp`, because the gateway never asks Auth0 about it. That is why token lifetimes are short (often an hour), not the 24 hours the class's tenant gave.

## 5. Build JWT Validation, with a check after each step

### Step 1: get a token from Auth0

The class created a **Machine to Machine** application and authorised it for the **Auth0 Management API** with all scopes. That works for a demo, but read §5.4 before doing it on any tenant you care about.

The token request is the OAuth 2.0 client credentials grant (Day 34): `POST https://<tenant>/oauth/token` with `client_id`, `client_secret`, `audience` and `grant_type=client_credentials`.

**You should see:** 200 with `access_token`, `token_type: Bearer`, `expires_in` (seconds) and `scope`.

### Step 2: read the token

The claims the class saw, and where each comes from:

- **`iss`** (issuer), **`sub`** (subject), **`aud`** (audience), **`iat`** (issued at), **`exp`** (expiry): registered claims defined in **RFC 7519**. `iat` and `exp` are *NumericDate* values: seconds since 1970-01-01 UTC.
- **`azp`** (authorised party): borrowed from OpenID Connect; here, the client ID the token was issued to.
- **`scope`**: the permissions granted, space-separated.
- **`gty`**: Auth0's own claim for the grant type.

RFC 7519 also defines `nbf` (not before) and `jti` (a unique token ID). In the header, `alg: RS256` means **RSA signature with SHA-256**, and `kid` names the signing key.

**You should see:** `sub` ending in `@clients` for a machine-to-machine token, and `exp` minus `iat` equal to `expires_in`.

### Step 3: configure the policy

- **JWT origin:** *HTTP Bearer Authentication Header* is the standard (`Authorization: Bearer <token>`, RFC 6750) and what every client library sends by default. The class used a custom `jwt` header; that works, but every consumer then needs to be told.
- **Signing method:** RSA (Auth0's RS256). The other choices are HMAC (shared secret), ES (elliptic curve) and None. **Never choose None** in production: it accepts tokens without checking any signature.
- **Signing key length 256:** for RSA this selects **SHA-256**, the hash in RS256. It is **not** the size of the RSA key, which is usually 2048 bits. Match it to the token header: RS256 → 256, RS384 → 384.
- **Key origin JWKS:** `https://<tenant>/.well-known/jwks.json`. The policy caches it (60 minutes by default) and waits up to 10 seconds for it. The keys in that document carry `n` and `e`, the RSA public key's modulus and exponent, as the class guessed.

**You should see:** after applying, the same token gets 200; no token gets **400** (`JWT Token is required` in class).

### Step 4: decide on client ID validation and claims

- **Skip Client ID Validation.** When validation is on, the policy reads a client ID from the token (`#[vars.claimSet.client_id]` by default) and checks it against the API's client applications in API Manager. An Auth0 token has no `client_id` claim (the client is in `azp` and `sub`), and its client isn't an Anypoint application unless an admin has connected Auth0 as a client provider (Day 35). With Auth0 and no such link, you skip it and rely on the claims below.
- **Validate audience:** set it to the identifier of **your** API. Without it, a token issued by the same tenant for any other API is accepted by yours.
- **Validate expiration:** on, and mandatory. Otherwise an old, leaked token works forever.
- **Not before:** on if the issuer sets `nbf`.
- **Custom claims:** e.g. require a scope: `#[vars.claimSet.scope contains 'read:employees']`.

### Step 5 (do this on a real tenant): an API of your own in Auth0

The class's token was for the **Auth0 Management API** with every scope. Such a token can manage the Auth0 tenant itself: create and delete users, change applications. A consumer holding it holds the keys to your identity system. Instead, in Auth0 create an **API** (Applications → APIs) with an identifier such as `https://policies-demo-api`, define scopes like `read:employees`, authorise the M2M application for that API only, and use that identifier as the `audience` in the token request and in the policy.

**You should see:** a token whose `aud` is your API's identifier and whose `scope` lists only what you granted.

## 6. The doubts you will have

### 6.1 Is the JWT encrypted?

No. A JWT as used here (a JWS) is signed, not encrypted. Base64url makes it URL-safe, nothing more. There is an encrypted form (JWE), but API tokens are almost always signed only. HTTPS protects the token in transit.

### 6.2 Why not HMAC? It's simpler.

With HMAC the same secret signs and verifies. Every gateway that verifies tokens could also **create** them. With RSA, the gateway holds only the public key, so a leak at the gateway can't be used to forge tokens. This is the class's "one key vs a pair" point applied exactly.

### 6.3 What does the policy return for a bad token?

From MuleSoft's docs: **400** when no token is provided; **401** when the signature is invalid, the token can't be parsed, or a claim check fails (an expired token falls here); **503** when the JWKS has expired and can't be fetched again and no request can be processed.

### 6.4 Is jwt.io safe to use?

It decodes in your browser. Even so, a production token is a live credential until it expires, and company policy usually forbids pasting credentials into outside websites. Decode on the command line instead (On Linux).

### 6.5 What happens when Auth0 rotates its key?

Auth0 publishes the new key in the JWKS next to the old one. New tokens carry the new `kid`. The policy re-reads the JWKS when its cache (60 minutes) expires. If a token arrives with a `kid` the cached set doesn't know yet, it can fail until the next refresh; shortening the cache TTL narrows that window.

### 6.6 JWT Validation or OAuth 2.0 token enforcement?

An OAuth enforcement policy asks the authorization server about each token (introspection, cached for a while), so revocation takes effect. JWT Validation checks locally: faster and independent of the server, but a token stays valid until `exp`. Use JWT with short lifetimes; use introspection when instant revocation matters.

### 6.7 Where should a Mule app calling a JWT-protected API keep its token?

In an **Object Store** entry with a TTL a little shorter than `expires_in`, as the class said. On a 401, get a new token once and retry. A flow variable lives for one event only, so it means one token request per call. [Day 34 §3.5](../super-detailed-notes/day34.md#35-mulesoft-calling-an-oauth-protected-api--where-to-keep-the-token) cover the same question for OAuth.

## 7. When JWT Validation breaks

**400 `JWT Token is required`**
- *Why:* No token where the policy looks: wrong header name, or `Bearer` header sent while the policy expects a custom header (or the reverse)
- *Fix:* Send the token exactly where *JWT origin* says

**401 with a token that worked an hour ago**
- *Why:* The token expired (`exp`)
- *Fix:* Get a new token; cache tokens by their lifetime on the client side

**401 with a brand-new token**
- *Why:* Wrong signing method or key length (e.g. RS256 token, policy set to 384), wrong JWKS URL (another tenant), audience mismatch, or client ID validation on with no `client_id` in the token
- *Fix:* Compare the token's header (`alg`, `kid`) and payload (`iss`, `aud`) with the policy settings

**401 for everyone after the issuer rotated keys**
- *Why:* The key was pasted as text, or the JWKS cache still holds the old set
- *Fix:* Use JWKS; wait for or shorten the cache TTL

**503 from the JWT policy**
- *Why:* The JWKS endpoint can't be reached and the cached copy is no longer usable
- *Fix:* Check that the app's network can reach the tenant over HTTPS (a private space's firewall rules, for example)

## 8. How real projects do it

- **The security team owns the identity provider.** You receive the issuer URL, JWKS URL, audience and required scopes. You don't create Auth0 applications yourself.
- **One audience per API, scopes per operation.** Validate `aud`, require scopes as custom claims, keep tokens short-lived (5–60 minutes).
- **Bearer header.** Custom header names are avoided; every client library, API gateway and log mask knows `Authorization: Bearer`.
- **JWKS, never pasted keys.** Pasted keys turn every key rotation into an outage.
- **HTTP Caching on read-only reference data only:** country codes, product catalogues, past reports. Never on personalised data without the caller in the key. Inside an app, the Cache scope and Object Store (later in the course) give finer control.
- **CloudHub 2.0:** distributed or persistent gateway caches need Object Store v2; check that it's enabled for the app.

## 9. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **Why might the HTTP Caching policy seem not to work in Postman?** Postman sends `Cache-Control: no-cache` by default, and with *Follow HTTP Caching directives* on, the policy then skips the cache lookup.
2. **How do you prove a response came from the gateway cache?** It carries an `Age` header, and the flow's loggers don't print.
3. **What's wrong with the default caching key for a query-parameter API?** `attributes.requestPath` has no query string, so different parameters share one entry.
4. **What does "signing key length 256" mean for RSA?** The hash: RS256 is RSA with SHA-256. The RSA key itself is usually 2048 bits.
5. **Which JWT claims are standard?** RFC 7519 registers `iss`, `sub`, `aud`, `exp`, `nbf`, `iat`, `jti`. Others like `azp` and `scope` come from OpenID Connect and OAuth; `gty` is Auth0's own.
6. **What is `kid` for?** It names the key that signed the token, so a verifier can pick the right key from a JWKS during rotation.
7. **Can you revoke a single JWT?** Not with local validation; it stays valid until `exp`. Use short lifetimes, or introspection-based OAuth enforcement.
8. **Why validate `aud`?** So a token issued for another API on the same identity provider can't be used against yours.

## 10. Try it yourself

1. **Make the cache work.** HTTP Caching with key `#[attributes.requestUri]`, TTL 60. Call the same URL twice with curl. *Expected:* the second response has an `Age` header and the loggers print once. Repeat in Postman with *Send no-cache header* on. *Expected:* the loggers print every time.
2. **Read a token without a website.** Get a token from your Auth0 tenant and decode the payload with the commands below. *Expected:* `iss`, `sub` ending in `@clients`, `aud`, `iat`, `exp`, and `exp − iat` equal to `expires_in`.
3. **Prove the signature matters.** Change one character in the middle of the token's payload part and call the API. *Expected:* 401 (or 400 if the change breaks the Base64), because the signature no longer matches.

## 11. Where to read more

- The exact screens: [super-detailed notes for Day 38](../super-detailed-notes/day38.md), especially [§7, the caching test](../super-detailed-notes/day38.md#7-hands-on-test), and [§10, decoding the token](../super-detailed-notes/day38.md#10-decoding-on-jwtio).
- What a JWT is and why it saves a round trip: [Day 34 §6](../super-detailed-notes/day34.md#6-jwt--json-web-token) and [Day 34 §7](../super-detailed-notes/day34.md#7-why-the-jwt-validation-policy).
- The client credentials grant used to get the token: [Day 34 §2](../super-detailed-notes/day34.md#2-client-credentials-grant).
- The other policies on the same demo API: [Day 37 Deep dive](../deep-dive/day37.md#2-the-idea-that-makes-everything-else-make-sense).

## On Linux

The class used Postman and jwt.io on Windows. On Linux, these are the only things that change for this lesson:

- **Get a token:** `curl -s https://<tenant>/oauth/token -H 'Content-Type: application/json' -d '{"client_id":"…","client_secret":"…","audience":"…","grant_type":"client_credentials"}' | jq -r .access_token`. Store it with `TOKEN=$(…)`.
- **Decode the header and payload locally.** JWTs use Base64url without padding, so convert and pad before `base64 -d`:

  ```bash
  jwt_part() {
    local s; s=$(printf '%s' "$TOKEN" | cut -d. -f"$1" | tr '_-' '/+')
    while [ $(( ${#s} % 4 )) -ne 0 ]; do s="$s="; done
    printf '%s' "$s" | base64 -d
  }
  jwt_part 1 | jq .   # header: alg, typ, kid
  jwt_part 2 | jq .   # payload: iss, sub, aud, iat, exp, ...
  ```

- **Read `iat` and `exp` as dates:** `date -d @1735288560` (use the number from the payload).
- **Call the API:** `curl -i -H "Authorization: Bearer $TOKEN" https://<app-url>/policy`, or `-H "jwt: $TOKEN"` for the class's custom header.
- **Look at the JWKS:** `curl -s https://<tenant>/.well-known/jwks.json | jq '.keys[] | {kid, alg, kty}'`.
- **Test the cache:** `curl -si https://<app-url>/policy?empid=1000 | grep -i '^age:'`. curl sends no `Cache-Control` header unless you add one, so it shows the cache working where Postman doesn't.
