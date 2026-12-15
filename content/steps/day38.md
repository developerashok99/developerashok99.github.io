# Day 38 Steps: HTTP Caching policy and JWT Validation with Auth0

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Both policies go on `policies-demo-api` (Days 36–37): API Manager → the API → **Policies** → **Add policy**.

## 1. HTTP Caching: the configuration screen

**Add policy** → search `http` → **HTTP Caching** (Quality of service). Defaults on screen:

| Field | Default |
|---|---|
| HTTP Caching Key | `#[attributes.requestPath]` |
| Maximum Cache Entries | `10000` |
| Entry Time To Live | `600` (seconds) |
| Distributed | unticked |
| Persistent Cache | unticked |
| Request caching condition | `#[attributes.method == 'GET' or attributes.method == 'HEAD']` |
| Response caching condition | status codes `200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501` |
| Invalidation headers | default |

- [Distributed](#tip "Shares the cache across the app's workers or replicas.") and [Persistent Cache](#tip "Keeps the cache through redeploys and restarts. Without it the cache is cleared on redeploy.") stay unticked in class.
- Class suggestion for the response condition: cache only `200`.

## 2. HTTP Caching: the class's values

| Field | Value |
|---|---|
| HTTP Caching Key | `#[attributes.queryParams.empid]` |
| Entry Time To Live | `60` |
| Advanced options | Apply to specific methods: **GET** |

Also tried as the key: `#[attributes.headers.empid]`.

**Apply**. Logs: `Applied policy http-caching`.

## 3. HTTP Caching: test

1. Postman: **GET** `https://<your-app-endpoint>/policy?empid=1000` → `200`.
2. Send it again several times within 60 seconds.
3. Runtime Manager → **Logs**: look for the flow's start/end loggers.

Expected if caching works: the loggers print [only the first time](#tip "A cached answer is returned by the gateway, so the flow and its loggers do not run.").

Result in class: the loggers printed on every request, so caching did not take effect. Removing the other policies didn't help. Not resolved in class.

Correction: the likely cause is [Postman's no-cache header](#tip "Postman's setting 'Send no-cache header' is on by default, so every request carries Cache-Control: no-cache and the policy skips the cache."). Turn off **Settings** → **Send no-cache header** in Postman, or test with curl:

```bash
curl -i "https://<your-app-endpoint>/policy?empid=1000"
```

The log warning `The HTTP listener does not define a star in its path…` is [not the cause](#tip "It is about matching the policy to specific resources, not about caching.").

## 4. JWT Validation: the policy screen

**Add policy** → search `jwt` → **JWT Validation** (Security):

| Field | Class value |
|---|---|
| JWT Origin | Custom Expression: `#[attributes.headers['jwt']]` |
| Signing Method | `RSA` |
| Signing Key Length | `256` |
| JWT Key Origin | JWKS |
| JWKS caching TTL | `60` minutes (default) |
| JWKS service connection timeout | `10000` ms (default) |
| Skip Client ID validation, audience, expiration, not-before | default |

Use [JWKS](#tip "The gateway downloads the public key from a URL, so a key rotation needs no change here. A pasted key breaks every request when the key changes.") as the key origin, not a pasted public key.

The other JWT Origin choice is **Bearer authentication header** (`Authorization: Bearer <token>`). The JWKS URL comes in step 8; set up Auth0 first.

## 5. Auth0: create the application

1. **auth0.com** → sign up free (the class used a Google account) → your dev tenant.
2. Dashboard → **Create Application**.
3. Name: `AP JWT Policy`. Type: [Machine to Machine Applications](#tip "Requests come from a server (for example a mobile app's web server), not a browser page.").
4. **Authorize Machine to Machine Application** → select **Auth0 Management API**.
5. Permissions: the class selected all → **Authorize**.

Careful: a token for the [Management API with all scopes](#tip "Such a token can manage the Auth0 tenant itself. Fine for a throwaway demo tenant only. The Deep dive tab shows the safer setup with your own API.") is for practice only.

## 6. Auth0: get a token in Postman

1. The application → **Quickstart** → **cURL** → copy.
2. Postman → **Import** → paste → import (without saving).
3. The request:

   ```text
   POST https://<your-tenant>.auth0.com/oauth/token
   Content-Type: application/json
   ```

   ```json
   {
     "client_id": "<your-auth0-client-id>",
     "client_secret": "<your-auth0-client-secret>",
     "audience": "https://<your-tenant>.auth0.com/api/v2/",
     "grant_type": "client_credentials"
   }
   ```

4. **Send**.

Expected: `200` with `access_token` (a long JWT), `scope`, `expires_in`, `token_type: Bearer`.

## 7. Decode the token on jwt.io

1. **jwt.io** → paste the `access_token`.
2. Three parts split by dots: header (red), payload (purple), signature (blue).

| Part | What the class saw |
|---|---|
| Header | `alg: RS256`, `typ: JWT`, `kid` |
| `iss` | your tenant domain |
| `sub` | client ID + `@clients` |
| `aud` | domain + `/api/v2/` |
| `iat` | issued at, epoch time |
| `exp` | 24 hours later (tenant default) |
| `scope`, `gty`, `azp` | permissions, grant type, the client ID |

Expected: **Signature Verified**.

The class skipped [`kid`](#tip "The key ID. It tells the gateway which key in the JWKS signed the token."). `iat` and `exp` are [epoch time](#tip "A number of seconds. Hover over it on jwt.io to see the date.").

## 8. Find the JWKS URL

1. Auth0 docs → search `JWKS` → the endpoint form:

   ```text
   https://<your-tenant>.auth0.com/.well-known/jwks.json
   ```

2. Open your tenant's URL in the browser: keys with `kty: RSA`, `use: sig`, `n`, `e`, `kid`, `x5c`.
3. (Look only) **Tenant Settings** → **Signing Keys**: rotate / revoke, list of valid keys.

## 9. Apply and test JWT Validation

1. JWT Validation → JWKS URL: `https://<your-tenant>.auth0.com/.well-known/jwks.json` → **Apply**.
2. Postman: **GET** `https://<your-app-endpoint>/policy`.

| Request | Expected |
|---|---|
| No `jwt` header | `400 Bad Request` `JWT Token is required` |
| Header `jwt` = the `access_token` | `200` `policy tested successfully` |
| Same token again | `200` |

The same token works until it [expires](#tip "The token lives until exp, 24 hours on this tenant. Get a new one only when it expires.").

## 10. Token reuse in a calling Mule app (explained, not built)

Shown, not built: a Mule app calling this API gets the token once and keeps it in the [Object Store](#tip "A variable dies with each request, so every call would hit the token URL again.") or a cache until it expires.
