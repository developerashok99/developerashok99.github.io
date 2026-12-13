# Interview Part 1 Deep dive: web services and HTTP answers, understood

> **How this page differs from the other notes.** The super-detailed notes record the session: the sample résumé line by line, the cover letter, and the instructor's web-services answer file. This page explains the topics behind the answers. For each question it gives an answer you can say in an interview, **why** it is true, **where it shows up in a Mule app**, and the **follow-up question** an interviewer asks next. For the exact résumé and slides from class, follow the links to the [super-detailed notes](../super-detailed-notes/interview-part1.md).

## 1. The problem in one minute

Most candidates can recite "REST is lightweight, SOAP uses XML". Interviewers know that, so they ask a second question: *"Why can REST responses be cached and SOAP ones not?"*, *"Your API got a 504. Whose fault is it?"*, *"Is PUT safe to retry?"*. A memorised table has no answer for the second question. Understanding does.

There is a second trap. Everything you write on your résumé, and everything you name in "tell me about yourself", **becomes a question**. The class made this point about connectors and policies. It works for the fundamentals too: say "I designed REST APIs in RAML" and you will be asked about methods, parameters and status codes in your own API.

So this page does two things:

- For each web-services and HTTP topic, it gives the **one idea** that lets you answer the follow-ups, not only the first question.
- It ties each answer to **something you have built** in this course, so you can say "in my Employee API, …" instead of reciting a definition.

## 2. The one idea: a status code tells the caller who must act

Every HTTP question in this session comes back to one thing: **the response tells the caller what to do next.** 2xx: carry on. 4xx: *you* (the client) must change something before trying again. 5xx: *we* (the server side) have a problem; trying again later may work.

In a Mule API, three different parts answer requests, and each can only produce certain codes. If you know which part produced a code, you know where to look.

```mermaid
flowchart TD
  C[Request arrives] --> G{"Policies pass?"}
  G -->|no| GE["Gateway: 401, 403, 429, 503"]
  G -->|yes| R{"Matches the RAML?"}
  R -->|no| RE["APIkit: 400, 404, 405, 406, 415, 501"]
  R -->|yes| F[Your flow runs]
  F --> FS["Your choice: 200, 201, 409, 500..."]
```

What follows from it:

