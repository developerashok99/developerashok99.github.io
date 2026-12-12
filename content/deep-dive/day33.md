# Day 33 Deep dive: OAuth 2.0 and the authorization code grant, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the hotel analogy, the GeeksforGeeks sign-up demo and the Zomato–Facebook slide, step by step. This page explains the topic. It shows **what actually travels** between browser, app and servers at each step, **why** each odd-looking step exists (the code, the redirect, the secret), the two safety pieces the class didn't mention (`state` and PKCE), and where MuleSoft fits. OAuth details are checked against RFC 6749, RFC 6750 and the OAuth 2.0 Security Best Current Practice (RFC 9700). For the class walkthrough, follow the links to the [super-detailed notes](../super-detailed-notes/day33.md).

## 1. The problem in one minute

Before OAuth, a site that wanted your Gmail contacts asked for your **Gmail password**. It logged in as you, copied the contacts, and kept the password. From then on it could read all your mail, send mail as you, and change your password. You couldn't give it "contacts only", couldn't take access back without changing your password everywhere, and couldn't tell which site had leaked it.

OAuth replaces the password with a **token** that is:

- **limited**: only what you agreed to (the *scope*), for example "name and email";
- **temporary**: it expires, often within an hour;
- **revocable**: you can cancel one app's access without touching your password;
- **issued by the owner of the data**: Google or Facebook give it out, after **you** log in on **their** page.

That's the whole point of Day 33: the client app gets **permission**, never your password.

## 2. The idea that makes everything else make sense

In the authorization code grant there are **two channels**, and everything follows from treating them differently:

- **The front channel** is the user's browser. It's needed because the user has to log in and click "Allow". But anything in the browser can be seen: URLs land in history, logs and the `Referer` header, and browser extensions can read pages.
- **The back channel** is a direct server-to-server HTTPS call from the client's backend to the authorization server. The user's browser never sees it.

So OAuth sends only a **short-lived, single-use, useless-on-its-own code** through the browser, and swaps it for the real token over the back channel, where the client can also prove who it is with its secret.

```mermaid
sequenceDiagram
  participant U as Ramesh's browser
  participant C as Zomato backend
  participant A as Facebook auth server
  participant R as Facebook API
  U->>C: Click "Continue with Facebook"
  C-->>U: Redirect to Facebook with state
  U->>A: Log in and allow
  A-->>U: Redirect back with code
  U->>C: Deliver code and state
  C->>A: Code + client secret
  A-->>C: Access token
  C->>R: GET profile with token
  R-->>C: Name and email only
```

What follows from it:

- **The user's password goes only to Facebook.** Zomato never sees the login page's fields; it only gets redirected back.
- **The code is worthless to a thief who lacks the secret.** Exchanging it needs Zomato's client secret, it expires quickly (RFC 6749 recommends at most 10 minutes) and works only once.
- **The token never touches the browser** in this setup. That's what makes it safer than the old "implicit" grant, which returned the token straight in the browser URL and which current guidance says not to use.
- **`state` ties the answer to the question.** Zomato puts a random value in the redirect, and checks that the same value comes back. Without it, an attacker could make your browser deliver *their* code to Zomato and link your Zomato account to the attacker's Facebook.

## 3. What actually goes over the wire

The class described the steps in words. Here are the real messages, in RFC 6749's shape (values shortened).

**Step 1. Zomato sends the browser to Facebook's authorization endpoint:**

```text
HTTP/1.1 302 Found
Location: https://auth.facebook.example/authorize
  ?response_type=code
  &client_id=zomato-app
  &redirect_uri=https://www.zomato.example/oauth/callback
  &scope=public_profile email
  &state=f1c9a7
```

`response_type=code` is what makes this the *authorization code* grant. The `redirect_uri` must match one Zomato registered in advance, exactly; otherwise an attacker could ask for the code to be sent to their own site.

**Step 2. After login and consent, Facebook sends the browser back:**

```text
HTTP/1.1 302 Found
Location: https://www.zomato.example/oauth/callback?code=SplxlOBeZQQYbYS6WxSbIA&state=f1c9a7
```

**Step 3. Zomato's backend swaps the code for a token (back channel):**

```text
POST /token HTTP/1.1
Host: auth.facebook.example
Authorization: Basic em9tYXRvLWFwcDpzM2NyM3Q=
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=SplxlOBeZQQYbYS6WxSbIA
&redirect_uri=https://www.zomato.example/oauth/callback
```

