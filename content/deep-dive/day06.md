# Day 6 Deep dive: HTTP methods, status codes and HTTPS, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the slides, the drawings and the Postman screens. This page explains the rules underneath, so you can choose the right method and status code yourself instead of memorising a table. It covers what the class only touched: safe and idempotent methods, how to tell 400, 409, 415 and 422 apart, what a gateway really does when it returns 502, 503 or 504, why 401 and 403 are not the same thing, and where HTTPS is set up in Mule. For the exact slides and screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day06.md).

## 1. The problem in one minute

Two teams build APIs for the same bank. Team A returns `200 OK` for everything, with `{"error": "customer not found"}` inside the body when something goes wrong. Team B uses `POST` for every call, including reads.

Now the mobile team has to call both. Their HTTP library treats every 200 as success, so "customer not found" is shown to the user as an empty profile. The company's gateway retries failed calls automatically, but only for methods that are safe to repeat, so it never retries Team B's reads. A monitoring dashboard that counts 5xx responses shows both APIs as perfectly healthy while customers complain.

None of this is a coding bug. Each team broke an agreement that every HTTP tool in the world relies on. **The method and the status code are not decoration. They are how clients, gateways, caches and monitoring tools understand your API without reading its body.** That is why interviewers ask about them before they ask about MuleSoft.

## 2. The idea that makes everything else make sense

The **method** says what the caller wants to do. The **status code** says, in one number, what happened and **whose move it is next**.

- **2xx:** done. Nothing to fix.
- **4xx:** the caller must change something before trying again. Sending the same request again will fail again.
- **5xx:** the caller did nothing wrong. Trying again later may work.

Everything else is detail inside these three. When you choose a code, ask "what should the caller do next?", and the right series follows. Inside the 4xx series, the order in which a server checks a request decides which code comes out:

```mermaid
flowchart TD
  Req[Request arrives] --> Who{Credentials valid?}
  Who -->|missing or wrong| E401[401 Unauthorized]
  Who -->|yes| Allowed{Allowed to do this?}
  Allowed -->|no| E403[403 Forbidden]
  Allowed -->|yes| Valid{Request well formed?}
  Valid -->|no| E4xx["400, 405, 415 or 422"]
  Valid -->|yes| Work["Do the work: 2xx or 5xx"]
```

What follows from it:

- **A 401 means "who are you?", a 403 means "I know who you are, and no".** Authentication comes before permission.
- **Validation errors come after security.** An attacker without credentials should get 401, not a helpful 400 describing your request format.
- **A 5xx can only happen once the request was accepted.** If you return 500 for a missing field, every monitoring tool will think your server is broken and nobody will tell the caller to fix their request.

## 3. Methods: what "safe" and "idempotent" really mean

