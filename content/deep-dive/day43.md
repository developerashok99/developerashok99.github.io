# Day 43 Deep dive: the Async scope and how DataWeave thinks, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the async demo, the Playground tutorial screens and every selector tried. This page explains the ideas underneath: what the Async scope really hands to its branch, and the one mental model that makes every DataWeave script make sense (read, compute one expression, write). Every DataWeave example here was run on the DataWeave 2.11 engine that ships with Studio. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day43.md).

## 1. The problem in one minute

A loan API checks the applicant in half a second, then uploads scanned documents to a file server, which takes four seconds. If the upload sits in the main path, every customer waits four and a half seconds for an answer that was ready after half a second. Under load it is worse: each waiting request holds a thread and a connection.

The Async scope lets you say: **"start this work, but don't make the caller wait for it."** The response goes back as soon as the main path is done, and the upload finishes in the background.

The catch is in the same sentence. Nobody waits for the background work, so **nobody hears about it when it fails**. Using Async well means deciding, up front, who will notice a failure.

The second half of the day started DataWeave. The problem there is different: newcomers read a script as a list of steps, and then `map`, `default` and selectors feel like magic. They stop being magic once you see that a script is one expression.

## 2. The Async scope: what really happens

When the flow reaches the Async scope, Mule gives the scope **a copy of the event** and carries on with the next processor at once. The scope runs on a different thread.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Main flow
  participant A as Async scope
  participant F as File server
  C->>M: POST /loan
  M->>A: copy of the event
  M-->>C: 200 accepted
  A->>F: upload documents
  F-->>A: done or error
```

What follows from it:

- **Nothing comes back.** Whatever the scope sets (payload, variables) stays inside it. That is why the class saw "parent flow payload" in Postman with Async, and "child flow payload" without it ([super-detailed §5](../super-detailed-notes/day43.md#5-flow-reference-sync-vs-async)).
- **"Copy" is shallow.** MuleSoft's *Async Scope* page says the payload itself is not duplicated: both events point at the same payload object. With the usual immutable payloads (JSON, strings, streams already read into DataWeave values) you won't notice. If you build a mutable Java object and change it inside the scope, the main flow can see the change. Don't share mutable objects across the boundary.
- **Errors don't travel back.** The scope does not use the flow's error handler, and an error inside it does not reach the caller. MuleSoft's own example puts a **Try scope inside the Async scope** for this reason.
- **It runs later, maybe much later.** Under load, async work queues up. If the app is stopped or redeployed, work that hasn't run yet is lost with it.
- **Concurrency has a knob.** `maxConcurrency` limits how many async branches run at once. Without it, the runtime's thread pool decides. Setting it to `1` makes the background work run one at a time, which can protect a slow file server.

```xml
<async doc:name="Async" maxConcurrency="5">
  <try>
    <flow-ref name="upload-documents-flow"/>
    <error-handler>
      <on-error-continue>
        <logger level="ERROR" message="#['Upload failed for loan ' ++ vars.loanId]"/>
      </on-error-continue>
    </error-handler>
  </try>
</async>
```

### Async is not reliability

The class asked the right question: if the loan is approved and the documents are lost, what then? Async alone gives you **fire and forget**, and "forget" includes forgetting failures. When the work must happen, real projects put a message on a **persistent queue** (Anypoint MQ, or a JMS broker such as ActiveMQ) and let a separate flow consume it with retries. The queue keeps the message even if the app restarts. Async is fine for work you can afford to lose or redo: a cache refresh, an audit copy, a notification that a later job double-checks.

## 3. Build it, with a check after each step

The class built two flows ([super-detailed §4](../super-detailed-notes/day43.md#4-hands-on-async-scope-demo)). Here is the same build with a check at each step.

### Step 1: a parent flow that answers

Listener on `/async`, a Logger, Set Payload `"parent flow payload"`, a Logger.

**You should see:** `curl -i http://localhost:8081/async` returns `200` with `parent flow payload`.

### Step 2: a child flow without its own listener

Create a second flow whose first processor is a Set Payload `"child flow payload"`. It needs **no listener**: a Flow Reference always starts at the first processor, not at the source.

**If you leave a copied listener in it**, the app fails to deploy with `Already exists a listener matching that path and methods`. Two flows can share one listener configuration (one port), but each path and method pair must lead to one flow.

### Step 3: call it with a plain Flow Reference