The `Authorization: Basic` header carries Zomato's client ID and secret (that's `zomato-app:s3cr3t` in Base64). RFC 6749 also allows them in the form body.

**Step 4. The token response:**

```json
{
  "access_token": "2YotnFZFEjr1zCsicMWpAA",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "tGzv3JOkF0XG5Qx2TlKWIA",
  "scope": "public_profile email"
}
```

`expires_in` is in **seconds**: this token lives one hour. The server also sends `Cache-Control: no-store` so nothing on the way keeps a copy.

**Step 5. Calling the API with the token (RFC 6750):**

```text
GET /me?fields=name,email HTTP/1.1
Host: graph.facebook.example
Authorization: Bearer 2YotnFZFEjr1zCsicMWpAA
```

**If the token has expired**, the resource server answers:

```text
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer error="invalid_token", error_description="The access token expired"
```

and if the token is fine but asks for something outside its scope, `403 Forbidden` with `error="insufficient_scope"`. These are the same 401/403 meanings as on [Day 32 §2](../deep-dive/day32.md#2-first-a-correction-400-or-401).

## 4. Authentication, authorization and OpenID Connect

The hotel analogy holds up: checking your ID is **authentication** ("who are you?"); getting the key to room 405 only is **authorization** ("what may you do?").

The part worth getting exactly right for interviews:

- **OAuth 2.0 is about authorization.** The access token says "the holder may read this profile". It doesn't promise **who** is holding it, and the client isn't meant to read it at all; it's for the API.
- **"Sign in with Google" is really OpenID Connect.** OIDC is a thin layer on top of the authorization code flow. The client adds `openid` to the scope, and the token response then also contains an **ID token**: a signed JWT that says who logged in, for which app, and when. That's what lets GeeksforGeeks create your account safely.
- **Using a plain access token as proof of login is a known mistake.** A token issued to another app could be replayed to yours. The ID token is addressed to your app (its `aud` claim), which is what makes it safe to log someone in with.

So in the class demo, the sign-up used **OIDC on top of OAuth's authorization code grant**. Everyday speech calls all of it "OAuth", as the class said; just know the difference when asked.

## 5. The two safety pieces the class didn't cover

### 5.1 `state`

A random value the client creates, keeps in the user's session, sends in step 1 and checks in step 2. If it doesn't match, the client drops the response. It defends against cross-site request forgery on the callback (§2).

### 5.2 PKCE: for apps that can't keep a secret

The class's flow relies on the **client secret** in step 3. A web backend can keep a secret. A **mobile app** or a **single-page app** can't: anything inside an APK or JavaScript can be extracted. Such clients are called **public clients**.

**PKCE** (Proof Key for Code Exchange, RFC 7636, said "pixie") replaces the secret with a one-time proof:

1. The app makes a random `code_verifier` and sends only its hash, `code_challenge`, with `code_challenge_method=S256`, in step 1.
2. In step 3 it sends the original `code_verifier`.
3. The authorization server hashes it and compares. Someone who stole the code doesn't have the verifier, so the code is useless to them.

RFC 9700 says public clients **must** use PKCE, and recommends it for confidential clients too. The OAuth 2.1 draft makes it standard for every authorization code flow. If an interviewer asks "how do mobile apps use the authorization code grant without a secret?", PKCE is the answer.

## 6. The tokens and words, precisely

- **Access token**: what the client sends to the API, in `Authorization: Bearer …`. Anyone holding a bearer token can use it ("bearer" means exactly that), which is why it lives a short time and travels only over HTTPS. It can be an **opaque** random string, which the API must check with the authorization server, or a **JWT**, which the API can check itself with a public key ([Day 34](../deep-dive/day34.md)).
- **Refresh token**: a longer-lived token used to get a new access token without asking the user again. The class said the new token arrives "automatically"; more precisely, **the client** must send the refresh token to the token endpoint (`grant_type=refresh_token&refresh_token=…`) when the access token expires or is about to. Nothing renews by itself. Refresh tokens are sent only to the authorization server, never to APIs. Many servers issue a new refresh token each time (rotation), so a stolen old one stops working.
- **Scope**: a space-separated list of permissions the client asks for (`public_profile email`). The user may grant fewer; the response's `scope` says what was really granted.
- **Redirect URI**: registered in advance; must match exactly. Loose matching (any path on a domain) has led to real token thefts.
- **Client ID** and **client secret**: the client's own identity at the authorization server. The client ID is public (it's in the browser URL); the secret is not.
- **Grant type**: how the client gets the token. RFC 6749 defines four: authorization code, implicit, resource owner password credentials and client credentials, plus `refresh_token` for renewing. Implicit and password are discouraged today; Day 34 covers client credentials and password.

