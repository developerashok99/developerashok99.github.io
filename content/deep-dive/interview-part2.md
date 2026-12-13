# Interview Part 2 Deep dive: RAML, policies, OAuth, error handling and DataWeave answers, understood

> **How this page differs from the other notes.** The super-detailed notes record the session: the instructor's answer files for RAML, API Manager, error handling and DataWeave, the drawings and the student questions. This page explains the topics behind those answers. For each one it gives an answer you can say, **why** it is true, **what you see in a real Mule app**, and the **follow-up question** that comes next. Every DataWeave result on this page was run on a real DataWeave engine, not written from memory. For the class's own wording, follow the links to the [super-detailed notes](../super-detailed-notes/interview-part2.md).

## 1. The problem in one minute

This session covered the five areas where MuleSoft interviews spend most of their time: RAML, API Manager and policies, OAuth, error handling and DataWeave. In each, the first question is easy and the second is where candidates fall:

- "What is a trait?" is easy. *"A trait and the method both set a description. Which wins?"* isn't.
- "What does Rate Limiting return?" is easy. *"How does the client know when to try again?"* isn't.
- "On Error Continue vs Propagate?" is easy. *"The child flow uses On Error Continue. What does the parent flow's next component receive?"* isn't.
- "What does reduce do?" is easy. *"What does `[] reduce ($$ + $)` return?"* isn't.

Each section below gives the idea that answers the second question, and points to the course day that taught the topic hands-on.

## 2. RAML: reuse, types and security, precisely

### 2.1 Traits, resource types, libraries and fragments in one example

