# Day 12 Deep dive: shaping a response, Target Variable and response timeout, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the Playground screens, the mapping, the broken transform, the timeout story. This page explains the topic: why one Transform's targets mustn't depend on each other, when DataWeave converts types for you, what a Target Variable really stores, and how the response timeout is decided and what happens when it fires. It also covers failures with their fixes, real-project practice and Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day12.md).

## 1. The problem in one minute

On Day 11 your weather API called OpenWeatherMap and handed its raw JSON straight back: forty fields, temperatures in Kelvin, and none of the shape you promised your consumer. Three things still need doing.

1. **Shape the answer.** Your API's contract says `city`, `minTemp`, `maxTemp`, `tempUnit`. The consumer should get exactly that, in Celsius.
2. **Keep your own data across the call.** The city the consumer sent is gone from the payload once the response arrives.
3. **Don't wait forever.** If OpenWeatherMap hangs, your consumer's screen hangs with it. You need a limit, and a clear error when it's reached.

Each has a Mule feature behind it: Transform Message for the first, Target Variable for the second, response timeout for the third.

## 2. Shaping the response with DataWeave

The final step is a Transform Message whose output is your contract:

```dataweave
%dw 2.0
output application/json
---
{
  city: vars.request.city,
  minTemp: vars.weatherResponse.main.temp_min - 273.15,
  maxTemp: vars.weatherResponse.main.temp_max - 273.15,
  tempUnit: "celcius"
}
```

(`celcius` is the class's spelling, kept so your response matches the class's contract. In your own APIs, spell it `celsius`.)

**Why `output application/json`?** The Listener sends the payload's bytes as they are. If the output were `application/java`, the payload would be a Java map, and the Listener would have to guess how to turn it into text. Saying JSON here makes the response body and its `Content-Type` what your consumer expects.

