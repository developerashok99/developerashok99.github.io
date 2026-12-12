# Day 28 Deep dive: initial variables, structured logs and what must never be logged, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the sub flow, the logger messages and the Playground tests. This page explains the topic. It says **why** values are saved at the start of a request, **what a useful log line looks like and why**, and **what goes wrong** with timing, async logging and sensitive data. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day28.md).

## 1. The problem in one minute

It's 2 a.m. and a partner says their POST to your Employee API "failed around 1:40". You open the logs and find hundreds of lines like `INFO ... LoggerMessageProcessor: Before DB` and `After DB`, with no request ID, no employee ID and no flow name. You can't tell which lines belong to their request, so you can't tell whether it reached the database at all.

A second problem is waiting in the same logs: a well-meaning developer logged `#[payload]` at the start of the flow, so every employee's salary has been written to production logs for months, readable by everyone with log access.

Today's lesson fixes both. First, **save the request's identity** (headers, IDs, the original body) in variables as soon as it arrives, so it's available to every log line. Second, **log a fixed set of fields in JSON**, so a log tool can search by transaction ID. Third, **decide what must never appear** in those logs (masking itself is Day 29).

## 2. The idea that makes everything else make sense

**Payload and attributes belong to the last component that ran; variables belong to you.** Every connector operation that returns something replaces the payload, and many replace the attributes. After the database call, `attributes.headers` no longer holds the HTTP headers. A variable keeps its value until you change or remove it.

```mermaid
flowchart TD
  L[Listener receives request] --> V["Save headers, payload, start time"]
  V --> R[APIkit Router]
  R --> S[START log]
  S --> B[BEFORE_REQUEST log]
  B --> DB[Database Insert]
  DB --> A[AFTER_REQUEST log]
  A --> E[END log]
```

What follows from it:

- **Save once, at the top.** A Flow Reference to a sub flow, placed before the router, saves the values for every resource at once. That's the class's `initialize-variables-sub-flow`.
- **URI parameters are the exception.** Before the router runs, the Listener on `/api/*` hasn't split the path into `{empid}`; only the router does that, so save URI parameters inside the resource flow (which the class did).
- **Logs read variables, not attributes.** `vars.headers.'transaction-id'` works in the END logger, after the database call; `attributes.headers.'transaction-id'` there would read the database operation's attributes, not the HTTP request's.

## 3. Build it, with a check after each step

