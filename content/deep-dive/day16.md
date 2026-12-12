# Day 16 Deep dive: Propagate vs Continue, Try, error mapping, global handlers and Raise Error, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the XML cut-and-paste, ANY moved up and down, the loan-age demo. This page explains the topic. It shows **what the caller sees** after each kind of handler, **where each level of error handling fits**, and **what breaks if you get it wrong**. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day16.md). Day 15's basics are in the [Day 15 Deep dive](../deep-dive/day15.md).

## 1. The problem in one minute

Day 15 ended with one flow and three handlers. Real APIs don't look like that:

- An order API has a main flow and ten child flows called with Flow Reference. **Who handles an error in a child: the child, the parent, or both?** And what does the consumer get?
- The same six handlers are needed in all of those flows. **Copy them ten times** and they drift apart within a month.
- A nightly job sends 500 customer records to a CRM. Record 37 has a bad email. **Should the other 499 fail with it?**
- A loan API gets an application from a 70-year-old. Every system works fine. **How do you fail a request when nothing technical failed?**

Each question has its own tool: Propagate or Continue, a global error handler, Try with On Error Continue, and Raise Error. Error mapping helps you tell apart two calls that fail with the same type.

## 2. The idea that makes everything else make sense

**A handler decides what its caller sees.** On Error Propagate hands the caller an **error**. On Error Continue hands the caller a **success**, with whatever payload the handler produced. The caller can be the Listener, a parent flow, or the flow around a Try scope; the rule is the same for all of them.

```mermaid
flowchart TD
  Err[Error in child flow] --> C{Child handler type?}
  C -->|Continue| Back[Flow Reference returns normally]
  Back --> Next[Parent runs next step]
  C -->|"Propagate or none"| P{Parent handler type?}
  P -->|Continue| Ok[Listener Response, 200]
  P -->|"Propagate or none"| Bad[Listener Error Response]
```

What follows from it:

- **Propagate passes the error up one level at a time.** A matching Propagate in the child runs, then the parent's handlers get the same error and can run too. Both log, both can change the payload; the last one to run decides what the Listener sends.
- **Continue stops the error where it is.** The caller never learns there was an error. For a whole flow behind a Listener, that means the consumer gets 200 OK even though the request failed, which is why the class showed it only to warn against it.
- **No handler means Propagate.** If no handler matches, the error goes up exactly as if a Propagate had matched.
- **A Try scope is a caller too.** Continue inside a Try means "the Try succeeded"; the flow goes on with the next step after the Try.

