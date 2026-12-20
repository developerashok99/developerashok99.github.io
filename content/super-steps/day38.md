# Day 38 Super steps: HTTP Caching policy and JWT Validation with Auth0

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are today

Everything is in the browser and Postman, no Studio.

- **API Manager** → **API Administration** → click `policies-demo-api` → a menu down the **left side** of the API's page → **Policies**. The Policies page has the **Add policy** button, and the applied policies listed under it, each with a **three dots** menu (**Edit configuration**, **Remove policy**).
- **Add policy**: a list of policies with a **search** box above it, each policy with its category beside it (Security, Quality of service…). Click one to open its configure screen; **Apply** is at the bottom.
- **Runtime Manager** → your application → **Logs** (left menu): the app's log lines.
- **Postman**: method dropdown left of the address bar, blue **Send** button at its right end, the **Headers** tab under the address bar (Key and Value columns), the response in the lower half with the status at its top right. **Import** is at the top of the left sidebar.
- **Auth0** (auth0.com): after you sign in, the dashboard with a menu down the left side. An application's page has tabs along its top, one of them **Quickstart**.
- **jwt.io**: a box to paste the token into, and beside it the decoded header and payload.

Both policies go on `policies-demo-api` (Days 36–37): API Manager → the API → **Policies** → **Add policy**.

## 1. HTTP Caching: the configuration screen

1. **Add policy** → in the search box type `http` → click **HTTP Caching** (category Quality of service).
2. The **Configure HTTP Caching** screen opens with these defaults:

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