**Design first, then map.** The class pasted the agreed response into the Transform and filled in each field. That order matters: the contract comes from the API design (Day 10's RAML), not from whatever the provider happens to return. If OpenWeatherMap renames a field tomorrow, only this mapping changes; your consumers don't notice.

**Build the mapping in the Playground.** Paste a real response from Day 11 into the DataWeave Playground as input, write the expression, and watch the output. It's faster than redeploying, and you can't break anything. When it's right, copy it into Studio.

### When DataWeave converts types for you, and why you shouldn't rely on it

JSON numbers arrive as numbers, so `temp_min - 273.15` just works. But providers aren't always tidy: some send `"temp": "296.1"`, a number inside quotes. For a few operators, DataWeave then **coerces automatically**: it converts the text to a number and carries on, logging a warning like the one the class saw: `Auto-Coercing type from: "110" to: Number`.

Write the conversion yourself instead:

```dataweave
(payload.main.temp as Number) - 273.15
```

Three reasons:

- **The warning is a hint, not a guarantee.** Automatic conversion only happens in some places, for some types. Code that works because of it can stop working when a field moves or an operator changes.
- **`as Number` states your intent.** A reader sees at once that the value might be text.
- **It fails where the problem is.** If the provider sends `"N/A"`, `as Number` raises an error on that line, saying it can't turn that text into a number, instead of an odd result three steps later.

`typeOf(value)` tells you what you actually received (`Number`, `String`, `Null`, `Object`, ...). Use it in the Playground when a mapping behaves strangely.

There's also a cleaner fix for this particular API: OpenWeatherMap accepts a `units=metric` query parameter and then returns Celsius itself. Converting in DataWeave is still worth learning, because most providers don't offer that.

### Several targets in one Transform: keep them independent

One Transform Message can write the payload **and** several variables (*Add new target*). The class rule was: if the second variable depends on the first, don't put both in the same Transform.

The precise reason, from MuleSoft's documentation: **the order in which a Transform's outputs run can vary.** Each target is its own small script. If target B reads `vars.A` and target A is in the same component, B may run first and find nothing. So each target must work on its own, using only what came into the component.

If two values depend on each other, you have three tidy options:

- **Two components in a row**, as the class did: Set Variable A, then Set Variable B that reads `vars.A`.
- **One variable holding an object**: `vars.temps = { min: ..., max: ..., avg: ... }`, computed in one script where each field can use local `var`s from the header.
- **Compute the shared part twice**, if it's cheap. Sometimes the simplest code is the clearest.

## 3. "Propagation", and the real name of the rule

The class called the overwrite rule **propagation**. That's class wording, not MuleSoft's. What MuleSoft documents is simpler: **an operation's output becomes the new message (payload and attributes); variables are kept.** In interviews, say it that way.

There's a good reason to avoid the word: in MuleSoft, *propagate* means something else. **On Error Propagate** (Day 15) is the error handler that sends the error back to the caller after handling it. Saying "the payload propagates" in an interview about error handling causes real confusion.

## 4. Target Variable: put the response somewhere else

Instead of saving your data before the call, you can tell the call to leave your data alone. On the HTTP Request, **Advanced** tab, set **Target Variable** to `weatherResponse`.

```xml
<http:request method="GET" config-ref="HTTP_Request_configuration_openweather"
    path="/data/2.5/weather" target="weatherResponse"/>
```

**What changes:** the response goes into `vars.weatherResponse`. `payload` and `attributes` are exactly what they were before the call.

**You should see:** in the debugger after the Request, `payload` is still `{"city": "Mumbai"}` and a new variable `weatherResponse` holds the weather JSON.

**Then the mapping breaks**, as it did in class. It still reads `payload.main.temp_min`, which no longer exists, so it gets `null`, and `null - 273.15` fails with `You called the function '-' with these arguments`. Change every `payload.main` to `vars.weatherResponse.main`. This is the one cost of a Target Variable: everything downstream must know where the response went.

### What exactly goes into the variable

There's a second field beside it, **Target Value**, with the default `#[payload]`. So by default the variable holds **only the response body**. The response's status code and headers are thrown away.

If you need them, set Target Value to `#[message]`. Then the variable holds both:

```dataweave
vars.weatherResponse.payload.main.temp_min
vars.weatherResponse.attributes.statusCode
```

Target Value can also keep just one piece, for example `#[payload.main]`, so the variable stays small.

### Save first, or Target Variable?

- **Target Variable** when the call is a side lookup and the payload you're carrying is the main thing: enrich an order with a customer's details, check a PAN number, then continue with the order.
- **Save first (Set Variable)** when the response *becomes* the main data, as in the weather API, where almost everything you return comes from the response.

Both are correct. Pick the one that leaves fewer `vars.` in the rest of the flow.

## 5. Response timeout: how long you're willing to wait

```mermaid
sequenceDiagram
  participant C as Consumer
  participant A as Your API
  participant P as Provider
  C->>A: GET /weather
  A->>P: HTTP Request
  Note over A,P: timer starts
  A-->>C: error after timeout
  P-->>A: late reply, ignored
```

What follows from it:

- **The timer covers waiting for the response,** from sending the request to the answer arriving. When it runs out, the operation fails with **`HTTP:TIMEOUT`**, and your error handling (Day 15) decides what the consumer sees.
- **The provider doesn't know you gave up.** It keeps working and may finish the job. For a GET that's harmless. For a POST that creates an order or a payment, the order may exist even though you reported a failure. That's why retrying after a timeout is safe only for idempotent calls, or when the provider gives you a way to check first.
- **A late answer is thrown away.** Mule has moved on; nothing is waiting for it.

### Where the number comes from

Mule takes the first value it finds:

1. The **operation's** Response timeout (Request → Response section). Use it when one call needs a different limit from the rest.
2. The **Request configuration's** Response timeout. Use it when every call to that system should have the same limit.
3. The app's **default response timeout**: 10,000 ms. It is a setting of the app-wide `<configuration>` element (`defaultResponseTimeout`). That is where "10 seconds by default" comes from.

All values are in **milliseconds**. `5000` is five seconds, not five thousand seconds.

### Three timeouts that look alike

The Request configuration has more than one "timeout", and the class screen showed one of the others:

- **Response timeout**: how long to wait for the answer. The one this page is about.
- **Connection timeout**: how long to wait while *opening* a TCP connection to the host (30,000 ms by default). Mostly matters when the host is unreachable.
- **Connection idle timeout** (30,000 ms by default, seen on the class screen): how long an *unused* connection stays open in the pool for reuse. It never fails a request.

If a call fails at five seconds and you've only raised the idle timeout, nothing changes. That's the usual mix-up.

### Choosing the value

Start from the provider's normal response time, not from a round number. If the weather API answers in 150 ms and occasionally in 2 s, a 3–5 s limit is plenty. The real question is who is waiting:

- **A person on a screen** (mobile app, website): the whole chain should answer in well under a few seconds. A System API that needs 5 s is a problem even if it never times out; the class's [§7.6](../super-detailed-notes/day12.md#76-setting-the-right-value) makes the same point.
- **A background job** (nightly sync, document processing): long limits are fine. The class's story of a provider taking 90–110 s is exactly this case ([§7.4](../super-detailed-notes/day12.md#74-real-project-example-instructors-experience)).

**Across layers, the outer timeout must be the largest.** If the Experience API waits 5 s for the Process API, and the Process API waits 8 s for a System API, the Experience API gives up while the Process API is still working. Its work is wasted and its eventual answer goes nowhere. Give each layer a limit a little above the sum of what it calls.

## 6. Build it, with a check after each step

### Step 1: the shaped response

Add the Transform from §2 as the last step. **You should see:** Postman gets `{"city": "Mumbai", "minTemp": 22.94, ...}` with `Content-Type: application/json`.

### Step 2: the Target Variable

Set Target Variable `weatherResponse` on the Request and update the mapping to read `vars.weatherResponse`. **You should see:** the same response as Step 1. In the debugger, the payload after the Request is still the consumer's request.

### Step 3: a timeout you can trigger

You can't make OpenWeatherMap slow, so build your own slow API. A second app (its listener on port 8082, so it doesn't clash with your first app on 8081):