The class gave each method a job: GET reads, POST creates, PUT replaces, PATCH changes part, DELETE removes ([super-detailed §3](../super-detailed-notes/day06.md#3-http-methods)). The HTTP standard (RFC 9110) adds two properties that explain *why* those jobs fit, and they come up in almost every interview.

### Safe: "calling it changes nothing"

A **safe** method is one the caller expects to be read-only. **GET, HEAD, OPTIONS and TRACE** are safe. Because they are safe:

- Browsers prefetch links with GET, and search engines crawl them.
- Caches and CDNs store GET responses and serve them again.
- Monitoring tools call GET endpoints every minute as health checks.

If your GET quietly writes to the database (say, "GET /orders/12/approve"), all of those tools will approve orders by accident. This is the real reason the convention matters; it isn't style.

### Idempotent: "doing it twice ends the same as doing it once"

A method is **idempotent** if repeating the same request leaves the server in the same state as sending it once. **PUT and DELETE are idempotent**, and so are all the safe methods. **POST is not**. **PATCH is not guaranteed** to be (RFC 5789, which defines PATCH, says so).

- `PUT /employees/102` with a full record: send it five times, employee 102 ends up with exactly that record.
- `DELETE /employees/102`: the first call deletes; the next four find nothing to delete. The state is the same: no employee 102. (The *response* may differ: 204 first, then 404. Idempotent is about the server's state, not identical responses.)
- `POST /employees` five times: five new employees, if nothing stops it.
- `PATCH` with `{"salary": 90000}` is idempotent in effect, but a PATCH like "add 1000 to the salary" is not. That is why PATCH as a method gets no guarantee.

**Why it matters in practice:** networks fail halfway. The client sends a request, the connection drops, and the client doesn't know whether the server did the work. For PUT and DELETE it can just send it again. For POST, a blind retry may create a duplicate order or charge a card twice. Gateways, HTTP libraries and Mule's own retry tools (Until Successful, Day 13) all lean on this: **retrying an idempotent request is safe; retrying a POST needs care**.

Real APIs make POST safe to retry with an **idempotency key**: the client sends a unique ID per operation (often in a header), and the server remembers which IDs it has already processed. Payment APIs do this.

### PUT: "creates if missing" is allowed, not required

The class said PUT replaces a resource, or creates it if it doesn't exist. The standard allows that: if a PUT creates the resource, the server must answer `201 Created`; if it replaces one, `200 OK` or `204 No Content`. But the server decides whether creating through PUT is allowed at all. Many APIs refuse it and return 404 for a PUT to an ID that doesn't exist, because they want IDs to be assigned by the server through POST. Both designs are valid; the API specification says which one yours uses.

### POST and "record already exists"

The class said POST should fail if the record exists. That isn't part of HTTP; it is an API design decision (the super-detailed notes say the same). When you do reject a duplicate, the code that fits best is **`409 Conflict`**: the request is valid, but it clashes with the current state of the server.

## 4. Choosing the right 4xx

The class covered 400, 401, 403, 404, 405 and 415 ([super-detailed §6.5](../super-detailed-notes/day06.md#65-4xx--client-errors)). Three more come up in real APIs and interviews: 406, 409 and 422. Here is how they divide the work.

**`400 Bad Request`**: the request itself is broken. Invalid JSON, a missing required field, a string where a number was expected. The caller must fix the request. This is what MuleSoft's APIkit returns when a request doesn't match the RAML.

**`404 Not Found`**: the thing named in the URL doesn't exist. Either the path is wrong (`/empdetails1`) or the ID is (`/employees/999`).

**`405 Method Not Allowed`**: the resource exists, but not for this method (a POST to a read-only resource). The standard says a 405 response must include an `Allow` header listing the methods that are accepted.

**`406 Not Acceptable`**: the caller asked, with its `Accept` header, for a format you can't produce. For example, `Accept: application/xml` to an API that only returns JSON.

**`409 Conflict`**: the request is fine, but it clashes with the current state. Creating an employee whose ID already exists; updating a record someone else changed in the meantime.

**`415 Unsupported Media Type`**: the body is in a format you don't accept. The `Content-Type` header says XML, but the API only takes JSON. 415 is about the **request body's** format; 406 is about the **response's**.

**`422 Unprocessable Content`**: the body is well-formed and in the right format, but its content makes no sense: an end date before the start date, a salary of minus 500. RFC 9110 defines it as "understood, syntactically correct, but unable to process". Many APIs use plain 400 for this instead. Either is acceptable if the API is consistent; 422 tells the caller "your JSON is fine, your data isn't".

A quick way to decide among 400, 415 and 422 for a bad body:

- Wrong **format** (XML where JSON is expected): **415**.
- Right format, **invalid structure** (missing field, wrong type, broken JSON): **400**.
- Right format and structure, **values that break a rule**: **422** (or 400 if your API doesn't use 422).

## 5. 401 vs 403, precisely

Both are about security, and they're confused in many real APIs.

- **401 Unauthorized** means the request has **no valid credentials**: none were sent, the password is wrong, or the token expired. The name is old and misleading; it really means "unauthenticated". The caller should log in or get a new token and try again. The standard requires a 401 response to include a **`WWW-Authenticate`** header that tells the client how to authenticate, for example `WWW-Authenticate: Basic realm="employees"` or `WWW-Authenticate: Bearer`. That header is what makes a browser show its login pop-up for Basic authentication.
- **403 Forbidden** means the server **knows who you are, and you're not allowed**. Logging in again won't help; the caller needs to be given permission. The class example fits exactly: a consumer allowed to use resource 1 calls resource 2.

Two subtleties interviewers like:

- **Sometimes 404 is the better answer to "not allowed".** If even admitting that a resource exists leaks information (another customer's account number), the standard lets a server answer 404 instead of 403, as if the resource weren't there.
- **API gateways decide most of these before your flow runs.** In MuleSoft, policies applied in API Manager check credentials and limits in front of your app. A request that fails a policy is answered by the gateway; your flow never sees it.

**One more thing about the Authorization section in Postman.** With Basic authentication, Postman sends `Authorization: Basic ` followed by the user name and password joined with a colon and **Base64-encoded**. Base64 is an encoding, not encryption; anyone can decode it. Basic authentication is only acceptable over HTTPS.

## 6. 502, 503 and 504: what the gateway is telling you

These three only make full sense once you picture what sits between a client and your API. In real deployments there's almost always at least one middle box: a load balancer, an API gateway, or a reverse proxy. The client talks to it; it talks to your app. RFC 9110 calls your app the **upstream** (or inbound) server.

```text
Client ──► Gateway / load balancer ──► Your Mule app ──► Database
```

**`502 Bad Gateway`**: the gateway tried to reach your app and got **no usable answer**. Either the reply was broken (not valid HTTP, connection closed halfway), or, with most gateways and load balancers, the connection couldn't even be made because nothing was listening. Typical cause: the app crashed or is restarting.

**`503 Service Unavailable`**: the server **knows it can't handle the request right now**, usually for a short time: it is overloaded, in maintenance, or not ready yet. It can say when to come back with a `Retry-After` header. A 503 can come from your app itself or from the gateway when it has no healthy app instance to send to.

**`504 Gateway Timeout`**: the gateway reached your app, waited, and **gave up** before an answer came. Your app may still be working, and may even finish the job after the client got the 504. This is the class's "gateway waits 100 ms, API takes 150 ms" example. The class first called it a 502 and then said 504; the slide definitions make it **504** ([super-detailed §6.7](../super-detailed-notes/day06.md#67-api-gateway-and-502504)).

How to read them when you are debugging:

- **502:** is the app up? Look at its deploy status and restarts.
- **503:** is it overloaded or deliberately turned away? Look at load, or at the gateway's health checks.
- **504:** what is slow? Look at the app's logs for that request; usually a slow database or a slow downstream API.

**The same thing happens inside your Mule app.** When your app calls another API with an HTTP Request and that API takes too long, your app is now the "gateway". Mule raises a timeout error (Day 12). What status your API returns then is your choice; 504 is the honest one if you're passing on a downstream timeout, and many teams use 502 or 503 for downstream failures in general. Pick one rule and apply it everywhere.

**One trap with 504:** the client got an error, but the work may have happened. If a POST timed out at the gateway, the order may exist. That is idempotency again (Section 3): the client can't safely retry a POST blindly.

## 7. HTTPS: what it actually gives you

The class described HTTPS as encryption in transit ([super-detailed §2](../super-detailed-notes/day06.md#2-http-vs-https)). That's right, and there are two more things it gives you, both just as important:

1. **Encryption:** someone on the network sees scrambled bytes.
2. **Server identity:** the server proves, with a **certificate** signed by an authority the client trusts, that it really is `api.mybank.com`. Without this, an attacker could sit in the middle, pretend to be the bank, and decrypt everything. Encryption with an unproven partner protects nothing.
3. **Integrity:** if anyone changes a byte on the way, the receiver detects it and the connection fails.

The protocol underneath HTTPS is **TLS** (Transport Layer Security; its old name SSL is still used loosely).

**What HTTPS hides and what it doesn't.** The method, path, query parameters, headers and body are all encrypted. The **host name** you connect to is still visible on the network. And everything is decrypted at the other end, as the class said, so the server's logs, the gateway's logs and the browser history can still contain the full URL. **That's why secrets never go in query parameters**, even over HTTPS: URLs get logged everywhere. Put tokens in headers and sensitive data in the body.

### Where HTTPS is set up in Mule

The class showed the **TLS** tab next to General in the Listener configuration ([super-detailed §2.6](../super-detailed-notes/day06.md#26-http-vs-https-in-mulesoft)). That tab holds a **TLS context**, which is where Mule finds its certificates. Two kinds of files go in it:

- **Key store:** *your own* certificate plus its private key. An HTTPS **Listener** needs one, because it has to prove its identity to callers.
- **Trust store:** the certificates of the parties *you* trust. An HTTP **Request** to an HTTPS API uses it to check the other server's certificate. If you leave it empty, Java's default list of public certificate authorities is used, which is enough for calling public APIs.

A Listener on HTTPS looks like this (the file and passwords would come from properties, Day 14):

```xml
<http:listener-config name="HTTPS_Listener_config">
  <http:listener-connection protocol="HTTPS" host="0.0.0.0" port="8082">
    <tls:context>
      <tls:key-store type="pkcs12" path="keystore.p12"
                     alias="mule" password="${keystore.password}"
                     keyPassword="${keystore.keyPassword}" />
    </tls:context>
  </http:listener-connection>
</http:listener-config>
```

A TLS context can also be a separate global element that several configurations share. Where TLS ends depends on the platform: on CloudHub the load balancer usually handles HTTPS for the public side, and on CloudHub 2.0 MuleSoft's networking guide describes "last-mile security" for HTTPS from the load balancer to the app. Day 13 discusses HTTP vs HTTPS between your own layers ([Day 13 §5](../super-detailed-notes/day13.md#5-http-or-https-between-layers)); keystores, truststores and two-way TLS come back in the interview sessions.

## 8. JSON: the traps that bite in real integrations

The class covered JSON's six types and the quoting rules ([super-detailed §7.3](../super-detailed-notes/day06.md#73-data-types-json-accepts)). Four traps come up again and again once real systems exchange it:

- **The type decides the logic, not the look.** `"true"` is a string; in DataWeave, `"true" == true` is false. Day 5's database stored status as `varchar`, so the JSON said `"emp_status": "true"`. A consumer that checks `if (status)` treats the string `"false"` as true in JavaScript, because any non-empty string is truthy there.
- **Large numbers lose digits in JavaScript.** JSON itself has no size limit, but JavaScript stores every number as a 64-bit floating-point value, which is exact only up to 9,007,199,254,740,991. A 19-digit ID sent as a number arrives changed in a browser. Send long IDs, account numbers and card numbers as **strings**. (They are identifiers, not quantities: you never add two account numbers.)
- **Dates have no type, so agree a format.** The class drew `"24/July/2024"`, `"21-Dec-2000"` and `"25-10-2024"`; all are valid strings, and all are different. Real APIs agree one format, almost always ISO 8601: `"2024-07-24"` for a date, `"2024-07-24T10:15:00Z"` or with an offset like `+05:30` for a moment in time. Without a time zone, "10:15" means something different in Hyderabad and in New York.
- **Missing, `null` and `""` are three different things.** A missing key often means "not sent, leave it alone"; `null` means "deliberately empty"; `""` is an empty string. For a PATCH this difference decides whether a field gets cleared or left as it is, so the API specification must say which one means what.

Also worth knowing: **keys are case-sensitive** (`empId` and `empid` are different keys), and **duplicate keys** in one object are not forbidden outright (the JSON standard only says keys should be unique) but behave differently between libraries. Never send them.

## 9. The doubts you will have

### 9.1 If most teams return 200 for everything, why bother?

Because the tools around your API can't read your body. Load balancers, gateways, retry logic, monitoring dashboards and alerting all look only at the status code. With 200 for errors, failures are invisible to them. The class's traffic-rule comparison fits: you may bend the rule, but the road is designed around it.

### 9.2 Should "no results" be 204 or 200 with `[]`?

For a search or a list, **200 with an empty array**. The response has content: the list, which happens to be empty, and clients can loop over it without a special case. **204** means "success, and there is deliberately no body at all", which fits a DELETE or a PUT that returns nothing. A 204 response is not allowed to have a body.

### 9.3 What should a successful POST return?

**`201 Created`**, ideally with a `Location` header pointing to the new resource (`Location: /employees/150`), and often the created record or its ID in the body. If the work is accepted but will finish later (the class's "50,000 employees" example), **`202 Accepted`** is the standard answer, usually with a link the client can check for progress.

### 9.4 Are header names case-sensitive?

Not in HTTP: `Content-Type` and `content-type` are the same header by the standard. But code that reads headers may still be case-sensitive about how it looks them up. Day 7 shows that in Mule, `attributes.headers.'Content-Type'` found nothing while `'content-type'` worked. Write header names in lower case when you read them in Mule.

### 9.5 Query parameter, URI parameter, header or body: where does a value go?

- **Identifies the resource** (which employee): URI parameter, `/employees/120`.
- **Filters, sorts or pages** a collection: query parameter, `?status=active&page=2`.
- **About the request** rather than the data (format, caller, correlation ID, token): header.
- **The data itself** (the new employee's details): body.

Day 10 goes through URI and query parameters in depth ([Day 10 §2](../super-detailed-notes/day10.md#2-uri-parameters)).

### 9.6 Can a GET response be cached? Can a POST response?

GET responses are cacheable by default, and the server controls it with headers such as `Cache-Control`. POST responses are, in practice, not cached. This is one more reason to use GET for reads: you get caching for free if you want it.

### 9.7 Does HTTPS make my API secure?

It protects data on the wire and proves the server's identity. It doesn't check who the caller is, what they're allowed to do, or what they send. You still need authentication (401), authorisation (403), input validation (400/422) and rate limiting. HTTPS is necessary, not sufficient.

## 10. Common misconceptions

- **"PUT always creates if missing."** Allowed by the standard, chosen by the API. Many APIs return 404 instead.
- **"Idempotent means the same response every time."** It means the same *state*. A repeated DELETE can return 404 the second time and still be idempotent.
- **"403 means wrong password."** Wrong or missing credentials are 401. 403 is "known, but not permitted".
- **"502 and 504 are the same."** 502 is a broken or missing answer; 504 is no answer in time.
- **"1xx is for long-running jobs."** 1xx codes are interim responses inside one exchange (`100 Continue`). Accepted-for-later is `202`. The super-detailed notes already flag this ([§6.1](../super-detailed-notes/day06.md#61-1xx--informational)).
- **"HTTPS hides everything."** The host name is visible, and URLs end up in logs at both ends.
- **"Base64 in the Authorization header is encryption."** It's encoding. Anyone can reverse it.

## 11. How real projects do it

### The specification fixes methods and codes before coding

In a MuleSoft project the RAML specification (Design Center) lists every resource, the methods it accepts, the status codes it returns and the body of each. APIkit, with the error handlers it generates, then enforces part of it for you: it answers wrong paths with 404, wrong methods with 405, unsupported content types with 415, requests whose `Accept` can't be met with 406, and requests that don't match the specification with 400. You write the flows for the success codes and your own business errors (409, 422, 404 for "no such employee").

### One error body for the whole organisation

The status code says *what kind* of failure; the body says *what exactly*. Companies define one error format, used by every API, for example:

```json
{
  "code": "EMPLOYEE_EXISTS",
  "message": "An employee with ID 102 already exists",
  "correlationId": "0f6c1d2e-..."
}
```

The `correlationId` lets support find the request in the logs. Never put stack traces, SQL or server names in the body; those help attackers, not callers. Days 15 and 16 build this in Mule ([Day 15 §5](../super-detailed-notes/day15.md#5-the-error-object)).

### HTTPS everywhere outside the laptop

External APIs are always HTTPS. Internal traffic is increasingly HTTPS too, because "inside the network" no longer means "safe". Certificates are issued by the company's security team, kept in a store like Anypoint Secrets Manager or the platform's TLS settings, and renewed before they expire. An expired certificate is one of the most common causes of sudden production outages.

### Rate limits return 429

When an API limits how many calls a client may make, the standard answer to "too many" is **`429 Too Many Requests`** (RFC 6585), often with `Retry-After`. MuleSoft's rate-limiting policies, applied in API Manager, work this way; the class's SLA example (free tier 1,000 calls, premium 10,000) is exactly where it shows up.

## 12. Interview corner

These go beyond the thirteen questions in the super-detailed notes:

1. **Which HTTP methods are safe, and which are idempotent?** Safe: GET, HEAD, OPTIONS, TRACE. Idempotent: those plus PUT and DELETE. POST is neither; PATCH isn't guaranteed to be idempotent.
2. **Why does idempotency matter for integrations?** Because a failed or timed-out call can be retried safely only if repeating it doesn't change the result. POST retries can create duplicates unless you use an idempotency key.
3. **400 vs 415 vs 422?** 415: the body's format isn't accepted. 400: the request is malformed or doesn't match the schema. 422: well-formed and valid in shape, but the values break a business rule.
4. **What status for creating a record that already exists?** 409 Conflict.
5. **What header must a 401 include, and why?** `WWW-Authenticate`, telling the client which authentication scheme to use.
6. **A client gets 504 from the gateway after a POST. Was the order created?** Maybe. The gateway gave up waiting; the API may have finished. Check before retrying, or design the POST with an idempotency key.
7. **Where do you configure HTTPS for a Mule Listener, and what does it need?** In the Listener connection's TLS context; it needs a key store with the server's certificate and private key. An HTTP Request needs a trust store only for certificates that aren't from a public authority.
8. **Why shouldn't a token go in a query parameter, even over HTTPS?** URLs are logged by servers, gateways and browsers, so the token would end up in log files. Headers aren't usually logged in full.

## 13. Try it yourself

1. **See 405.** On your Day 5 Listener, set allowed methods to `GET` and redeploy. Send a POST from Postman. *Expected:* `405 Method Not Allowed`, and the flow's first Logger doesn't print, because the Listener refused the request before the flow started. Then send the GET. *Expected:* it still works.
2. **See what 415 protects you from.** In Postman, send the Day 5 body as raw **XML** instead of JSON: `<empid>120</empid>`. *Expected:* it should still return Ravi, because Postman sets `Content-Type: application/xml`, DataWeave reads the XML, and `payload.empid` finds the `empid` element. Now send `<employee><id>120</id></employee>`. *Expected:* `200 OK` and `[]`: `payload.empid` is null, so nothing matches, and nobody tells the caller why. An API with a RAML that accepts only JSON, behind APIkit, would answer both requests with `415` instead.
3. **Decode Basic authentication.** In Postman's Authorization tab choose Basic Auth, enter `mahesh` / `Mahesh123`, and look at the generated header in the Headers tab (hidden headers). Decode the value after `Basic ` with any Base64 decoder, or in a terminal with `echo 'bWFoZXNoOk1haGVzaDEyMw==' | base64 -d`. *Expected:* `mahesh:Mahesh123`. That's why Basic auth needs HTTPS.

## 14. Where to read more

- The exact slides and Postman screens from class: [super-detailed notes for Day 6](../super-detailed-notes/day06.md), especially [the status codes](../super-detailed-notes/day06.md#6-http-status-codes) and [the class's interview questions](../super-detailed-notes/day06.md#9-interview-questions).
- How these request parts appear inside Mule: [Day 7 §2.4](../super-detailed-notes/day07.md#24-how-http-parts-map-into-the-mule-event).
- URI and query parameters, and strict validation in APIkit: [Day 10 §2](../super-detailed-notes/day10.md#2-uri-parameters) and [Day 10 §5](../super-detailed-notes/day10.md#5-strict-validation-apikit-router).
- What counts as success when *you* call an API: [Day 13 §4](../super-detailed-notes/day13.md#4-response-validator).
- HTTP vs HTTPS between your own layers: [Day 13 §5](../super-detailed-notes/day13.md#5-http-or-https-between-layers).
- Turning failures into the right status code in Mule: [Day 15 Deep dive](../deep-dive/day15.md#52-how-do-i-decide-between-4xx-and-5xx-in-general).