### 6.1 How does the API know the token is valid?

The class showed the resource server asking the authorization server about each token. That's one of two real options:

- **Ask the issuer (introspection, RFC 7662).** The API posts the token to the authorization server's introspection endpoint and gets back whether it's active, its scope and its client. Always up to date, but one extra call per request.
- **Check it locally (JWT).** The token is a signed JWT; the API verifies the signature with the issuer's public key and reads the expiry and scope from it. No call per request, but a token can't be cancelled before it expires. That's Day 34's JWT validation policy.

## 7. Where MuleSoft fits

- **Your Mule API is a resource server.** It receives `Authorization: Bearer …` and needs a policy to check it. On the policy list from [Day 31 §10](../super-detailed-notes/day31.md#10-policy-catalogue): *OAuth 2.0 access token enforcement using Mule OAuth provider*, *OpenID Connect access token enforcement* (for an external identity provider set up as the client provider) and *JWT validation*.
- **The authorization server is a separate product.** Usually the company's identity provider: Okta, Auth0, PingFederate, Microsoft Entra ID. MuleSoft also has an **OAuth 2.0 Provider** module that you deploy as a Mule app if you need a simple authorization server of your own. The detailed and simple notes say the OAuth server "will be in API Manager"; more precisely, **API Manager isn't an authorization server**. It stores policies and can be connected to one as a client provider.
- **Mule is often an OAuth client too.** When your flow calls Salesforce or another OAuth-protected API on behalf of a user, it plays Zomato's role. MuleSoft's connectors and OAuth module handle the code exchange and keep the tokens; Day 34 covers the token-keeping part for server-to-server calls.
- **Which grant does your experience API see?** Whatever the caller used to get its token. Your API only checks the token. A mobile app's backend may have used authorization code with PKCE for a user, while a partner's server used client credentials; the same policy accepts both, as long as the token is valid and has the right scope.

## 8. Misconceptions to drop

**"OAuth is a login protocol."**
- *Really:* It hands out permissions. Login is OpenID Connect's ID token, built on top.

**"The authorization code is a weaker access token."**
- *Really:* It's a one-time voucher that can't call any API. Only the token endpoint accepts it, and only with the client's proof (secret or PKCE).

**"The client secret makes the flow safe for any app."**
- *Really:* Only if the app can hide it. Mobile and browser apps can't; they use PKCE.

**"Refresh happens automatically."**
- *Really:* The client code asks for it. Libraries do it for you, which is why it feels automatic.

**"Consent screen means the user is safe."**
- *Really:* Only if the user reads it. Apps that ask for more scope than they need are a real risk; ask for the minimum.

**"The token tells the API who the user is."**
- *Really:* An opaque token tells the API nothing until it's checked. A JWT access token carries claims, but the API must verify its signature, issuer, audience and expiry before trusting any of them.

## 9. The doubts you will have

### 9.1 Why does the flow go through the browser at all?

Because a person must log in and say "Allow", and that can only happen in front of them. The browser is the only path between the user and both servers.

### 9.2 Why not just return the token in the redirect?

That was the implicit grant. The token ended up in browser history and logs, and the client couldn't prove who it was. RFC 9700 says clients should not use it.

### 9.3 What if the user clicks "Cancel"?

The authorization server redirects back with `error=access_denied` (and the `state`) instead of a code. The client shows a friendly message.

### 9.4 How long should tokens live?

Access tokens: minutes to a few hours (the class's 1–24 hours is the common range; shorter is safer). Refresh tokens: days to months, ideally with rotation. The authorization server decides; `expires_in` tells the client.

### 9.5 Does the client need to understand the token?

No. To the client an access token is an opaque string to pass along. Only the API, the token's audience, has to understand it.

### 9.6 Is the hotel analogy's order always authentication first?

Inside the authorization server, yes: it identifies the user before asking for consent. But the client app and the API never authenticate the user themselves in OAuth; they trust the token the authorization server issued.

### 9.7 How is this different from the Client ID Enforcement policy?

Client ID Enforcement checks the same fixed client ID and secret on every call. OAuth exchanges them once for a token that expires and can carry scopes and a user. Copying a token gives an attacker an hour; copying a client secret gives them access until someone changes it.

## 10. How real projects do it

- **Use a library and the identity provider's SDK.** Nobody hand-writes the redirect and token exchange in production. Libraries handle `state`, PKCE, token storage and refresh.
- **Register exact redirect URIs per environment.** Dev, UAT and prod get separate client registrations, each with its own redirect URI and secret.
- **Ask for the narrowest scope.** Security reviews check that an app asks only for what it uses.
- **Keep tokens out of logs.** Mule apps that log headers must mask `Authorization`; a logged bearer token is a usable credential.
- **Experience APIs check tokens at the gateway.** OAuth or JWT validation is applied in API Manager; the flow reads claims (user, scope) only after the gateway has accepted the token.

## 11. Interview corner

These go beyond the eleven questions in the super-detailed notes:

1. **What is the `state` parameter for?** It binds the authorization response to the request the client sent, protecting the callback from cross-site request forgery. The client generates it, stores it, and rejects responses where it doesn't match.
2. **What is PKCE and who must use it?** Proof Key for Code Exchange: the client sends a hash of a random verifier with the authorization request and the verifier itself with the token request. Public clients (mobile, single-page apps) must use it; it's recommended for all.
3. **Why is the implicit grant discouraged?** It returns the access token in the browser URL, where it can leak, and the client can't authenticate. Use authorization code with PKCE instead.
4. **What is an ID token and how does it differ from an access token?** An OpenID Connect JWT that tells the client who logged in. The access token is for the API and says what may be done.
5. **What should an API return for an expired token?** 401 with `WWW-Authenticate: Bearer error="invalid_token"`. For a valid token without the needed scope, 403 with `insufficient_scope`.
6. **How does a client get a new access token without the user?** It posts `grant_type=refresh_token` with its refresh token (and its own credentials) to the token endpoint.
7. **Opaque token or JWT: how does the API validate each?** Opaque: ask the authorization server (introspection). JWT: verify the signature locally with the issuer's public key and check `exp`, `iss` and `aud`.
8. **Is API Manager an authorization server?** No. It applies policies that check tokens. The tokens come from an identity provider or a deployed Mule OAuth 2.0 Provider app.

## 12. Try it yourself

1. **Watch the flow in your browser.** Open a site with "Continue with Google", open the developer tools' Network tab (keep *Preserve log* on), and sign in. *Expected:* a request to Google's authorization endpoint with `response_type=code`, `client_id`, `redirect_uri`, `scope` (with `openid`) and `state`, then a redirect back to the site carrying `code` and the same `state`. You won't see the token exchange: it happens on the site's server.
2. **Spot the missing piece.** A mobile app's authorization request has `response_type=code`, `client_id`, `redirect_uri` and `scope`, and nothing else. *Expected:* it lacks `state` and PKCE's `code_challenge`. Without PKCE a stolen code can be exchanged by anyone, since the app has no real secret.
3. **Map the actors.** For "a partner portal shows a customer's orders from your Mule experience API, after the customer logs in with the bank's Okta", name the resource owner, client, authorization server and resource server. *Expected:* the customer; the partner portal; Okta; your Mule API behind its OAuth or JWT policy.

## 13. Where to read more

- The class walkthrough and the Zomato–Facebook slide: [Day 33 §5](../super-detailed-notes/day33.md#5-authorization-code-grant--the-flow) and [§5.4 why the code isn't the token](../super-detailed-notes/day33.md#54-why-not-use-the-code-directly-as-the-token).
- The words as taught: [Day 33 §8](../super-detailed-notes/day33.md#8-terminology-details); the hotel analogy: [§3](../super-detailed-notes/day33.md#3-authentication-vs-authorization).
- The other grant types and keeping tokens in Mule: [Day 34's Deep dive](../deep-dive/day34.md).
- JWT validation hands-on with Auth0: [Day 38 §9](../super-detailed-notes/day38.md#9-auth0-as-the-authorization-server).