The class definitions are right ([super-detailed §2.2–2.6](../super-detailed-notes/interview-part2.md#22-what-is-a-trait-and-how-do-we-import-a-trait-into-root-raml)). What makes them stick is seeing all four in one small spec:

```raml
#%RAML 1.0
title: Employee API
version: v1
baseUri: https://api.example.com/hr/{version}
uses:
  common: libraries/common.raml        # a library: types, traits, resource types

traits:
  pageable:                             # a trait: method-level, with a parameter
    queryParameters:
      page:  { type: integer, default: 1 }
      size:  { type: integer, default: <<maxSize>> }

/employees:
  type: common.collection               # a resource type, taken from the library
  get:
    is: [ pageable: { maxSize: 50 } ]   # apply the trait with a value
```

What each piece is for:

- **Trait**: a block of method settings (headers, query parameters, responses) that many **methods** share. Applied with `is:`. It can take **parameters** written `<<name>>`, so one trait serves different values.
- **Resource type**: a template for a whole **resource**, including which methods it has. A `collection` type can say "every collection has GET and POST, with these responses". Inside it, `<<resourcePathName>>` is filled in automatically: for `/employees` it becomes `employees`. Methods marked with `?` (`get?:`) in a resource type are only added if the resource declares them.
- **Library**: a file that groups types, traits, resource types and security schemes under one name. Imported with `uses:` and referenced with a dot: `common.collection`.
- **Fragment**: a RAML file that holds **one** piece, with its kind in the first line: `#%RAML 1.0 Trait`, `#%RAML 1.0 DataType`, `#%RAML 1.0 ResourceType`, `#%RAML 1.0 SecurityScheme`, `#%RAML 1.0 NamedExample`, `#%RAML 1.0 Library` and others.

**One clarification on fragments.** The class said libraries and data types can be reused only inside one API spec, and fragments across specs. More precisely, there are two meanings of "fragment":

- In the **RAML specification**, any typed file like the ones above is a fragment, and any spec can `!include` it.
- In **Anypoint Platform**, an *API fragment* is a separate Design Center project that you **publish to Exchange** with a version. Other specs add it as a **dependency**. That's what makes reuse across teams practical: one published, versioned definition instead of copies of a file.

So the honest answer is: **"Any RAML file can be included; publishing it as a fragment to Exchange is what lets other projects depend on one versioned copy."** ([Day 25 Deep dive](../deep-dive/day25.md#2-the-idea-that-makes-everything-else-make-sense) builds one.)

**The follow-up:** *"A trait sets a description and the method sets its own. Which wins?"* The **method's own value**. RAML merges a trait into a method only where the method hasn't defined that property; for collections such as lists of query parameters, the two are merged.

### 2.2 Data types and validation keywords

- **Built-in types**: `string`, `number`, `integer`, `boolean`, `date-only`, `time-only`, `datetime-only`, `datetime`, `file`, `array`, `object`, `nil`, `any`. The class's list missed `datetime-only` (a date and time with no time zone), `nil` and `any`.
- **Object limits**: `minProperties`, `maxProperties`, and `additionalProperties`, whose **default is `true`**. Set it to `false` and a body with an unknown field gets **400** from APIkit ([Day 10 §6](../super-detailed-notes/day10.md#6-restricting-the-body-additionalproperties)).
- **Array limits**: `minItems`, `maxItems`, `uniqueItems` and `items`.

**Correction to the class notes:** the class answer said `additionalItems: false` rejects extra items in an array. **RAML 1.0 has no `additionalItems` facet**; that keyword comes from JSON Schema. In RAML, limit an array with `maxItems`, and say what the items must look like with `items`. (If a RAML points to a JSON Schema file for its body, then JSON Schema's own keywords apply inside that file.)

### 2.3 Optional, null and "either of two shapes"

Three different needs, three different syntaxes. Interviewers like mixing them up:

- **The field may be left out**: add `?` to the name: `middleName?: string`. Or write `required: false`.
- **The field must be present but may be `null`**: a union with `nil`: `middleName: string | nil`. Without it, `"middleName": null` gets **400** from APIkit.
- **The body may be one of two shapes**: a union of two types: `type: EmployeeV1 | EmployeeV2`. Sent data is accepted if it matches either.

Since `?` and `| nil` mean different things, use both if a field may be missing *or* null: `middleName?: string | nil`.

### 2.4 Several formats for one request

List each media type under `body` ([super-detailed §2.18](../super-detailed-notes/interview-part2.md#218-how-do-you-handle-multiple-data-formats-for-the-same-request)). APIkit then accepts both, and answers **415** to any other `Content-Type`. In the flow, branch on `attributes.headers['content-type']` with a Choice router, or write one DataWeave script that works on the parsed payload whatever its format, since DataWeave reads both JSON and XML into the same kind of structure (with XML's extra root element).

### 2.5 securedBy: what wins, and what it actually does

From the RAML 1.0 specification:

- `securedBy` at the **root** applies to every method of every resource.
- On a **resource**, it applies to that resource's methods and **overrides the root**. It does **not** apply to the resource's nested resources.
- On a **method**, it overrides both.
- `null` in the list means "may also be called with no security": `securedBy: [null, oauth_2_0]`.

So the class rule "resource level wins over root" is right, and there is a third level above it: the method.

**The point most candidates miss:** `securedBy` **documents** security; it doesn't **enforce** it. APIkit won't reject a request because it lacks the token your RAML describes. Enforcement is done by the **policies** applied in API Manager. The RAML tells consumers what to send, and the policy makes sure they do. Keep the two in step.

### 2.6 Quick answers

- **Mandatory root node:** `title`. Everything else, including `baseUri` and `version`, is optional.
- **`baseUri` with a version:** `baseUri: https://api.example.com/hr/{version}` is filled from the `version` node. Note it describes where the API lives; your Mule Listener path decides where it really answers.
- **Methods RAML supports:** `get`, `patch`, `put`, `post`, `delete`, `options`, `head`. Seven. (The class slide wrote "HEADS".)
- **The same method twice on one path?** No: a resource's methods are keys in a map, so a second `get:` is a duplicate key. Different paths (a parent and a child resource) each have their own GET.
- **OAS/Swagger:** Swagger was renamed the OpenAPI Specification (OAS) in 2016; Anypoint Platform accepts OAS 2.0 and 3.0 as well as RAML. If you've only used RAML, say so, and say the concepts (types, reusable components, security schemes) carry over.

## 3. Gateway, Autodiscovery and proxies

### 3.1 What Autodiscovery really connects

API Manager **stores** policy configuration. It doesn't sit in the request path. The policies run inside a **gateway**, and for a Mule app that's the **embedded Mule Gateway** inside the runtime that runs your app. Autodiscovery is how the runtime knows which API Manager instance's policies to download:

```xml
<api-gateway:autodiscovery apiId="${api.id}" flowRef="employee-api-main" doc:name="API Autodiscovery" />
```

- **`apiId`**: the API instance ID from API Manager. Keep it in a property file, because each environment's API instance has its own ID.
- **`flowRef`**: the flow whose HTTP Listener receives the API's traffic: the main flow with the APIkit Router, as the class said. Policies are applied to requests entering that flow's source.
- **Platform credentials** (`anypoint.platform.client_id` / `client_secret`): the runtime uses these to call API Manager. On CloudHub you add them as (protected) properties of the app, or the CI/CD pipeline passes them; registering an on-premises server with Runtime Manager writes them into its `wrapper.conf`; in Studio you pass them in the Run Configuration ([Day 35 Deep dive](../deep-dive/day35.md#2-the-idea-that-makes-everything-else-make-sense)).
- **Gatekeeper**: until the policies are downloaded and applied, the API answers **503**. So "Autodiscovery is set but every call gets 503" means the runtime can't reach API Manager or can't apply a policy.

"Unregistered" → "Active" in API Manager, as the class showed, is just API Manager seeing the runtime connect with that API ID.

### 3.2 Gateway vs proxy, in MuleSoft terms

The class answer (gateway = many APIs, proxy = one) is the general industry definition. In MuleSoft, be more concrete:

- **Embedded Mule Gateway (basic endpoint)**: your app *is* the API, and the gateway runs inside it. No extra app, no extra cost. This is what the course used.
- **Proxy**: API Manager generates a small separate Mule app that receives requests, applies the policies, and forwards them to the real implementation. Use it when you **can't change the implementation** (a third-party or non-Mule service), or when you want the policies enforced in a different network zone, such as the DMZ the class described.
- **Flex Gateway**: a separate gateway product that you run (on Linux, Docker or Kubernetes) or that MuleSoft hosts. It can protect **any** HTTP API, Mule or not, with API Manager policies. This is the "one gateway for many APIs" in MuleSoft's own range ([Day 31 Deep dive §4](../deep-dive/day31.md#4-how-to-choose-mule-gateway-or-flex-gateway-proxy-or-basic-endpoint)).

**The follow-up from class:** *"Does the gateway spread load across nodes?"* No, that's a **load balancer's** job. A gateway decides **whether** a request may pass and to **which API**; a load balancer decides **which copy** (replica, worker) of that API gets it. On CloudHub both exist, one after the other.

## 4. Policies, with their exact responses

### 4.1 Identity policies

**Basic Authentication.** MuleSoft has two variants: **Simple** (one username and password set in the policy, so every consumer shares them, as the class described) and **LDAP** (each user checked against a directory, so each has their own). A failure gets **401** with a `WWW-Authenticate: Basic` header.

**Client ID Enforcement.** Each consumer application has its own **client ID and secret**, issued when it requests access to the API in Exchange and the request is approved. The policy reads them, by default, from the `client_id` and `client_secret` **headers** (`#[attributes.headers['client_id']]`), or from a Basic Authorization header if you choose that option. Missing or invalid credentials get **401**. Since each consumer has its own credentials, you can revoke one consumer without affecting the others, and rate limits per consumer become possible (§4.2).

Since both send a secret on every request, both need **HTTPS**. Over plain HTTP, anyone on the network path can read them.

### 4.2 Traffic policies

**Rate Limiting.** One quota for the API: "N requests per time window". Over the limit: **429 Too Many Requests**. With *Expose Headers* on, every response carries `X-Ratelimit-Limit`, `X-Ratelimit-Remaining` and `X-Ratelimit-Reset` (milliseconds until the window resets), so a well-behaved client knows when to try again ([Day 32 Deep dive §4](../deep-dive/day32.md#4-rate-limiting-one-quota-fixed-windows)).

**Rate Limiting – SLA based.** Limits **per consumer**, through **SLA tiers** (Gold: 1,000 per hour, Silver: 100). The consumer's application gets a tier when its access request (its *contract*) is approved. So this policy needs the client ID: it must know **who** is calling to know which limit applies. Wrong credentials: 401. Over the tier's limit: 429, for that consumer only. A student in class was right to name it as a separate policy.

**Spike Control.** Smooths bursts instead of enforcing a contract. A request over the limit **waits** briefly and is retried within the policy a set number of times; only when the attempts run out (or the queue is full) does it get **429**. Two facts make good interview answers: it **counts per instance** (each replica keeps its own count), and MuleSoft says it is **not for quotas**. "Throttling" is the general industry word for this behaviour ([Day 32 Deep dive §6](../deep-dive/day32.md#6-spike-control-wait-a-moment-instead-of-failing)).

**Which one?** Rate Limiting or SLA when you must hold callers to a number (a contract, a cost limit). Spike Control when you want to protect a fragile backend from short bursts without failing callers. Many APIs use both.

### 4.3 HTTP Caching

The student was right to wonder why it sits among security policies: it isn't one. It's a performance policy. It stores responses and answers repeated requests from the cache without calling your app. By default it caches only **GET and HEAD** requests, and the cache key is based on the request **path**. That default is a trap: if two users' requests differ only in a header (a token, a customer ID), they share one cache entry and user B can receive user A's data. Include what identifies the caller in the key, or don't cache personal data ([Day 38 Deep dive §2](../deep-dive/day38.md#2-http-caching-the-idea-and-why-the-class-test-failed)).

### 4.4 Policy order

When several policies apply, the order matters: put the cheap checks that reject the most first. An IP blocklist or Client ID Enforcement before Rate Limiting means unknown callers don't use up the quota. [Day 37 §10](../super-detailed-notes/day37.md#10-order-of-policies) showed the order setting.

## 5. OAuth 2.0 and JWT, precisely

### 5.1 The one-paragraph OAuth answer

> OAuth 2.0 is an **authorization framework** (RFC 6749). A client application gets an **access token** from an **authorization server**, and sends it with each API call, usually as `Authorization: Bearer <token>`. The API (the **resource server**) checks the token and its **scopes** before answering. The point is that the client never needs the user's password, and access can be limited by scope and time and revoked.

That's enough for the first question. The follow-ups are about grant types and validation.

### 5.2 Grant types: what to use today

- **Client credentials**: one server calling another with **no user involved**. The client sends its own ID and secret to the token endpoint. This is the normal choice between your experience API's callers' servers and your API, and between systems in general ([Day 34 Deep dive](../deep-dive/day34.md#3-client-credentials-on-the-wire)).
- **Authorization code**: a **user** logs in at the authorization server and consents; the client receives a one-time code and exchanges it for a token. "Sign in with Google" is this grant.
- **Authorization code with PKCE**: the same, for apps that **can't keep a secret** (mobile and single-page apps). The client proves it started the flow with a one-time random value instead of a secret. The current security best practice (RFC 9700, 2025) requires PKCE for such public clients and recommends it for all ([Day 33 Deep dive §5](../deep-dive/day33.md#5-the-two-safety-pieces-the-class-didnt-cover)).
- **Resource owner password**: the user types their password **into the client app**, which sends it to the token endpoint. **RFC 9700 says this grant must not be used.** The class taught it as "less secure"; in an interview, say it is deprecated and that authorization code with PKCE replaces it ([Day 34 Deep dive §5](../deep-dive/day34.md#5-the-resource-owner-password-grant-and-why-its-gone)).
- **Implicit**: the old browser flow that returned the token in the URL. Also discouraged; authorization code with PKCE replaces it.
- **Refresh token**: not a way to start, but a way to get a **new access token** without asking the user again when the old one expires.

### 5.3 How the API checks a token: two ways

**Ask the authorization server every time (introspection).** MuleSoft's *OpenID Connect OAuth 2.0 Access Token Enforcement* policy works this way: it sends the token to the provider's validation endpoint, which says whether it is valid and which client it belongs to. Accurate (a revoked token fails at once) but **one extra call per request**. The policy only appears once an OpenID Connect client provider is configured in Access Management. MuleSoft's docs list **400** for an invalid token, **401** for unauthorized access or failure to reach the provider, **403** for invalid client application credentials.

**Check the signature locally (JWT Validation).** If the token is a signed **JWT**, the gateway can verify it without asking anyone:

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Auth server
  participant G as Gateway
  participant M as Mule app
  C->>A: Get a token
  A-->>C: Signed JWT
  G->>A: Fetch public keys (JWKS)
  C->>G: Call API with the JWT
  G->>G: Check signature and claims
  G->>M: Forward valid request
```

What follows from it:

- **No call to the authorization server per request.** The keys (the JWKS) are fetched once and cached. That's the class's point about saving one lakh calls a day.
- **The gateway checks claims, not just the signature**: `exp` (not expired), and usually `iss` (the right issuer) and `aud` (meant for this API), plus any custom claim you configure.
- **The price: no instant revocation.** A stolen JWT stays valid until `exp`. That's why access tokens are short-lived (minutes, not days).
- **Responses from MuleSoft's JWT Validation policy:** **400** when no token is sent, **401** when the signature or a claim check fails (an expired token is one of these).

**A correction to the class slide:** it said the policy verifies the signature "using a secret key known only to the API and issuer". That describes **HMAC** signing (for example HS256), where both sides share one secret. With a **JWKS URL**, as in class with Auth0, the issuer signs with its **private** key (for example RS256), and the gateway only ever holds the **public** key. It can check signatures but can't create them, which is safer ([Day 38 Deep dive §4](../deep-dive/day38.md#4-jwt-validation-the-idea-that-makes-it-work)).

### 5.4 OpenID Connect vs OAuth

The class said "the OAuth policy does authorization; OpenID Token Enforcement does authentication and authorization". More precisely:

- **OAuth 2.0** is about **access**: the access token says what the client may do.
- **OpenID Connect** is a layer **on top of** OAuth 2.0 that adds **identity**: an **ID token** (a JWT) that tells the client who the user is and how they logged in. It's how "Sign in with Google" tells the app your name and email.
- The MuleSoft policy with OpenID Connect in its name **validates access tokens** issued by an OpenID Connect provider. The user was **authenticated earlier, at the provider**, when the token was issued. The policy itself doesn't log anyone in.

**Authentication** (who you are) happens at the authorization server, before the token exists. **Authorization** (what you may do) is checked by the gateway, on every request, through the token and its scopes ([Day 33 Deep dive §4](../deep-dive/day33.md#4-authentication-authorization-and-openid-connect)).

## 6. Error handling: the precise version

### 6.1 The model answer, tightened

> "Each flow can have its own error handler with On Error Propagate and On Error Continue scopes, matched by error type in order, with ANY last. For handling around one or a few components I use a Try scope. For everything else, the app has a **global default error handler**, set in the Configuration global element, so every flow without its own handler shapes errors the same way. Business-rule failures are raised deliberately with Raise Error or the Validation module, with custom error types like `APP:INVALID_AGE`, so the handler can return 422 or 400 with a clear message."

One correction to the class notes: the default error handler applies to **flows that don't have their own error handler**, not to "every error in every flow". A flow with its own handler uses that one.

```xml
<configuration defaultErrorHandler-ref="global-error-handler" doc:name="Configuration" />
```

### 6.2 Continue vs Propagate: what the caller receives

The class correction was the important one: **both stop the flow at the failing component.** Neither "carries on" with the next component of the flow that failed. The difference is **what the flow's caller is told**.

```mermaid
flowchart TD
  Err[Child flow fails] --> H{"Child's handler?"}
  H -->|On Error Continue| Ok[Flow Reference succeeds]
  Ok --> Next["Parent continues with handler's payload"]
  H -->|On Error Propagate| Bad[Error raised in parent]
  Bad --> PH{"Parent has a handler?"}
  PH -->|no| Resp["Listener sends error response"]
```

What follows from it:

- **On Error Continue makes the failure look like success** to the caller. The parent's next component receives **whatever payload the handler left**. If the handler set nothing, that's the payload as it stood when the error happened, which may not be what the next component expects. So always set a payload in an On Error Continue that callers will use.
- **On Error Propagate re-raises the error** in the parent, after running the handler's components (logging, a notification). The parent's own handler then gets a chance, matched by the same error type.
- **At the top flow, the caller is the Listener.** Continue → the **Response** section (status 200 unless you set one). Propagate → the **Error Response** section (500 unless you set one).
- **Inside a Try scope, the "caller" is the rest of the flow.** On Error Continue in a Try: the flow carries on **after the Try**. On Error Propagate in a Try: the error goes to the flow's handler. That's why "Try + On Error Continue" is the pattern for "keep going after this step fails" ([Day 16 Deep dive](../deep-dive/day16.md#2-the-idea-that-makes-everything-else-make-sense)).

**The follow-up:** *"Success status code validator vs On Error Continue?"* Different jobs. The HTTP Request's response validator decides **whether a response counts as an error at all** (for example, accept 404 as success). On Error Continue decides **what to do once an error has happened**, for any error type ([Day 13](../super-detailed-notes/day13.md#4-response-validator)).

### 6.3 Sub-flows and private flows

- A **sub-flow** has no source and **no error handling section**. An error inside it is handled by the flow that called it, as if the sub-flow's components were pasted there. To handle it inside, wrap the components in a Try.
- A **private flow** (a flow without a source) **can** have its own error handler. That's why real projects use a private flow when a reusable piece needs its own error behaviour.
- `lookup()` in DataWeave can call a flow but not a sub-flow (§7.4).

### 6.4 For Each, Parallel For Each and Scatter-Gather: who stops when

- **For Each** runs items **one at a time** and **stops at the first failure**; later items don't run. To skip a bad item and continue, put a Try with On Error Continue **inside** the loop ([Day 48 §8](../super-detailed-notes/day48.md#8-a-failing-element)).
- **Parallel For Each** runs items **concurrently**. One item failing doesn't stop the others: every item finishes, and then the scope raises **one combined error** for the failures. MuleSoft's page names it `MULE:COMPOSITE_ROUTING` in most places (one line says `COMPOSITE_ROUTE`). Try + On Error Continue inside it turns failures into results, so the scope succeeds. Its output keeps the **original order** of the items ([Day 49 Deep dive](../deep-dive/day49.md)).
- **Scatter-Gather** runs **routes** concurrently, each with the same input event. If any route fails, the others still finish, and then it raises **`MULE:COMPOSITE_ROUTING`**.

The class answered "how do you know which route failed?" with `payload."0".payload`. That reads route 0's result when **all routes succeeded**: the output is an object `{ "0": message, "1": message, … }`. **After a failure**, look inside the error instead. MuleSoft's docs say the composite routing error's payload has two parts, both keyed by route index:

- `error.errorMessage.payload.failures`: the errors from the routes that failed (each with `errorType` and `description`)
- `error.errorMessage.payload.results`: the messages from the routes that succeeded

A route index appears in only one of them. So in the flow's handler, `error.errorMessage.payload.failures."1".errorType` tells you route 1 failed and why, and the `results` still give you what the other routes returned ([Day 42 §10–11](../super-detailed-notes/day42.md#10-an-error-in-a-route)).

### 6.5 Until Successful vs reconnection

- **Reconnection strategy** is set on a **connector's configuration**. It retries **establishing a connection** when the connector can't connect (the database or FTP server is down). It doesn't retry a request that connected and then failed, such as a timeout, a 500 from the server, or a bad SQL statement ([Day 13 §2](../super-detailed-notes/day13.md#2-reconnection-strategy)).
- **Until Successful** is a **scope**. It re-runs everything inside it when **any** error happens, up to `maxRetries` times, waiting `millisBetweenRetries` between attempts (**default 60,000 ms, one minute**). When it gives up, it raises **`MULE:RETRY_EXHAUSTED`**.

**The follow-ups:**

- *"What's dangerous about Until Successful?"* It retries **every** error, including ones that will never succeed (a 400 because the data is wrong), and it **repeats side effects**: a POST that actually succeeded before the response was lost gets sent again. Wrap only idempotent operations, or make the call idempotent (§4.2 of the [Part 1 Deep dive](../deep-dive/interview-part1.md#42-why-interviewers-care-retries)).
- *"What's the default wait, and why does it matter?"* One minute. Five retries a minute apart can hold a caller's request for five minutes, far beyond any HTTP client's timeout. For a synchronous API, use short waits and few retries.

### 6.6 Raising errors without the Raise Error component

- **Validation module**: `is number`, `is not blank`, `matches regex` and others raise `VALIDATION:*` errors, and you can map them to your own type and message.
- **DataWeave's `fail()`** (from `dw::Runtime`) stops the script with your message:

```dataweave
%dw 2.0
import fail from dw::Runtime
output application/json
---
if (payload.age < 21) fail("Applicant must be 21 to 60") else payload
```

Run on `{"age": 17}`, the script fails with the message `Applicant must be 21 to 60`. In a Mule flow this arrives as a **`MULE:EXPRESSION`** error, so prefer the Validation module or Raise Error when you want a specific error type.

- **Error mapping** on a component turns a connector's error type into yours (`HTTP:NOT_FOUND` → `APP:EMPLOYEE_NOT_FOUND`) ([Day 16 §7](../super-detailed-notes/day16.md#7-error-mapping)).

## 7. DataWeave answers, run on real inputs

Every output below came from running the script on a DataWeave 2.x engine. Run them yourself in the Playground and change the inputs.

### 7.1 reduce

`$` is the item and `$$` the accumulator:

```dataweave
[2, 3] reduce ((item, acc = 4) -> acc + item)    // 9   (4 + 2 + 3)
[2, 3] reduce ($$ + $)                            // 5   (acc starts as 2, item is 3)
[] reduce ($$ + $)                                // null
```

The third line is a classic follow-up: **reducing an empty array without an initial value gives `null`**. With an initial value, it gives the initial value. That's a good reason to always write `acc = 0` (or `[]`, `{}`).

**Array to object**, the second use the class mentioned, with a trap:

```dataweave
// payload:
// [ {"id":1,"name":"Asha","city":"Pune"},
//   {"id":2,"name":"Ravi","city":"Hyd"},
//   {"id":1,"name":"Asha","city":"Mumbai"} ]
payload reduce ((e, acc = {}) -> acc ++ {(e.name): e.city})
// {"Asha": "Pune", "Ravi": "Hyd", "Asha": "Mumbai"}
```

DataWeave objects **can hold the same key twice**, and `++` simply appends. If you meant "last one wins", remove the old key first:

```dataweave
payload reduce ((e, acc = {}) -> (acc - e.name) ++ {(e.name): e.city})
// {"Ravi": "Hyd", "Asha": "Mumbai"}
```

### 7.2 distinctBy

```dataweave
[0,1,2,3,3,2,1,4] distinctBy $          // [0,1,2,3,4]
payload distinctBy $.id                 // on the list above: keeps the first Asha (Pune) and Ravi
```

On an **object**, what you return decides what counts as a duplicate. On `{"a": 5, "a": 5, "b": 6, "c": 5}`:

```dataweave
payload distinctBy ((value, key) -> key)       // {"a": 5, "b": 6, "c": 5}  unique keys
payload distinctBy ((value, key) -> value)     // {"a": 5, "b": 6}          unique values
```

The class example, `(value, key) -> "key": value`, builds the object `{"key": value}` for each pair, so it removes duplicates **by value**, like the second line. On the class's input both give the same answer; on this input they don't. If an interviewer asks for "unique keys", return the key.

### 7.3 Removing keys, and filter vs filterObject

On `{"name": "Asha", "age": 30, "pan": "ABCDE1234F"}`:

```dataweave
payload - "name"                                    // {"age": 30, "pan": "ABCDE1234F"}
payload -- ["name", "pan"]                          // {"age": 30}
payload - "missing"                                 // unchanged, no error
payload filterObject ((v, k) -> k as String != "pan")  // {"name": "Asha", "age": 30}
```

`-` removes one key, `--` removes several. **`filter`** works on arrays and returns an array; **`filterObject`** works on objects and returns an object ([Day 44 Deep dive §7](../deep-dive/day44.md#7-filter-and-filterobject)). In `filterObject`, the key is a `Key`, not a String. Write `k as String` before comparing: on the same input, `filterObject ((v, k) -> k != "pan")` removes **nothing**, because a Key never equals a String, and the script runs without any error to warn you.

### 7.4 lookup

`lookup(flowName, payload, timeoutMillis)` runs a flow from DataWeave and returns **only its payload**. Precise facts from MuleSoft's page:

- It **can't call sub-flows**.
- The called flow receives **only the payload you pass**, not your attributes or variables.
- The timeout defaults to **2000 ms** when the script runs on a CPU_LIGHT or CPU_INTENSIVE thread (the usual case in a Transform Message), and **one minute** on other threads. Past the timeout, an error is raised.
- MuleSoft's current page marks `lookup` as **deprecated** and recommends a **Flow Reference with a target variable**, then reading that variable in DataWeave. DataWeave may run a lookup in parallel with other expressions, or not at all, so it shouldn't have side effects.

So the best interview answer adds: **"I'd use Flow Reference with a target variable instead; lookup is deprecated."**

### 7.5 read and write

```dataweave
// payload is the TEXT  { "message": "Hello world!" }  (text/plain)
read(payload, "application/json")            // {"message": "Hello world!"}
read(payload, "application/json").message    // "Hello world!"
```

```dataweave
// payload is the JSON object {"name": "Asha", "age": 30, "pan": "ABCDE1234F"}
write(payload, "application/json", {indent: false})
// "{\"name\": \"Asha\",\"age\": 30,\"pan\": \"ABCDE1234F\"}"
```

`write` returns a **String**, with the inner quotes escaped once it is itself output as JSON. That's the string the class stored in a database column. The `{indent: false}` writer property keeps it on one line.

**Why the Playground failed in class:** the Playground parses the input pane using the input's MIME type. If the input is set to JSON, the text must already be valid JSON. A JSON object wrapped in outer quotes, with unescaped quotes inside, is not valid JSON, so reading fails before your script runs. Set the input's type to `text/plain` (or escape the inner quotes) and `read` works.

### 7.6 splitBy, flatten, default, isEmpty, skipNullOn

```dataweave
"hello world" splitBy " "        // ["hello", "world"]
"a,b,,c" splitBy ","             // ["a", "b", "", "c"]   empty parts are kept
"abc" splitBy ""                 // ["a", "b", "c"]
[[1,2], [], [3,[4,5]]] then flatten($)   // [1, 2, 3, [4, 5]]   one level only
```

```dataweave
{ full: payload.nick default "XYZ Bank", empty: "" default "x" }
// {"full": "XYZ Bank", "empty": ""}
```

**`default` replaces only `null`** (including a missing field), **not an empty string**. If an empty string should also get the default, test it: `if (isEmpty(payload.nick)) "XYZ Bank" else payload.nick`.

```dataweave
[isEmpty(null), isEmpty(""), isEmpty([]), isEmpty({}), isEmpty("  ")]
// [true, true, true, true, false]
```

A string of spaces is **not** empty. Use `isBlank` from `dw::core::Strings` if spaces should count as empty.

With `output application/json skipNullOn="everywhere"`, the input `{a: null, b: [1, null], c: {d: null}}` becomes `{"b": [1], "c": {}}`. Nulls disappear from arrays too, and an object that held only nulls is left **empty**, not removed.

**"Which DataWeave version?"** Scripts still start with `%dw 2.0`; that's the language level. The engine itself moves with the Mule runtime (the class slide said 2.6; current Mule 4 runtimes ship later 2.x engines). Answer with the runtime you use.

## 8. Misconceptions to drop

**"RAML's `securedBy` protects the API."**
- *Really:* It documents the security. Policies in API Manager enforce it.

**"`additionalItems: false` limits a RAML array."**
- *Really:* RAML 1.0 has no such facet; use `maxItems`.

**"The default error handler catches every error in the app."**
- *Really:* Only in flows that don't have their own error handler.

**"On Error Continue continues the flow."**
- *Really:* The failing flow stops either way. Continue tells the caller "success"; Propagate tells it "error".

**"Spike Control never rejects."**
- *Really:* It rejects with 429 when the retries run out. It delays rejection; it doesn't remove it.

**"The resource owner password grant is fine for our own app."**
- *Really:* RFC 9700 says it must not be used. Use authorization code with PKCE.

**"JWT Validation needs a secret shared with the issuer."**
- *Really:* Only with HMAC signing. With a JWKS URL the gateway holds only the public key.

**"`default` fills in empty values."**
- *Really:* Only `null` and missing values. An empty string stays empty.

## 9. Interview corner

These go beyond the checklist in the super-detailed notes:

1. **A trait and the method define the same scalar property. Which wins?** The method's own value; traits only fill in what the method didn't define (and lists are merged).
2. **Does `securedBy` on `/employees` also secure `/employees/{id}`?** No. Resource-level security schemes don't apply to nested resources; set it on each, or at the root. And either way, the policy is what enforces it.
3. **Why does Rate Limiting – SLA need Client ID Enforcement-style credentials?** It must identify the calling application to look up its contract and tier.
4. **What happens in the first seconds after an autodiscovered app restarts?** Gatekeeper answers 503 until policies are downloaded and applied, so the API is never briefly unprotected.
5. **JWT Validation vs introspection: what do you lose with JWT?** Instant revocation; a stolen token works until it expires, so keep access tokens short-lived.
6. **After a Scatter-Gather fails, how do you get the successful routes' results?** From `error.errorMessage.payload.results`, keyed by route index; the failures are in `.failures`.
7. **What does `[] reduce ($$ + $)` return?** `null`. Give `acc` an initial value to avoid it.
8. **Until Successful's defaults and its exhaustion error?** `millisBetweenRetries` is 60,000 ms; when retries run out it raises `MULE:RETRY_EXHAUSTED`.

## 10. Try it yourself

1. **Continue vs Propagate, measured.** Make a parent flow call a child flow with a Flow Reference; in the child, make an HTTP Request to a port nothing listens on. Give the child an On Error Continue that sets the payload to `"fallback"`, and put a Logger after the Flow Reference in the parent. *Expected:* the parent's Logger prints `fallback` and the caller gets 200. Change it to On Error Propagate. *Expected:* the parent's Logger never runs, and the caller gets the Listener's error response.
2. **Find the failed route.** Build a Scatter-Gather with three routes where the second route (index 1) raises an error (a Raise Error with type `APP:BOOM`). In the flow's error handler, log `error.errorMessage.payload.failures` and `error.errorMessage.payload.results`. *Expected:* failures has key `"1"` with `APP:BOOM`; results has keys `"0"` and `"2"`.
3. **Duplicate keys.** In the Playground, run the two `reduce` scripts from §7.1 on the three-employee list. *Expected:* the first output has `Asha` twice, the second has it once with `Mumbai`.

## 11. Where to read more

- The session's answers, drawings and student questions: [super-detailed notes for Interview Part 2](../super-detailed-notes/interview-part2.md).
- RAML hands-on: [Day 23 Deep dive](../deep-dive/day23.md), [Day 24 Deep dive](../deep-dive/day24.md) (types and reuse), [Day 25 Deep dive](../deep-dive/day25.md) (traits and fragments), [Day 26 Deep dive](../deep-dive/day26.md) (scaffolding and APIkit).
- Gateway and policies: [Day 31 Deep dive](../deep-dive/day31.md), [Day 32 Deep dive](../deep-dive/day32.md), [Day 35 Deep dive](../deep-dive/day35.md), [Day 37 Deep dive](../deep-dive/day37.md), [Day 38 Deep dive](../deep-dive/day38.md).
- OAuth and JWT: [Day 33 Deep dive](../deep-dive/day33.md) and [Day 34 Deep dive](../deep-dive/day34.md).
- Error handling: [Day 15 Deep dive](../deep-dive/day15.md), [Day 16 Deep dive](../deep-dive/day16.md), [Day 42 Deep dive](../deep-dive/day42.md) (Scatter-Gather), [Day 48 Deep dive](../deep-dive/day48.md) and [Day 49 Deep dive](../deep-dive/day49.md) (For Each and Parallel For Each).
- DataWeave: [Day 44 Deep dive](../deep-dive/day44.md), [Day 45 Deep dive](../deep-dive/day45.md) (reduce, distinctBy), [Day 58 Deep dive §7](../deep-dive/day58.md#7-flatten-and-flatmap) (flatten).
- HTTP, REST and status codes: [Interview Part 1 Deep dive](../deep-dive/interview-part1.md).