**You should see:** the response is now `child flow payload`. The parent waited, and the child's payload and variables came back.

### Step 4: wrap the Flow Reference in Async

Right-click the Flow Reference → Wrap in → Async.

**You should see:** the response is `parent flow payload` again. To *prove* the child still ran, make the child slow on purpose and log at its end. Set its payload with DataWeave's `wait` function, which returns a value after a pause:

```dataweave
%dw 2.0
import wait from dw::Runtime
output application/json
---
"child flow payload" wait 3000
```

The response arrives first; the child's log line appears about 3 seconds later. Remove the wait when you are done: it holds a thread while it sleeps.

## 4. The doubts you will have about Async

### 4.1 Is Async the same as a separate flow with its own listener?

No. A listener flow is called over the network and has its own request and response. An Async branch lives inside the same app and the same event's world; it just doesn't block the caller. MuleSoft also notes that an Async scope is not reusable and is not something a Flow Reference can call; put the reusable part in a flow and call that flow from inside the scope, as the class did.

### 4.2 Can I read a variable set inside Async after the scope?

No. The main flow already moved on with its own copy. If the main path needs a result, the work isn't background work; don't make it async.

### 4.3 What about the response time the client sees?

It drops to the main path's time. But the server still does all the work, so CPU and memory use don't fall. Async improves **latency for the caller**, not total load.

### 4.4 Does Async work inside a transaction?

Treat it as outside. The branch runs on another thread, so it can't join the main flow's transaction. MuleSoft's *How Transactions Affect Scopes and Routers* page covers the details; don't put transactional work in Async and expect a rollback to undo it.

### 4.5 When should I *not* use Async?

When the caller must know the result (payment taken, order created), when the work must never be lost (use a queue), or when ordering matters (two async branches can finish in either order).

## 5. DataWeave: the idea that makes everything else make sense

A DataWeave script does three things, always in this order:

```mermaid
flowchart TD
  In["Input bytes: JSON, XML, CSV"] --> R[Reader]
  R --> V["DataWeave values"]
  V --> E["Body: one expression"]
  E --> W[Writer]
  W --> Out["Output in the output type"]
```

1. A **reader** turns the incoming bytes into DataWeave values: objects, arrays, strings, numbers, booleans, dates and null. The reader is chosen by the input's MIME type, which Mule already knows from the message (that's why Studio scripts never need an `input` line).
2. The **body** is **one expression** that computes a new value. There are no statements, no loops, no assignments. `payload.message` is a complete script. So is a 200-line object literal: it's still one expression whose parts are expressions.
3. A **writer** turns the result into the format named by `output`. **Writer properties** such as `header=false`, `indent=false` and `skipNullOn` belong to this last step; that is why they sit on the `output` line.

What follows from it:

- **The header configures; the body computes.** `%dw 2.0`, `output`, `var`, `fun` and `import` go above `---`. The result comes from below it.
- **Format conversion is free of effort.** JSON in, XML out: the reader and writer do it. Your body only shapes the data.
- **Variables are names, not boxes.** `var x = ...` names a value; it can't be changed later. Declaring the same name twice is an error.
- **Why "default is Java" matters.** Transform Message starts with `output application/java`. A Java writer doesn't produce text; it hands Mule Java objects (maps, lists). That's ideal when the next step is another DataWeave script, a Choice router or a connector, because nothing is serialised and parsed again. Write JSON or XML only where something needs those bytes: an HTTP response, a file, a queue.

### 5.1 Types you will meet

- **String** `"Asha"`, **Number** `42` or `3.5` (one type for both), **Boolean** `true`/`false` (lower case only), **Null** `null`.
- **Array** `[1, "two", true]`: the items may be of different types.
- **Object** `{name: "Asha", age: 34}`: an ordered list of key-value pairs, and **keys may repeat** (XML needs that).
- **Date and time** values written between pipes: `|2025-01-10|`, `|2025-01-10T09:30:00Z|`. Day 45 covers them.

`typeOf(...)` tells you a value's type. Running `[1, "two", true, null, {a: 1}, [2]] map typeOf($)` gives `["Number","String","Boolean","Null","Object","Array"]`.

## 6. Selectors: how to read the input

Here is one input used for every example below.

```json
{"name": "Asha",
 "orders": [{"id": 1, "total": 250}, {"id": 2, "total": 90}, {"id": 3, "total": 400}],
 "address": {"city": "Pune", "pin": "411001"}}
```

