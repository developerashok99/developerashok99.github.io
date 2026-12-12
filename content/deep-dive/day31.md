# Day 31 Deep dive: API Manager, gateways and your first two policies, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the course check-up, the API Manager screens and the instructor's drawings. This page explains the topic. It says **why** policies live outside your code, **how** a running app finds its policies, and **how to choose** between the options the class put side by side (Flex or Mule Gateway, proxy or basic endpoint, Basic Authentication or Client ID Enforcement). For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day31.md).

## 1. The problem in one minute

Your `hr-employees-sapi` works. It's on CloudHub, and anyone who knows its URL can read employee salaries. The URL will leak: it gets pasted into a ticket, a Postman collection is shared, a consumer passes it to a vendor.

You could write a check at the start of every flow: read a header, compare it with a stored password, raise an error if it's wrong. Now do it in 40 APIs, keep the passwords in 40 property files, and redeploy all 40 when one consumer leaves. Then the security team asks for a request limit as well.

**Policies** solve this by moving the checks out of your code. A policy is a ready-made check (username and password, client ID, request limit, IP list) that you switch on for an API in **API Manager**. It runs in the **gateway** in front of your flow, so a request that fails it never reaches your Listener. You change it in a web page, and the running app picks the change up without a new build or a redeploy.

**Rule of thumb:** business rules ("an employee must be active") belong in your flow. Rules about **who may call and how much** belong in policies.

## 2. The idea that makes everything else make sense

A policy is **defined** in API Manager but **enforced** by the runtime that runs your app. API Manager is a control panel; it never sees your traffic. So the running app has to find its own entry in API Manager and download the policies from there. Everything on Day 31 (the instance ID, Autodiscovery, the platform client ID and secret) exists to make that one link.

```mermaid
flowchart TD
  Spec[Spec in Exchange] --> Inst[API instance created]
  Inst --> Id["Instance ID, e.g. 20120438"]
  Id --> App[App with Autodiscovery]
  App --> Login[Runtime signs in to platform]
  Login --> Pol[Policies downloaded]
  Pol --> Gate[Gateway checks each request]
```

What follows from it:

- **The app needs two things, and they answer different questions.** The platform client ID and secret answer *"is this runtime allowed to talk to my organisation's API Manager?"* The instance ID answers *"which of the hundreds of API instances is mine?"* Without the first, the runtime can't sign in; without the second, it signs in but doesn't know what to download.
- **Status `Unregistered` is normal until the app starts.** API Manager shows `Active` only after a runtime has connected with that instance ID. An instance that stays `Unregistered` after a deploy means the link failed (§7).
- **Policy changes need no redeploy.** The runtime keeps polling API Manager. Apply a policy, wait a short while, and the next request is checked. This is the point of the whole design.
- **Rejected requests leave no trace in your flow.** The gateway answers with 401 or 429 before your Listener runs, so your Logger prints nothing. When a consumer says "your API rejects me", look at API Manager's analytics and the app's log, not at your flow.
- **The app is held closed until its policies are in place.** MuleSoft's *Gatekeeper* feature blocks an autodiscovered API, answering **503**, until the runtime has reached API Manager, downloaded the policies and applied them. The alternative would be a few seconds after each start when the API runs unprotected.

## 3. The words that get mixed up

Day 31 introduced several things that are all called "API" or "client ID". Keep them apart:

- **Exchange asset**: the published specification (RAML or OAS) with its asset version, `1.0.1` in class. It describes the API; it protects nothing.
- **API instance**: an entry in API Manager made from that asset, with its own **instance ID**. Policies, SLA tiers and contracts hang off the instance. One asset can have several instances, for example one per environment, each with a different ID.
- **Mule application**: the deployed code in Runtime Manager. Autodiscovery ties it to exactly one instance.
- **Platform (environment) client ID and secret**: credentials of the **environment** (Access Management → Environments), passed to the runtime as `anypoint.platform.client_id` and `anypoint.platform.client_secret`. They let the runtime talk to the control plane. A consumer never sees them.
- **Consumer client ID and secret**: credentials of a **client application** that wants to call your API. The Client ID Enforcement policy checks these. They come from the **client provider** you chose when creating the instance (Anypoint by default).

The class put the two kinds of client ID next to each other on purpose: they look alike (two random strings) and do completely different jobs. If an interviewer asks "which client ID goes in the deployment properties?", the answer is the **environment's**, never a consumer's. MuleSoft's own setup page advises against using a client application's credentials for this.

## 4. How to choose: Mule Gateway or Flex Gateway, proxy or basic endpoint

### 4.1 Mule Gateway or Flex Gateway

