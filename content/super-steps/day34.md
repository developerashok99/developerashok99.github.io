# Day 34 Super steps: client credentials, password grant and JWT (jwt.io, Base64)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Mostly theory. The hands-on parts were decoding a JWT on jwt.io and Base64 in Notepad++.

## 0. Where things are in jwt.io and Notepad++

- **jwt.io** (as on the class screen): the **Encoded** token box is on the **left**; the **Decoded** side on the **right** shows the **HEADER**, the **PAYLOAD** and **VERIFY SIGNATURE**, one under the other. The site's layout may have changed since; the same parts are there.
- **Notepad++**: the menu bar at the top has **Plugins**; **MIME Tools** is a submenu of it, and Base64 Encode / Decode are inside MIME Tools. They work on the text you have selected.

Sections 1 to 4 are drawings only: nothing to click.

## 1. Client credentials grant (Zomato → Domino's)

Drawn, not built. The calls, in order:

```text
1. Zomato server  ── client ID + client secret ──►  Domino's token endpoint
2. Zomato server  ◄────────── access token ───────
3. Zomato server  ── GET pizza types + token ─────►  Domino's resource server
4. Resource server validates the token → pizza types
```

- Given once at registration: client ID, client secret, the token endpoint URL (e.g. `https://<auth-server>.com/.../token`) and your API's details.
- No browser: [server to server](#tip "No user and no front end, so nothing is exposed in a browser. That is why no authorization code is needed.").
- The token goes in the [Authorization header](#tip "Sent on every API call while the token is valid.").

## 2. Reuse the token until it expires

Class example, token valid for 1 hour:

| Time | Request | What the client does |
|---|---|---|
| 10:00 | 1st | Get a token (valid until 11:00), call the API with it |
| 10:05 | 2nd | Call the API with the same token |
| 11:05 | 3rd | Token expired → get a new token, cache it again |

Reuse the [same token](#tip "Still valid. Asking for a new token every call only adds load on the authorization server.") while it is valid. Keep the token in a cache for about [55 minutes](#tip "A little less than its 1-hour life, so a cached token never expires in the middle of a call.").

Where a Mule app keeps it (Object Store has its own session later):

| Option | Use? |
|---|---|
| Variable | No: it lives for one request only |
| Database | Works, but every read and save is an external call |
| Object Store | Yes: kept across requests inside Mule |

## 3. Resource owner password grant (Zomato order history)

Drawn, not built:

```text
1. Zomato back end ── client credentials + Ramesh's username/password ──► token endpoint
2. ◄── access token
3. GET orders + token ──► resource server ──► validate ──► Ramesh's orders
```

[Do not use it for new work](#tip "The client handles the user's password. RFC 9700 says this grant must not be used; use the authorization code grant with PKCE. Know it for old systems and interviews.").

## 4. Which grant type when

| Grant type | Token from | Use when |
|---|---|---|
| Authorization code | authorization code + client ID/secret | Sign up / log in with Google, Facebook, LinkedIn |
| Client credentials | client ID + client secret | Server to server, data common to everyone (most used for APIs) |
| Resource owner password | client credentials + the user's username/password | A user's own data from the client's own server (legacy) |

## 5. Decode a JWT on jwt.io

1. Open **jwt.io** in the browser. The page already has a sample token in it.
2. Look at the sample token in the **Encoded** box (left): one long line in three colours, separated by [dots](#tip "header.payload.signature, each part Base64URL-encoded."):

   ```text
   xxxxx.yyyyy.zzzzz
   header . payload . signature
   ```

   red = header, purple = payload, blue = signature.
3. Look at the **Decoded** side (right). Each colour of the token is shown there as readable JSON, in the same colour.

Expected, header:

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

Payload:

```json
{
  "sub": "1234567890",
  "name": "John Doe",
  "iat": 1516239022
}
```

Verify signature:

```text
HMACSHA256(
  base64UrlEncode(header) + "." +
  base64UrlEncode(payload),
  your-256-bit-secret
)
```

Expected, under the token: **Signature Verified**.

[HS256](#tip "HS256 uses one shared secret to sign and verify. The private/public key idea in section 7 is for asymmetric algorithms such as RS256.") was the jwt.io default.

## 6. Base64 encode and decode in Notepad++

1. Open Notepad++ → in a new tab type a line, e.g. `Hello Mahesh, I have a message` → select it (drag over it, or **Ctrl+A**).
2. Menu bar → **Plugins** → **MIME Tools** → **Base64 Encode**.

   Expected: the selected line is replaced by an unreadable string.
3. Select that string → **Plugins** → **MIME Tools** → **Base64 Decode**.

   Expected: the original text is back in its place.

Base64 is [encoding, not encryption](#tip "Anyone can decode a JWT's header and payload. Its safety comes from the signature. Never put secrets in the payload.").

## 7. JWT validation: how the gateway checks a token

Drawn, applied in a later session (the policy is **JWT validation** in API Manager → your API → **Policies** → **Add policy**):

```text
Authorization server: keeps the PRIVATE key, signs the JWT with it
Authorization server ── PUBLIC key/certificate ──► JWT Validation policy (API Manager)
Client ── request + JWT ──► gateway: check the signature with the public key
                             valid → process   invalid → reject
```

- No call to the authorization server for each request.
- The private key is [never shared](#tip "It stays with whoever generated it. Only the public key goes to the API side.").

Two ways to give the policy the public key (both shown in the later practical):

| Way | Risk |
|---|---|
| Static: paste it once | When the auth server changes its key, every request fails until someone updates it |
| From a URL | Picks up a new key by itself |

Prefer the key [from a URL](#tip "Often a JWKS URL. The policy fetches the key again on a schedule, so a key change breaks at most a request or two.").