```dataweave
%dw 2.0
output application/json
---
{
  city:     payload.address.city,        // "Pune"
  first:    payload.orders[0].id,        // 1
  last:     payload.orders[-1].total,    // 400
  firstTwo: payload.orders[0 to 1].id,   // [1, 2]
  totals:   payload.orders.total,        // [250, 90, 400]
  allIds:   payload..id,                 // [1, 2, 3]
  phone:    payload.phone,               // null
  deep:     payload.phone.number,        // null, not an error
  outside:  payload.orders[99]           // null
}
```

Four rules explain every line:

1. **`.key` on an object** returns the value of the **first** matching key. On an **array of objects** it returns an **array**, one value from each object (`payload.orders.total`). This surprises people who expect an error.
2. **`.*key`** returns **every** matching value at that level as an array, even when there is only one. You need it when keys repeat inside one object, which is normal in XML: `payload.movies.*title`. On a JSON object with duplicate keys `a`, `payload.a` gives the first and `payload.*a` gives both.
3. **`..key`** searches at any depth. Handy for exploring, but on large payloads it walks everything, and it can pick up a same-named key you didn't mean. Prefer an exact path in production code.
4. **Selectors are null-safe.** A missing key gives `null`, and selecting anything from `null` gives `null` again. The script doesn't fail; the null quietly travels on until something that can't accept it (an operator, a writer) meets it. Day 44 is about handling that.

Indexes start at 0, negative indexes count from the end (`-1` is last), and both also work on strings: `"hello"[0]` is `"h"`, `"hello"[1 to 3]` is `"ell"`. A reversed range reverses: `[10, 20, 30][-1 to 0]` is `[30, 20, 10]`.

## 7. The doubts you will have about DataWeave

### 7.1 Do I need `input` in my scripts?

Not in Studio: Mule tells the reader the MIME type of the payload. You write `input` in the Playground, in a standalone `.dwl` test, or when the payload's MIME type is wrong and you need to override how it is read.

### 7.2 Does `%dw 2.0` pick the version?

No. It says "this is DataWeave 2 syntax". The engine version comes with your Mule runtime (for example, Mule 4.3 brought DataWeave 2.3, which added `update`). A feature works only if your runtime's engine has it, whatever the header says.

### 7.3 Why did `payload.name` give a string and `payload.*name` an array?

Because `.*` always returns an array. Use `.` when you expect one value and `.*` when there can be several. In XML-to-JSON work that choice decides whether you get the first book or all of them (Day 58).

### 7.4 Why is my range beyond the end not returning "what exists"?

The class saw a range past the end return the existing items. On the DataWeave 2.11 engine, `[1, 2, 3][1 to 8]` returned `null`. Behaviour at the edges can differ between engine versions, so **don't rely on out-of-range ranges**; check the size first (`sizeOf(payload)`), or use a range you know is valid.

### 7.5 Does `skipNullOn` remove empty strings?

No, only `null`. An empty string, empty array or empty object stays. For JSON the values are `arrays` (nulls inside arrays), `objects` (keys whose value is null) and `everywhere` (both). For XML they are `elements`, `attributes` and `everywhere`. The class notes list the XML values for both formats; the JSON ones are different.

### 7.6 Is the Playground safe for real data?

Treat it as a public website. Use made-up data that has the same shape. For real payloads, use Transform Message **Preview** in Studio or **Evaluate expression** while stopped at a breakpoint in the debugger. Both stay on your machine.

## 8. When it breaks

**`Already exists a listener matching that path and methods`**
- *Why:* Two flows listen on the same path and method (often a copied flow).
- *Fix:* Remove the listener from the flow that is only called by Flow Reference, or give it its own path.

**The deploy fails because the port is already in use**
- *Why:* Another process, or another app in the same Studio runtime, owns 8081.
- *Fix:* Stop it, or change the port in the listener configuration (better: in a property file, Day 14).

**The async work silently never happened**
- *Why:* An error inside the scope, with no Try inside it; or the app was stopped before queued work ran.
- *Fix:* A Try scope with logging inside Async; for work that must happen, a persistent queue.

**`Invalid input 's', expected ','` on the `output` line**
- *Why:* Two writer properties written without a comma between them, as in `output application/csv header=true skipNullOn="everywhere"`. The parser stopped at the `s` of the second property.
- *Fix:* Separate properties with commas: `output application/json indent=false, skipNullOn="everywhere"`. (Even with the comma, `skipNullOn` is not a CSV property; the CSV writer then refuses it with a message that lists the options it does accept.)