- **Mule Gateway** is not a separate product to install. It is the policy engine built into the Mule runtime, so it protects only Mule apps, and it runs inside the same worker or replica as your app. Nothing extra to install or pay for.
- **Flex Gateway** is a separate gateway you install (on Linux, Docker or Kubernetes) or run in a managed form. It sits in front of any HTTP API, Mule or not, so one team can protect a Spring Boot service and a Mule API with the same policies. Someone has to run it, size it and patch it.

**Choose Mule Gateway when** every API you need to protect is a Mule app, which was the class's case. **Choose Flex Gateway when** you must protect non-Mule APIs too, or the architects want one gateway layer in front of everything. Flex Gateway competes with products such as Kong, Apigee and the cloud providers' gateways; that comparison is an architect's decision about cost and features.

### 4.2 Basic endpoint or proxy

- **Basic endpoint** (*Connect to an existing application*): your app *is* the protected API. Its embedded gateway enforces the policies, linked by Autodiscovery. One app, no extra cost.
- **Proxy**: API Manager deploys a **separate small Mule app** that receives the traffic, applies the policies and forwards the request to your real app. That's a second app with its own vCores.

**Choose a proxy when** you can't or won't change the implementation: it isn't a Mule app, it's an old Mule 3 app, or it belongs to another team and you can't add Autodiscovery to it. **Choose a basic endpoint** for your own Mule 4 apps. The class's rule (proxy only for the outward-facing layer) is one team's habit; the deciding question is really "can I add Autodiscovery to the implementation?"

## 5. Basic Authentication and Client ID Enforcement, side by side

### 5.1 What actually goes over the wire

**Basic Authentication** (the policy is called *Basic Authentication - Simple*; the *LDAP* version checks the user against your directory instead of one fixed user). The consumer joins user and password with a colon, encodes it in Base64 and sends it in one header:

```text
GET /api/employees/101 HTTP/1.1
Host: hr-employees-sapi.example.cloudhub.io
Authorization: Basic bWFoZXNoOm1haGVzaEAxMjM=
```

`bWFoZXNoOm1haGVzaEAxMjM=` is just `mahesh:mahesh@123` in Base64. Anyone can decode it in a second (`echo bWFoZXNoOm1haGVzaEAxMjM= | base64 -d`). That's why Basic Authentication without **HTTPS** gives no protection at all: whoever sees the request has the password.

**Client ID Enforcement.** By default the policy reads two headers:

```text
GET /api/employees/101 HTTP/1.1
Host: hr-employees-sapi.example.cloudhub.io
client_id: 3f6a9c...e21
client_secret: 9B1d...F7
```

The defaults are the expressions `#[attributes.headers['client_id']]` and `#[attributes.headers['client_secret']]`. You can point them elsewhere (a query parameter, other header names), or choose the policy's *HTTP Basic Authentication Header* option, where the consumer sends the client ID and secret as the user and password of a Basic header. The secret expression can also be left empty, so that only the ID is checked; that's weaker, because client IDs are not treated as secret.