- **A 401 or 429 never reaches your flow.** The gateway (the policies applied in API Manager) answers first, so your Logger prints nothing. Look in API Manager, not in your flow, when a consumer reports one ([Day 31 Deep dive](../deep-dive/day31.md#2-the-idea-that-makes-everything-else-make-sense)).
- **APIkit's codes mean "the request doesn't fit the contract".** The RAML is the contract, and the APIkit Router checks each request against it before any of your logic runs.
- **Everything else is your decision.** A duplicate customer is 409 only if *your flow* says so. The scaffolded project lets you choose the code by setting one variable (§7.6).

Interviewers love "where would you look if…?" questions. This picture answers most of them.

## 3. API, web service, REST and SOAP, said precisely

### 3.1 API vs web service

The class's short version was "API: without the internet; web service: with the internet". It is easy to remember but not quite right, and an interviewer may push on it. A better answer:

> **An API is any defined way for one piece of software to use another**: the operations it offers, the inputs and outputs, the rules. A Java library has an API; so does an operating system. **A web service is an API offered over a network using web protocols**, usually HTTP. So every web service is an API, but not every API is a web service.

"Network", not "internet": most web services in a company never leave the internal network. Your system APIs run on an intranet or a private CloudHub space and are still web services.

**Likely follow-up:** *"Is a Mule app an API?"* A Mule app that exposes an HTTP Listener with a RAML contract is an API (and a web service). A Mule app that only runs on a Scheduler and moves files has no API; it's an **integration**. Day 2 drew the same line ([Day 2 notes](../super-detailed-notes/day02.md)).

### 3.2 REST: a style with six constraints

REST (**Representational State Transfer**) is an **architectural style**, described by Roy Fielding in 2000. It isn't a protocol and has no specification you can validate against. An API is "RESTful" when it follows the style's constraints:

1. **Client–server.** The client and server are separate and change independently.
2. **Stateless.** Each request carries everything needed to process it (the token, the parameters). The server keeps no session between requests. This is why a CloudHub app with two replicas can send your second request to a different replica and nothing breaks.
3. **Cacheable.** Responses say whether they may be cached, and for how long.
4. **Uniform interface.** Resources are named by URIs, manipulated through representations (JSON, XML), with standard methods (GET, POST, …), and responses are self-descriptive (status code, `Content-Type`).
5. **Layered system.** The client can't tell whether it talks to the server or to something in between: a load balancer, a gateway, a cache.
6. **Code on demand** (optional). The server may send code to run on the client. Almost no API uses this.

You don't need all six in an interview. **Stateless, cacheable, uniform interface, layered** are the four that matter, and each connects to Mule: statelessness is why scaling out works, layering is why a gateway can sit in front of your app unnoticed.

"Representation" is the word people skip. The client never gets the resource itself (a row in a database). It gets a **representation** of it, in a format such as JSON. The same employee can be represented as JSON for one consumer and XML for another; that's what the `Accept` header asks for.

### 3.3 SOAP: a protocol with an envelope

SOAP (originally Simple Object Access Protocol; the 1.2 specification uses just "SOAP") is a **protocol**: a W3C standard that defines the exact message format.

- **The message** is an XML **Envelope** with an optional **Header** (security tokens, transaction IDs, routing) and a mandatory **Body** (the operation's request or response). An error comes back as a **Fault** inside the Body.
- **The contract** is a **WSDL** (Web Services Description Language) file. It describes the data types (in XML Schema), the messages, the **operations** (what the class saw as the drop-down in the Web Service Consumer), how they are carried (the **binding**, usually SOAP over HTTP), and the endpoint address ([Day 41 §4](../super-detailed-notes/day41.md#4-wsdl)).
- **Security** can be in the message itself, through **WS-Security**: signatures and encryption on parts of the XML, plus username or certificate tokens in the Header. That's what "SOAP defines its own security" really means.
- **Two versions** still in use: SOAP 1.1 (`Content-Type: text/xml`, plus a `SOAPAction` header) and SOAP 1.2 (`Content-Type: application/soap+xml`). A service built for one rejects the other's requests, which is a classic first error when consuming a SOAP service.
- **Over HTTP, SOAP 1.1 returns a Fault with status 500.** So with SOAP you read the Fault's code and message, not the HTTP status, to know what went wrong.

### 3.4 REST vs SOAP, with the reasons

The class table had ten rows. Here are the differences that hold up under a follow-up question, each with its reason:

- **Style vs protocol.** REST is a set of constraints; SOAP is a message format standard. *Why it matters:* SOAP tooling can generate clients from the WSDL and validate every message; REST relies on a separate contract (RAML or OAS) that the protocol itself doesn't enforce.
- **Formats.** SOAP is always XML in an envelope. REST can carry any format; JSON is the norm. *Why it matters:* JSON is smaller and maps directly to objects in most languages, so payloads are lighter and easier to read.
- **Addressing.** REST gives every resource its own URI (`/employees/100`) and uses the HTTP method for the action. SOAP usually posts everything to **one endpoint URL** and names the operation inside the body. *Why it matters:* this single difference explains caching (below) and why gateways can apply per-resource rules to REST easily.
- **Caching.** HTTP caches (browsers, CDNs, the HTTP Caching policy) key on the **method and URI**, and only cache **GET** (and HEAD) responses by default, guided by `Cache-Control`, `ETag` and `Last-Modified`. A SOAP call is a **POST** to one URL, so a standard HTTP cache sees "a POST to /service" every time and can't cache it. That's the real meaning of "SOAP has no caching". You *can* cache SOAP results inside your own app, for example with Mule's Cache scope, keyed on the request content.
- **Security.** SOAP has message-level security (WS-Security) that survives passing through intermediaries. REST relies on **transport** security (HTTPS) plus tokens in headers (OAuth 2.0, JWT). For most APIs, HTTPS plus OAuth is enough; WS-Security matters when a signed message must be proven intact after several hops.
- **Errors.** REST uses the HTTP status codes; SOAP uses Faults.
- **Bandwidth.** SOAP messages are larger: the envelope, namespaces and XML closing tags add bytes to every message.

Two rows from the class table are worth dropping. "SOAP cannot make use of REST; REST can make use of SOAP" is not a real difference: they are separate approaches. What *is* true and useful: **a REST API can sit in front of a SOAP service**. That's a very common MuleSoft job: a system API receives JSON over REST, calls the old SOAP service with the Web Service Consumer, and returns JSON ([Day 41](../deep-dive/day41.md)). And "REST uses RAML" is a MuleSoft habit, not part of REST: many REST APIs are described with OAS (Swagger) or nothing at all.

### 3.5 When to choose which

- **Choose REST** for new APIs, mobile and web clients, public APIs, and anything that benefits from caching. This is 90% of MuleSoft work, as the class said.
- **Use SOAP** when the other side already speaks it (banks, insurers, government services, older ERP and CRM systems), when a partner contract requires WS-Security or signed messages, or when the organisation's standards demand a strict, machine-checked contract.

The honest interview answer is: **"You rarely choose SOAP for something new; you meet it when integrating with systems that already use it."** That shows you know the real world.

## 4. Methods: safe, idempotent, and why it matters

### 4.1 The two properties every method has

HTTP (RFC 9110) gives each method two properties:

- **Safe**: the request doesn't change anything on the server. A crawler or a cache can send it freely.
- **Idempotent**: sending the same request **twice has the same effect as sending it once**. The response can differ (the second DELETE may get 404), but the server's state ends up the same.

Here is how the common methods line up:

- **GET**: safe and idempotent. Reads a resource.
- **HEAD**: safe and idempotent. Like GET but returns only the headers (useful to check if something exists, or its size).
- **OPTIONS**: safe and idempotent. Asks which methods are allowed. Browsers send it on their own before some cross-site calls (a "preflight").
- **PUT**: idempotent, not safe. Replaces the whole resource with what you send; creates it if it doesn't exist and the server allows that.
- **DELETE**: idempotent, not safe. Deleting twice leaves it deleted.
- **POST**: neither. Two identical POSTs can create two orders.
- **PATCH**: not safe, and **not idempotent in general**. `{"salary": 5000}` is idempotent; "add 500 to the salary" is not.

### 4.2 Why interviewers care: retries

Networks fail halfway. Your process API sends a request to a system API, the connection drops, and you don't know whether the system API acted on it. **Can you retry?**

- If the request was **GET, PUT or DELETE**, yes: repeating it can't make things worse.
- If it was **POST**, a blind retry can create a duplicate (two payments, two employees).

That's the senior-level answer to "PUT vs POST": **PUT is safe to retry, POST isn't.** It's also why wrapping a POST in Until Successful needs thought (Part 2 covers Until Successful). Real projects make POST retry-safe with an **idempotency key**: the client sends a unique ID per operation (often in a header), and the server remembers IDs it has already processed and returns the first result instead of acting twice. The Object Store is a natural place for those IDs in Mule ([Day 52](../super-detailed-notes/day52.md)).

### 4.3 PUT vs PATCH vs POST, with the Employee API

In the course's Employee API ([Day 23](../super-detailed-notes/day23.md#9-patch-and-get)) the RAML looks roughly like this:

```raml
/employees:
  get:      # list, filtered by query parameters
  post:     # create; the server picks the new ID
  /{employeeId}:
    get:    # one employee
    put:    # replace the whole employee record
    patch:  # change only the fields sent
    delete: # remove
```

- **POST to the collection** (`/employees`) because the **server** assigns the new ID. Answer **201 Created**, ideally with a `Location: /employees/101` header pointing at the new resource.
- **PUT to the item** (`/employees/101`) because the **client** names the resource it is replacing. Fields not sent are gone afterwards, since PUT replaces the whole thing.
- **PATCH to the item** when the client sends only the changed fields. The Employee API used PATCH for this reason ([Day 30](../super-detailed-notes/day30.md)).

APIkit turns each method and path into a flow named like `patch:\employees\(employeeId):<config-name>`. A request whose path exists but whose method isn't in the RAML gets **405** from APIkit before any flow runs.

## 5. Query parameters vs URI parameters

### 5.1 The rule, and why it is the rule

- **URI (path) parameters identify a resource.** `/employees/100` *is* employee 100. Remove the 100 and you are pointing at a different thing (the collection).
- **Query parameters change how you see a collection.** `/employees?department=HR&page=2&size=20` is still the employees collection, filtered, paginated and perhaps sorted.

A quick test: **if leaving the value out still makes sense, it's a query parameter.** `/employees` without `?department` is fine (all departments). `/employees/` without an ID is a different resource. That's the "mandatory vs optional" rule taught in class ([Day 10 §4](../super-detailed-notes/day10.md#4-the-rule-mandatory-vs-optional)).

One correction from class: URI stands for **Uniform** Resource Identifier, not "Unique".

### 5.2 In RAML and in Mule

```raml
/employees:
  get:
    queryParameters:
      department:
        type: string
        required: false
      page:
        type: integer
        default: 1
  /{employeeId}:
    uriParameters:
      employeeId:
        type: integer
    get:
```

In the flow you read them from the attributes:

- `attributes.uriParams.employeeId`
- `attributes.queryParams.department`

Both arrive as **strings**, even when the RAML says `integer`. APIkit has checked that `employeeId` *looks like* an integer, but you still write `attributes.uriParams.employeeId as Number` if you need a number in DataWeave.

### 5.3 What APIkit checks, and what it doesn't

- **A missing required query parameter, or a value of the wrong type** (`page=abc` when the RAML says integer) gets **400** from APIkit.
- **A path that matches no resource** gets **404** from APIkit.
- **Query parameters or headers the RAML doesn't mention are ignored by default.** If you want them rejected with 400, turn on **strict validation** for query parameters and headers on the APIkit Router configuration ([Day 10 §5](../super-detailed-notes/day10.md#5-strict-validation-apikit-router)).

**The follow-up that catches people:** *"Someone calls `/employees/999` and there's no employee 999. What does APIkit return?"* Nothing: the path matches `/{employeeId}`, so APIkit is happy and your GET flow runs. The database returns no row, and **your flow** must set **404**. APIkit's 404 only means "no such path in the RAML".

## 6. Status codes that answer the follow-up

The class's list of codes is in the [super-detailed notes §17](../super-detailed-notes/interview-part1.md#17-http-status-codes). Here are the pairs interviewers use to check you really understand them.

### 6.1 200 vs 201 vs 204

- **200 OK**: success, and the body has the result.
- **201 Created**: something new exists now. Send it from POST (and from a PUT that created rather than replaced). Add a `Location` header.
- **204 No Content**: success, and there's deliberately **no body**. Typical for DELETE, or a PUT where the client doesn't need anything back. A 204 must not have a body.

The class described 204 as "the fetch succeeded but there is nothing to send". For an empty search result, most APIs return **200 with an empty array** instead (`[]`), because the client can loop over it without a special case. Keep 204 for "done, nothing to say".

### 6.2 400 vs 415 vs 422 vs 409

These four all mean "your request is wrong", in different ways:

- **415 Unsupported Media Type**: the **format** is wrong. You sent `Content-Type: application/xml` to an operation whose RAML body allows only `application/json`. APIkit answers this one.
- **400 Bad Request**: the **syntax or shape** is wrong. Broken JSON, a missing required field, a string where the RAML says number. APIkit answers this one too, when the body doesn't match the RAML type.
- **422 Unprocessable Content**: the request is well-formed and matches the schema, but **the values make no sense for the business**: an end date before the start date, an age of 15 on a loan application. Many APIs use 400 for this as well; 422 is the more precise code. Which to use is a team convention. Know both.
- **409 Conflict**: the request is fine, but it **clashes with the current state** of the resource: creating employee 100 when 100 already exists, or updating a record someone else changed first.

### 6.3 401 vs 403

- **401 Unauthorized** really means **unauthenticated**: "I don't know who you are." Missing, wrong or expired credentials. HTTP says a 401 response must include a `WWW-Authenticate` header telling the client how to authenticate. MuleSoft's Client ID Enforcement policy does this: it returns 401 with `WWW-Authenticate`.
- **403 Forbidden**: "I know who you are, and you may not do this." Valid credentials, but not allowed: the wrong scope, an IP address on a blocklist, or a role that can read but not delete.

**The test:** would different credentials help? If yes, 401. If no, the same caller will always be refused, so 403.

### 6.4 404 vs 405 vs 406

- **404**: no such resource (no such path, or no such employee).
- **405 Method Not Allowed**: the path exists, but not with this method (DELETE on a resource whose RAML has only GET).
- **406 Not Acceptable**: the client's `Accept` header asks for a format the API can't produce (`Accept: application/xml` when the RAML only lists JSON responses). APIkit raises this as `APIKIT:NOT_ACCEPTABLE`.

### 6.5 500 vs 501 vs 502 vs 503 vs 504

- **500 Internal Server Error**: something failed inside *your* app that the client can't fix: a DataWeave error, an unhandled exception. It's also what an unhandled error produces by default in Mule.
- **501 Not Implemented**: the server doesn't support this functionality. In APIkit it has a precise meaning: **the method is in the RAML but there is no flow for it**. You see it when the RAML gained an operation and nobody re-scaffolded.
- **502 Bad Gateway**: a gateway or proxy called the next server and got an **invalid response, or no connection at all**.
- **503 Service Unavailable**: the service is temporarily unable to handle requests: overloaded, starting, or deliberately held closed. A good 503 includes `Retry-After`.
- **504 Gateway Timeout**: a gateway or proxy called the next server and got **no answer in time**.

The class described 502 as "the gateway didn't get a response". That's closer to 504. The way to remember them: **502 = the answer was bad (or the connection failed); 504 = the answer was late.**

**In Mule terms:** your process API is a gateway for its system APIs. If the system API is unreachable or replies with garbage, the honest answer to your client is **502**. If the HTTP Request times out (an `HTTP:TIMEOUT` error), it's **504**. Many teams map these two errors explicitly in the error handler instead of letting them come out as 500, so the caller (and the support team) can tell "our bug" from "a system behind us is down" ([Day 12](../super-detailed-notes/day12.md) covers the response timeout).

### 6.6 How a Mule app sets the status code

This answers the student question left open in class ([§16.2](../super-detailed-notes/interview-part1.md#162-student-question-setting-the-status-code-without-the-http-listener)).

The **HTTP Listener** is what sends the HTTP response, so the status code always comes from its settings. But its status code field can be an **expression**, and that's how any component in the flow gets to choose. A project scaffolded from RAML by APIkit is already set up this way:

- The Listener's **Response** status code is `#[vars.httpStatus default 200]`.
- The Listener's **Error Response** status code is `#[vars.httpStatus default 500]`.
- Each generated APIkit error handler sets `httpStatus` (400, 404, 405, 406, 415 or 501) and a message payload.

So to return 409 for a duplicate, you set a variable named `httpStatus` to `409` anywhere in the flow (Set Variable, or a variable in Transform Message). You never touch the Listener. In an error handler, set it before the handler ends. If nothing sets it, success is 200 and an error is 500.

So the precise answer to "can you set the status without configuring the Listener?" is: **the Listener always sends it, but in a scaffolded project you only set a variable; the Listener reads it.** In a hand-built project you configure the Listener's status fields once the same way ([Day 15 Deep dive](../deep-dive/day15.md#4-build-it-with-a-check-after-each-step) builds this by hand).

### 6.7 Why you get 503 locally when Autodiscovery is on

When a Mule app has an **API Autodiscovery** element, the runtime must download the API's policies from API Manager before it lets requests in. MuleSoft's **Gatekeeper** feature keeps the API's listener blocked, answering **503**, until the policies have been retrieved and applied. This stops the API from running unprotected for a few seconds after each start.

In Studio, the runtime can only reach API Manager if you give it the **platform credentials** (`anypoint.platform.client_id` and `anypoint.platform.client_secret`, from Access Management for your environment). Without them, the policies never arrive and every request gets 503.

The class gave two fixes: disable Gatekeeper, or comment out the Autodiscovery element. Both work locally, but understand what each does:

- **Best for testing policies:** give the platform credentials in your Run Configuration (`-Danypoint.platform.client_id=…` and `client_secret`). Then the local app pairs with API Manager and the policies are enforced, as on the server ([Day 35 §8](../super-detailed-notes/day35.md#8-platform-client-id-and-secret)).
- **For local work without policies:** set `anypoint.platform.gatekeeper=disabled` in the Run Configuration. Only on your laptop: on a server, this would let requests through before policies are in place.
- **Commenting out Autodiscovery** removes the pairing entirely. Easy to forget when you commit, and then the deployed app has no policies.

## 7. The opening questions, done honestly

The class spent most of the session on the résumé and the three opening answers ([super-detailed §13](../super-detailed-notes/interview-part1.md#13-the-three-key-opening-questions)). A few points the sample answers don't make explicit:

- **Every noun is a promise.** "Scatter-Gather" in your introduction means "ask me when you used it, how many routes, and what happened when one failed". Before an interview, write a two-line story for each component, connector and policy you name: *the requirement, what you built, one problem you hit*. If you can't write the story, drop the word.
- **Numbers must survive a follow-up.** "40% faster processing" invites "from what to what, and how did you measure it?". Have the before and after (for example, a nightly batch going from 50 minutes to 30 after moving lookups into a cache and running independent calls in parallel) and the tool you measured with (logs with timestamps, Anypoint Monitoring).
- **Use your real versions.** The sample answer says "Mule 4.4 and Studio 7.12", which were current when the class was recorded in 2024. Quote the versions you actually use; an interviewer who knows the current release notices a stale answer.
- **"I don't know, but here is how I'd find out"** beats a guess. Saying how you'd check (the MuleSoft documentation, a quick proof of concept in Studio) shows how you work.
- **The roles-and-responsibilities answer is your SDLC.** Requirement, RAML design and review, implementation, MUnit, code review, Dev → SIT → UAT → Prod, hypercare. If you can walk through it with one real example ("for the loyalty API, the business asked us to change the coupon response, so I…"), it is much stronger than the list.

## 8. Misconceptions to drop

**"An API works without the internet; a web service needs it."**
- *Really:* A web service is an API over a network using web protocols. Internal networks count; most web services never touch the public internet.

**"REST is a protocol."**
- *Really:* REST is an architectural style. HTTP is the protocol it usually runs on.

**"SOAP can't be cached."**
- *Really:* Standard HTTP caches can't cache it, because every call is a POST to one URL. Your app can still cache SOAP results itself.

**"401 and 403 are both 'wrong password'."**
- *Really:* 401 = we don't know who you are (credentials missing or bad). 403 = we know you, and the answer is no.

**"PATCH and PUT are the same, PATCH is just smaller."**
- *Really:* PUT replaces the whole resource and is idempotent. PATCH changes part of it and is not idempotent in general.

**"APIkit returns 404 when the employee doesn't exist."**
- *Really:* APIkit returns 404 only when the *path* isn't in the RAML. A missing record is your flow's job.

**"502 means the gateway got no response."**
- *Really:* 502 is a bad or failed response from upstream; 504 is no response in time.

## 9. Interview corner

These go beyond the questions listed in the super-detailed notes:

1. **Which HTTP methods are idempotent, and why does it matter?** GET, HEAD, OPTIONS, PUT and DELETE. It decides whether a request can be retried safely after a network failure; POST needs an idempotency key to be retried.
2. **What makes an API RESTful?** Following REST's constraints: client–server, stateless, cacheable, uniform interface (resources by URI, standard methods, representations), layered system. Statelessness is what lets you scale out to several replicas.
3. **Why does a CDN or the HTTP Caching policy cache REST but not SOAP responses?** They key on method and URI and cache GET; SOAP is a POST to one URL, with the operation inside the body.
4. **What's in a SOAP message, and how are errors returned?** Envelope, optional Header, Body; errors as a Fault in the Body (with HTTP 500 in SOAP 1.1).
5. **Which status codes does APIkit return on its own?** 400 (bad request), 404 (no such resource path), 405 (method not in RAML), 406 (can't produce the `Accept` type), 415 (unsupported `Content-Type`), 501 (method in RAML but no flow).
6. **How do you return 409 from a Mule flow?** Set `vars.httpStatus` to 409; the scaffolded Listener uses `#[vars.httpStatus default 200]` (and `default 500` for errors).
7. **Your process API gets a timeout calling a system API. What do you return?** 504 Gateway Timeout, mapped from `HTTP:TIMEOUT`; a refused connection or invalid reply is 502.
8. **Why does Studio return 503 for every request after you add Autodiscovery?** Gatekeeper blocks the API until its policies are downloaded, and Studio has no platform credentials to reach API Manager. Add the credentials, or disable Gatekeeper locally.

## 10. Try it yourself

1. **Find who answers.** On your Employee API in Studio, send: a GET to `/api/nothing`, a DELETE to a path that only has GET, a POST with `Content-Type: application/xml`, and a POST with broken JSON. *Expected:* 404, 405, 415 and 400, all from APIkit, and your flow's Logger prints nothing for any of them.
2. **Choose your own code.** In the POST flow, when the employee ID already exists in the database, set a variable `httpStatus` to `409` and a short message as the payload. *Expected:* the same POST sent twice gets 201 (or 200) the first time and 409 the second, with no change to the Listener.
3. **Prove idempotency.** Send the same PUT twice, then the same POST twice, and look at the table. *Expected:* after two PUTs there is one record with the sent values; after two POSTs (without a duplicate check) there are two records. That's the difference you explain in an interview.

## 11. Where to read more

- The session itself (résumé, cover letter, opening answers, the Q&A file): [super-detailed notes for Interview Part 1](../super-detailed-notes/interview-part1.md).
- APIs, web services, REST, SOAP and caching as first taught: [Day 3 §6](../super-detailed-notes/day03.md#6-api-vs-web-service), [§8 Caching](../super-detailed-notes/day03.md#8-caching), [§12 REST vs SOAP](../super-detailed-notes/day03.md#12-rest-vs-soap).
- Methods and status codes: [Day 6 §3](../super-detailed-notes/day06.md#3-http-methods) and [§6](../super-detailed-notes/day06.md#6-http-status-codes).
- URI vs query parameters and strict validation: [Day 10 §2–5](../super-detailed-notes/day10.md#2-uri-parameters).
- Consuming SOAP from Mule: [Day 41 Deep dive](../deep-dive/day41.md).
- Shaping error responses and status codes: [Day 15 Deep dive](../deep-dive/day15.md) and [Day 16 Deep dive](../deep-dive/day16.md).
- Gateway, Gatekeeper and policies: [Day 31 Deep dive](../deep-dive/day31.md) and [Day 35 Deep dive](../deep-dive/day35.md).
- The RAML, policy, error-handling and DataWeave questions: [Interview Part 2 Deep dive](../deep-dive/interview-part2.md).
