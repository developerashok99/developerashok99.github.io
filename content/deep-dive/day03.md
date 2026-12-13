# Day 3 Deep dive: APIs, web services, REST, SOAP and caching, understood

> **How this page differs from the other notes.** The super-detailed notes record the third class: the restaurant analogy, the balance example, the REST and SOAP slides, caching and the environments. This page explains the topic underneath: what makes something an API or a web service, what REST and SOAP really are, how HTTP caching works (and why SOAP misses out), and how to cache safely in Mule. For what was said and drawn in class, follow the links to the [super-detailed notes](../super-detailed-notes/day03.md).

## 1. The problem in one minute

The bank has a balance check in its Android app, its iOS app and its website. Three teams, three technologies. If each one talked to the database in its own way, a change to the balance rules would mean three changes, three releases and three chances to get it wrong.

So the bank publishes **one contract**: "send `GET /accounts/1234/balance` with your token, and you get back `{"acNo": 1234, "balance": 25000}`". Every front end follows it. The team behind the contract can change anything inside, as long as the contract holds.

That contract, and the code that keeps it, is an **API**. Everything on Day 3 (REST vs SOAP, design languages, caching) is about how such contracts are written, carried and made fast.

## 2. API and web service, precisely

**An API is any defined way for one piece of software to use another.** The word says nothing about networks. Some APIs that are not web services:

- the Java `List` interface: your code calls `list.add(x)` inside the same program;
- the operating system's file API: a program calls "open this file";
- a browser's JavaScript APIs, such as `fetch`.

**A web service is an API that is called over a network using web protocols**: HTTP for REST, SOAP messages usually over HTTP. So the class's rule holds: **all web services are APIs, but not all APIs are web services.**

The class drew the line as "internet = web service, private network = API". More precisely, the line is **over a network with web protocols, or not**. A REST service that only works inside the bank's private network is still a web service: it uses HTTP, URLs and status codes exactly like a public one. Whether it's reachable from the internet is a deployment and security choice, not a different kind of thing.

In MuleSoft work the distinction rarely matters in practice: everything you build is a web service, and people call it "an API".

## 3. REST is a style, SOAP is a protocol

### REST: a set of design rules

REST (Representational State Transfer) is an **architectural style**, described by Roy Fielding in 2000. It's a list of constraints, not a message format:

- **Client and server are separate.** The app doesn't know how the server stores data.
- **Stateless:** each request carries everything needed to handle it (including the token). The server keeps no "session memory" between requests. This is what lets you run three copies of an API behind a load balancer: any copy can answer any request.
- **Cacheable:** responses say whether they can be reused, and for how long (§4).
- **Uniform interface:** everything is a **resource** with a URL (`/accounts/1234`), and you act on it with the standard HTTP methods (`GET` reads, `POST` creates, `PUT` replaces, `PATCH` changes part, `DELETE` removes). The data you get back is a **representation** of the resource (JSON, XML…).
- **Layered:** the client can't tell whether it's talking to the real server or to a gateway or cache in front of it.

Because REST is a style, it doesn't fix the data format. JSON is the norm, but XML, CSV or plain text are all allowed; the `Content-Type` header says which one you sent, and the `Accept` header says which one you want back.

### SOAP: a strict message protocol

SOAP is a **protocol** with an exact message shape. Every SOAP message is an XML **envelope**:

```xml
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Header>
    <!-- security token, transaction id ... -->
  </soap:Header>
  <soap:Body>
    <getBalance xmlns="http://bank.example/accounts">
      <acNo>1234</acNo>
    </getBalance>
  </soap:Body>
</soap:Envelope>
```

- **Header:** optional, for things about the message: security, routing, transactions.
- **Body:** the operation and its data.
- **Fault:** on error, the Body holds a `Fault` element with a code and a message, instead of the normal answer.

The **WSDL** file is the contract: which operations exist (`getBalance`, `transferFunds`), the XML schema of each request and response, and where and how to call the service (the binding and the address). Tools read the WSDL and generate the calls for you; Mule's **Web Service Consumer** connector does exactly this.

