# Day 13 Deep dive: reconnection, retries and the response validator, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the mobile-signal story, the Salesforce source, the validator demo with its exact errors. This page explains the topic: which failure each setting really handles, what MuleSoft documents about reconnection on the HTTP Request (it differs from what the class said), what the default validator does, and what happens to requests when an app is full. It also covers failures with their fixes, real-project practice and Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day13.md).

## 1. The problem in one minute

Your weather API calls OpenWeatherMap thousands of times a day. Most calls are fine. A few go wrong, and they go wrong in **different ways**:

- the connection can't be opened at all, for a moment or for an hour;
- the connection opens, but no answer comes back in time;
- an answer comes back, but it says 404 or 503.

Each of these needs a different response from you, and Mule has a different setting for each. The class covered two of them (reconnection strategy and response validator), and Day 12 covered the timeout. The common mistake is to reach for the wrong one, for example a reconnection strategy to fix 503s. It does nothing for 503s, and on the HTTP Request it does less than the class suggested.

## 2. The idea that makes everything else make sense

Follow one HTTP Request from start to finish and ask, at each point, "what can go wrong here, and which setting decides what happens?"

```mermaid
flowchart TD
  Send["HTTP Request starts"] --> Reach{"Host reachable?"}
  Reach -->|no| Conn["HTTP:CONNECTIVITY"]
  Reach -->|yes| Time{"Answer in time?"}
  Time -->|no| TO["HTTP:TIMEOUT"]
  Time -->|yes| Val{"Validator accepts status?"}
  Val -->|no| Err["HTTP:NOT_FOUND and others"]
  Val -->|yes| Next["Flow continues"]
```

What follows from it:

- **Three separate gates, three separate settings.** Reaching the host is about connectivity. Waiting is the response timeout (Day 12). Judging the status code is the response validator.
- **The validator only runs if an answer arrived.** A timeout or a connection failure never reaches it, so no validator setting can turn them into success.
- **A 404 or 503 is a successful conversation with bad news.** The network worked. Retrying the *connection* is pointless; whether retrying the *call* helps depends on the status (a 503 may clear in a minute, a 404 won't).
- **Every "no" ends as an error** that your error handling (Day 15) turns into a response for your consumer.

## 3. Reconnection strategy: what it really covers

### The idea, as taught

A connector that talks to another system over a network holds a **connection**. Networks blink. A reconnection strategy says: if the connection can't be made, try again a few times before giving up. The three options:

- **None** (the default): fail at once with a connectivity error.
- **Standard** (`reconnect`): try again a set number of times at a set interval. Defaults: **frequency 2,000 ms, count 2**. The first, normal attempt isn't counted, so count 3 means up to four tries.
- **Forever** (`reconnect-forever`): keep trying at the interval for as long as the app runs.

It's set on the connector's configuration (Connection tab) or on one operation, and the class's rule for choosing is sound: **Standard where someone is waiting, Forever only where no one is**, such as a source that polls Salesforce for new records ([§2.6](../super-detailed-notes/day13.md#26-when-forever-is-acceptable--source-connectors)).

There is also a **Fails deployment** option (`failsDeployment`, off by default). When it's on, Mule tests the connection while deploying and refuses to deploy if the test still fails after the strategy is used up. That's useful for a database your app can't work without: better a failed deploy than an app that looks healthy and fails every request.

### What MuleSoft documents for the HTTP Request

The class presented reconnection as *the* answer to network glitches on the HTTP Request, and called it mandatory there. MuleSoft's HTTP Request documentation says something different, in so many words: **the HTTP Request operation does not use the reconnection strategy for retries.** The reconnection mechanism re-establishes a connector's *connection* after a connection error, and the documentation states that it doesn't affect the connections the HTTP Request opens to the HTTP service. So a reconnection strategy on your weather call won't repeat a call that failed.

For HTTP calls, MuleSoft documents two retry mechanisms instead:

- **The built-in retry.** If the server closes the connection unexpectedly, the HTTP Request automatically retries **idempotent** methods (GET, PUT, DELETE, HEAD, OPTIONS, TRACE) three times. The count is the system property `mule.http.client.maxRetries` (0 turns it off). POST isn't retried by default, because sending it twice could create something twice.
- **The Until Successful scope.** Wrap the Request in it and set **Max retries** and **Milliseconds between retries** (the latter defaults to 60,000 ms, one minute, far too long for a user-facing API). When every attempt fails, the error is `MULE:RETRY_EXHAUSTED`.

```xml
<until-successful maxRetries="3" millisBetweenRetries="2000">
  <http:request method="GET" config-ref="HTTP_Request_configuration_openweather"
      path="/data/2.5/weather"/>
</until-successful>
```

So the class's *idea* is right: small glitches should be retried, a little, with a gap, and never forever while someone waits. For the HTTP Request, the tool that does it is Until Successful (plus the built-in retry), not the reconnection setting. Reconnection strategies remain the right tool for connectors that hold real connections, above all **sources**: an FTP or Salesforce listener, a JMS consumer, a database connection pool.

### What a retry can't fix

Reconnection and Until Successful buy you time against **short** problems. They don't help with:

- **Long outages.** Three tries two seconds apart can't outlast an hour-long outage. The consumer should get a clear error quickly, which the class also stressed.
- **Permanent answers.** A 400 or 404 will be the same on every retry. Retrying only adds delay.
- **Unsafe repeats.** A POST that timed out may have succeeded. Retrying it blindly may charge a card twice.

## 4. The response validator

### The default, exactly

With no validator configured, the HTTP Request raises an error when the status code is **400 or above**. Everything below 400 counts as success: 2xx, and 3xx too. (The class said only the 200 series; the notes were corrected to this.) You rarely see a 3xx anyway, because the Request configuration's **Follow redirects** is on by default: Mule follows the redirect and hands you the final response.

When the status is 400 or above, the error type names the status: `HTTP:BAD_REQUEST` (400), `HTTP:UNAUTHORIZED` (401), `HTTP:FORBIDDEN` (403), `HTTP:NOT_FOUND` (404), `HTTP:TOO_MANY_REQUESTS` (429), `HTTP:INTERNAL_SERVER_ERROR` (500), `HTTP:SERVICE_UNAVAILABLE` (503), `HTTP:GATEWAY_TIMEOUT` (504), and so on. That naming is what lets Day 15's error handlers catch "not found" separately from "server down".

### The two validators

- **Success status code validator:** the codes you list are success. **Every other code is an error**, including 2xx codes you forgot to list.
- **Failure status code validator:** the codes you list are errors. **Every other code is success**, including 4xx codes you didn't list.

Values are comma-separated, and `..` makes a range: `200,201`, `200..299,404`, `400..499`.

Both validators can be set on the operation (Response section) or on the Request configuration (Settings), with the operation's winning, the same pattern as the timeout.

### What the class demo really showed

The demo is a neat test of the "only those" rule ([§4.3](../super-detailed-notes/day13.md#43-demonstration)):

1. Success validator with `200,400`, then a city that doesn't exist. OpenWeatherMap answered 404, which isn't in the list, so the call still failed:
   `HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).`
   Listing 400 doesn't cover 404. Codes are exact, not families.
2. With the 4xx range added (`400..499`), the 404 counted as success and the flow went on, straight into the Transform, which failed with `You called the function '-' with these arguments`, because a 404 body has no `main`.

The second step is the real lesson: **when you accept an error status as success, the next step must expect an error body.** Accepting 404 is only half the job; the other half is a Choice router that checks `attributes.statusCode` and builds a different response for "city not found".

### When to change the validator at all

Rarely, and on purpose:

- **"Not found" is a normal answer.** A lookup where "no such customer" is an expected outcome, not a failure: accept 404 and branch on it.
- **A provider that misuses status codes.** Some APIs return 200 with an error inside the body, or 500 for plain validation errors. Match the validator to what they really do, and write down why.
- **Only some 2xx codes are acceptable.** A create call where anything but 201 means something went wrong: success validator `201`.

Otherwise leave the default, and handle errors in error handlers, where they are visible.

## 5. Busy apps: what "rejected" really means

The class said that requests beyond an app's capacity are rejected. More precisely, Mule handles many requests at once, each one on its own copy of the flow, and only when it truly runs out of room does it push back. MuleSoft calls this **back-pressure**:

- It happens when all threads are busy, or when a flow's **max concurrency** setting is already reached.
- Mule logs `Flow 'flowName' is unable to accept new events at this time` and tells the flow's source.
- What the source does is up to the source. The **HTTP Listener may answer 503** (Service Unavailable). A message-queue listener can wait or drop the message, depending on its options.

So a consumer of an overloaded Mule API typically sees a **503**, not a refused connection. And from your side as a caller, a 503 from a provider is the classic case where waiting a little and trying once more can work, which is why it's worth handling separately from 404.

Scaling out (more CloudHub workers or replicas behind the load balancer, or more servers behind your own) raises the ceiling. The class's load-balancer picture is in [§3.2](../super-detailed-notes/day13.md#32-scaling-across-servers).

## 6. The doubts you will have

### 6.1 So should I still set a reconnection strategy on the HTTP Request configuration?

It does no harm, but don't count on it to repeat failed calls; MuleSoft says the HTTP Request doesn't use it for that. Put the retry where it works: Until Successful around the Request, with a small count and a short gap, and only for calls that are safe to repeat.

### 6.2 Does Until Successful retry only connection errors?

No. It retries when **any** error comes out of the steps inside it, including a 404 from the default validator. That's why you keep it tight around the Request, and why a call that can return a permanent error needs care: either make that status a success with the validator and branch on it, or accept that it will be retried pointlessly.

### 6.3 Standard with count 3 and frequency 2,000 ms: how long can a failure take?

Up to four tries with three 2-second gaps: about six seconds plus the time each attempt itself takes. If each attempt waits for a connection timeout before failing, it can be much longer. Do this sum before choosing values for anything user-facing.

### 6.4 Why is Forever fine on a source?

Because nobody is waiting on the other end. A Salesforce or FTP listener that loses its connection simply isn't receiving anything; trying every few seconds until the system comes back costs nothing, and gives up nothing. On a call in the middle of a request, Forever would keep the consumer waiting for as long as the outage lasts.

### 6.5 Success validator `200` only: is that safer?

It's stricter, and that can bite. A provider that starts returning 201 or 204 for a call (both perfectly normal success codes) now makes your flow fail. List every code the provider documents as success, or use a range: `200..299`.

### 6.6 Can the validator see the body?

The success and failure validators look only at the status code. The configuration also offers an **expression** validator for cases that need more, but if you're reading the body to decide success, a Choice router after the call is usually easier to read.

### 6.7 HTTP between layers inside the company: is that acceptable?

It's common, as the class said, but it's a security decision, not a rule. Many organisations, especially in banking and health care, require HTTPS on every hop, including internal ones, because "inside the network" isn't a guarantee that nobody is listening. HTTPS on your own Listener needs a TLS context with a keystore holding your server's certificate; calling an internal HTTPS service needs a truststore if its certificate isn't from a public authority. Day 6 explains what HTTPS protects ([§2.4](../super-detailed-notes/day06.md#24-what-https-protects--and-what-it-doesnt)).

## 7. When it breaks

**`HTTP GET on resource '...' failed: not found (404).` with a success validator configured**
- *Why:* The validator's list doesn't include 404 (for example `200,400`). Codes are matched exactly or by range
- *Fix:* Add `404` or a range such as `400..499`, and handle the 404 body after the call

**The flow continues after a 404, then fails in the Transform**
- *Why:* The validator accepted 404, so the error body reached a mapping written for the success body
- *Fix:* Put a Choice router on `attributes.statusCode` before the Transform

**A failure validator was set for `500..599`, and now 401s and 404s "succeed"**
- *Why:* With a failure validator, every code not listed is success
- *Fix:* List every failing code (`400..599`), or go back to the default

**Calls still fail at the first network blip, although reconnection is set on the HTTP Request**
- *Why:* The HTTP Request doesn't use the reconnection strategy to retry calls
- *Fix:* Wrap the Request in Until Successful with a small count and gap

**`MULE:RETRY_EXHAUSTED`**
- *Why:* Every attempt inside Until Successful failed
- *Fix:* Look at the underlying error in the log to see which gate failed (Section 2); handle `MULE:RETRY_EXHAUSTED` in your error handler with a clear 503 or 504 for your consumer

**A user-facing call takes a minute to fail**
- *Why:* Until Successful's default gap between retries is 60,000 ms, or Forever reconnection on an operation in a request-response flow
- *Fix:* Set a short `millisBetweenRetries` and a small count; never Forever where someone waits

**The app won't deploy after `Fails deployment` was ticked**
- *Why:* The connection test to that system failed during deployment, and the strategy ran out
- *Fix:* Check the host, credentials and network from the server running Mule; or untick it if the app can run without that system at start-up

**Consumers get 503 under load**
- *Why:* Back-pressure: all threads busy or the flow's max concurrency reached
- *Fix:* Find the slow step (usually a slow provider holding threads), shorten timeouts, then scale out

## 8. How real projects do it

### A short, written retry policy

Teams agree a policy instead of choosing per developer: which calls are retried (idempotent ones, and only on connectivity errors, timeouts, 502/503/504), how many times (2–3), and how far apart (seconds, not minutes). It's implemented as Until Successful around the call, with the numbers coming from properties.

### Error statuses mapped once

A provider's 404 becomes your 404 with your message; its 401 becomes your 500, because a wrong key is your fault, not your consumer's; its 503 becomes your 503 or 504. This mapping lives in error handlers (Day 15), usually shared across the app, not in validators scattered over operations.

### Validators only with a reason

When a validator is changed, a comment in the flow says why ("404 = customer not found, normal"). Without it, the next developer removes it as a mistake, or copies it somewhere it doesn't belong.

### Reconnection where it belongs

Sources (FTP, SFTP, JMS, Salesforce listeners) get Forever or a generous Standard, because they should come back on their own after an outage. Database configurations get Standard, often with Fails deployment for systems the app can't start without.

### Under load: scale out, and protect the caller

On CloudHub 1.0 you add workers; on CloudHub 2.0 and Runtime Fabric, replicas. A shared or dedicated load balancer spreads requests across them. An API manager policy such as rate limiting (later in the course) can shed load politely with 429 before back-pressure produces 503s.

## 9. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **Does a reconnection strategy retry a failed HTTP Request?** No. MuleSoft's HTTP Request documentation says the operation doesn't use it for retries. Use Until Successful, plus the built-in retry for idempotent methods when the server closes the connection.
2. **Reconnection strategy vs Until Successful?** Reconnection re-establishes a connector's connection after connection errors; Until Successful re-runs the steps inside it after any error, with a retry count and a gap, ending in `MULE:RETRY_EXHAUSTED`.
3. **Which methods does the HTTP Request retry by itself, and why not POST?** The idempotent ones (GET, PUT, DELETE, HEAD, OPTIONS, TRACE), three times, when the server closes the connection unexpectedly. POST isn't idempotent; repeating it could create duplicates.
4. **What does the default response validator do?** Raises an error for status 400 or above; anything below 400 is success.
5. **Success validator `200,400`, response 404: what happens?** An error (`HTTP:NOT_FOUND`), because 404 isn't listed. Ranges need `..`, as in `400..499`.
6. **Failure validator `500..599`: what happens to a 404?** It's treated as success, because a failure validator makes every unlisted code a success.
7. **What does `failsDeployment` do?** Tests the connection at deploy time and fails the deployment if it can't connect after the reconnection strategy is used up.
8. **What does an overloaded Mule HTTP API return, and why?** Typically 503: under back-pressure, Mule tells the source it can't accept new events, and the HTTP Listener may answer 503.

## 10. Try it yourself

1. **Exact codes, not families.** Set a success validator `200,400` and call with `{"city": "M"}`. *Expected:* `HTTP:NOT_FOUND` with the 404 message from §4. Change it to `200,400..499`. *Expected:* the call succeeds and the Transform fails on `null`. Add a Choice on `attributes.statusCode == 404` that returns `{"error": "city not found"}`. *Expected:* a clean response.
2. **Retry that really retries.** Point a Request at `http://localhost:8082/` with no app running there, wrap it in Until Successful with `maxRetries="2"` and `millisBetweenRetries="2000"`, and add a Logger inside the scope before the Request. *Expected:* the Logger prints three times about two seconds apart, then `MULE:RETRY_EXHAUSTED`. Start your slow app from Day 12 on 8082 during the retries. *Expected:* the next attempt succeeds.
3. **Failure validator surprise.** Set a failure validator `500..599` and call with a wrong API key. *Expected:* no error; the flow continues with a 401 body, which shows why failure validators need full lists.

## 11. Where to read more

- The exact screens, drawings and demo errors from class: [super-detailed notes for Day 13](../super-detailed-notes/day13.md).
- Standard, None and Forever as taught: [§2.4](../super-detailed-notes/day13.md#24-options).
- Forever on a Salesforce source: [§2.6](../super-detailed-notes/day13.md#26-when-forever-is-acceptable--source-connectors).
- The validator demo: [§4.3](../super-detailed-notes/day13.md#43-demonstration).
- The response timeout, the gate before the validator: [Day 12 Deep dive §5](../deep-dive/day12.md#5-response-timeout-how-long-youre-willing-to-wait).
- What 502, 503 and 504 mean: [Day 6 §6.7](../super-detailed-notes/day06.md#67-api-gateway-and-502504).
- Catching `HTTP:NOT_FOUND` and returning your own response: [Day 15 §7.2](../super-detailed-notes/day15.md#72-building-it--httpnot_found).
- Retry numbers and timeouts in property files: [Day 14 Deep dive](../deep-dive/day14.md#8-how-real-projects-do-it).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** run `./AnypointStudio` from the folder you extracted it to.
- **A quick 404 to test validators:** `python3 -m http.server 8083` serves the current folder; point a Request at `http://localhost:8083/no-such-file` and it answers 404. Stop it with Ctrl+C.
- **A connection failure on demand:** stop the app on 8082 (or the Python server); calls then fail with `HTTP:CONNECTIVITY`, because nothing is listening. `ss -ltnp | grep 8082` confirms the port is free.
- **A silent network instead of a refused one:** `sudo iptables -A OUTPUT -p tcp --dport 8083 -j DROP` makes packets to port 8083 vanish, so calls hang until a timeout. Remove the rule afterwards with the same command using `-D` instead of `-A`.
- **System properties for the built-in retry:** on your own server, start Mule with `bin/mule start -M-Dmule.http.client.maxRetries=5`; in Studio, add `-Dmule.http.client.maxRetries=5` to the Run Configuration's VM arguments.