```dataweave
%dw 2.0
import * from dw::Runtime
output application/json
---
{ message: "done" } wait 10000
```

`wait` comes from the `dw::Runtime` module and delays the result by the given milliseconds. In the first app, point a Request at `http://localhost:8082/slow` with Response timeout `5000`.

**You should see:** after about five seconds, the first app fails with `HTTP:TIMEOUT`, and Postman gets a 500 (until Day 15 adds error handling). Raise the timeout to `15000` and call again. **You should see:** a 200 after about ten seconds.

## 7. The doubts you will have

### 7.1 Does a Target Variable stop the call from failing?

No. It only changes where a **successful** response is stored. A 404, a timeout or a connection failure still raises an error, exactly as without it.

### 7.2 Is a target variable different from one made with Set Variable?

No. Once it exists, it's an ordinary variable: same lifetime, same `vars.` syntax, removable with Remove Variable. The only difference is where it was created, which is why the class advised naming it clearly. A reader looking for where `vars.weatherResponse` came from won't find a Set Variable.

### 7.3 Can I put the response into the payload and still keep my old payload?

Yes: save the old payload in a variable first, then call without a target. That's the "save first" option from §4. Which way round you do it is a matter of what the rest of the flow mostly reads.

### 7.4 Does the timeout include the time to connect?

The response timeout is about waiting for the answer. Failing to *open* a connection is governed by the connection timeout and usually shows up as `HTTP:CONNECTIVITY`, not `HTTP:TIMEOUT`. In practice: `HTTP:TIMEOUT` means "they were reachable but too slow"; `HTTP:CONNECTIVITY` means "we couldn't reach them".

### 7.5 Should I retry after a timeout?