- [Distributed](#tip "Shares the cache across the app's workers or replicas.") and [Persistent Cache](#tip "Keeps the cache through redeploys and restarts. Without it the cache is cleared on redeploy.") are tick boxes; leave both unticked, as in class.
- Class suggestion for the response condition: cache only `200`.

## 2. HTTP Caching: the class's values

On the same screen, change:

| Field | Value |
|---|---|
| HTTP Caching Key | `#[attributes.queryParams.empid]` |
| Entry Time To Live | `60` |
| Advanced options | Apply to specific methods: **GET** |

Also tried as the key: `#[attributes.headers.empid]`.

**Apply** (bottom of the screen). Back on the Policies page, HTTP Caching is in the list. Runtime Manager → the app → **Logs**: `Applied policy http-caching`.

## 3. HTTP Caching: test

1. Postman: method dropdown → **GET**. Address bar: `https://<your-app-endpoint>/policy?empid=1000`. **Send** → `200` at the top right of the response.
2. Click **Send** again several times within 60 seconds.
3. Runtime Manager → the app → **Logs**: look for the flow's start/end loggers.

Expected if caching works: the loggers print [only the first time](#tip "A cached answer is returned by the gateway, so the flow and its loggers do not run.").

Result in class: the loggers printed on every request (1, 2, 3 … 7), so caching did not take effect. Removing the other policies didn't help. Not resolved in class.

Correction: the likely cause is [Postman's no-cache header](#tip "Postman's setting 'Send no-cache header' is on by default, so every request carries Cache-Control: no-cache and the policy skips the cache."). Turn off **Settings** → **Send no-cache header** in Postman (Settings is under the gear icon at the top right of Postman), or test with curl in a terminal:

```bash
curl -i "https://<your-app-endpoint>/policy?empid=1000"
```

Run it twice within 60 seconds; the loggers should print only for the first.

The log warning `The HTTP listener does not define a star in its path…` is [not the cause](#tip "It is about matching the policy to specific resources, not about caching.").

## 4. JWT Validation: the policy screen

1. **Add policy** → search `jwt` → click **JWT Validation** (category Security).
2. On the configure screen, fill in:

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

The other JWT Origin choice is **Bearer authentication header** (`Authorization: Bearer <token>`). The JWKS URL is found in section 8 and filled in in section 9. Set up Auth0 first (keep this tab open, or come back to it).

## 5. Auth0: create the application

1. New browser tab → **auth0.com** → sign up free (the class used a Google account). You land on the dashboard of your dev tenant.
2. Dashboard → **Create Application**. A dialog opens with a name box and a choice of application types.
3. Name: `AP JWT Policy`. Type: [Machine to Machine Applications](#tip "Requests come from a server (for example a mobile app's web server), not a browser page.") → create.
4. The next screen is **Authorize Machine to Machine Application**: pick the API from the dropdown → **Auth0 Management API**.
5. A list of permissions (scopes) appears under it. The class selected all → **Authorize**. The application's page opens.

Careful: a token for the [Management API with all scopes](#tip "Such a token can manage the Auth0 tenant itself. Fine for a throwaway demo tenant only. The Deep dive tab shows the safer setup with your own API.") is for practice only.

## 6. Auth0: get a token in Postman

1. On the application's page → **Quickstart** tab (along the top). It shows ready code in several languages (cURL, C#, Java, Node.js…). Pick **cURL** → copy the code.
2. Postman → **Import** (top of the left sidebar) → paste the cURL into the box → import (without saving). A new request tab opens, already filled in.
3. Check what it holds: method and address bar, the **Headers** tab and the **Body** tab:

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

Expected: `200`, and the response body holds `access_token` (a long JWT), `scope`, `expires_in`, `token_type: Bearer`. Copy the `access_token` value (without the quotes).

## 7. Decode the token on jwt.io

1. New browser tab → **jwt.io** → paste the `access_token` into the token box.
2. The token is coloured in three parts split by dots: header (red), payload (purple), signature (blue). Beside it, the decoded header and payload are shown as JSON:

| Part | What the class saw |
|---|---|
| Header | `alg: RS256`, `typ: JWT`, `kid` |
| `iss` | your tenant domain |
| `sub` | client ID + `@clients` |
| `aud` | domain + `/api/v2/` |
| `iat` | issued at, epoch time |
| `exp` | 24 hours later (tenant default) |
| `scope`, `gty`, `azp` | permissions, grant type, the client ID |

Expected: **Signature Verified** shows on the page.

The class skipped [`kid`](#tip "The key ID. It tells the gateway which key in the JWKS signed the token."). `iat` and `exp` are [epoch time](#tip "A number of seconds. Hover over it on jwt.io to see the date."): hover over the number to see the date.

## 8. Find the JWKS URL

1. Auth0 docs → search `JWKS` → the page gives the endpoint form:

   ```text
   https://<your-tenant>.auth0.com/.well-known/jwks.json
   ```

2. Put your tenant's domain in it and open it in a new browser tab. The browser shows JSON: a `keys` list, each key with `kty: RSA`, `use: sig`, `n`, `e`, `kid`, `x5c`.
3. (Look only) Auth0 dashboard → **Tenant Settings** → **Signing Keys**: buttons to rotate / revoke the signing key, and the list of valid keys.

## 9. Apply and test JWT Validation

1. Back on the JWT Validation configure screen (from section 4) → **JWKS URL**: `https://<your-tenant>.auth0.com/.well-known/jwks.json` → **Apply**. JWT Validation now shows in the Policies list.
2. Postman: a new tab → **GET** `https://<your-app-endpoint>/policy` → **Send**.
3. Then **Headers** tab → add a row: Key `jwt`, Value: the `access_token` → **Send**. Send it once more.

| Request | Expected |
|---|---|
| No `jwt` header | `400 Bad Request` `JWT Token is required` |
| Header `jwt` = the `access_token` | `200` `policy tested successfully` |
| Same token again | `200` |

The same token works until it [expires](#tip "The token lives until exp, 24 hours on this tenant. Get a new one only when it expires.").

## 10. Token reuse in a calling Mule app (explained, not built)

Shown, not built: a Mule app calling this API gets the token once and keeps it in the [Object Store](#tip "A variable dies with each request, so every call would hit the token URL again.") or a cache until it expires.
