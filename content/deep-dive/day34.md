# Day 34 Deep dive: client credentials, the password grant and keeping tokens in Mule, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the Zomato–Domino's and order-history slides, the variable-vs-database-vs-Object Store discussion and the jwt.io demo. This page explains the topic. It gives you **a way to choose a grant type**, the **real requests and responses**, a working **token cache pattern for a Mule app**, why the password grant is now forbidden by the security guidance, and what a gateway really checks in a JWT. OAuth details are checked against RFC 6749, RFC 6750 and RFC 9700 (the OAuth 2.0 Security Best Current Practice). For the class slides, follow the links to the [super-detailed notes](../super-detailed-notes/day34.md).

## 1. The problem in one minute

Your experience API calls the process API, and the process API is now protected by OAuth. Each call needs a token from the company's authorization server.

The first version anyone writes asks for a fresh token on every request. It works in testing. In production the experience API takes 2,000 requests a minute, so it also makes 2,000 token calls a minute. Every response is slower by one extra round trip, and the identity team phones you because your app is the biggest load on their server, possibly hitting their rate limit.

The second version stores the token in a variable. That fails differently: a variable lives only for one Mule event, so the next request starts empty and asks again.

What you need is a place **shared by all requests** that **forgets the token just before it expires**. In Mule that's an **Object Store**. And before any of that, you need to know which grant type to ask for.

## 2. Choosing a grant type: two questions

Every grant type answers the same thing ("how does the client get a token?"). Pick by asking **whose data is it** and **who is present**:

```mermaid
flowchart TD
  Q1["Acting for a user?"] -->|no, app's own access| CC[Client credentials]
  Q1 -->|yes| Q2["Can the user see a browser?"]
  Q2 -->|yes| AC["Authorization code + PKCE"]
  Q2 -->|no, TV or device| DC[Device code grant]
  AC -.->|replaces| PW["Password grant: do not use"]
```

What follows from it:

- **Server-to-server calls with no user use client credentials.** Domino's pizza types, your experience API calling your process API, a nightly sync. That's most API-to-API work, which is why the class called it the most used.
- **Anything done for a user uses the authorization code grant**, with PKCE, **even in the company's own app**. Zomato's own app showing Ramesh's orders would today open Zomato's own login page through the authorization code flow, not post his password itself.
- **The password grant is the old answer to "the user is present and it's our own app".** RFC 9700 now says it **must not be used**. It's on this page because legacy systems and interviews still have it.
- **Devices without a browser** (TVs, command-line tools) use the *device authorization grant* (RFC 8628): the device shows a short code, and you approve it on your phone. Not covered in class, but it completes the picture.

## 3. Client credentials on the wire

The client registers once and gets a client ID and secret. Then, for each token:

```bash
curl -s https://auth.dominos.example/oauth2/token \
  -u 'zomato-app:s3cr3t' \
  -d 'grant_type=client_credentials' \
  -d 'scope=menu.read'
```

`-u` sends the ID and secret as an `Authorization: Basic` header; `-d` sends a form body (`application/x-www-form-urlencoded`), which is what RFC 6749 requires at the token endpoint. Not JSON. A token endpoint that receives JSON usually rejects it, and that's a classic first-day mistake.

The answer:

```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "menu.read"
}
```

Note what's **missing**: a `refresh_token`. RFC 6749 says a refresh token should not be issued for client credentials, and it would be pointless: the client still has its secret and can simply ask for a new token.

Calling the API:

```bash
curl -s https://api.dominos.example/pizza-types \
  -H "Authorization: Bearer $TOKEN"
```

Two details the class's slide left out:

- **`scope`** limits even a server's token. Give the menu sync `menu.read`, not everything Domino's offers.
- **The access token's lifetime is the server's choice**, sent as `expires_in` in **seconds**. Don't hard-code "1 hour" in the client: read it from the response.

## 4. Keeping the token in a Mule app

### 4.1 Why Object Store, in one line each

- **Variable:** lives for one event. The next request can't see it.
- **Database:** works, but it's an external system to run, secure and call twice per request, for a value you can lose without harm.
- **Object Store:** a key-value store built into Mule, shared by all flows of the app, with **time-to-live** built in. Exactly the job.

### 4.2 The pattern

```mermaid
sequenceDiagram
  participant F as Experience flow
  participant O as Object Store
  participant A as Auth server
  participant P as Process API
  F->>O: Retrieve token
  O-->>F: Token, or nothing if expired
  F->>A: If nothing: client ID + secret
  A-->>F: New token, expires_in 3600
  F->>O: Store token with expiry
  F->>P: Call with Bearer token
  P-->>F: Response
```

