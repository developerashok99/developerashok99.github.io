# Day 28 Steps: initial variables, JSON-style log messages, timing with now()

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Create the initial-variables sub flow

1. Open a common XML file (e.g. in `common/`) → drag a **Sub Flow** in → name: `initialize-variables-sub-flow` ([why a sub flow](#tip "It only creates variables, so it needs no source and no error handling of its own.")).
2. Inside it, a **Transform Message** → rename `Create Initial Variables`.
3. Leave the **payload** output [empty](#tip "With no payload script, the payload stays as it is. Only variables are created.").
4. **Add new target** → **Variable** for each row:

| Variable | Value |
|---|---|
| `queryParams` | `attributes.queryParams default ""` |
| `uriParams` | `attributes.uriParams default ""` |
| `headers` | `attributes.headers` |
| `startTime` | `now()` |
| `requestPayload` | `payload` (with `output application/json`) |

[About default ""](#tip "default only replaces null. queryParams and uriParams are never null, they are empty maps, so it never applies. If you want a fallback, use default {} to keep the same type.").

## 2. Call it before the APIkit Router

1. Main flow (`hr-employees-sapi-7303-main`) → drag a **Flow Reference** between the **Listener** and the **APIkit Router**.
2. **Flow name**: `initialize-variables-sub-flow`.

```text
HTTP Listener
Flow Reference → initialize-variables-sub-flow
APIkit Router
```

[URI parameters](#tip "Before the router runs, the Listener on /api/* has not split out {empid}, so attributes.uriParams is empty there.") are empty at this point. So in the PATCH and GET resource flows, set a variable from `attributes.uriParams.empid` before the Flow Reference to the implementation flow (the class did this).

Test: Postman **PATCH** → Expected: **200**, message `"employee details updated successfully in the db"`.

## 3. Other ways to save variables (reference)

| Way | Example |
|---|---|
| One Transform Message, several targets | Section 1 above |
| One **Set Variable** per value | 5 values → 5 Set Variables |
| One object variable | `originalRequest`, read as `vars.originalRequest.queryParams` |

```dataweave
{
  queryParams: attributes.queryParams,
  uriParams: attributes.uriParams,
  headers: attributes.headers
}
```

[Dependent variables](#tip "A variable that needs another variable's value cannot be created in the same Transform Message. Create it in a later component.") need separate components.

## 4. Before DB logger (core Logger, JSON message)

The class used the **core Logger** with a JSON message. The JSON Logger connector was [explained, not added](#tip "JSON Logger is a custom connector a company publishes to Exchange. Its global config fills shared fields for every logger.").

1. `post-employee-implementation-flow` → the Logger before the **Insert** → rename `Before HR DB`.
2. **Level**: `INFO` (options: INFO, DEBUG, WARN, ERROR, TRACE).
3. **Message** (fx on):

```dataweave
%dw 2.0
output application/json indent = false
---
{
  "applicationName": app.name,
  "flowName": flow.name,
  "source": "front-end",
  "destination": "HR DB",
  "transactionId": vars.headers.'transaction-id',
  "employeeId": vars.requestPayload.empId,
  "startDBTime": now(),
  "tracePoint": "BEFORE_DB",
  "message": "post employees implementation flow started"
}
```

- [`indent = false`](#tip "The JSON prints on one line. Lighter than the default pretty-printed form.") prints one line.
- [`app.name` and `flow.name`](#tip "Copy this logger to another flow and it prints that flow's name, with nothing to retype.") instead of typed names.
- [`'transaction-id'` in quotes](#tip "Without quotes, DataWeave reads the hyphen as a minus sign. The name must match the header in the Day 25 trait.").

## 5. After DB logger

1. Copy `Before HR DB` → paste it after the **Insert** → rename `After HR DB`.
2. Change two lines:

```dataweave
  "endDBTime": now(),
  "tracePoint": "AFTER_DB",
```

## 6. Start and end loggers (reference project model)

The instructor's reference Start Logger:

```dataweave
%dw 2.0
output application/json indent = false
---
{
  "applicationName": app.name,
  "flowName": flow.name,
  "source": "front-end",
  "destination": "SFDC",
  "transactionId": vars.headers.'x-transaction-id',
  "memberId": vars.requestPayload.memberId,
  "startTime": vars.StartTime,
  "tracePoint": "START",
  "message": "post members transactions flow started"
}
```

End logger: copy the start logger → [`tracePoint`](#tip "Where the logger sits: START, END, before or after an external call, or FLOW in between.") `"END"` → end time instead of start time.

Watch the [variable name's case](#tip "The reference reads vars.StartTime. In this project the sub flow creates startTime, and names are case-sensitive, so use vars.startTime.").

## 7. Try now() in the DataWeave Playground

1. Open the DataWeave Playground → script:

```dataweave
%dw 2.0
output application/json
---
now()
```

2. Expected: the current date-time ending in `Z`, e.g. `2024-12-04T02:16:30.123Z` ([why it looked wrong](#tip "Z means UTC. now() uses the zone of the machine running the code. CloudHub runs on UTC.")).
3. Paste the logger object with `indent = false` → Expected: one line, `{"applicationName":...,"flowName":...,...}`.

Time spent in the DB:

```dataweave
now() - vars.startDbTime
```

To use it, save `now()` in a variable `startDbTime` before the DB call.

## 8. Look at log4j2.xml

Open `src/main/resources/log4j2.xml`:

- **RollingFile** appender `file` → `${sys:mule.home}/logs/<app-name>.log`, `size="10 MB"`, `max="10"`.
- Commented-out HTTP wire logging: `org.mule.service.http.impl.service.HttpMessageLogger` at **DEBUG**.
- `<AsyncRoot level="INFO">`: [asynchronous logging](#tip "The flow hands the message to the logger and moves on. Writing happens in the background, like a printer queue.").

[DEBUG loggers](#tip "A DEBUG logger prints only if its category is set to DEBUG in log4j2.xml. The default is INFO.") don't print by default.

## 9. Sensitive data: don't log it whole

Never log these in full: Aadhaar, PAN, mobile number, salary, card numbers, email IDs. Masking with DataWeave's `mask` is next session.