Only if repeating the call is safe. A GET is. A POST that creates something may create it twice. If you do retry, the tool is the Until Successful scope around the Request (Day 13 explains why the reconnection strategy doesn't cover this), with a limit, so a slow provider doesn't make you even slower.

### 7.6 Why did the error show `MULE:EXPRESSION` and not an HTTP error?

Because the HTTP call succeeded. The failure came afterwards, in DataWeave, while computing `null - 273.15`. The error type tells you which step failed: `HTTP:` for the call, `MULE:EXPRESSION` for a script. Reading the type first saves you from debugging the wrong component.

### 7.7 Is subtracting 273.15 exact?

The class got a clean `22.94`, but don't build a contract on what a subtraction happens to produce. If your contract wants a fixed number of decimals, round on purpose, for example `round((t - 273.15) * 10) / 10` for one decimal, rather than leaving it to whatever the provider sent.

## 8. When it breaks

**`You called the function '-' with these arguments: 1: Null (null) 2: Number (273.15)`**
- *Why:* The field you subtract from is missing: you read `payload` after setting a Target Variable, or the call returned an error body without `main`
- *Fix:* Read from `vars.<target>`; check the response in the debugger before the Transform

**`Auto-Coercing type from: "110" to: Number` in the log**
- *Why:* A number arrived as text and DataWeave converted it for you
- *Fix:* Add `as Number` where the value is used, and the warning goes away

**`vars.weatherResponse.attributes` is `null`**
- *Why:* Target Value is the default `#[payload]`, so only the body was stored
- *Fix:* Set Target Value to `#[message]` and read `.payload` and `.attributes`

**Variable B is empty although variable A is set in the same Transform**
- *Why:* The outputs of one Transform don't run in a fixed order; B ran before A existed
- *Fix:* Create A in an earlier component, or compute both inside one object

**`HTTP:TIMEOUT`**
- *Why:* The provider didn't answer within the effective response timeout (operation, else configuration, else 10,000 ms)
- *Fix:* Find out why it's slow first; raise the limit only for calls where waiting longer is acceptable, at the operation level

**The timeout fires much later than you set**
- *Why:* You changed the connection idle timeout, or the value is set on the configuration while the operation has its own value that wins
- *Fix:* Set the *Response* timeout, and check the operation's Response section for an override

**The consumer gets JSON as plain text, or a Java object dump**
- *Why:* The final Transform's output is `application/java`
- *Fix:* `output application/json`

## 9. How real projects do it

### Timeouts are written down per call

Every Request has an explicit response timeout, usually from a property (`${weather.responseTimeout}`) so it can differ by environment without a rebuild. A team agrees on a budget per layer, so the outer layers always wait longest.

### Mappings are tested, not eyeballed

Mappings are built in the Playground or Studio's preview from **real** sample responses saved in the project (`src/test/resources/`), and covered by MUnit tests later in the course. When a provider changes its response, a failing test says so before the consumer does.

### Explicit types at the boundary

Wherever data enters from outside (a provider's response, a CSV, a query parameter), the mapping converts types explicitly (`as Number`, `as Date`) and uses `default` for optional fields. Auto-coercion warnings in the logs are treated as bugs.

### Target variables for enrichment

The common real use is enrichment: a flow carries an order, calls two or three systems for extra details with Target Variables (`vars.customer`, `vars.stock`), and builds the final message from the order plus those variables. Naming them after what they hold, not after the call, keeps the final mapping readable.

### Background work gets long timeouts and its own flows

Calls that legitimately take minutes run in background flows (Scheduler, queues; later in the course), where a long timeout keeps no person waiting. A user-facing API that needs such a call accepts the request, answers "accepted" at once, and lets the background flow finish the work.

## 10. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **What does a Target Variable store by default?** Only the operation's payload (Target Value `#[payload]`). Use `#[message]` to keep payload and attributes.
2. **If no response timeout is set anywhere, where does 10 seconds come from?** The app's `defaultResponseTimeout` (10,000 ms), set on the global `<configuration>` element.
3. **Operation-level and configuration-level timeout both set: which wins?** The operation's.
4. **`HTTP:TIMEOUT` vs `HTTP:CONNECTIVITY`?** Timeout: connected, but no answer in time. Connectivity: couldn't connect at all.
5. **Is it safe to retry after a timeout?** Only for idempotent calls; the provider may have completed the first one.
6. **Why shouldn't one Transform output read a variable created by another output of the same Transform?** MuleSoft doesn't guarantee the order the outputs run in; each must be independent.
7. **What is auto-coercion in DataWeave, and why avoid relying on it?** Automatic type conversion, for example text to number, with a warning. Explicit `as Number` is clearer and fails at the right line.
8. **How would you set timeouts across Experience, Process and System layers?** Each outer layer waits a little longer than the inner calls it makes, so no layer gives up while the layer below is still working.

## 11. Try it yourself

1. **Keep the status code.** Set Target Value to `#[message]` on your Request and add `"status": vars.weatherResponse.attributes.statusCode` to the response. *Expected:* the response contains `"status": 200`, and the temperatures still work after changing their paths to `vars.weatherResponse.payload.main...`.
2. **See the order problem.** In one Transform, create `vars.a = 1` and `vars.b = vars.a + 1`. Run it a few times and log `vars.b`. *Expected:* you can't rely on the result; when `vars.a` isn't there yet, the script fails with an error about adding to `null`. Then move `b` into a Set Variable after the Transform. *Expected:* always `2`.
3. **Two timeouts, one winner.** Set the configuration's Response timeout to `12000` and the operation's to `5000`, then call your slow app (10 s). *Expected:* `HTTP:TIMEOUT` after about five seconds. Clear the operation's value. *Expected:* a 200 after about ten seconds.

## 12. Where to read more

- The exact screens and the Playground from class: [super-detailed notes for Day 12](../super-detailed-notes/day12.md).
- The broken mapping and its fix: [§6.4](../super-detailed-notes/day12.md#64-the-mapping-broke--as-expected).
- The two places a timeout is set: [§7.3](../super-detailed-notes/day12.md#73-two-places-to-configure-it).
- Why the payload was replaced in the first place: [Day 11 Deep dive §2](../deep-dive/day11.md#2-the-idea-that-makes-everything-else-make-sense).
- Retries, reconnection and the response validator: [Day 13](../super-detailed-notes/day13.md#2-reconnection-strategy).
- Putting the timeout in a property file: [Day 14 Deep dive](../deep-dive/day14.md#3-build-it-with-a-check-after-each-step).
- What the consumer sees when `HTTP:TIMEOUT` or `MULE:EXPRESSION` happens: [Day 15 §5](../super-detailed-notes/day15.md#5-the-error-object).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** run `./AnypointStudio` from the folder you extracted it to.
- **Two apps, two ports:** before running the slow app, check 8082 is free with `ss -ltnp | grep 8082`.
- **Time a call from the terminal:** `curl -s -o /dev/null -w '%{http_code} %{time_total}s\n' http://localhost:8082/slow` prints the status and how long it took. You should see about `10` seconds.
- **Imitate a caller with a timeout:** `curl --max-time 5 http://localhost:8082/slow` gives up after five seconds, the same thing your first app's 5,000 ms timeout does.
- **Send the city as JSON:** `curl -s -X GET http://localhost:8081/weather -H 'Content-Type: application/json' -d '{"city":"Mumbai"}'`, with single quotes around the JSON.