**The output is full of `null`, with no error**
- *Why:* A typo in a selector, or the wrong level (`payload.order.id` when it is `payload.orders`). Selectors never fail.
- *Fix:* Output `payload` alone first, then build the path one step at a time.

**The script complains that the input doesn't match**
- *Why:* The input pane's format doesn't match the data (the class set JSON for a CSV sample).
- *Fix:* Set the input MIME type to the real format.

## 9. How real projects do it

- **Async for side work only:** audit copies, notifications, cache warm-ups. Anything that must happen goes to Anypoint MQ or JMS with a dead-letter queue.
- **Always a Try inside Async,** with an ERROR log that carries a correlation ID or business key, so the failure can be found later.
- **Set `maxConcurrency`** when the background target is fragile (an SFTP server, a rate-limited API).
- **DataWeave in files:** larger scripts go in `src/main/resources/dwl/*.dwl` and are referenced from Transform Message. They can be reviewed in pull requests and tested with MUnit.
- **Leave `application/java` between steps;** write JSON or XML only at the edges.
- **Use exact paths, not `..`,** in production mappings, so a new field with the same name in a new API version can't sneak into your output.

## 10. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **What does the Async scope pass to its branch, and what comes back?** A copy of the event (the payload object itself is shared, not duplicated); nothing comes back to the main flow.
2. **How are errors inside Async handled?** They don't reach the caller and the flow's error handler isn't used. Put a Try scope inside the Async scope.
3. **Async or a queue?** Async for work you can lose or redo; a persistent queue (Anypoint MQ, JMS) for work that must survive a crash or restart.
4. **What limits parallel async work?** The `maxConcurrency` attribute; without it the runtime's thread pool decides.
5. **What does a DataWeave script consist of at runtime?** A reader for the input format, one body expression, and a writer for the output format; writer properties tune the last step.
6. **What does `payload.name` return when `payload` is an array of objects?** An array with each object's `name`.
7. **What happens when a selector finds nothing?** It returns `null`; selecting from `null` returns `null`. No error until something can't accept null.
8. **`skipNullOn` values for JSON?** `arrays`, `objects`, `everywhere`. It never removes empty strings.

## 11. Try it yourself

1. **Prove the background work runs.** Make the child flow wait 3 seconds (the `wait` script from §3, Step 4) and log at the end. *Expected:* with Async, `curl` returns in well under a second and the child's log line appears about 3 seconds later; without Async, `curl` takes about 3 seconds.
2. **Selectors on an array.** With the orders input from §6, write `payload.orders.id`, `payload.orders.*id` and `payload.orders[1].id`. *Expected:* `[1, 2, 3]`, `[1, 2, 3]`, `2`.
3. **Writer properties.** On the input `[{"id": 1, "email": null}, {"id": 2, "email": ""}]`, try `output application/json skipNullOn="objects"`. *Expected:* the first object loses `email`, the second keeps `"email": ""`. Then add `indent=false` with a comma and see it all on one line.

## 12. Where to read more

- The async demo screens and results: [super-detailed §4–6](../super-detailed-notes/day43.md#4-hands-on-async-scope-demo).
- Script anatomy and MIME types as shown in class: [super-detailed §9](../super-detailed-notes/day43.md#9-where-scripts-are-written-and-script-anatomy) and [§10](../super-detailed-notes/day43.md#10-mime-types-and-writer-properties).
- Every selector tried in the Playground: [super-detailed §13](../super-detailed-notes/day43.md#13-selectors).
- What to do with the nulls selectors give you: [Day 44 Deep dive](../deep-dive/day44.md#2-the-idea-that-makes-everything-else-make-sense).
- Ports and property files: [Day 14 Deep dive](../deep-dive/day14.md#5-when-it-breaks).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Who holds port 8081:** `ss -ltnp | grep 8081` shows the process (use `sudo` to see processes of other users). Stop it, or change the port.
- **Testing the endpoint:** `curl -i http://localhost:8081/async` instead of Postman; `time curl -s http://localhost:8081/async` shows the difference Async makes.
- **Watching the async log line arrive:** Studio's console shows it; the same lines are in the app's log file under the Studio runtime's `mule/logs/` folder (Day 58 has the full path), which you can follow with `tail -f`.
