# Day 58 Deep dive: logging levels, log4j2 and the last DataWeave tools, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the level list, the Runtime Manager screens, and the DataWeave demos, two of which didn't work live. This page explains the topic: how a log line decides whether to appear, what `log4j2.xml` really controls, how to get more detail from a running app without hurting it, and working versions of the `flatMap` and XML-attribute scripts the class promised to send. Every DataWeave example was run on the DataWeave 2.11 engine that ships with Studio. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day58.md).

## 1. The problem in one minute

At 2 a.m. an order fails in production. The log shows the request coming in and an error going out, and nothing in between. Someone turns on DEBUG for the whole app. Within minutes the log is a flood: every HTTP header, every connection, the app slows down, older lines roll out of the log store before anyone reads them, and the DEBUG output of a connector has printed an access key into a log that thirty people can read.

Logging is a trade-off between **seeing enough** and **paying for it** in speed, storage and secrets. Doing it well means knowing exactly which switch turns on which lines.

## 2. The idea that makes everything else make sense

Every log line has **a level** (how important it is) and **a category** (who wrote it, usually a Java package name). It is printed only if **its level is at or above the threshold set for its category**.

```mermaid
flowchart TD
  L["Logger runs at level INFO"] --> C["Its category is looked up"]
  C --> T{"Level at or above threshold?"}
  T -->|No| Drop["Dropped silently"]
  T -->|Yes| A[Appender]
  A --> F["App log file"]
  A --> CH["CloudHub log viewer"]
```

Two different settings meet here, and mixing them up is the source of most confusion:

- **The level on the Logger component** says how important *this message* is. It is chosen by the developer, in the flow.
- **The threshold for the category** says which messages are *let through*. It is set in `log4j2.xml`, or in Runtime Manager for a deployed app.

