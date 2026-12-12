# Day 42 Deep dive: Scatter-Gather, parallel calls and partial failures, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the three-route demo, what the debugger showed, and the error experiments. This page explains the topic: what Scatter-Gather does with your event, **why** the output has the shape it has, **what happens to variables and errors**, and how to turn the gathered result into something a consumer can use. It corrects two details from class along the way (route order, and results "lost" in a Try). For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day42.md).

## 1. The problem in one minute

A price-comparison site asks your API for the price of a phone on Amazon, Flipkart and Tata Cliq. Each call takes 250, 350 and 400 ms. Made one after the other, the caller waits for the **sum**: 1,000 ms, plus your own processing. None of the calls needs the others' answers, so most of that wait is wasted.

Scatter-Gather sends all three at once and waits for the **slowest**: 400 ms. Same calls, same results, less than half the time.

The catch is everything that comes with "at once": the three answers come back as one combined object, not as three payloads; variables changed in different routes have to be merged; and one failing route must not leave you with nothing.

**Rule of thumb:** use Scatter-Gather when you have **two or more independent calls** and the caller needs all of their results together. If call B needs call A's answer, they can't run in parallel.

## 2. The idea that makes everything else make sense

Scatter-Gather **starts every route with the same event, waits until every route has finished, and only then builds one new event** from all of them.

```mermaid
flowchart TD
  In["Event arrives"] --> R["Every route starts, same input"]
  R --> W["Wait for all routes"]
  W --> Q{"Did any route fail?"}
  Q -->|"no"| Out["Payload: one entry per route"]
  Q -->|"yes"| Err["MULE:COMPOSITE_ROUTING"]
  Err --> Keep["Error holds results and failures"]
```

What follows from it:

- **The output is keyed by route position.** MuleSoft's docs give the shape as `{0: messageFromRoute0, 1: messageFromRoute1, …}`, where the index is the route's position in the XML, starting at `"0"`. Each entry is a whole **Mule message** (payload and attributes), not just the payload. That's why the debugger showed a map of size 3 and why your next step is always a Transform.
- **Routes don't see each other.** Each route starts with the same variables, and a change in one route doesn't affect another while they run. Only at the end are the variables merged.
- **A failing route doesn't stop the others.** The failure is noted, the other routes finish, and **then** the component raises `MULE:COMPOSITE_ROUTING`. The flow stops there unless you handle it.
- **Total time is the slowest route.** If one route sometimes takes 30 seconds, every request takes 30 seconds. A route-level timeout matters more here than anywhere else.
- **It needs at least two routes.** With one, MuleSoft's docs say the app throws an exception and doesn't start.

## 3. Build it, with a check after each step