**WS-Security** is the standard for putting security inside the message Header: a username token, a signature, or encrypted parts of the message. Because the security travels **with the message**, it still holds when the message passes through several systems. That's the precise reason behind the class's "SOAP for high security": REST relies on HTTPS, which protects the connection between two points, plus tokens such as OAuth 2.0. Both can be very secure; SOAP's advantage is message-level security when a message must stay signed or encrypted across hops.

Two class points made precise:

- **"SOAP follows HTTP, SMTP and UDP."** SOAP can be carried by other transports (there are specifications for SMTP and UDP), but in practice it is almost always HTTP POST.
- **"We only consume SOAP."** That's the usual case. Mule can also **expose** a SOAP service: APIkit for SOAP generates the flows from a WSDL, the same way APIkit does from a RAML file for REST. You may meet it when replacing an old SOAP service without changing its callers.

## 4. How HTTP caching works, and why SOAP misses it

The class said "caching is possible with REST, not with SOAP". Here is the mechanism that makes that true.

HTTP has caching built into the protocol (today's standard is RFC 9111). A **cache** can sit in the browser, in the mobile app's HTTP library, in a company proxy, or in an API gateway. It stores responses and reuses them. It decides **what** to reuse from the method and the URL, and **for how long** from the response headers:

```mermaid
sequenceDiagram
  participant App
  participant Cache
  participant API
  App->>Cache: GET /employees?resignedOn=2024-10-15
  Cache->>API: No copy yet, forward the GET
  API-->>Cache: 200, Cache-Control max-age=86400, ETag v1
  Cache-->>App: 200, and keep a copy
  App->>Cache: Same GET an hour later
  Cache-->>App: 200 from the copy, API not called
  Cache->>API: After a day, ask with If-None-Match v1
  API-->>Cache: 304 Not Modified, no body
```

The headers that do the work:

- **`Cache-Control: max-age=86400`**: this response may be reused for 86,400 seconds (one day).
- **`Cache-Control: no-store`**: never keep a copy. Right for balances and personal data.
- **`Cache-Control: no-cache`**: you may keep a copy, but must check with the server before each reuse.
- **`Cache-Control: private`**: only the user's own browser or app may keep it, not a shared cache in between.
- **`ETag: "v1"`**: a version tag for this response. Later the cache asks "has it changed since v1?" with `If-None-Match: "v1"`. If not, the server answers **`304 Not Modified`** with no body. That saves the data transfer and the work of building the response.

**Why SOAP misses all this:** a SOAP call is a **POST** to one URL for every operation. The operation (`getBalance` or `transferFunds`) and its data are hidden in the XML body. HTTP caches key on method and URL, and they don't reuse POST responses in normal practice, because POST usually changes something. So no browser, proxy or gateway will cache a SOAP response for you. SOAP 1.2 does define a way to fetch with GET, but few services use it.

So the precise version is: **SOAP gets no help from HTTP caching. You can still cache SOAP results inside your own application**, which is what the next section is about.

## 5. Caching inside your API: TTL and keys

HTTP caching happens **in front of** your API. Often you also want to cache **inside** it: your API calls a slow back end, and you keep the answer for a while. In Mule you'll use the **Cache** scope (or API Manager's HTTP Caching policy, Day 38). Both store entries in an object store (Day 2 explains object stores).

Three decisions make or break a cache:

### The key: what makes two requests "the same"

By default, Mule's Cache scope uses a SHA-256 hash of the **payload** as the key. For a `GET`, the payload is usually empty, so every request would look the same and get the same answer. Set a **key expression** that includes every input that changes the answer: the query parameters, the path, and the user or client if the answer differs per user.

```text
key = "resigned:" ++ attributes.queryParams.resignedOn
```

**Never cache one user's data under a key that doesn't include the user.** That's how one customer sees another customer's balance.

### The TTL: how long a copy is good for

TTL (time to live) is set on the object store behind the cache (`entryTtl`). Choose it from how often the data changes and how much staleness the business accepts:

- Resigned on a past date (the class example): the answer can't change, so hours or a day is fine.
- A product catalogue updated nightly: until the next update, so a few hours.
- "Resigned as of today", stock levels, balances: seconds, or no cache at all.

### What is never cached

The Cache scope doesn't cache **non-repeatable streams** (data that can be read only once). And by the rules above, you don't cache anything that changes per request, or writes (`POST`, `PUT`, `DELETE`).

Caching is the class's "one way to improve performance". It is also a way to show stale or wrong data. The key and the TTL are where that risk is controlled.

## 6. Environments, a little deeper

The class covered why there are Dev, SIT/QA, UAT, pre-prod, Prod and DR ([super-detailed §13](../super-detailed-notes/day03.md#13-real-time-environments)). Three points the class didn't make:

- **The same build moves through every environment.** You don't rebuild for UAT; you deploy the exact same application file with that environment's property values (Day 14). That way what was tested is what goes live.
- **Lower environments use fake or masked data.** Copying real customer data into Dev or QA is a common audit failure. Test data is made up, or masked (real-looking but not real).
- **DR is measured in two numbers.** **RPO** (recovery point objective) is how much data you can afford to lose, for example "the last 5 minutes". **RTO** (recovery time objective) is how long you can be down, for example "1 hour". The answers decide whether DR is a standby copy (active-passive) or both sites serving traffic all the time (active-active), and what it costs.

In Anypoint Platform, environments are created by an administrator and are of type **Production** or **Sandbox** (plus a Design environment used by Design Center's mocking). Your Dev, QA and UAT are usually Sandbox environments.

## 7. The doubts you will have

### 7.1 Is REST always JSON over HTTPS?

Usually, but neither is required by REST. JSON is the common choice because it's compact and every language reads it. HTTPS isn't optional in practice: anything carrying tokens or personal data must be encrypted in transit.

### 7.2 What does "stateless" mean if the API reads a database?

The **API's server** remembers nothing about the client between requests. The data in the database is a different matter: that's the resource's state, and of course it persists. Stateless means you can send request 2 to a different copy of the API than request 1, and it still works.

### 7.3 Is JSON really lighter than XML?

For the same data, usually yes: XML repeats every field name in a closing tag. But size is rarely what decides it. Compression (gzip) shrinks both a lot. JSON wins mainly because it maps onto objects and arrays in every language, and front ends speak it natively.

### 7.4 Why does SOAP still exist?

Because many important systems were built when it was the standard (banks, insurers, telecoms, SAP and other enterprise products), and they work. SOAP also offers standards REST doesn't have built in: WS-Security, reliable delivery, and a strict, machine-checked contract (WSDL plus XML schema).

### 7.5 Is a RAML or WSDL file the "API"?

No, it's the **contract** of the API. The API is the running thing that keeps the contract. The same RAML can be implemented by a Mule app, a Java app or a mock.

### 7.6 Is GraphQL a kind of REST?

No. GraphQL usually sends every query as a POST to one URL with the query in the body, a bit like SOAP. So it also gets little help from ordinary HTTP caching. It's a different style; you'll meet it rarely in MuleSoft projects.

### 7.7 Where does the cache live if the API runs as several copies?

An in-memory cache lives inside **each copy**, so two copies can hold different answers for a while. A cache backed by a shared persistent store (Object Store v2 on CloudHub) is shared by all copies. Day 38 covers this for the caching policy.

## 8. Common misconceptions

- **"REST is a protocol."** It's a style that uses the HTTP protocol.
- **"A web service must be on the internet."** It must be called over a network with web protocols; private networks count.
- **"SOAP can't be cached."** HTTP caches can't help it; your own application can still cache its results.
- **"SOAP is more secure than REST."** SOAP has message-level security standards built in. A REST API over HTTPS with OAuth 2.0 and good policies is just as secure for most uses.
- **"Caching is only a speed trick."** A wrong key or a long TTL serves stale or someone else's data. It's a correctness decision first.
- **"UAT is more testing by testers."** UAT is the business checking that the requirement is met, and giving sign-off.

## 9. How real projects do it

- **REST with JSON for everything new**, designed first in RAML (or OAS) and published to Exchange.
- **SOAP consumed through the Web Service Consumer connector**, with the WSDL stored in the project. Often a System API wraps the SOAP service, so everyone else sees a simple REST API and only one team deals with XML envelopes.
- **Cache headers set on purpose.** Read endpoints that are safe to cache send `Cache-Control` and `ETag`; anything personal sends `no-store`.
- **Server-side caching with explicit keys and TTLs** in properties, so each environment can tune them, and a way to clear the cache when the source data is corrected.
- **Separate environments with separate credentials**, and production access limited to the deployment team.

## 10. Interview corner

These go beyond the twelve questions in the super-detailed notes:

1. **Is REST a protocol?** No. An architectural style with constraints (client-server, stateless, cacheable, uniform interface, layered). It usually runs over HTTP.
2. **What does stateless buy you?** Any copy of the API can answer any request, so you can add copies behind a load balancer without sticky sessions.
3. **What is in a SOAP message?** An XML Envelope with an optional Header (security, routing) and a Body (the operation and data, or a Fault on error).
4. **What does a WSDL describe?** The operations, the XML schemas of their messages, the binding (protocol and style) and the service address.
5. **Why don't HTTP caches cache SOAP?** Every operation is a POST to the same URL with the operation in the body; caches key on method and URL and don't reuse POST responses.
6. **What do `ETag` and `304` do?** The cache asks "changed since this version?" with `If-None-Match`; if not, the server replies 304 with no body, and the cached copy is reused.
7. **`no-cache` vs `no-store`?** `no-cache` may store but must check with the server before reuse; `no-store` must not store at all.
8. **What's the default key of Mule's Cache scope, and why change it?** A SHA-256 hash of the payload. For GET requests the payload is empty, so you set a key expression with the query or path parameters (and the user, if the answer is per user).

## 11. Try it yourself

1. **Read real cache headers.** Run `curl -sI https://www.google.com` and look for `Cache-Control` and `Expires`. Then try an image or a script file from any big website. *Expected:* the HTML page says `private` or a very short max-age; static files such as images and scripts usually have long max-age values. Pages change; files with a version in their name don't.
2. **Pick the cache policy.** For each endpoint, choose a TTL or "no cache": (a) list of countries; (b) my account balance; (c) employees who resigned on 2024-10-15; (d) today's exchange rate, updated hourly. *Expected:* (a) a day or more; (b) no cache, `no-store`; (c) long, the answer can't change; (d) up to an hour, keyed by currency pair.
3. **Write a SOAP request by hand.** Write the envelope for an operation `getEmployee` with one field `empId` = 105. *Expected:* an `Envelope` with a `Body` holding `<getEmployee><empId>105</empId></getEmployee>`; the Header is optional. Then write the same request as REST. *Expected:* `GET /employees/105`, no body.

## 12. Where to read more

- What was said and drawn in class: [super-detailed notes for Day 3](../super-detailed-notes/day03.md).
- API vs web service in class: [super-detailed §6](../super-detailed-notes/day03.md#6-api-vs-web-service).
- The class's caching example: [super-detailed §8.3](../super-detailed-notes/day03.md#83-api-example--resigned-employees).
- REST and SOAP slides: [super-detailed §9](../super-detailed-notes/day03.md#9-rest) and [§11](../super-detailed-notes/day03.md#11-soap).
- Caching as an API Manager policy: [Day 38 super-detailed §2](../super-detailed-notes/day38.md#2-http-caching--what-it-does) and [Day 38 Deep dive](../deep-dive/day38.md#2-http-caching-the-idea-and-why-the-class-test-failed).
- Object stores, where caches keep their entries: [Day 2 Deep dive §5](../deep-dive/day02.md#5-the-object-store-properly).
- One build, different values per environment: [Day 14 Deep dive](../deep-dive/day14.md#1-the-problem-in-one-minute).
