# Day 15 Deep dive: errors, the error object and On Error Propagate, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the weather app, the two handlers and every Postman result. This page explains the topic. It says **how Mule picks a handler**, **what the error object really holds**, **what you see when each step works**, and **what goes wrong if you skip one**. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day15.md).

## 1. The problem in one minute

A mobile app calls your weather API. A user types "Mumbaii". Your API calls OpenWeatherMap, which answers 404, and with no error handling Mule sends the mobile app this:

```text
HTTP/1.1 500 Server Error
HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).
```

Three things are wrong with it:

1. **The status code blames the wrong side.** 500 says "our server broke". Nothing broke; the user typed a wrong city. The app can't tell the user "check the spelling", because it has no idea that's the problem.
2. **The body is plain text.** The app expects JSON. Its parser fails on the error, so the user sees a generic crash message.
3. **It leaks internals.** The body tells the whole internet which provider you use, over which protocol and port.

Error handling fixes all three. You decide, per kind of error, which status code goes out and what the body looks like, and every consumer gets the same JSON shape on every failure.

**Rule of thumb:** one success response, many error responses. Design the error responses with the same care, because consumers write code against them.

## 2. The idea that makes everything else make sense

**An error is a second path through the flow.** When a component fails, Mule stops the normal steps at once, builds an error object, and walks down the flow's error handlers **from top to bottom** looking for the first one whose type matches. Nothing after the failed component runs.

```mermaid
flowchart TD
  Fail[A component fails] --> Obj[Error object built]
  Obj --> H1{First handler matches?}
  H1 -->|Yes| Run[Run handler steps]
  H1 -->|No| H2{Next handler matches?}
  H2 -->|Yes| Run
  H2 -->|None left| Def[Default handling]
  Run --> Resp[Listener Error Response]
  Def --> Resp
```

What follows from it:

- **Order is the whole rule.** The first match wins and the search stops. `ANY` matches everything, so a handler placed after `ANY` can never run. That's why `ANY` goes last; it isn't a style choice.
- **Unmatched does not mean ignored.** If nothing matches, Mule's default handling logs the error and propagates it. The consumer still gets an error, just an unshaped one.
- **The rest of the flow is skipped.** Whatever the payload and variables were at the moment of failure is what the handler starts with. That explains the odd `"city": "Mumbai"` response from class (§4.3).
- **On Error Propagate ends in the Listener's Error Response section**, never in the normal Response section. Whatever the handler leaves in the payload and variables is what that section can read.

### The Listener has two exits

The HTTP Listener has a **Response** section (used when the flow finishes) and an **Error Response** section (used when an error reaches it). Both have the same four fields: body, headers, status code, reason phrase. If you leave the Error Response alone, its body is the error's description as plain text and the status is 500. That's the response in §1.

So the work always has **two halves**: the handler fills in the payload and variables, and the Error Response section reads them. Do one half without the other and nothing changes on the wire.

## 3. The error object, read properly

The error object exists only while an error is being handled. In the debugger you won't see it during a normal run; it appears the moment a component fails. Its parts:

- `error.description`: one line saying what went wrong. Used most.
- `error.detailedDescription`: the same, sometimes longer.
- `error.errorType`: the type that handlers match on, such as `HTTP:NOT_FOUND`. It has `namespace` (`HTTP`) and `identifier` (`NOT_FOUND`).
- `error.cause`: the underlying Java exception. Useful in logs, never in a response.
- `error.errorMessage`: for an HTTP Request that got an error status back, **the backend's own response**. `error.errorMessage.payload` is the body the other system sent, and `error.errorMessage.attributes.statusCode` its status code. The class didn't use this, but it is the most useful field when a backend explains its own error.
- `error.childErrors`: the errors from several routes at once, used by Scatter-Gather ([Day 42](../super-detailed-notes/day42.md#10-an-error-in-a-route)).

### What the namespace tells you

The namespace says **which module raised the error**: `HTTP` for the HTTP connector, `DB` for the Database connector, `MULE` for the runtime itself (DataWeave failures, routing, security). So `MULE:EXPRESSION` means "a DataWeave expression failed inside Mule", not "the other system said no". When you read an error, look at the namespace first: it tells you where to start looking.

### Types have parents

Error types form a tree. At the top are `ANY` (everything you can handle) and `CRITICAL` (errors so severe they can only be logged, such as `OVERLOAD`; even `ANY` won't catch them). In between are general runtime types like `MULE:CONNECTIVITY`, `MULE:SECURITY` and `MULE:EXPRESSION`. Connector errors sit under them: `HTTP:UNAUTHORIZED` is a child of `MULE:CLIENT_SECURITY`, which is a child of `MULE:SECURITY`.

A handler matches **the type you name and all its children**. So a handler for `MULE:SECURITY` also catches `HTTP:UNAUTHORIZED`. That lets you handle a whole family in one place and still put a more specific handler above it.

## 4. Build it, with a check after each step

The class built this on the weather app ([super-detailed §7](../super-detailed-notes/day15.md#7-on-error-propagate)). Here are the steps, each with what you should see.

### Step 1: make the error happen and read its type

Before you write a handler, **see the error you're handling**. Run in Debug, send a wrong city, and when the component turns red, evaluate `error.errorType` in the debugger.

**You should see:** `HTTP:NOT_FOUND`. If you see `MULE:EXPRESSION` instead, the 404 was accepted as success by the response validator from Day 13 and the failure came later, in DataWeave ([Day 13 §4](../super-detailed-notes/day13.md#4-response-validator)). Remove 404 from the success codes so the HTTP Request itself fails. The lesson: **never guess the type, read it.**

### Step 2: add On Error Propagate for that type

Drag **On Error Propagate** into the flow's Error handling section and pick `HTTP:NOT_FOUND` from the Type list. Pick it from the list rather than typing it: the full `NAMESPACE:IDENTIFIER` has to be right, and the list only offers types that exist in your project.

Inside it, a Logger with `#[error.description]`, then a Transform Message that sets the payload and two variables:

```dataweave
%dw 2.0
output application/json
---
{
  errorStatusCode: 400,
  message: "City not found. Check the spelling and try again."
}
```

Variables `statusCode` = `400` and `reasonPhrase` = `"Bad Request"`.

Notice the message is our own text, not `error.description`. The class put the description in the body; that's fine for learning, but in a real API it sends the backend's URL to the consumer (see §7).

**You should see:** nothing different yet. The handler runs, but the Listener's Error Response section still sends its default.

### Step 3: wire the Listener's Error Response section

HTTP Listener → Responses → **Error Response**:

- Body: `#[payload]`
- Status code: `#[vars.statusCode default 500]`
- Reason phrase: `#[vars.reasonPhrase default "Internal Server Error"]`

The `default` is our addition. It means "if the variable was never set, use 500". Without it, an error that no handler shaped would come out with whatever the Listener falls back to, and your Error Response section would depend on every handler remembering to set both variables.

**You should see:** a wrong city now returns `400 Bad Request` with your JSON. If you see `404 Bad Request`, the payload and the variable disagree, exactly as happened in class: the status code comes from `vars.statusCode`, not from the JSON body.

### Step 4: handle your own failures as 5xx

Add a second On Error Propagate for `MULE:EXPRESSION` with status 500 and reason "Internal Server Error". An expression failure is our bug (a bad mapping, a bad decryption key), so the consumer can't fix it by changing the request.

**You should see:** break the mapping on purpose (for example a wrong secure property key, as in class) and get `500 Internal Server Error` with the JSON body.

### Step 5: end with ANY

Add a last On Error Propagate with type `ANY`, status 500, and a generic message. This catches everything you didn't plan for.

```xml
<error-handler>
  <on-error-propagate type="HTTP:NOT_FOUND"> ... 400 ... </on-error-propagate>
  <on-error-propagate type="MULE:EXPRESSION"> ... 500 ... </on-error-propagate>
  <on-error-propagate type="ANY"> ... 500 ... </on-error-propagate>
</error-handler>
```

**You should see:** a wrong host in the property file (`HTTP:CONNECTIVITY`) now returns your JSON with 500 instead of plain text. Day 16 shows what happens if you move `ANY` to the top ([Day 16 §3](../super-detailed-notes/day16.md#3-demonstration--any-at-the-top-vs-the-bottom)).

## 5. The doubts you will have

### 5.1 Why 400 when OpenWeatherMap said 404?

Because your consumer didn't call OpenWeatherMap; they called you. The status code describes **your** API's answer. From your consumer's view they sent a city that isn't valid, which is a bad request. Some teams would answer 404 ("no such city") instead, and that's also defensible. What isn't defensible is 500, because it tells the consumer to retry later, and retrying a misspelt city never works.

### 5.2 How do I decide between 4xx and 5xx in general?

Ask: **can the consumer fix it by changing the request?** If yes, 4xx (400 bad data, 401 no or wrong credentials, 403 not allowed, 404 no such resource). If no, 5xx: 500 for your own bugs, 502 when a backend answered badly, 503 when a backend is down, 504 when it timed out. This is the question interviewers are really asking.

### 5.3 What does "propagate" mean, exactly?

The handler runs its steps, and then **the error carries on** to whoever called this flow. For a flow that starts with a Listener, that's the Listener, which then uses its Error Response section. The error is still an error after the handler; you've only shaped it. Day 16 shows what happens when the caller is another flow.

### 5.4 Why did the response show `"city": "Mumbai"` in class?

The Error Response body was `payload`, and no handler matched. The error happened **before** the HTTP Request, so the payload was still the original request body. Unmatched errors send whatever is in the payload at that moment, which is why the `ANY` handler and the `default` in §4 Step 3 matter.

### 5.5 Can one handler catch two types?

Yes. The Type field takes a comma-separated list, for example `HTTP:BAD_REQUEST, HTTP:NOT_FOUND`. Or name a parent type (§3) to catch a whole family.

### 5.6 What is the When field next to Type?

A DataWeave condition that must be true for the handler to run, for example `#[error.errorMessage.attributes.statusCode == 429]`. Use it when the type alone can't tell two cases apart. Most handlers only need Type.

### 5.7 Does the handler log the error even if I don't add a Logger?

Yes. On Error Propagate and On Error Continue have a **Log Exception** setting that is on by default and logs the error at ERROR level before the handler runs. Your Logger adds the short, readable line; the automatic log has the full detail.

### 5.8 Can I use my own codes like `ERR-1700`?

Yes, inside the body, as long as consumer and provider agree on them. Keep the **HTTP status code** standard anyway, because every HTTP client, gateway and monitoring tool understands 400 and 500 without reading your documentation.

### 5.9 Does `EXPRESSION` without `MULE:` match?

The class wasn't sure. MuleSoft's documentation says the runtime's own errors have an **implicit `MULE` namespace**, and its examples write types like `CONNECTIVITY` with no prefix. So `EXPRESSION` means `MULE:EXPRESSION`. For any other module the namespace is required: `NOT_FOUND` alone is not `HTTP:NOT_FOUND`. Picking from the list writes the full name and avoids the question.

## 6. When it breaks

**The handler never runs; you still get plain text and 500**
- *Why:* The real error type is different from the one the handler names (the class expected `HTTP:UNAUTHORIZED` and got `MULE:EXPRESSION`)
- *Fix:* Read `error.errorType` in the debugger first, then pick the type from the list

**The handler runs, but the response doesn't change**
- *Why:* The Listener's Error Response section still uses its defaults
- *Fix:* Map body, status code and reason phrase to `payload` and the variables (§4 Step 3)

**`404 Bad Request`, or any status that doesn't match the body**
- *Why:* The `statusCode` variable and the JSON body were set to different numbers
- *Fix:* Set both from one value, or put the number in a variable and use it in the body too

**The error response contains the original request body**
- *Why:* No handler matched, so the payload was never replaced
- *Fix:* Add an `ANY` handler at the bottom

**A specific handler is never reached**
- *Why:* `ANY` (or a parent type such as `MULE:SECURITY`) sits above it
- *Fix:* Specific types first, parents after, `ANY` last

**The status code field fails with an expression error**
- *Why:* A spelling mistake in `vars.statusCode`, so the expression reads a variable that doesn't exist
- *Fix:* Copy the variable name from the Transform Message; add `default 500`

**The wrong city never fails at the HTTP Request; DataWeave fails later instead**
- *Why:* The response validator accepts 404 as success (Day 13)
- *Fix:* Only accept the codes you really treat as success

## 7. How real projects do it

### One error format for the whole organisation

The error body is part of the API contract. In real projects the architect defines it once, it is written into the API specification (Days 21–26), and every API uses it. A typical body has a code, a message for humans, a correlation ID and a timestamp:

```json
{
  "code": "CITY_NOT_FOUND",
  "message": "City not found. Check the spelling and try again.",
  "correlationId": "c0a8-77f1-4e12",
  "timestamp": "2024-11-26T10:15:30Z"
}
```

The correlation ID matters most. The consumer quotes it in a support ticket, and you search the logs for it. In DataWeave it's available as `correlationId`.

### Don't send internals to the consumer

`error.description` often contains backend URLs, ports, SQL or Java class names. **Log it; don't return it.** Return your own message, and keep the technical description in the log, where the correlation ID connects the two.

### A short list of specific handlers, then ANY

Most APIs need five or six specific handlers, chosen by which errors the consumer can act on: bad request, unauthorized, not found, method not allowed, the backend's connectivity and timeout. Everything else goes to `ANY` with a 500. The class gave the same number.

### Handlers written once, reused everywhere

Writing these handlers in every flow is repetitive and they drift apart. Day 16 moves them into a shared error handler file, and Day 27 reuses one from an existing project ([Day 27 §5](../super-detailed-notes/day27.md#5-reusing-an-error-handler)).

## 8. Interview corner

These go beyond the seven in the super-detailed notes:

1. **What's in the error object besides description and type?** `cause` (the Java exception), `errorMessage` (for an HTTP failure, the backend's own response, with `payload` and `attributes.statusCode`), and `childErrors` for routers like Scatter-Gather.
2. **What does the namespace in `HTTP:NOT_FOUND` tell you?** Which module raised the error: here the HTTP connector. `MULE:` errors come from the runtime itself.
3. **Does a handler for `MULE:SECURITY` catch `HTTP:UNAUTHORIZED`?** Yes. Error types have parents, and a handler matches its type and all children.
4. **Can `ANY` catch every error?** No. It catches every error you can handle. `CRITICAL` errors such as `OVERLOAD` can only be logged.
5. **How do you return the backend's error body to the consumer?** Read `error.errorMessage.payload` in the handler and map the parts you want into your own error format.
6. **Why not return `error.description` to the consumer?** It can expose internal URLs and technical detail. Log it with the correlation ID and return a designed message.
7. **What happens to the steps after the failing component?** They don't run. Control goes straight to the error handler, with the payload and variables as they were at the moment of failure.

## 9. Try it yourself

1. **Read the type before handling it.** Send a request with the wrong host in your property file and evaluate `error.errorType.namespace` and `error.errorType.identifier` in the debugger. *Expected:* `HTTP` and `CONNECTIVITY`.
2. **Show the backend's own body.** In the `HTTP:NOT_FOUND` handler, log `error.errorMessage.payload` and `error.errorMessage.attributes.statusCode`. *Expected:* OpenWeatherMap's JSON (it includes a message like "city not found") and `404`.
3. **Prove the `default`.** Remove the `ANY` handler and force an error that no handler matches. *Expected:* with `vars.statusCode default 500` in the Error Response section, the response is 500 with the current payload as its body; the variables were never set, and the default stepped in.

## 10. Where to read more

- The exact screens, handlers and Postman results from class: [super-detailed notes for Day 15](../super-detailed-notes/day15.md).
- The Listener's two sections, drawn: [detailed §2](../detailed-notes/day15.md#2-the-listeners-two-parallel-sections).
- Why the response showed the request body: [super-detailed §8.3](../super-detailed-notes/day15.md#83-why-the-response-showed-city-mumbai).
- Why the wrong city didn't fail at first (response validator): [Day 13 §4](../super-detailed-notes/day13.md#4-response-validator).
- The wrong secure key behind the `MULE:EXPRESSION` error: [Day 14 Deep dive §5](../deep-dive/day14.md#5-when-it-breaks).
- ANY at the top, parent and child flows, On Error Continue, the shared handler: [Day 16 Deep dive](../deep-dive/day16.md).