> **A correction to the detailed notes.** The sequence diagram in [detailed §3](../detailed-notes/day16.md#3-on-error-propagate-across-parentchild-flows-flow-reference) says that when the child has a matching handler, the error is "handled locally" and a "shaped response returns normally" to the parent. That's true only for **On Error Continue**. With On Error Propagate, which the class used, the child's handler runs and **the error still goes to the parent**, as the class said and the [super-detailed §4.2](../super-detailed-notes/day16.md#42-parent-and-child-flows) records.

### Propagate and Continue side by side

On Error Propagate:
- The caller gets an error
- Behind a Listener: the **Error Response** section, 500 unless you set a code
- A transaction owned by the failing scope is **rolled back**
- Use it: almost always, at flow and global level

On Error Continue:
- The caller gets a success, with the handler's payload as the result
- Behind a Listener: the normal **Response** section, 200 unless you set a code
- A transaction owned by the failing scope is **committed**
- Use it: inside a Try, where one failure must not stop the rest

The transaction rows come from MuleSoft's *On-Error Components* page. They will matter on the database days: Continue commits whatever was done before the error.

## 3. Build it, with a check after each step

### Step 1: prove the order once yourself

The class moved the `ANY` handler to the top through the XML and back ([super-detailed §3](../super-detailed-notes/day16.md#3-demonstration--any-at-the-top-vs-the-bottom)). Do the same once.

**You should see:** with `ANY` first, a `MULE:EXPRESSION` error lands in `ANY`. With `ANY` last, it lands in its own handler, and an unplanned `HTTP:CONNECTIVITY` lands in `ANY`. Studio shows no warning in either case. The order is only in the XML, so read the XML when in doubt.

A tip for the XML editing: you don't need the "dummy Logger" trick. A self-closing tag `<on-error-propagate type="ANY" />` can be turned into an open and close pair by hand (`<on-error-propagate type="ANY">` … `</on-error-propagate>`), then you paste between them. Either way, accept Studio's offer to regenerate duplicate `doc:id` values.

### Step 2: a child flow, both ways

Move the HTTP Request and the Transform into a second flow, `get-weather-flow`, and call it with a Flow Reference. Give the child an On Error Propagate for `ANY` that only logs.

**You should see:** a wrong host still returns your 500 JSON. The child's logger prints, then the parent's `ANY` handler prints too, and the parent's variables decide the response.

Now change the child's handler to **On Error Continue** that sets the payload to `{"temperature": null}`.

**You should see:** a **200** response. The Flow Reference returned normally, the parent carried on with the next step, and the parent's handlers never ran. That is the whole difference between the two handlers, seen from the caller.

### Step 3: Try with On Error Continue, the real use

Select the components that may fail (click the first, Shift+click the last), right-click → **Wrap in → Try**. In the Try's error handling, add On Error Continue with a Logger and a Transform that sets a fallback payload.

```xml
<try doc:name="Try">
  <http:request config-ref="Weather_Request_config" method="GET" path="${weather.request.path}" />
  <ee:transform> ... </ee:transform>
  <error-handler>
    <on-error-continue type="HTTP:CONNECTIVITY, HTTP:TIMEOUT">
      <logger level="WARN" message="#['Weather API unavailable: ' ++ error.description]" />
      <set-payload value='#[output application/json --- { temperature: null, note: "weather unavailable" }]' />
    </on-error-continue>
  </error-handler>
</try>
<logger message="#[payload]" />
```

**You should see:** with a wrong host, the last Logger still runs and prints the fallback payload. Payload and variables changed inside the Try, including inside its handler, carry on after it.

Notice the handler names **specific types**, not `ANY`. A Try that swallows every error also swallows your bugs. Let the errors you didn't plan for go to the flow's handlers.

### Step 4: error mapping

On the HTTP Request → **Error Mapping** tab, map `HTTP:CONNECTIVITY` to `WEATHER:CONNECTIVITY`.

```xml
<http:request config-ref="Weather_Request_config" method="GET" path="${weather.request.path}">
  <error-mapping sourceType="HTTP:CONNECTIVITY" targetType="WEATHER:CONNECTIVITY" />
</http:request>
```

**You should see:** a wrong host now produces `WEATHER:CONNECTIVITY`. A handler for `HTTP:CONNECTIVITY` no longer matches; write one for `WEATHER:CONNECTIVITY`, or it falls to `ANY` as in class.

Why bother? **Because two calls can fail with the same type.** If a flow calls a weather API and a currency API, both raise `HTTP:CONNECTIVITY` and your handler can't tell which one was down. Map each to its own type (`WEATHER:CONNECTIVITY`, `CURRENCY:CONNECTIVITY`) and give each its own message. MuleSoft's own example does exactly this, with two requests mapped to two custom types.

The mapping only applies to **that one operation**. A second HTTP Request in the same flow still raises `HTTP:CONNECTIVITY`.

### Step 5: one error handler for the whole app

1. New → **Mule Configuration File** → `global-error-handler.xml`.
2. Drag an **Error Handler** onto the canvas (On Error Propagate can't sit at the top level of a file; it needs this container), give it a name, and move your handlers into it.
3. Use it, one of two ways:
   - **As the app's default:** Global Elements → Create → **Configuration** → Default Error Handler = your handler. Every flow that has no error handler of its own now uses it.
   - **From a flow:** in the flow's error handling, reference it by name.

```xml
<!-- global-error-handler.xml -->
<error-handler name="global-error-handler">
  <on-error-propagate type="HTTP:NOT_FOUND"> ... </on-error-propagate>
  <on-error-propagate type="MULE:EXPRESSION"> ... </on-error-propagate>
  <on-error-propagate type="ANY"> ... </on-error-propagate>
</error-handler>

<!-- any config file -->
<configuration defaultErrorHandler-ref="global-error-handler" />

<!-- or, inside one flow -->
<error-handler ref="global-error-handler" />
```

**You should see:** the main flow, now with no handler of its own, still returns your JSON for every error.

The class used Studio's generated name (`common-error-handlerError_Handler`). Rename it to something short: the name is typed in every reference.

### Step 6: Raise Error for a business rule

For the loan rule (age 18 to 65), a Choice router checks the age and the Default route raises your own error:

```xml
<choice>
  <when expression="#[payload.age >= 18 and payload.age <= 65]">
    <set-payload value="Loan application is successful" />
  </when>
  <otherwise>
    <raise-error type="LOAN:AGE_NOT_ELIGIBLE" description="Age must be between 18 and 65" />
  </otherwise>
</choice>
```

Then add a handler for `LOAN:AGE_NOT_ELIGIBLE` that returns **422 or 400** with a clear message.

**You should see:** age 45 → the success text; age 68 → your handler's response. Without a handler, the class got `500 Server Error` with the description as text, which tells the consumer "our server broke" about a rule they broke. A business rule needs a 4xx.

`>= 18 and <= 65` says the same as the class's `> 17 and < 66` for whole numbers, but reads like the rule itself, and it stays right if someone sends `17.5`.

## 4. The doubts you will have

### 4.1 On Error Continue set `statusCode` to 500. Why did the consumer get 200?

Because Continue sends the result to the Listener's **Response** section, and in class that section didn't read `vars.statusCode`. If you map `vars.statusCode` in the Response section too, Continue can send any code. But if you find yourself doing that for a whole flow, you want Propagate.

### 4.2 My flow has its own handler and the app has a default one. Which runs?

The flow's own. The app's default is for flows **without** an error handler. They don't merge, and MuleSoft's documentation doesn't promise that an error the flow's handlers don't match falls through to the global one. So don't count on it: either reference the global handler from the flow, or end the flow's handler with `ANY`.

### 4.3 Can I put an error handler on a sub-flow?

No. Sub-flows have no error handling section. An error in a sub-flow is handled by the flow that called it. If a sub-flow needs its own handling, put a Try scope inside it.

### 4.4 Is an empty Type the same as ANY?

That's what the class said and saw. Still, write `ANY` explicitly: it reads clearly in the XML, and the next developer doesn't have to know the rule.

### 4.5 Can I raise `HTTP:NOT_FOUND` myself with Raise Error?

No. MuleSoft's *Raise Error* reference says you can't use the namespaces of connectors or modules (`HTTP`, `DB`, `FILE`…); they belong to those modules. Use your own namespace: `LOAN:`, `APP:`, or the API's name.

### 4.6 Do I have to declare a custom type like `LOAN:AGE_NOT_ELIGIBLE` somewhere?

No separate file: the Raise Error or error mapping that uses it declares it. The catch is the other direction. A handler that names a custom type **nothing raises or maps** stops the app from deploying, because Mule checks error types at deploy time. Day 30 hit exactly this ([Day 30 Q6](../super-detailed-notes/day30.md#q6-why-did-deployment-fail-when-the-handler-referenced-a-custom-error-type)).

### 4.7 Try or a flow handler: how do I choose?

Ask what should happen **after** the error. If the request should fail, let it reach the flow (or global) handler. If the flow should carry on, with a fallback value or with the next record, wrap the risky part in a Try with On Error Continue. Try with On Error Propagate is for when you want to log or clean up around one step and still fail.

### 4.8 Does Choice need a Default route?

Studio adds one, and the XML lets you remove it. Keep it, and make it do something explicit: a sensible fallback or a Raise Error. A request that matches no condition is usually a request you didn't expect, and you want to know about it.

### 4.9 Is Choice related to error handling?

Not technically, but it works the same way: conditions are checked in order and **the first true one wins**. So, as with `ANY`, put narrow conditions first and broad ones later.

## 5. When it breaks

**The consumer gets 200 OK for a request that failed**
- *Why:* On Error Continue at flow level (or in a child flow) turned the error into a success
- *Fix:* Use On Error Propagate at flow level; keep Continue inside a Try with specific types

**A handler for `HTTP:CONNECTIVITY` stopped matching**
- *Why:* An error mapping on the operation now raises your custom type instead
- *Fix:* Handle the mapped type, or match its parent `MULE:CONNECTIVITY`

**The app won't deploy after you added a handler for a custom type**
- *Why:* Nothing in the app raises or maps that type yet, or it's misspelt
- *Fix:* Add the Raise Error or mapping first, and copy the type from it

**The specific handler is skipped and ANY runs**
- *Why:* `ANY` is above it in the XML
- *Fix:* Move `ANY` to the bottom of `<error-handler>`

**Studio shows red XML after a paste**
- *Why:* The pasted block landed outside the `<on-error-…>` tags, or outside `<error-handler>`
- *Fix:* Each handler must sit inside `<error-handler>`, and its steps inside the handler's open and close tags

**Studio asks about duplicate `doc:id` values**
- *Why:* Pasted components carry the IDs of the originals
- *Fix:* Click Yes to regenerate them; IDs must be unique

**A Try swallows an error you needed to see**
- *Why:* On Error Continue with `ANY`, or with an empty type
- *Fix:* Name the types you expect. The error is still logged at ERROR level by default (the handler's Log Exception setting), so check the log, but the consumer won't know

**A target variable from a Flow Reference is missing after an error**
- *Why:* When the called flow fails, the Flow Reference's target variable is not set
- *Fix:* Set a fallback in the handler that catches it

**The new app won't start: port already in use**
- *Why:* Another app from Studio is still running on 8081 (the class hit this with the raise-error demo)
- *Fix:* Stop the other app, or give the new one another port

## 6. How real projects do it

### A global handler in its own file

Most teams keep `global-error-handler.xml` (or `common-error-handler.xml`) with the agreed handlers and set it as the app's default. It's usually copied from a template project, so every API in the company answers errors the same way. Day 27 does this for the course project ([Day 27 §5](../super-detailed-notes/day27.md#5-reusing-an-error-handler)).

### APIkit generates handlers for you

When an API is built from a RAML specification (Day 26), APIkit generates handlers for its own error types (bad request, not found, method not allowed, and others) with the right status codes. Teams keep those and add their own for backends and business rules.

### Error mapping where you call several backends

Map each backend's connectivity and timeout errors to its own type. Then the log, the response and the alert all name the system that was down, which is the first thing an on-call engineer asks.

### Raise Error with your own namespace

Pick one namespace per API (`ORDERS:`, `LOAN:`) and keep a list of its identifiers in the API's documentation, with the status code each maps to. The Validation module (Day 30) raises errors too; teams often map its errors into their own namespace ([Day 30 §6.4](../super-detailed-notes/day30.md#64-error-mapping)).

### On Error Continue only where partial success is the design

Inside For Each, so one bad record doesn't stop the rest ([Day 48 §8.1](../super-detailed-notes/day48.md#81-try--on-error-continue)), and around optional enrichment calls whose failure should give a fallback value. Never as the main handler of an API flow.

### Test the error paths

Each handler is a promise to the consumer. MUnit can mock an error and check the status code and body that come out ([Day 40 §7](../super-detailed-notes/day40.md#7-error-handler-tests-manual)). One test per error type is the usual rule.

## 7. Interview corner

These go beyond the nine in the super-detailed notes:

1. **A child flow's On Error Continue handles an error. What does the parent see?** A normal return from the Flow Reference, with the handler's payload. The parent's handlers don't run.
2. **What happens to a transaction with each handler?** Propagate rolls back a transaction owned by the failing scope; Continue commits it.
3. **A flow has its own error handler, and the app has a default one. Which applies?** The flow's own. The default is only for flows without a handler.
4. **Can a sub-flow have an error handler?** No; its errors go to the calling flow. Use a Try inside the sub-flow if it needs its own handling.
5. **Why map errors if `ANY` catches everything anyway?** To tell apart failures of the same type from different operations, and to give them their own status codes and messages.
6. **Can you raise `HTTP:NOT_FOUND` with Raise Error?** No. Connector and module namespaces are reserved; use a custom namespace.
7. **Can `ANY` catch every error?** No. `CRITICAL` errors, such as `OVERLOAD`, can only be logged, and errors in the source (the Listener itself) can't be handled by the flow.
8. **What does a Try with no On Error Continue give you?** A place to handle one group of steps differently, for example to log context and then propagate, without changing the flow's handlers.

## 8. Try it yourself

1. **Propagate vs Continue through a Flow Reference.** Build Step 2 both ways. *Expected:* Propagate in the child → both loggers print and the consumer gets your error response; Continue in the child → only the child's logger prints and the consumer gets 200.
2. **Map two backends apart.** Add a second HTTP Request (any public API) after the weather call. Map each one's `HTTP:CONNECTIVITY` to its own type and give each handler its own message. Break one host at a time. *Expected:* the message names the API that was down.
3. **A business error with the right status.** Build Step 6 and handle `LOAN:AGE_NOT_ELIGIBLE` with 422 and `{"message": "Age must be between 18 and 65"}`. *Expected:* age 68 → `422` with that JSON; age 18 and 65 → success; age 17 → 422.

## 9. Where to read more

- The exact screens and XML moves from class: [super-detailed notes for Day 16](../super-detailed-notes/day16.md).
- Errors moving between parent and child flows: [super-detailed §4.2](../super-detailed-notes/day16.md#42-parent-and-child-flows).
- On Error Continue's 200 demo: [super-detailed §5.2](../super-detailed-notes/day16.md#52-demonstration).
- The global handler steps: [super-detailed §8.1](../super-detailed-notes/day16.md#81-application-global-level--steps); Try: [§8.2](../super-detailed-notes/day16.md#82-component-level--try-scope).
- The basics (error object, order, ANY): [Day 15 Deep dive](../deep-dive/day15.md).
- The handler reused in the course project: [Day 27 §5](../super-detailed-notes/day27.md#5-reusing-an-error-handler); error mapping with the Validation module: [Day 30 §6.4](../super-detailed-notes/day30.md#64-error-mapping).
- Errors inside parallel routes: [Day 42 §10](../super-detailed-notes/day42.md#10-an-error-in-a-route); inside a loop: [Day 48 §8.1](../super-detailed-notes/day48.md#81-try--on-error-continue).
- Testing error handlers: [Day 40 §7](../super-detailed-notes/day40.md#7-error-handler-tests-manual).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Port already in use:** find what holds 8081 with `ss -ltnp | grep 8081` (instead of `netstat -ano` on Windows), then stop that app in Studio or end the process with `kill <pid>`.
- **Testing error responses without Postman:** `curl -i` prints the status line, so you see the status code and reason phrase together: `curl -i -X POST http://localhost:8081/raiseerror -H 'Content-Type: application/json' -d '{"age": 68}'`.
- **Single quotes around JSON** in `curl -d` stop bash from touching `$`, `!` or double quotes inside it.
