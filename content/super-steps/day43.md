# Day 43 Super steps: the Async scope, then DataWeave scripts, MIME types and selectors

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

The second half of the class (from section 5) is in the browser, in the **DataWeave Playground**:

- **Left**: the input (payload).
- **Middle**: the script.
- **Right**: the output.
- **Tutorial**: the lessons used below (1.3, 3.1, 3.2 …).

## 1. The parent flow

1. Menu bar → **File** → **New** → **Mule Project** (or Shift+Alt+N) → name `async-scope-demo` → **Finish**. An empty canvas opens.
2. **Mule Palette** (right) → **HTTP** → **Listener** → drag it onto the canvas. Click it → **Mule Properties** → **Connector configuration** → **+** → defaults (port 8081) → **OK**. **Path** `/async`.
3. **Mule Palette** → **Core**, drag in after the Listener, left to right:
   - **Logger** → Display Name `Start Logger`
   - **Set Payload** → Value `parent flow payload`
   - **Set Variable** (any name and value, for practice)
   - **Logger** → Display Name `End Logger`
4. Click the flow's blue title bar → **Mule Properties** → **Name**: `async-scope-demo-parent-flow`. The title bar shows the new name.

If you get "port already in use": [another process has 8081](#tip "Common on a company remote desktop. Two services cannot share one port on one machine.") → **Global Elements** tab (under the canvas) → the listener config → **Edit** → change the port to a free one (8082, 8083, 8085…).

## 2. Copy it as a child flow

1. Under the canvas → **Configuration XML** tab → select the whole `<flow …>` … `</flow>` → **Ctrl+C** → click below `</flow>` → **Ctrl+V**.
2. Back to **Message Flow**: a second flow box appears under the first. Click its title bar → **Name**: `async-scope-demo-child-flow`.
3. In the child: Set Payload → `child flow payload`; change its Set Variable too.
4. **Ctrl+S** and run (**Project Explorer** → right-click the project → **Run As** → **Mule Application**). The **Console** shows a deploy error, because both flows have a Listener on `/async`:

   ```text
   Already exists a listener matching that path and methods
   ```

5. Fix: click the child flow's Listener → Delete key ([delete the child's Listener](#tip "A Flow Reference always starts at the first processor, not the source, so the child does not need one.")). The child's box now starts with its Start Logger. (Or give different paths, `/parentasync` and `/childasync`, with the same listener config.)

## 3. Plain Flow Reference (the parent waits)

1. **Mule Palette** → **Core** → **Flow Reference** (under Components) → drag it into the parent flow, before the End Logger.
2. Click it → **Mule Properties** → **Flow name** dropdown → `async-scope-demo-child-flow`.
3. Toggle breakpoints, then **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Postman → **GET** `http://localhost:8081/async` → **Send**.
4. **Mule Debugger** tab: after the Flow Reference the payload is `child flow payload` and the child's variable is visible. Expected in Postman:

   ```text
   200
   child flow payload
   ```

## 4. Flow Reference inside Async (fire and forget)

1. Right-click the Flow Reference on the canvas → **Wrap in** → **Async**. An **Async** box now surrounds it. (Or **Mule Palette** → **Core** → **Scopes** heading → **Async**, drag it into the flow and drag the Flow Reference into it.)
2. **Ctrl+S** → Postman → **Send** again. Expected:

   ```text
   200
   parent flow payload
   ```

3. The **Console** shows the child running separately, [after the response](#tip "A copy of the event goes into Async and the flow carries on without waiting. The child's payload and variables never come back.").

| | Flow Reference | Flow Reference in Async |
|---|---|---|
| Parent waits | Yes | No |
| Response in class | `child flow payload` | `parent flow payload` |

## 5. Open the DataWeave Playground

1. Browser → `https://dataweave.mulesoft.com/learn/dataweave`.
2. The page has three panes. Left: input (payload). Middle: script. Right: output. **Tutorial** has the lessons used below.
3. [No real customer data](#tip "The Playground is online. For banking or financial payloads use Studio's Preview or the debugger's evaluate expression.") in the Playground.

## 6. A first script

Left pane, the input:

```json
{"message": "Hello world"}
```

Middle pane, the script:

```dataweave
%dw 2.0
output application/json
---
payload.message
```

Right pane, the output (only the value):

```json
"Hello world"
```

The same script in a Studio **Transform Message**: click it and the script side already holds the header; it [pre-fills](#tip "Transform Message writes %dw 2.0, output application/java and --- for you. In Set Payload or Set Variable you write it all.") it.

## 7. Script anatomy (Tutorial 1.3)

Open **Tutorial** → lesson 1.3. Script:

```dataweave
%dw 2.0
input payload json
output csv header=false
---
payload
```

- Header lines (directives), then [`---`](#tip "The delimiter between the header and the body."), then the body.
- [`input` is optional](#tip "In Studio the metadata is already known before the Transform, so the class never writes it.").
- With a JSON array of objects as input, change the `output` line and watch the right pane: `json` gives no change; `csv` turns it into CSV; `header=false` drops the header row.

## 8. Remove nulls with skipNullOn

In the left pane, put a `null` value in the second object of the input (your own data). Script:

```dataweave
%dw 2.0
output application/json skipNullOn="everywhere"
---
payload
```

Output (right pane): the null is gone. Empty strings stay: it [only skips nulls](#tip "Asked in class. An empty string is a value, not a null.").

What the class typed for CSV:

```dataweave
%dw 2.0
output application/csv header=true skipNullOn="everywhere"
---
payload
```

Error (instead of the output):

```text
Invalid input 's', expected ','
```

[Correction](#tip "The class said skipNullOn is not a CSV property. True, but this message is a syntax error: two writer properties need a comma between them. With the comma, the CSV writer refuses skipNullOn with a different message."): write properties as `header=true, skipNullOn=…`. `skipNullOn` is for JSON (`arrays`, `objects`, `everywhere`) and XML (`elements`, `attributes`, `everywhere`), not CSV.

## 9. CSV to JSON with map

Left pane: the input, with its type set to **CSV** (two rows; the values are your own):

```text
firstName,lastName,age
Ravi,Kumar,30
Sita,Rao,28
```

Script:

```dataweave
%dw 2.0
output application/json
---
payload map ((item, index) -> {
  "fullName": item.firstName ++ " " ++ item.lastName,
  "age": item.age
})
```

Output: an array of two objects, one per row.

Class mistake: [input type left on JSON](#tip "The payload was CSV but its type was still JSON, so it failed. Set the input's type to CSV.").

## 10. Single value selector `.` (Tutorial 3.1)

Input (practice):

```json
{"name": "Asha", "age": 30, "stage": "dev", "stage": "qa"}
```

Type each script in the middle pane and read the right pane:

| Script | Output |
|---|---|
| `payload.age` | `30` |
| `payload.stage` | `"dev"` |

With [two keys of the same name](#tip "The dot returns the first match only. For all of them use the multi-value selector in section 13."), `.` returns the first.

## 11. Index selector `[n]` (Tutorial 3.2)

Input:

```json
["prod", "qa", "dev"]
```

| Script | Output |
|---|---|
| `payload[2]` | `"dev"` |
| `payload[-1]` | `"dev"` (last) |
| `payload[-2]` | `"qa"` |
| `payload[-3]` | `"prod"` |

Indexes start at 0; negatives count from the end. Combine with `.` for arrays of objects, e.g. `payload[2][0][0].age`.

## 12. Range selector `[a to b]` (Tutorial 3.3)

Input:

```json
["prod", "qa", "dev", "uat", "pre-prod"]
```

| Script | Output |
|---|---|
| `payload[0 to 1]` | `["prod", "qa"]` |
| `payload[2 to 4]` | `["dev", "uat", "pre-prod"]` |
| `payload[-3 to -1]` | `["dev", "uat", "pre-prod"]` |

- [Use `to`, not a dash](#tip "payload[3-1] is subtraction, so it means payload[2].").
- A range past the end returned the existing values in class. On the [2.11 engine](#tip "DataWeave in current Studio returns null for [1, 2, 3][1 to 8]. Check sizeOf first instead of relying on it.") it returns `null`.

## 13. Multi-value selector `.*` (Tutorial 3.4)

**Tutorial** → lesson 3.4. On its input with four `name` keys:

```dataweave
payload.*name
```

Output:

```json
["Emilia", "Isobel", "Euphemia", "Rose"]
```

- With only one `name`: `payload.name` gives a string, `payload.*name` an array with that one value.
- On an array of objects: `payload.*price` gives all the prices as an array.

XML input with repeated tags (practice; put it in the left pane with the input type set to XML):

```xml
<movies>
  <title>The Terminator</title>
  <title>Titanic</title>
  <title>Avatar</title>
</movies>
```

```dataweave
%dw 2.0
output application/json
---
payload.movies.*title
```

Output:

```json
["The Terminator", "Titanic", "Avatar"]
```

Add an index to pick one: `payload.movies.*title[0]`.

## 14. Descendants selector `..` (Tutorial 3.5)

**Tutorial** → lesson 3.5. On its input, where `echo` sits at the first level and again nested deeper:

| Script | Output |
|---|---|
| `payload.echo` | The first-level value only |
| `payload.*echo` | First-level values only, as an array |
| `payload..echo` | Values at any depth, as an array |

`..` [walks the whole input](#tip "Handy for exploring; prefer an exact path in production code."). A wrong path gives [`null`](#tip "Selectors never fail. A typo or wrong level just returns null."), not an error.