The class built these on screen ([super-detailed §2–4](../super-detailed-notes/day28.md#2-initial-variables)).

### Step 1: the initial-variables sub flow

One Transform Message, no change to the payload, several variables:

```dataweave
// variable: headers
attributes.headers
// variable: queryParams
attributes.queryParams
// variable: requestPayload
payload
// variable: startTime
now()
```

Called with a Flow Reference between the Listener and the APIkit Router.

**Why a sub flow:** it needs no source and no error handler of its own; if something fails in it, the main flow's handler should deal with it.

**You should see:** in Debug mode, stopped at the router, the Variables tab lists `headers`, `queryParams`, `requestPayload` and `startTime`. `queryParams` shows an empty map when the URL has no `?`.

A detail about `default ""`, which the class used: `default` only replaces **null**. `attributes.queryParams` is never null; with no query string it's an empty map. So `default ""` never fires here, and if it did, it would turn a map into a string, and later code expecting `vars.queryParams.page` would be dealing with a different type. If you want a fallback, make it the same type: `default {}`.

### Step 2: one dependency rule

Inside **one** Transform Message, every script sees the event as it was **before** the component ran. A variable created by the first script isn't visible to the second. If `y` needs `x`, create `x` first, then `y` in a later component. Independent values can share one Transform Message.

### Step 3: a structured log line

The class used the core Logger with a DataWeave message that outputs JSON on one line:

```dataweave
%dw 2.0
output application/json indent = false
---
{
  applicationName: app.name,
  flowName: flow.name,
  transactionId: vars.headers.'transaction-id',
  employeeId: vars.requestPayload.empId,
  tracePoint: "BEFORE_REQUEST",
  destination: "HR DB",
  message: "Inserting employee"
}
```

Why each part is there:

- **`indent = false`**: one log event on one line. Log tools (CloudHub's log viewer, Splunk, ELK) treat each line as an event; a pretty-printed object becomes ten separate, useless events. Readability is the tool's job, not the logger's.
- **`app.name` and `flow.name`**: filled in by Mule at runtime, so the same logger copied into another flow reports that flow's name. No hard-coded names to forget updating.
- **`transactionId`**: the ID the caller sent; it lets you find every line of one request, and ask the caller about it. Quote it as `'transaction-id'` because a hyphen would otherwise be read as minus.
- **`tracePoint`**: where in the flow you are. With START and END on every request, a START without an END is a request that died.

**You should see** one line per logger in the console, each a complete JSON object.

### Step 4: timing a call

Take `now()` before the call and again after it. Subtracting two date-times in DataWeave gives a **duration** (a Period, printed like `PT0.045S`):

```dataweave
dbTime: now() - vars.dbStartTime
```

**You should see** small durations on your laptop. In production this is how you answer "where is the time going?" without a profiler.

## 4. The doubts you will have

### 4.1 Why not just use the correlation ID Mule already has?

You should log it too: `correlationId` is available in every expression and Mule puts it in its own log lines by default. It identifies the request **inside your app**. The caller's `transaction-id` header identifies it **across systems**. If the caller sends an `X-Correlation-ID` header, the HTTP Listener uses that value as Mule's correlation ID, so both meet. Log both.

### 4.2 What is JSON Logger, exactly?

A logging connector written by MuleSoft's services team and published as **open source** under the MIT licence. It is **not** a core Mule component and **not officially supported** by MuleSoft; its own README says it's a custom connector. A company that uses it deploys it into its **own organisation's Exchange** with the project's script and imports it from there, like any custom asset. What it gives you:

- a **global configuration** (application name, version, environment, pretty print on or off, masking), so every logger in the app shares one setup;
- a fixed output shape with `correlationId`, timestamp and elapsed time filled in for you;
- **trace points** from a fixed list: `START`, `BEFORE_TRANSFORM`, `AFTER_TRANSFORM`, `BEFORE_REQUEST`, `AFTER_REQUEST`, `FLOW`, `END`, `EXCEPTION`. The class's `BEFORE_DB` / `AFTER_DB` aren't in that list; with JSON Logger you'd use `BEFORE_REQUEST` / `AFTER_REQUEST` for a database call;
- priorities `DEBUG`, `TRACE`, `INFO`, `WARN`, `ERROR`.

One trap: its default **content** field logs the whole payload, and the project itself warns that this can cause serious performance problems. Set the content on purpose.

The class used the **core Logger** with a JSON message, which gives most of the same result with no extra asset. Both are common in real projects.

### 4.3 Logging is asynchronous. So it's free?

It's cheap for **response time**: by default Mule logs asynchronously and at INFO and above, so the flow hands the message over and moves on (the class's printer queue). It isn't free otherwise:

- Building the message still happens in the flow. A logger that serialises a 5 MB payload to JSON spends that time before handing anything over.
- MuleSoft warns that with asynchronous logging, **some log lines can be lost if the system crashes**. If logs are your audit trail, MuleSoft says to make logging synchronous.
- Log volume costs storage, and log platforms limit how much they keep.

### 4.4 What do log levels really do?

Each logger has a level (the core Logger offers INFO, DEBUG, WARN, ERROR, TRACE). `log4j2.xml` sets which levels are written: by default **INFO and above**, so DEBUG and TRACE lines are thrown away. Teams log START/END and errors at INFO, payload details at DEBUG, and switch a category to DEBUG temporarily when investigating. A DEBUG line has nothing to do with whether an error happened; it's about how much detail you want.

### 4.5 Why is `now()` two hours or five hours off?

`now()` returns the current time with the zone of the machine running the app, and the output carries that offset (`Z` means UTC). On your laptop it's your zone; CloudHub workers run on UTC, as the class said. That's correct behaviour, not a bug: the time is exact, only the zone label differs. Keep logs in UTC (every system can line them up), and convert only for display: `now() >> "Asia/Kolkata"`.

### 4.6 Is `vars.requestPayload` a copy, or does it cost memory?

It holds the request body for the life of the event. For a small JSON body that's nothing. For large or streamed payloads (files, big arrays) it keeps the whole thing in memory, or forces a stream to be fully read. Save only what you'll need (for example `empId`) when bodies can be large, and remove big variables when you're done (Day 30's Remove Variable).

### 4.7 What counts as sensitive?

Anything that identifies or harms a person or the company if read by the wrong eyes: national IDs (Aadhaar, PAN), card numbers, bank accounts, phone numbers and emails, salaries, health data, passwords and tokens. The company's security policy and the laws that apply to it decide the exact list. Tokens and passwords are the easiest to forget: an `Authorization` header saved in `vars.headers` and logged whole is a live credential in the logs. Log the header **names** or specific safe headers, not the whole map.

## 5. When it breaks

**A log line shows `null` for the transaction ID**
- *Why:* The header name differs (`transactionId` vs `transaction-id`), the caller didn't send it, or the logger reads `attributes.headers` after a connector replaced the attributes
- *Fix:* Read from `vars.headers`, match the exact header name in the RAML trait, and make the trait require it

**A DataWeave error near `vars.headers.transaction-id`**
- *Why:* Without quotes, `-` is read as subtraction
- *Fix:* `vars.headers.'transaction-id'`

**`vars.uriParams.empid` is empty or null**
- *Why:* It was saved before the router, when the path hadn't been matched to `/{empid}` yet
- *Fix:* Save URI parameters inside the resource flow, or read `attributes.uriParams` there

**A second variable in the same Transform Message can't see the first**
- *Why:* All scripts in one Transform Message see the event as it was before it ran
- *Fix:* Create the dependent variable in a later component

**A DEBUG logger prints nothing**
- *Why:* `log4j2.xml` only writes INFO and above by default
- *Fix:* Set that logger's category to DEBUG in `log4j2.xml` while you investigate, or use INFO for lines you always want

**Each log entry appears as many separate lines in the log tool**
- *Why:* The message was pretty-printed
- *Fix:* `output application/json indent = false`

## 6. How real projects do it

### A logging standard, written down

Teams agree on a fixed set of fields (application, flow, correlation ID, transaction ID, trace point, a business key, a short message, elapsed time) and a rule for where loggers go: START and END in every flow that handles a request, BEFORE/AFTER around every external call, and one at every error handler. Code reviews check it. It's what makes dashboards and alerts possible.

### One logger, configured once

Whether the logger is JSON Logger, a company-built custom connector in Exchange, or a shared sub flow wrapping the core Logger, the shared fields are configured **once**, not retyped in every logger. That's the class's real point about JSON Logger: repetition is where mistakes and leaks creep in.

### Logs leave the app

On CloudHub, logs appear in Runtime Manager, but teams usually forward them to a central platform (Splunk, ELK, a cloud logging service) through `log4j2.xml` appenders, where they're searchable by any JSON field and kept as long as policy requires. Check your company's setup before you rely on any particular retention.

### Sensitive data is a review item

Logging a whole payload or a whole header map is flagged in review. Fields that must never be logged are masked centrally (Day 29), and audits may ask to see production logs to prove it.

## 7. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Why can't you save URI parameters before the APIkit Router?** The Listener on `/api/*` doesn't know about `{empid}`; the router matches the path to the RAML resource and only then are the URI parameters known.
2. **Is JSON Logger a MuleSoft product?** It's an open-source connector from MuleSoft's services team, not part of the runtime and not officially supported; companies publish it to their own Exchange.
3. **Can asynchronous logging lose messages?** Yes, on a crash, per MuleSoft. Use synchronous logging for audit trails.
4. **What's the difference between Mule's correlation ID and a transaction ID header?** The correlation ID tracks the event inside Mule (and takes the `X-Correlation-ID` header if sent); a business transaction ID is the caller's ID across systems. Log both.
5. **How do you measure how long a database call took?** Save `now()` before it, subtract from `now()` after it; the result is a duration you log.
6. **Why `indent = false` in log messages?** One event per line, so log tools index each entry as one record.
7. **Which headers are dangerous to log?** `Authorization`, cookies, API keys, client secrets: anything that can be replayed.

## 8. Try it yourself

1. **See attributes get replaced.** In the POST implementation, log `attributes` before and after the Insert. *Expected:* before, HTTP request attributes with headers; after, something else entirely. Then log `vars.headers`. *Expected:* the same headers both times.
2. **Time the database.** Save `now()` before the Insert in `vars.dbStartTime` and log `now() - vars.dbStartTime` after it. *Expected:* a small duration such as `PT0.012S`.
3. **Find the URI-parameter trap.** In the initial-variables sub flow, log `attributes.uriParams` and call `GET /api/employees/1000`. *Expected:* an empty map. Log the same in the GET resource flow. *Expected:* `{"empid": "1000"}`.

## 9. Where to read more

- The exact sub flow and logger messages from class: [super-detailed §2](../super-detailed-notes/day28.md#2-initial-variables) and [§3.8](../super-detailed-notes/day28.md#38-content--example).
- Sub flows and private flows: [Day 26 Deep dive](../deep-dive/day26.md#47-main-flow-private-flow-sub-flow-why-does-it-matter-here).
- Masking the sensitive fields, in DataWeave and in JSON Logger: [Day 29 Deep dive](../deep-dive/day29.md).
- Removing large variables you no longer need: [Day 30 Deep dive](../deep-dive/day30.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Following a log:** on your own server the app log is `$MULE_HOME/logs/<app-name>.log`; `tail -f` it while you send requests.
- **Reading JSON log lines:** the log pattern puts level, time and thread in front of your JSON, so cut the object out before formatting it: `tail -f app.log | grep --line-buffered -o '{.*}' | jq .`
- **Your laptop's time zone,** which `now()` uses in Studio: `timedatectl` shows it. To see UTC output locally, start Studio from a terminal with `TZ=UTC ./AnypointStudio`.
- **Searching for a leak:** `grep -c 'empSalary' app.log` counts lines that mention a field you never meant to log.