The order from most detailed to most severe is **TRACE < DEBUG < INFO < WARN < ERROR** (log4j2 also has FATAL above ERROR, which the Logger component doesn't offer). A threshold of INFO lets INFO, WARN and ERROR through and drops DEBUG and TRACE.

What follows from it:

- **A Logger set to ERROR prints every time it runs.** The super-detailed notes say a Logger at ERROR "prints only when there is an error" ([§2.2](../super-detailed-notes/day58.md#22-the-hierarchy--what-gets-printed)). That isn't how it works: the Logger doesn't know whether an error happened. It writes its message, tagged ERROR, each time the flow reaches it, and since ERROR is above the usual INFO threshold, it always appears. Put an ERROR Logger in a normal flow path and your log fills with false alarms. ERROR Loggers belong **inside error handlers**, where reaching them *means* something failed.
- **A Logger set to DEBUG prints nothing at the default threshold.** That's useful: you can leave detailed DEBUG Loggers in the code, and they cost almost nothing until someone lowers the threshold for that category.
- **Thresholds follow the package tree.** A setting for `org.mule` applies to `org.mule.extension.http` too, unless that package has its own line. That's why setting `org.mule` to DEBUG turns on everything Mule writes, and setting one connector's package turns on only that connector.

## 3. Reading the real `log4j2.xml`

Every new Studio project gets `src/main/resources/log4j2.xml`. Trimmed, it looks like this (`my-app` is your project name):

```xml
<Configuration>
  <Appenders>
    <RollingFile name="file"
        fileName="${sys:mule.home}${sys:file.separator}logs${sys:file.separator}my-app.log"
        filePattern="${sys:mule.home}${sys:file.separator}logs${sys:file.separator}my-app-%i.log">
      <PatternLayout pattern="%-5p %d [%t] [processor: %X{processorPath}; event: %X{correlationId}] %c: %m%n"/>
      <SizeBasedTriggeringPolicy size="10 MB"/>
      <DefaultRolloverStrategy max="10"/>
    </RollingFile>
  </Appenders>

  <Loggers>
    <!-- Http Logger shows wire traffic on DEBUG -->
    <!--AsyncLogger name="org.mule.service.http.impl.service.HttpMessageLogger" level="DEBUG"/-->
    <AsyncLogger name="org.mule.service.http" level="WARN"/>
    <AsyncLogger name="org.mule.extension.http" level="WARN"/>

    <!-- Mule logger -->
    <AsyncLogger name="org.mule.runtime.core.internal.processor.LoggerMessageProcessor" level="INFO"/>

    <AsyncRoot level="INFO">
      <AppenderRef ref="file"/>
    </AsyncRoot>
  </Loggers>
</Configuration>
```

Read it as two halves:

- **Appenders say where lines go.** Here: one file, `<mule home>/logs/my-app.log`, rolled over at 10 MB, keeping 10 old files (`my-app-1.log` … `my-app-10.log`). The pattern adds the level (`%p`), time (`%d`), thread (`%t`), the processor path and **the correlation ID** of the event, the category (`%c`) and your message (`%m`).
- **Loggers set thresholds per category.** The root says INFO for everything not listed. The HTTP packages are raised to WARN so normal traffic doesn't flood the log. The Logger component's own category, `LoggerMessageProcessor`, is at INFO.

The commented-out `HttpMessageLogger` line is the **wire log**: uncomment it and every HTTP request and response is written in full. It is the fastest way to see exactly what was sent to or received from an API, and it is exactly the kind of setting the class warned about: full bodies and headers, including `Authorization`.

### 3.1 Your own categories

The Logger component has an optional **category** field. Give business logs their own:

```xml
<logger level="INFO" category="com.acme.orders" message="#['Order ' ++ payload.orderId ++ ' accepted']"/>
<logger level="DEBUG" category="com.acme.orders" message="#[write(payload, 'application/json')]"/>
```

```xml
<AsyncLogger name="com.acme.orders" level="DEBUG"/>
```

Now you can turn on the detailed order logs alone, without touching Mule's own categories.

### 3.2 Asynchronous logging

`AsyncLogger` and `AsyncRoot` hand the line to a background thread, so the flow doesn't wait for the disk. MuleSoft's *Configuring Logging* page says Mule logs asynchronously by default, and that if logs serve as an **audit trail** you should use the synchronous `Logger` and `Root` elements instead, so a crash can't lose lines that were still queued.

## 4. Which level for which message

A practical guide for your own Logger components:

- **ERROR:** something failed and needs a human. In error handlers, with the error description, the business key and the correlation ID.
- **WARN:** something unusual that the app handled: a retry that succeeded, a default value used for a missing field, a slow response.
- **INFO:** the milestones of a request: received, called the backend, responded. A few lines per request, never full payloads.
- **DEBUG:** details for troubleshooting: payloads (masked), variables, decisions taken. Off in production by default.
- **TRACE:** rarely used by application code; some connectors and libraries write their deepest detail here.

**Warnings are not noise.** The class said warnings are mostly ignored. In a healthy system a WARN should be rare and mean something; if your log is full of them, fix the cause or lower those messages to INFO, so the real warnings stand out.

## 5. Getting more detail from a running app

### 5.1 Where the switch is

- **Studio:** edit `log4j2.xml` in the project (for example `<AsyncLogger name="org.mule.extension.http" level="DEBUG"/>`) and run again.
- **Your own server:** the app's `log4j2.xml` travels inside the app. Change it and redeploy, or follow your team's procedure. The runtime's own `conf/log4j2.xml` controls the runtime log, `logs/mule_ee.log`.
- **CloudHub 1.0:** Runtime Manager → the app → **Settings → Logging**: choose a level and enter a package, then **Apply Changes**, as shown in class ([super-detailed §3](../super-detailed-notes/day58.md#3-enabling-debug-logs-for-a-deployed-application)).
- **CloudHub 2.0:** the same kind of setting (a level plus an optional package name) is on the app's page in Runtime Manager. MuleSoft notes that **applying a log-level change restarts the application** there, so plan it like a small deployment.
- **Runtime Fabric:** MuleSoft documents an app property, `logging.level.<package>=<LEVEL>`, set on the app's Properties tab.

### 5.2 Which package

- `org.mule.extension.http`: HTTP Listener and Request operations.
- `org.mule.service.http.impl.service.HttpMessageLogger`: full HTTP wire traffic.
- A connector's own package: open its configuration or its documentation page to find it (the class copied the S3 and Salesforce packages from the connector configuration).
- Your own category (§3.1): your business details only.
- `org.mule`: everything Mule writes. Almost never the right choice in production.

### 5.3 What "verbose" costs

- **Speed:** more lines means more work per request. The async appender helps, but a busy app at DEBUG can still slow down.
- **Storage:** MuleSoft's CloudHub log page says CloudHub keeps up to 100 MB of logs per application per worker, or 30 days, whichever comes first. A flood of DEBUG lines can push out the lines you needed.
- **Secrets:** wire logs and connector DEBUG output can contain tokens, passwords and personal data. Anyone who can read the logs can read them.

So the safe sequence is the one the class gave, made exact: **one package, the lowest level that answers the question, for as short a time as possible, then back to the normal level, and tell the team the logs contain sensitive data.**

## 6. The doubts you will have about logging

### 6.1 The Logger dropdown has no FATAL. Do I need it?

No. FATAL is a log4j2 level used by some libraries. For your messages, ERROR is the top.

### 6.2 Why do I see WARN lines from HTTP but no INFO lines from it?

Because the default file raises `org.mule.extension.http` and `org.mule.service.http` to WARN. Lower them to see more.

### 6.3 Does a DEBUG Logger cost anything when DEBUG is off?

Very little: the line is dropped before it is written. The message expression may still be evaluated, so avoid heavy expressions (like `write(payload, ...)` on a huge payload) in Loggers that run on every request.

### 6.4 Does CloudHub use my `log4j2.xml`?

CloudHub collects your app's logs for the Runtime Manager log viewer. If you want to send logs to your own system (Splunk, ELK), MuleSoft's *Integrate with Your Logging System Using Log4j* page explains adding appenders in `log4j2.xml`, and on CloudHub 1.0 keeping the CloudHub appender so logs still reach Runtime Manager. The "Disable CloudHub logs" option on CloudHub 1.0 has to be requested from MuleSoft before it appears.

## 7. `flatten` and `flatMap`

### 7.1 `flatten`: remove one level of nesting

`flatten(Array<Array<T> | Q>): Array<T | Q>`, and `flatten(null)` is `null`. MuleSoft's reference says it flattens **only the first level** and omits empty sub-arrays:

```dataweave
flatten([1, 2, 3, [4, 5], [8]])          // [1, 2, 3, 4, 5, 8]
flatten([1, [2, [3, 4]], [], [5]])       // [1, 2, [3, 4], 5]
flatten(flatten([1, [2, [3, 4]]]))       // [1, 2, 3, 4]
```

The class used `flatten(a + b)` to join two arrays of employees. It works, but it is a detour: `a + b` *appends* `b` as one element (`[emp1, emp2, [emp3]]`), and `flatten` then undoes that. **`a ++ b` joins two arrays directly** and gives the same three employees.

### 7.2 `flatMap`: `map` whose lambda returns an array

`flatMap(Array<T>, (item, index) -> Array<R>): Array<R>`. It is exactly `flatten(arr map ...)`. The important part is in the signature: **the lambda must return an array**. That's why the class's `arr flatMap $.empId` failed with `Expecting type Array but got … empId 100`: the lambda returned a number.

When do you need it? When each item produces **several** results and you want one flat list. Typical case: orders with lines, and you want one row per line.

Input (as a variable, so it fits in one script):

```dataweave
%dw 2.0
output application/json
var orders = [
  {id: 1, lines: [{sku: "A"}, {sku: "B"}]},
  {id: 2, lines: [{sku: "C"}]}
]
---
{
  nested: orders map ((o) -> o.lines map ((l) -> {order: o.id, sku: l.sku})),
  flat:   orders flatMap ((o) -> o.lines map ((l) -> {order: o.id, sku: l.sku}))
}
```

Output:

```json
{
  "nested": [[{"order": 1, "sku": "A"}, {"order": 1, "sku": "B"}], [{"order": 2, "sku": "C"}]],
  "flat":   [{"order": 1, "sku": "A"}, {"order": 1, "sku": "B"}, {"order": 2, "sku": "C"}]
}
```

Note how the inner lambda can still use `o.id` from the outer one: that's how you copy a parent's field onto each child row. And when each item gives exactly one value, wrap it: `emps flatMap [$.empId]` works, though plain `emps map $.empId` is the clearer choice.

## 8. Your own functions

```dataweave
%dw 2.0
output application/json
fun add(n, m) = n + m
fun fullName(first: String, last: String): String = first ++ " " ++ last
fun maskCard(card: String): String = "**** " ++ card[-4 to -1]
var double = (x) -> x * 2
fun fact(n) = if (n <= 1) 1 else n * fact(n - 1)
---
{
  a: add(1, 2),                       // 3
  b: fullName("Asha", "Rao"),         // "Asha Rao"
  c: maskCard("4111111111111111"),    // "**** 1111"
  d: [1, 2, 3] map double($),         // [2, 4, 6]
  e: fact(5)                          // 120
}
```

What to know beyond `fun name(params) = expression`:

- **A function is an expression too.** Its body is one expression, so use `if`/`else`, `match` or `do { ... }` for anything more.
- **Add types to parameters and the result** when the function is shared. `maskCard(null)` then fails right at the call, with a message that it expected a String, instead of failing somewhere inside. Types also make Studio's suggestions better. Be aware that DataWeave converts where it can: `fullName("Asha", 7)` returns `"Asha 7"`, because a number can become a string.
- **Same name, different parameter types** is allowed (overloading): `fun label(n: Number)` and `fun label(s: String)` can both exist, and the right one is picked by the argument.
- **Lambdas can be stored in a `var`** (`var double = (x) -> x * 2`) and passed to `map` and friends.
- **Recursion works** (`fact`), but on very deep data prefer the built-in functions.
- **Share functions across scripts** with a module: put them in `src/main/resources/modules/Common.dwl` (a module holds only declarations such as `fun` and `var`: no `---` and no body) and write `import * from modules::Common` at the top of any script. MuleSoft's *Create Custom Modules* page covers it.

## 9. XML and CSV: the parts that trip people

### 9.1 Reading XML

With the bookstore input from class:

```dataweave
%dw 2.0
output application/json
---
payload.bookstore.*book map {
  category: $.@category,
  title:    $.title,
  lang:     $.title.@lang,
  price:    $.price as Number
}
```

- `.*book` gives an array of all `book` elements. Plain `.book` gives only the **first**, which is why `payload.bookstore.book.@category` returned "cooking" for every book in class.
- `.@name` reads an attribute.
- **Every value read from XML is a String.** `price` comes in as `"30.00"`; convert with `as Number` if the target expects a number.
- Plain `payload` written as JSON drops all attributes and turns repeated `book` elements into **repeated `book` keys in one JSON object**. Many JSON consumers keep only the last of a repeated key, so always map XML to a proper array, as above.

### 9.2 Writing XML with attributes (the demo that failed in class)

Input:

```json
[{"category": "cooking", "title": "Everyday Italian", "price": 30},
 {"category": "children", "title": "Harry Potter", "price": 29.99}]
```

Script:

```dataweave
%dw 2.0
output application/xml
---
bookstore: {
  (payload map (b) -> {
    book @(category: b.category): {
      title: b.title,
      price: b.price
    }
  })
}
```

Output:

```xml
<?xml version='1.0' encoding='UTF-8'?>
<bookstore>
  <book category="cooking">
    <title>Everyday Italian</title>
    <price>30</price>
  </book>
  <book category="children">
    <title>Harry Potter</title>
    <price>29.99</price>
  </book>
</bookstore>
```

Three ideas make it work:

1. **One root.** The whole result is an object with a single key, `bookstore`. A top-level array, or an object with two keys, has no single root; the writer refuses it (`Trying to output second root…` in class).
2. **Repeated elements are repeated keys.** `map` builds one `{book: ...}` object per input item. The **brackets around the `map`** (a *dynamic object*) spread those objects into the parent, giving `bookstore` several `book` keys, which the writer prints as sibling elements.
3. **`@(...)` attaches attributes to that one element,** and inside the `map` each `b` is the current book, so each gets its own category. The class's hard-coded `@(category: "C")` put the same value everywhere because it didn't use the current item.

### 9.3 CSV

- **Every CSV value is a String,** including numbers: `empid` reads as `"100"`. Convert with `as Number` when writing JSON.
- The first line is the header by default. Writing CSV: `output application/csv header=false` drops it. Several properties need commas: `output application/csv header=false, separator="|"`.
- Writing CSV needs an **array of flat objects**: each object is a row, each key a column. Nested objects or arrays don't fit a row; flatten them into columns first.
- Rename columns by mapping to new keys: `payload map {employeeid: $.empid, employeename: upper($.empname)}`.

## 10. When it breaks

**A Logger message doesn't appear at all**
- *Why:* Its level is below the threshold of its category (a DEBUG Logger at INFO)
- *Fix:* Lower the threshold for that category, or raise the Logger's level if the message matters every time

**An ERROR Logger fills the log on every request**
- *Why:* It sits in the normal path; ERROR doesn't mean "only on error"
- *Fix:* Move it into the error handler, or use INFO

**DEBUG was enabled and the app got slow, or old logs vanished**
- *Why:* Too broad a package (`org.mule`), or left on too long
- *Fix:* One package, short time, then back to INFO

**The CloudHub 2.0 app restarted when you changed the log level**
- *Why:* Applying a log-level change restarts the app there
- *Fix:* Expect it; do it at a quiet time

**`Expecting type Array but got …` from `flatMap`**
- *Why:* The lambda returned a single value
- *Fix:* Return an array, or use `map`

**`Unable to resolve reference of: …`**
- *Why:* A misspelt function or variable name (the class typed `flattea`)
- *Fix:* Check the spelling; Studio's auto-complete helps

**`Trying to output second root, …, while writing Xml`**
- *Why:* The result has no single top key, or two
- *Fix:* Wrap everything in one root key

**Writing XML fails saying an array can't be converted to a string**
- *Why:* An array was given where the writer expects one element or text (the class met this too)
- *Fix:* Spread the array into repeated keys with a dynamic object, `(arr map {...})`

**`Missing Object Field Expression` while typing**
- *Why:* A key with nothing after the colon yet
- *Fix:* Finish the value; it's only the editor catching up

## 11. How real projects do it

- **A logging standard per company:** a fixed set of milestone INFO lines (start, before and after each backend call, end), the correlation ID in every line, and the same field names everywhere. Many teams use a JSON logging connector so logs are searchable fields, not free text.
- **Never log secrets or personal data,** even at DEBUG. Mask card numbers, emails and tokens with a shared function (like `maskCard` above) in a common module.
- **ERROR only in error handlers,** with the error type, the description and the business key.
- **Ship logs out** to Splunk, ELK, Datadog or similar through log4j2 appenders; the platform's own viewer keeps a limited window.
- **Normal level INFO in production; DEBUG on request, per package, with an end time.** Record who turned it on.
- **For DataWeave:** shared functions in modules, typed parameters, and MUnit tests for each mapping, including an XML/CSV case if the API accepts those formats.

## 12. Interview corner

These go beyond the nine questions in the super-detailed notes:

1. **A Logger is set to ERROR. When does it print?** Every time the flow reaches it; the level says how important the message is, not when to log. It is filtered only by the category's threshold.
2. **How does log4j2 decide whether a line is printed?** The line's level must be at or above the threshold of its category; categories inherit thresholds down the package tree.
3. **Where is an app's log file on a standalone runtime?** `MULE_HOME/logs/<app-name>.log`; the runtime's own log is `mule_ee.log`.
4. **How do you see the raw HTTP request and response?** Set `org.mule.service.http.impl.service.HttpMessageLogger` to DEBUG (the commented line in the default `log4j2.xml`), briefly, because it logs headers and bodies.
5. **Async or sync logging for audit logs?** Synchronous (`Logger`/`Root` instead of `AsyncLogger`/`AsyncRoot`), so lines aren't lost in a crash.
6. **Why does `arr flatMap $.id` fail?** `flatMap`'s lambda must return an array.
7. **How do you join two arrays?** `a ++ b`. `a + b` appends the second array as one element.
8. **How do you write a different attribute value on each repeated XML element?** Map over the items inside a dynamic object and use `@(attr: item.field)` on each element.

## 13. Try it yourself

1. **See thresholds work.** Add two Loggers to a flow: one at DEBUG with category `com.test.demo`, one at ERROR. Run and call it. *Expected:* only the ERROR line appears, on every call. Then add `<AsyncLogger name="com.test.demo" level="DEBUG"/>` to `log4j2.xml` and run again. *Expected:* both lines appear.
2. **Wire log.** Uncomment the `HttpMessageLogger` line, run, and call the app with `curl -H "Authorization: Bearer test123" http://localhost:8081/...`. *Expected:* the log shows the full request, including `Bearer test123`. That's the secret-leak risk in one line. Comment it out again.
3. **One row per order line.** Input `[{"id": 1, "items": ["pen", "ink"]}, {"id": 2, "items": ["pad"]}]`. Use `flatMap`. *Expected:* `[{"id": 1, "item": "pen"}, {"id": 1, "item": "ink"}, {"id": 2, "item": "pad"}]`.

## 14. Where to read more

- The level list, Runtime Manager screens and verbose logging from class: [super-detailed §2–4](../super-detailed-notes/day58.md#2-logging-levels).
- The `flatten` and `flatMap` demos, including the failed one: [super-detailed §5–6](../super-detailed-notes/day58.md#5-dataweave-flatten).
- XML and CSV screens: [super-detailed §8–11](../super-detailed-notes/day58.md#8-xml-basics).
- Selectors such as `.*` and `.@`: [Day 43 Deep dive §6](../deep-dive/day43.md#6-selectors-how-to-read-the-input).
- `map`, `reduce` and dynamic keys: [Day 45 Deep dive](../deep-dive/day45.md#4-function-by-function).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Studio's log files:** the embedded runtime writes to `<Studio folder>/plugins/org.mule.tooling.server.<version>/mule/logs/`, one `<app-name>.log` per app plus `mule_ee.log`. Find yours with `ls -d ~/AnypointStudio/plugins/org.mule.tooling.server.*/mule/logs` (adjust the path to where you extracted Studio).
- **A standalone runtime:** `$MULE_HOME/logs/<app-name>.log` and `$MULE_HOME/logs/mule_ee.log`.
- **Follow a log live:** `tail -f $MULE_HOME/logs/my-app.log`, or `less +F` on the file (Ctrl+C to scroll, `F` to follow again).
- **Search it:** `grep -n ERROR my-app.log`; one request across all files with `grep -h '<correlation-id>' my-app*.log`; a rough count by level with `awk '{print $1}' my-app.log | sort | uniq -c` (the default pattern puts the level first; stack-trace lines add some noise).
- **Rolled files** are `my-app-1.log` … `my-app-10.log` with the default policy; include them in your search with `my-app*.log`.
- **Permissions:** logs may contain personal data; keep them readable only by the user that runs Mule (`chmod 640`, owned by that user and an admin group).