The class built `scatter-gather-demo` on `/scattergather` ([super-detailed §4–11](../super-detailed-notes/day42.md#4-hands-on-scatter-gather-demo)). Here are the steps with reasons and checks, and one step the class didn't do: shaping the output.

### Step 1: three routes, each returning something recognisable

Core → Routers → **Scatter-Gather**, with three routes. In each route put a Logger and a Transform that says **which route it is**:

```dataweave
%dw 2.0
output application/json
---
{ source: "amazon", price: 79999 }
```

Use `amazon`, `flipkart`, `tatacliq` in the three routes.

**Why label inside the payload:** when you read the gathered output, a label that matches the route makes mistakes obvious. In class, one route's Transform said `"route3": "route 2 executed successfully"`, and a mix-up like that makes the output look reordered when it isn't (§4.2).

**You should see:** in a debug run, every route receives the same payload you set before the Scatter-Gather.

### Step 2: look at the raw output

Put a breakpoint after the Scatter-Gather.

**You should see:** a payload of 3 entries with keys `"0"`, `"1"`, `"2"`, each holding `payload` and `attributes`. `"0"` is the first route in the XML (amazon), `"1"` the second, `"2"` the third.

Sending this straight back gives the caller a serialized Java map, unreadable in Postman. That's why the class added a Transform with `output application/json` and `payload`.

### Step 3: shape it into what the caller wants

`payload` as JSON is readable, but it still exposes route numbers and Mule attributes to your caller. Pick out the payloads:

```dataweave
%dw 2.0
output application/json
---
{
  prices: payload pluck $.payload
}
```

`pluck` turns the object into an array of the route payloads, in route order. Or name each one, if the caller wants fixed fields:

```dataweave
%dw 2.0
output application/json
---
{
  amazon:   payload."0".payload,
  flipkart: payload."1".payload,
  tatacliq: payload."2".payload
}
```

**Why the quotes in `payload."0"`:** the keys are the strings `"0"`, `"1"`, `"2"`, so you select them like any key that starts with a digit.

**You should see:** `{"prices": [{"source": "amazon", ...}, {"source": "flipkart", ...}, {"source": "tatacliq", ...}]}`.

### Step 4: keep the payload with Target

If the flow still needs the original payload after the Scatter-Gather (the product ID, for example), set **Target** to a variable name such as `priceResults`. The gathered object goes into `vars.priceResults` and the payload stays as it was.

**You should see:** after the component, `payload` unchanged and the three results in `vars.priceResults`.

### Step 5: watch the variables merge

Before the Scatter-Gather, set `vars.test = "before SG"`. In route 1 change it; in route 2 change it and also create `vars.fromRoute2`; leave route 3 alone.

**You should see**, after the component:

- `vars.fromRoute2` exists: variables created in a route survive.
- `vars.test` is a **list** of the values the routes set, because two routes set it. MuleSoft's docs describe it as "a list of all the values that the routes define for that variable".
- A variable set in only one route would keep that single value.

**Why it matters:** code after the Scatter-Gather that expects `vars.test` to be a string now gets a list. If routes need to report something, put it in their **payload**, where every route has its own slot, rather than in a shared variable name.

### Step 6: make one route fail

In route 2, add a Set Variable with `1 * "a"` (a number times a string).

**You should see:** routes 1 and 3 still run to the end; then the flow fails with HTTP 500 and a message beginning `Exception(s) were found for route(s):`, followed by the failing route and its error. The error type is `MULE:COMPOSITE_ROUTING`, and the processors after the Scatter-Gather don't run.

### Step 7: handle it so the other results survive

**Option A, a Try inside each route** (what the class did). Wrap each route's processors in a Try with On Error Continue, and set a payload that reports the failure:

```dataweave
%dw 2.0
output application/json
---
{ source: "flipkart", failed: true, reason: error.description }
```

Now no route fails as far as the Scatter-Gather is concerned. You get all three entries, and the failed one says so. **Response:** 200.

**Option B, handle `MULE:COMPOSITE_ROUTING` around the Scatter-Gather.** The class put the whole component in a Try and concluded the route results were lost. They aren't: MuleSoft's docs say the composite error carries **both** the successful messages and the failures, keyed by route index:

```dataweave
%dw 2.0
output application/json
---
{
  results:  error.errorMessage.payload.results  mapObject ((msg, key) -> (key): msg.payload),
  failedRoutes: keysOf(error.errorMessage.payload.failures)
}
```

`error.errorMessage.payload.results` holds the messages from routes that succeeded, and `error.errorMessage.payload.failures` the errors from routes that didn't.

**Which to choose:** Option A when each route needs its **own** fallback (a cached price, a default). Option B when the routes are uniform and one handler for "some failed" is enough. Both are correct; B keeps the routes simpler.

## 4. The doubts you will have

### 4.1 Max concurrency 1: why would I ever want that?

It runs the routes one after another, which removes the speed benefit but keeps the gathered output shape. It is useful when the target system can't take parallel calls (a legacy system with one session, a strict rate limit) and you still want the code structured as routes. Values above 1 cap how many routes run at once; empty means all routes run in parallel.

### 4.2 The class saw route 2 under key "0". Does the order change between runs?

MuleSoft's docs say the key is the route's **index in the XML**, starting at `"0"`. Completion order doesn't matter: a fast route waits at the gather point, it doesn't jump the queue. If the output looks reordered, check that each route's label matches its position. The class's labels didn't (a route 3 Transform said "route 2"), which explains what was seen. Either way, the class's advice holds: **label every route's result**, so nobody has to count positions.

### 4.3 How is Timeout different from the HTTP Request's own timeout?

The Scatter-Gather **Timeout** (milliseconds; 0 or less means none) limits how long the component waits for the routes. A route that misses it fails with `MULE:TIMEOUT`, which ends up inside `MULE:COMPOSITE_ROUTING` like any other route failure. The **HTTP Request's** response timeout limits one call. In practice set the per-call timeout on each HTTP Request (each system has its own normal speed) and use the Scatter-Gather timeout as an overall ceiling.

### 4.4 Scatter-Gather, Parallel For Each, Async: which one?

- **Scatter-Gather:** *different* work in each route, all results needed together.
- **Parallel For Each:** the *same* work for each item of a collection, in parallel (for example, look up 50 employee IDs).
- **Async:** fire-and-forget; the flow continues without waiting, and nothing comes back. That's the next lesson.

### 4.5 Can a route call a flow?

Yes. A route is a sequence of processors, so a Flow Reference is fine. Real projects usually make each route one Flow Reference to a small flow (`get-amazon-price`), which keeps the Scatter-Gather readable and each call testable with MUnit.

### 4.6 Does each route get its own copy of a big payload?

Every route starts from the same event, and changes in one route don't show in another. Treat the input as read-only in every route and build route output in that route's payload. If the input is a stream that each route needs to read, read it into a variable or transform it before the Scatter-Gather.

### 4.7 How do I test this with MUnit?

Mock each route's outside call, as on Day 40. For the error path, mock one call to return an error and assert on the gathered result (Option A) or on the composite error (Option B). Mocks make it easy to prove that one failed route still gives a 200 with the other two results.

## 5. When it breaks

**HTTP 500 with `Exception(s) were found for route(s): …`**
- *Why:* A route failed and nothing handled `MULE:COMPOSITE_ROUTING`
- *Fix:* Try with On Error Continue inside the routes, or handle the composite error around the component (Step 7)

**Postman shows unreadable text, or a serialization error**
- *Why:* The gathered result is a Java map of Mule messages
- *Fix:* Transform it to JSON, and pick out `.payload` from each entry

**`vars.something` is suddenly a list and later DataWeave fails**
- *Why:* More than one route set the same variable name
- *Fix:* Use distinct names per route, or return the value in each route's payload

**The API is as slow as before**
- *Why:* One route is always slow (it sets the pace), or Max Concurrency is 1
- *Fix:* Find the slow route in the logs; set per-call timeouts; check Max Concurrency

**`MULE:TIMEOUT` appears in the failures**
- *Why:* A route didn't finish within the Scatter-Gather Timeout
- *Fix:* Raise the timeout, or make that call faster or give it a fallback

**The app doesn't start after you remove a route**
- *Why:* Only one route left; Scatter-Gather needs at least two
- *Fix:* Remove the Scatter-Gather and call that one thing directly

## 6. How real projects do it

### Where it lives

Scatter-Gather is typical in a **process API** that combines several **system APIs**: customer details from the CRM, open orders from the ERP and invoices from billing, fetched in parallel and merged into one response. Each route is one Flow Reference to a small flow with one HTTP Request.

### Decide what partial means before you code

When one of three systems is down, should the consumer get:

- **200 with partial data** and a clear flag per missing part (common for dashboards and comparison pages), or
- **an error** (common when the parts only make sense together, such as a payment that needs all checks)?

That's a product decision. Write it into the API specification, then implement Option A or B from Step 7 to match.

### Timeouts and connections

- Give each HTTP Request a **response timeout** that suits that system, so one slow system can't hold the whole response.
- Parallel routes open parallel connections. If routes call the **same** system, they share its HTTP Request configuration and its connection limits, and they count against its rate limit together.

### Logging

Log one line per route result with the **correlation ID** and the route's label, so a slow or failed route can be found in the logs of one request. Log after the Scatter-Gather, from the gathered result, rather than in every route.

## 7. Interview corner

These questions go beyond the seven in the super-detailed notes:

1. **Is the output ordered by completion time?** No. Keys are route indexes in XML order, starting at `"0"`.
2. **Each output entry holds what?** A full Mule message from that route: its payload and attributes. Use `payload."0".payload` or `payload pluck $.payload` to get the data.
3. **What's inside a `MULE:COMPOSITE_ROUTING` error?** The successful results (`error.errorMessage.payload.results`) and the failures (`.failures`), both keyed by route index.
4. **So does wrapping the whole Scatter-Gather in a Try lose the good results?** No. You can read them from the composite error in the handler.
5. **What does a route timeout raise?** `MULE:TIMEOUT` for that route, collected into `MULE:COMPOSITE_ROUTING`.
6. **Scatter-Gather vs Parallel For Each?** Different work per route vs the same work per collection item.
7. **What is the minimum number of routes?** Two; with fewer, the app doesn't start.
8. **How do you keep the original payload after a Scatter-Gather?** Set Target to a variable name; the gathered result goes there.

## 8. Try it yourself

1. **Measure the gain.** In each route, add a Transform that waits before answering, using DataWeave's `wait` function (`import * from dw::Runtime` then `{ route: 1 } wait 1000`), with 1, 2 and 3 seconds in the three routes. *Expected:* the whole request takes about 3 seconds. Set Max Concurrency to 1. *Expected:* about 6 seconds.
2. **Rescue the results from the composite error.** Put the Scatter-Gather in a Try with On Error Continue, make route 2 fail, and return `keysOf(error.errorMessage.payload.results)`. *Expected:* `["0", "2"]`, the two routes that succeeded.
3. **Name the output.** Return `{amazon, flipkart, tatacliq}` built from `payload."0".payload` and so on. *Expected:* a clean JSON object with no route numbers or attributes in it.

## 9. Where to read more

- The exact screens from class: [super-detailed notes for Day 42](../super-detailed-notes/day42.md).
- The gathered output as the debugger showed it: [§6.1 The gathered output](../super-detailed-notes/day42.md#61-the-gathered-output).
- Variables after the component: [§8 Variables across routes](../super-detailed-notes/day42.md#8-variables-across-routes).
- The error experiments: [§10 An error in a route](../super-detailed-notes/day42.md#10-an-error-in-a-route) and [§11 Handling route errors](../super-detailed-notes/day42.md#11-handling-route-errors).
- Testing routes with mocked calls and mocked errors: [Day 40 Deep dive](../deep-dive/day40.md#2-the-idea-that-makes-everything-else-make-sense).
