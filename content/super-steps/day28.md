# Day 28 Super steps: initial variables, JSON-style log messages, timing with now()

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in Studio

Every step below says which part of the window to look at. The Studio window has five parts:

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│ File  Edit  Navigate  Search  Project  Run  Window  Help              (menu bar)  │
├───────────────────┬────────────────────────────────────────┬──────────────────────┤
│ PROJECT EXPLORER  │ [weather-app x] [dev.yaml] <- files    │ MULE PALETTE         │
│ (left)            │                                        │ [Search in palette]  │
│  your projects    │  CANVAS: your flow                     │ Favorites | Logger   │
│  > src/main/mule  │  Listener -> Logger -> Request         │ Core <--  | ...      │
│                   │                                        │ HTTP      |          │
│                   │  v Error handling  <- drop handlers    │ (left:    | (right:  │
│                   │                                        │ groups)   |  items)  │
│                   │ [Message Flow] [Global Elements]       │                      │
│                   │ [Configuration XML]  <- tabs UNDER     │                      │
│                   ├────────────────────────────────────────┤                      │
│                   │ BOTTOM PANEL: [Mule Properties]        │                      │
│                   │ [Console] [Problems] [Mule Debugger]   │                      │
│                   │ settings of the component you click    │                      │
└───────────────────┴────────────────────────────────────────┴──────────────────────┘
```

- **Click a component on the canvas** → its settings open in the **Mule Properties** tab of the bottom panel. The settings have their own tabs (General, Responses, Advanced…) down the **left edge** of that panel.
- A field with a small **fx** button on its left takes DataWeave: click **fx** so it turns on, and the field shows `#[ ]`. Type inside it.

## 1. Create the initial-variables sub flow

1. **Project Explorer** (left) → `src/main/mule` → `common` → double-click a common XML file (the class used one in `common/`). Its canvas opens. **Mule Palette** (right) → **Core** → **Scopes** → **Sub Flow**. Drag it onto an empty part of the canvas. A new box appears. Click its title bar → **Mule Properties** → **Name**: `initialize-variables-sub-flow` ([why a sub flow](#tip "It only creates variables, so it needs no source and no error handling of its own.")).
2. **Mule Palette** → **Core** → **Transform Message** (under Components). Drag it into the sub flow box. Right-click it → **Rename** → `Create Initial Variables`.
3. Click it. The bottom panel shows Input (left), the mapping (middle) and the script under **Output Payload** (right). Leave the **payload** output [empty](#tip "With no payload script, the payload stays as it is. Only variables are created.").
4. Above the script → **Add new target** (the **+** next to **Output Payload**) → Output: **Variable** → Variable name → **OK** → type the value. Repeat for each row:

| Variable | Value |
|---|---|
| `queryParams` | `attributes.queryParams default ""` |
| `uriParams` | `attributes.uriParams default ""` |
| `headers` | `attributes.headers` |
| `startTime` | `now()` |
| `requestPayload` | `payload` (with `output application/json`) |

[About default ""](#tip "default only replaces null. queryParams and uriParams are never null, they are empty maps, so it never applies. If you want a fallback, use default {} to keep the same type.").

What you see: the dropdown above the script lists Payload and the five variables; pick each to check its value.

## 2. Call it before the APIkit Router

1. Canvas tabs (top) → `hr-employees-sapi-7303.xml` → main flow box (`hr-employees-sapi-7303-main`). **Mule Palette** → **Core** → **Flow Reference**. Drag it onto the arrow between the **Listener** and the **APIkit Router**; it drops in between.
2. Click it → **Mule Properties** → **Flow name** dropdown → `initialize-variables-sub-flow`.

```text
HTTP Listener
Flow Reference → initialize-variables-sub-flow
APIkit Router
```

[URI parameters](#tip "Before the router runs, the Listener on /api/* has not split out {empid}, so attributes.uriParams is empty there.") are empty at this point. So in the PATCH and GET resource flows, set a variable from `attributes.uriParams.empid` before the Flow Reference to the implementation flow (the class did this).

Test: run the app (**Project Explorer** → right-click the project → **Run As** → **Mule Application** → wait for `DEPLOYED` in the **Console**). Postman → method dropdown → **PATCH** → the Day 26 address, headers and body → **Send** → Expected: **200**, message `"employee details updated successfully in the db"`.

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

1. Canvas tabs → `post-employee-implementation.xml` → in `post-employee-implementation-flow`, click the Logger to the left of the **Insert** → right-click → **Rename** → `Before HR DB`.
2. **Mule Properties** → **General** → **Level** dropdown: `INFO` (the list offers INFO, DEBUG, WARN, ERROR, TRACE).
3. **Message**: click **fx** so it turns on, then type:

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

1. On the canvas, click `Before HR DB` → **Ctrl+C** → click the Logger to the right of the **Insert** (or the arrow after the Insert) → **Ctrl+V**. Rename the one after the Insert `After HR DB` (remove "Copy of"); keep one Logger on each side of the Insert.
2. Click `After HR DB` → **Message** → change two lines:

```dataweave
  "endDBTime": now(),
  "tracePoint": "AFTER_DB",
```

What you see: the flow reads `Before HR DB` → Insert → `After HR DB` → `Create employee final response`.

## 6. Start and end loggers (reference project model)

Shown, not built. The instructor's reference Start Logger (its **Message** field):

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

1. Open the DataWeave Playground in the browser. It has the input on the left, the script in the middle and the output on the right. Replace the script with:

```dataweave
%dw 2.0
output application/json
---
now()
```

2. Expected, in the output (right): the current date-time ending in `Z`, e.g. `2024-12-04T02:16:30.123Z` ([why it looked wrong](#tip "Z means UTC. now() uses the zone of the machine running the code. CloudHub runs on UTC.")).
3. Paste the logger object with `indent = false` into the script → Expected in the output: one line, `{"applicationName":...,"flowName":...,...}`.

Time spent in the DB:

```dataweave
now() - vars.startDbTime
```

To use it, save `now()` in a variable `startDbTime` before the DB call.

## 8. Look at log4j2.xml

**Project Explorer** → your project → `src/main/resources` → double-click `log4j2.xml`. It opens as a tab over the canvas. Look for:

- **RollingFile** appender `file` → `${sys:mule.home}/logs/<app-name>.log`, `size="10 MB"`, `max="10"`.
- Commented-out HTTP wire logging: `org.mule.service.http.impl.service.HttpMessageLogger` at **DEBUG**.
- `<AsyncRoot level="INFO">`: [asynchronous logging](#tip "The flow hands the message to the logger and moves on. Writing happens in the background, like a printer queue.").

[DEBUG loggers](#tip "A DEBUG logger prints only if its category is set to DEBUG in log4j2.xml. The default is INFO.") don't print by default.

## 9. Sensitive data: don't log it whole

Never log these in full: Aadhaar, PAN, mobile number, salary, card numbers, email IDs. Masking with DataWeave's `mask` is next session.