**When either check fails**, the gateway answers **401 Unauthorized** with a `WWW-Authenticate` header, and the request goes no further. MuleSoft's pages for both policies list 401 for unauthorized requests, with no separate 400 case for a plain HTTP API. (Day 32 opens with a 400-vs-401 rule that doesn't match this; see [Day 32's Deep dive](../deep-dive/day32.md#2-first-a-correction-400-or-401).)

### 5.2 Where consumer credentials come from

The class said the client provider "generates a client ID and secret for each consumer". The full path, which Day 36 shows hands-on ([Day 36 §9.2](../super-detailed-notes/day36.md#92-where-the-client-id-and-secret-come-from)):

1. The consumer team finds your API in **Exchange** and clicks **Request access**.
2. They pick or create a **client application**. Creating it is what generates the client ID and secret.
3. That request creates a **contract** between their client application and your API instance. You approve it in API Manager (or set approval to automatic).
4. Only now does the policy accept their ID and secret. A valid ID **without a contract** for this API is still rejected.

So the policy doesn't just check that the credentials are real. It checks that this client has a contract with **this** API. That's what gives you per-consumer control: revoke one contract and that one consumer is out, while the others carry on.

### 5.3 The real difference

- **Basic Authentication** identifies a **password**. Everyone who has it looks the same. When the password leaks you must change it and tell every consumer at once.
- **Client ID Enforcement** identifies a **client application**. Analytics show which client made each call, you can revoke one client, and the same client ID later drives per-client limits ([Rate Limiting SLA, Day 32](../deep-dive/day32.md#5-rate-limiting-sla-limits-per-client)).
- **Neither one expires.** Both send the same long-lived secret on every call. If it's copied once, it works until someone changes it. That is the real reason the class preferred OAuth for APIs exposed to the outside: an OAuth access token expires after minutes or hours ([Day 33](../deep-dive/day33.md)).

## 6. Which protection at which layer

The class's layer picture is a good starting point:

- **Experience APIs** (called from outside, by mobile apps, partners, websites): HTTPS always, plus OAuth 2.0 or JWT validation, usually with a rate limit.
- **Process and System APIs** (called by your own APIs): Client ID Enforcement is the common choice, one client application per calling API, so you can see who calls what.
- **Regulated companies** (banks audited by the RBI, healthcare, payments) usually require authentication on every layer, not only the edge.

A gentle correction to "internal APIs need less security, or none". In real networks, "inside" is not a safe place: a compromised laptop or a misconfigured service is already inside. Most companies now expect **some** authentication on every API, even if it's lighter than at the edge. Treat "no policy at all on a System API" as an exception that someone has to sign off, not as the default. And System APIs often sit closest to the sensitive data, which makes them worth protecting.

## 7. When it breaks

**The API instance stays `Unregistered` after the deploy**
- *Why:* The app never connected: Autodiscovery is missing, its API ID doesn't match the instance (the class's YAML still held the old ID `19942054`), or the instance is in a different environment from the app
- *Fix:* Compare the ID in the property file with the one on the API Summary page, and check that both are in the same environment

**The app answers 503 to every request after deploying**
- *Why:* Gatekeeper is holding the API closed because the runtime couldn't reach API Manager or apply a policy. Missing or wrong platform client ID and secret is the usual cause
- *Fix:* Check the `anypoint.platform.client_id` and `anypoint.platform.client_secret` properties and the app log. A wrongly configured policy can also keep it closed until you remove that policy

**The deploy fails because the Autodiscovery API ID can't be resolved**
- *Why:* The `${autodiscovery.id}` key is missing from this environment's property file
- *Fix:* Add the key to every environment's file, with that environment's instance ID ([Day 14 §5](../deep-dive/day14.md#5-when-it-breaks) has the same pattern)

**You applied a policy, but requests without credentials still get through**
- *Why:* The app isn't linked (still `Unregistered`), or the Autodiscovery element points at a different flow from the one with the Listener you're calling
- *Fix:* Point Autodiscovery's flow at the main flow, the one that starts with the HTTP Listener

**A consumer with a valid client ID and secret gets 401**
- *Why:* Their client application has no approved contract with this instance, or they're sending the headers under other names than the policy expects
- *Fix:* Check the contract in API Manager, and compare the header names with the policy's expressions

## 8. The doubts you will have

### 8.1 Why can't I put the policies in my Mule app instead?

You can write checks in a flow, and some teams do for business-specific rules. But then every app has its own copy, changing one needs a redeploy, and nobody outside the dev team can see or audit them. Policies give one place to look, the same behaviour everywhere, and changes without a build.

### 8.2 Does applying a policy restart my app?

No. The runtime downloads the new policy and starts enforcing it on the next requests. That's why the class said applying a policy takes "minutes, even seconds".

### 8.3 Does every environment need its own API instance?

Yes, in practice. An instance belongs to one environment, so dev, UAT and prod each get one, with different IDs. That's why the instance ID belongs in the property file (`autodiscovery.id`) and not typed into the XML: each environment's file holds its own ID.

### 8.4 Can two apps use the same instance ID?

Don't do it. One instance is one API with one set of policies and one set of contracts and statistics. Two different apps on one ID mix all of that. (Several replicas of the **same** app share the ID, which is fine.)

### 8.5 Is the client secret really secret if it goes in a header?

Only over HTTPS. Headers travel in plain text on plain HTTP. On CloudHub 2.0 the app's public endpoint is HTTPS by default ([Day 35 §10.1](../super-detailed-notes/day35.md#101-https-by-default)), so give consumers that URL. And don't put credentials in query parameters if you can avoid it: URLs end up in logs and browser history.

### 8.6 If Client ID Enforcement is better, why does Basic Authentication still exist?

Some consumers (old systems, simple tools) can only send a username and password. And *Basic Authentication - LDAP* lets you check real users against the company directory, which is a different use from a shared password.

### 8.7 What does "client provider: Anypoint" change?

It decides who issues and checks consumer credentials. With the default, Anypoint Platform creates the client applications. An organisation that already uses an identity provider such as Okta or PingFederate can make it the client provider, so client applications and their secrets live there instead. Day 35 touches this ([Day 35 §4.1](../super-detailed-notes/day35.md#41-client-provider)).

### 8.8 Why are rejected requests not in my logs?

Because the gateway answers before your flow starts. Your flow only logs what reaches it. API Manager's analytics count the rejected calls.

## 9. How real projects do it

- **One client application per consumer, per environment.** A partner gets separate credentials for UAT and prod, so a test key can never call production.
- **Credentials are delivered safely.** The consumer generates them themselves through Exchange's Request access, so nobody emails secrets around. If you must send one, use the company's secret-sharing tool, never a chat message.
- **Instance IDs and platform credentials are per environment.** `autodiscovery.id` sits in each environment's property file. The platform client ID and secret are passed at deploy time like `secure.key`, and marked as protected or secure in Runtime Manager ([Day 35 §8.3](../super-detailed-notes/day35.md#83-protecting-a-value)), never committed to Git.
- **Policies are part of the release.** Big teams don't click policies by hand in prod. They script them with API Manager's API or the Anypoint CLI, or apply **automated policies** that cover every API in an environment (for example, one logging or one Client ID Enforcement rule for all APIs).
- **The spec documents the security.** If an API needs `client_id` and `client_secret` headers, the RAML says so with a trait or security scheme, so consumers see it in Exchange before their first 401.
- **Flex Gateway shows up in mixed estates.** Companies with many Spring Boot or Node services next to Mule often protect them all with Flex Gateway, while Mule apps keep the embedded gateway.

## 10. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Where are policies enforced: API Manager or the runtime?** In the runtime (the embedded Mule Gateway, Flex Gateway, or a proxy app). API Manager only stores the configuration, and the runtime downloads it.
2. **What does Gatekeeper do?** It keeps an autodiscovered API closed, answering 503, until its policies have been downloaded and applied, so the API is never briefly unprotected after a start.
3. **The instance shows `Unregistered`. What do you check?** That Autodiscovery's API ID matches the instance, that both are in the same environment, that the referenced flow has the HTTP Listener, and that the platform client ID and secret were passed.
4. **Do you need to redeploy to add a policy?** No. The runtime picks up policy changes from API Manager while running.
5. **What is a contract in API Manager?** The approved link between a consumer's client application and your API instance. Client ID Enforcement (and Rate Limiting SLA) accept a client only if it has one.
6. **Why is Basic Authentication without HTTPS useless?** The header is only Base64, which anyone can decode. Without TLS the password is visible to anyone who can see the traffic.
7. **When would you deploy a proxy instead of using Autodiscovery?** When you can't change the implementation: a non-Mule service, an old Mule 3 app, or an app owned by another team.
8. **Flex Gateway or Mule Gateway for a company that's 90% Mule?** Mule Gateway for the Mule APIs, since it costs nothing extra. Flex Gateway only if the other 10% must be protected the same way, or a single gateway layer is required.

## 11. Try it yourself

1. **Decode a Basic header by hand.** Run `echo bWFoZXNoOm1haGVzaEAxMjM= | base64 -d`. *Expected:* `mahesh:mahesh@123`. That's the proof that Basic Authentication needs HTTPS.
2. **Sort the credentials.** Write down every client ID you've met so far (platform credentials in the deploy properties, the Client ID Enforcement headers, the client provider's applications) and, next to each, who creates it and who sends it. *Expected:* platform credentials come from Access Management and are sent by the runtime. Consumer credentials come from a client application and are sent by the caller in each request.
3. **Plan the layers.** For a mobile banking app → Experience → Process → System → core-banking database, choose a policy for each hop and give a one-line reason. *Expected:* OAuth or JWT validation (plus a rate limit) at the edge, and Client ID Enforcement with one client application per calling API on the internal hops.

## 12. Where to read more

- The API Manager screens, instance ID and Autodiscovery setup from class: [Day 31 §9](../super-detailed-notes/day31.md#9-how-api-manager-and-runtime-manager-communicate).
- Gateways and the proxy choice as taught: [Day 31 §7](../super-detailed-notes/day31.md#7-gateways) and [§8](../super-detailed-notes/day31.md#8-proxy-vs-basic-endpoint).
- The policy list shown on screen: [Day 31 §10](../super-detailed-notes/day31.md#10-policy-catalogue).
- Doing it for real: creating the instance and deploying ([Day 35 §5](../super-detailed-notes/day35.md#5-api-autodiscovery), [§8](../super-detailed-notes/day35.md#8-platform-client-id-and-secret)), then Basic Authentication and Client ID Enforcement hands-on ([Day 36 §7](../super-detailed-notes/day36.md#7-basic-authentication--simple), [§9](../super-detailed-notes/day36.md#9-client-id-enforcement)).
- The next policies: [Day 32's Deep dive](../deep-dive/day32.md).