In XML, roughly (the Object Store connector's names; the token call is an ordinary HTTP Request):

```xml
<os:object-store name="tokenStore" persistent="false"
                 entryTtl="55" entryTtlUnit="MINUTES" />

<os:retrieve key="process-api-token" objectStore="tokenStore" target="token">
  <os:default-value>#[null]</os:default-value>
</os:retrieve>
<choice>
  <when expression="#[vars.token == null]">
    <!-- POST grant_type=client_credentials to the token endpoint -->
    <os:store key="process-api-token" objectStore="tokenStore">
      <os:value>#[payload.access_token]</os:value>
    </os:store>
    <set-variable variableName="token" value="#[payload.access_token]" />
  </when>
</choice>
<!-- HTTP Request to the process API with header Authorization = 'Bearer ' ++ vars.token -->
```

Why each piece is there:

- **The default value.** Without it, `os:retrieve` on a missing or expired key raises `OS:KEY_NOT_FOUND`. With `#[null]`, "not there" becomes a normal branch.
- **TTL shorter than the token's life.** 55 minutes for a 60-minute token, as in class. The margin covers clock differences and the time between reading the token and the process API checking it. If the server's `expires_in` can vary, store the token together with its expiry time (`now() + |PT1H|` minus a margin) and compare in DataWeave instead of relying on a fixed TTL.
- **One retry on 401.** Tokens can be revoked or the issuer can rotate keys before your TTL runs out. If the process API answers 401, remove the key (`os:remove`), get a new token and retry **once**. Never in a loop.
- **The client secret comes from secure properties** (`${secure::process.client.secret}`), never written in the XML ([Day 14 §4.4](../deep-dive/day14.md#44-why-do-i-need-secure-if-the-value-is-already-marked-with-)).

### 4.3 Things that change on the server

- **Several replicas.** A non-persistent (in-memory) store belongs to one replica. With two replicas you'll fetch two tokens an hour, which is harmless. A persistent store on CloudHub uses **Object Store v2**, shared by the app's replicas, at the cost of a network call per read.
- **Restarts.** An in-memory store is empty after a restart, so the first request fetches a token. That's fine for tokens; it's the reason a token cache doesn't need persistence.
- **Concurrency.** When the token expires under load, many requests may miss at once and all fetch a token. That's usually acceptable; if the identity team objects, refresh the token a few minutes early from a scheduler flow instead of on demand.

### 4.4 A shortcut worth knowing

MuleSoft's **OAuth module** can be plugged into an HTTP Request configuration as its authentication, with a client-credentials grant, token URL, client ID and secret. It then fetches, keeps and renews the token for you. The settings differ between versions, so check MuleSoft's *OAuth Module* reference for yours. Knowing how to build the Object Store pattern by hand is still what interviews test, and it works with token endpoints that don't follow the standard exactly.

## 5. The resource owner password grant, and why it's gone

### 5.1 On the wire

```text
POST /oauth2/token HTTP/1.1
Host: auth.zomato.example
Authorization: Basic em9tYXRvLWFwcDpzM2NyM3Q=
Content-Type: application/x-www-form-urlencoded

grant_type=password&username=ramesh%40example.com&password=Secret%401&scope=orders.read
```

The client collects the user's password in **its own** screen and sends it to the token endpoint along with its own credentials.

### 5.2 Why the security guidance forbids it

RFC 9700, the OAuth 2.0 Security Best Current Practice, says plainly that the password grant **must not be used**, and the OAuth 2.1 draft drops it. The reasons:

- **The client sees the password.** The whole point of OAuth (Day 33) was that apps never do. A bug or a log line in the client exposes it.
- **It can't do modern login.** Two-step verification, passkeys, "suspicious login" checks and single sign-on all happen on the identity provider's own pages, which this grant skips. (This also answers the Day 33 question about 2-step verification: it fits the authorization code flow, not this one.)
- **It teaches users to type passwords into apps.** A fake app asking for your password looks the same as a real one.

The class presented it as the right choice for "a user's own data on the client's own system", and rated it "a little less secure". **More precisely: today, use the authorization code grant with PKCE for that case too**, and treat the password grant as something to migrate away from when you meet it. If an interviewer asks for the three grant types, list it, then say it's deprecated and why; that answer stands out.

## 6. JWT: what the gateway really checks

### 6.1 Reading one

A JWT is three Base64url parts joined by dots. Decoded, a typical access token looks like:

```json
{ "alg": "RS256", "typ": "JWT", "kid": "k1" }
```

```json
{
  "iss": "https://auth.abc.example/",
  "sub": "zomato-app",
  "aud": "https://api.abc.example/orders",
  "scope": "orders.read",
  "iat": 1734760000,
  "exp": 1734763600
}
```

`iss` is who issued it, `sub` whom it's about, `aud` which API it's meant for, `iat` and `exp` when it was issued and when it expires (seconds since 1970). The third part is the signature over the first two.

### 6.2 Signing is not encryption

The class's drawing showed "encrypt with key 1, decrypt with key 2". For JWTs the right words are **sign** and **verify**: the authorization server signs with its **private key**; anyone with the **public key** can check the signature, but no one can create a valid one. Nothing is hidden. That's why the payload is readable on jwt.io, and why nothing secret belongs in it.

- **RS256 / ES256** (asymmetric): private key signs, public key verifies. The API only ever holds the public key. That's the setup the class described.
- **HS256** (symmetric, the jwt.io default the class saw): one shared secret both signs and verifies. Whoever can verify can also forge, so it's only for cases where the issuer and the API are the same party.

### 6.3 The checks, in order

A JWT validation policy (or any library) should:

1. **Verify the signature** with the expected algorithm. Reject `alg: none`, and reject a token whose algorithm differs from the one you configured.
2. **Check `exp`** (and `nbf` if present): expired tokens are rejected, allowing a small clock skew.
3. **Check `iss`**: the token comes from your authorization server, not another tenant of the same provider.
4. **Check `aud`**: the token was issued for **this** API. Without this check, a token meant for another API in your company works on yours.
5. **Check scope** or other claims your API needs.

### 6.4 Keys change: JWKS and `kid`

The class's "fetch the public certificate automatically" is done in practice with a **JWKS URL**: the authorization server publishes its current public keys as JSON, each with a key ID (`kid`). The token's header names the `kid` used to sign it. When the server rotates keys, it publishes the new key first; the gateway, seeing an unknown `kid`, fetches the set again. That's why rotation costs "one or two requests" at most, or nothing if the new key was published early ([Day 38 §11](../super-detailed-notes/day38.md#11-jwks-url-and-signing-keys)).

### 6.5 The trade-off

Local validation removes the call to the authorization server per request (the class's 10,000 calls an hour). The price: **a JWT can't be cancelled before `exp`**. If a token is stolen, it works until it expires. That's why JWT access tokens are kept short-lived, and why some high-risk APIs still use introspection ([Day 33 §6.1](../deep-dive/day33.md#61-how-does-the-api-know-the-token-is-valid)).

## 7. Misconceptions to drop

**"Client credentials is less secure because there's no user."**
- *Really:* It's the right grant when no user is involved. Its risk is the client secret, so it lives in secure properties and gets rotated.

**"Cache the token for exactly its lifetime."**
- *Really:* Leave a margin, and still handle a 401 by fetching a new one once.

**"Base64 hides the JWT contents."**
- *Really:* It's an encoding anyone can reverse. The signature protects integrity, not secrecy.

**"A valid signature means accept the token."**
- *Really:* Also check `exp`, `iss`, `aud` and scope. A genuine token for another API must still be refused.

**"The password grant is fine for our own app."**
- *Really:* The current guidance forbids it in all cases. Use the authorization code flow with PKCE.

## 8. The doubts you will have

### 8.1 Does client credentials ever involve a user?

No. The token represents the client application itself. If your API must know **which user** a request is for, client credentials can't tell you; you need a user-based grant, or the calling system passes the user as data it vouches for.

### 8.2 The class mentioned an HTTP caching policy on the token endpoint. Is that a good idea?

It's the identity team's decision, as the class said, and most identity providers handle caching themselves. Token responses are sent with `Cache-Control: no-store` precisely so that nothing on the way keeps them. Caching on the **client** side (your Object Store) is the part you control.

### 8.3 Where do the client ID and secret for the process API live?

In the experience API's secure property file, per environment, with the encryption key supplied at deploy time ([Day 14 §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)). Never in the XML, never in Git in plain text.

### 8.4 Should the Object Store be persistent?

Not for tokens. Losing them on restart costs one token call. Persistence adds latency to every read and, on CloudHub, Object Store v2 usage.

### 8.5 If I validate JWTs locally, why ever call the authorization server?

To get tokens, to fetch the public keys (JWKS), and for introspection when you need to know about revoked tokens immediately.

### 8.6 Is Object Store the same thing Day 32's HTTP Caching policy uses?

The policy keeps its entries in an object store too, but it caches whole HTTP responses at the gateway. Here you're caching one value (the token) inside your own flow. Different tools for different jobs.

## 9. How real projects do it

- **One client registration per calling app, per environment.** The experience API gets its own client ID for the process API in dev, UAT and prod, each with the narrowest scope it needs.
- **Secrets rotate.** The identity team rotates client secrets on a schedule; the new one goes into secure properties and the app is redeployed or its properties updated.
- **Token code lives in one place.** Teams put "get token, cache, retry on 401" in one shared flow or a small library, so every outbound call doesn't reinvent it.
- **Authorization headers are masked in logs.** A logged bearer token is a working credential until it expires.
- **Password-grant integrations get a migration plan.** When an old system still uses it, teams note it as technical debt and move to authorization code with PKCE, or to client credentials if no user was really needed.
- **JWT validation is configured with a JWKS URL**, the expected issuer and audience, not a pasted certificate, so key rotation needs no change.

## 10. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **Why doesn't the client credentials grant return a refresh token?** RFC 6749 says it shouldn't. The client already holds its credentials and can get a new token whenever it needs one.
2. **What's the status of the password grant today?** RFC 9700 says it must not be used, and the OAuth 2.1 draft removes it. Use authorization code with PKCE instead.
3. **How do you avoid fetching a token per request in Mule?** Cache it in an Object Store with a TTL a little shorter than `expires_in`, use a default value on retrieve, and on a 401 from the target remove it, fetch a new one and retry once.
4. **What error do you get retrieving a missing key from Object Store?** `OS:KEY_NOT_FOUND`, unless you give the retrieve a default value.
5. **What must a JWT validator check besides the signature?** Expiry, issuer, audience, the expected algorithm (never `none`), and the scopes or claims the API needs.
6. **What is a JWKS URL and why use it?** The issuer's published set of public keys, each with a `kid`. The validator picks the key named in the token and refetches when it sees a new one, so key rotation needs no manual change.
7. **HS256 or RS256 for tokens checked by many APIs?** RS256 (or another asymmetric algorithm). With HS256 every API would hold the secret that can also create tokens.
8. **Which grant for a smart TV app?** The device authorization grant: the TV shows a code and the user approves it on a phone.

## 11. Try it yourself

1. **Decode a JWT on Linux.** Take the payload part of any test JWT (between the two dots) and run `echo '<payload>' | tr '_-' '/+' | base64 -d 2>/dev/null; echo`. *Expected:* readable JSON with `iss`, `exp` and friends. (Base64url drops padding, so `base64` may complain at the end; the JSON still prints.) That's the proof that JWTs aren't secret.
2. **Design the cache.** A token endpoint returns `expires_in: 900`. Pick the Object Store TTL and say what your flow does when the process API returns 401. *Expected:* about 13–14 minutes; on 401, remove the cached token, fetch one new token and retry the call once, then fail with a clear error.
3. **Classify the calls.** Decide the grant type for (a) a nightly job syncing products from SAP to Salesforce, (b) a customer viewing their invoices in the company's mobile app, (c) a partner's server calling your order-status API. *Expected:* (a) client credentials, (b) authorization code with PKCE, (c) client credentials.

## 12. Where to read more

- The class slides and examples: [Day 34 §2 client credentials](../super-detailed-notes/day34.md#2-client-credentials-grant), [§3.5 where to keep the token](../super-detailed-notes/day34.md#35-mulesoft-calling-an-oauth-protected-api--where-to-keep-the-token), [§4 password grant](../super-detailed-notes/day34.md#4-resource-owner-password-grant), [§7 JWT validation](../super-detailed-notes/day34.md#7-why-the-jwt-validation-policy).
- The authorization code flow, `state` and PKCE: [Day 33's Deep dive](../deep-dive/day33.md#5-the-two-safety-pieces-the-class-didnt-cover).
- Hands-on with Auth0 and JWT validation: [Day 38 §8](../super-detailed-notes/day38.md#8-jwt-validation--configuration), [§9](../super-detailed-notes/day38.md#9-auth0-as-the-authorization-server), and token caching on the consumer side: [Day 38 §13](../super-detailed-notes/day38.md#13-token-caching-on-the-consumer-side).
