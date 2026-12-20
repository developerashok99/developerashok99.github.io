# Day 42 Super steps: Scatter-Gather routes, variables and route errors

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

## 1. New project and listener

1. Menu bar → **File** → **New** → **Mule Project** (or Shift+Alt+N) → name `scatter-gather-demo` → **Finish**. An empty canvas opens.
2. **Mule Palette** (right) → **HTTP** → **Listener** → drag it onto the canvas. A flow box with a blue title bar appears around it.
3. Click the Listener → **Mule Properties** → **Connector configuration** → **+** → defaults (port 8081) → **OK**. **Path**:

   ```text
   /scattergather
   ```

4. **Mule Palette** → **Core** → **Logger** (under Components) → drag it after the Listener → **Display Name** `Start Logger`.

## 2. Add the Scatter-Gather with three routes

1. **Mule Palette** → **Core** → find **Scatter-Gather** (on your Studio it is under the **Flow Control** heading; the class's Studio called the heading **Routers**) → drag it after the Start Logger. A box appears with two empty routes, one under the other.
2. Add a third route the same way as routes in a Choice router: drag a component into the empty route area of the Scatter-Gather box. A third route appears.
3. In each route, drag in a **Logger** (`Route 1 Logger`, `Route 2 Logger`, `Route 3 Logger`) and, after it, a **Transform Message**. Click Route 1's Transform and replace its script (right side of the bottom panel):

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {"route1": "route 1 executed successfully"}
   ```

   Same in routes 2 and 3 with `route2` / `route3`. [Label each route by its own number](#tip "In class one route's Transform said route3: 'route 2 executed successfully'. A wrong label makes the output look reordered later.").
4. After the Scatter-Gather box (to its right, still inside the flow): a **Logger** → `End Logger`.
5. Click the Scatter-Gather (its own title, not a route) → **Mule Properties**. You see three fields. Leave them [empty](#tip "Mostly left at default in real projects. Set Target only when you must keep the original payload."):

| Property | What it does |
|---|---|
| Timeout | Milliseconds each route may take before it times out |
| Target | Puts the whole result in a variable instead of the payload |
| Max Concurrency | How many routes run at once |

**Ctrl+S**.

## 3. Debug what goes in and what comes out

1. **Mule Palette** → **Core** → **Set Payload** → drag it before the Scatter-Gather → **Value** `SG Payload`.
2. Right-click the Set Payload, each route's Logger and the End Logger → **Toggle breakpoint** (a red dot appears on each). **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
3. Postman → **GET** `http://localhost:8081/scattergather` → **Send**. Studio stops at the first breakpoint.
4. **Mule Debugger** tab (bottom panel), before the Scatter-Gather: payload `SG Payload`, vars size 0.
5. Step on. Inside each route: the [same payload](#tip "Every route gets its own copy of the same payload, attributes and variables.") `SG Payload`. The debugger shows the routes one by one.
6. After it: payload is a **LinkedHashMap** of size 3, keys `"0"`, `"1"`, `"2"`. Expand a key: each holds a whole Mule message (attributes, payload, …):

   ```json
   {
     "0": { "attributes": {}, "payload": {"route1": "route 1 executed successfully"} },
     "1": { "attributes": {}, "payload": {"route2": "route 2 executed successfully"} },
     "2": { "attributes": {}, "payload": {"route3": "route 3 executed successfully"} }
   }
   ```

   Shortened. Keys start at [`"0"`](#tip "Each key is the route's position in the XML, starting at 0. It is an object of objects, not an array.").

## 4. Convert the result to JSON

The Postman response body is unreadable at first: the gathered map is Java.

1. **Mule Palette** → **Core** → **Transform Message** → drag it after the Scatter-Gather (before the End Logger). Script:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   payload
   ```

2. **Ctrl+S** → Postman → **Send** again (resume the debugger past each breakpoint). Expected: **200** at the top right, and in the body all three route results as JSON, keys `0`, `1`, `2`.

## 5. Variables across routes

1. **Mule Palette** → **Core** → **Set Variable** → drag it before the Scatter-Gather → **Name** `test` → **Value** `before SG`.
2. Debug: in the **Mule Debugger**, `vars.test` is `before SG` in every route.
3. Route 1: drag in a **Set Variable** → Name `test` → Value `inside route1 SG`.
4. Route 2: a **Set Variable** that sets `test` to another value (for practice, `inside route2 SG`), and a second **Set Variable** that creates a new variable (for practice, `route2Var`).
5. Route 3: no change.
6. Debug and stop after the Scatter-Gather. In the **Mule Debugger**, evaluate `vars.test` as JSON: it is a [list](#tip "An array with route 1's and route 2's values. Code after the Scatter-Gather that expects a string gets a list.").

| Case | Value after the Scatter-Gather |
|---|---|
| Changed in one route | That single value |
| Changed in two routes (`test`) | A list of both values |
| New variable in a route | Available after it |

## 6. Max Concurrency = 1

Click the Scatter-Gather → **Mule Properties** → **Max Concurrency** → `1` → **Ctrl+S** → debug again: the breakpoints are hit route 1, then 2, then 3: [one after another](#tip "It still runs all three routes, just sequentially. Empty means Mule decides and runs them in parallel.").

Clear the field again afterwards.

## 7. Make route 2 fail

1. Route 2 → drag in a **Set Variable** → **Value** (fx on):

   ```dataweave
   1 * "a"
   ```

2. **Ctrl+S** → Postman → **Send**. Routes 1 and 3 [still finish](#tip "The Scatter-Gather waits for all routes, then raises one error. The components after it do not run."). Expected (default error handler), in Postman:

   ```text
   500
   Exception(s) were found for route(s):
   Route 2: ... You called the function '*' with these arguments:
     1: Number (1)
     2: String ("a")
   ```

   The error type is `MULE:COMPOSITE_ROUTING`.

## 8. First try: the whole Scatter-Gather in a Try

1. Right-click the Scatter-Gather on the canvas → **Wrap in** → **Try**. A Try box now surrounds it, with its own **Error handling** area at the bottom.
2. **Mule Palette** → **Core** → **On Error Continue** (under Error Handling) → drag it into the Try's error handling area. Leave its **Type** empty (any error).
3. Send the request. The flow goes on, but the class [saw no route results](#tip "The class concluded the results were lost. Correction: the COMPOSITE_ROUTING error carries them in error.errorMessage.payload.results and .failures, keyed by route index.").
4. Drag the Scatter-Gather back out of the Try, then click the empty Try → Delete key.

## 9. Fix: a Try with On Error Continue in every route

1. In route 1, click its first component, **Shift+click** the last → right-click → **Wrap in** → **Try**. A Try box appears inside the route.
2. Drag an **On Error Continue** into that Try's error handling area → inside it a **Set Payload** → **Value** (fx on):

   ```dataweave
   output json
   ---
   {"errorMessage": error.description, "route1": "failed"}
   ```

3. With an [empty On Error Continue](#tip "Then that route's result is just the input payload, with no sign that it failed.") the route gives back only its input, so the Set Payload is needed.
4. Do the same Try + On Error Continue in routes 2 and 3. Copy the Set Payload (Ctrl+C / Ctrl+V) into each, so it is in [every route](#tip "Class interview answer: to continue without failing, use a Try with On Error Continue in each and every route."), and change the label to `route2`, `route3`.
5. Make one route fail (`1 * "a"`) → **Ctrl+S** → Postman → **Send**. Expected: **200**; the failed route's entry holds:

   ```json
   {"errorMessage": "You called the function '*' with these arguments: ...", "route1": "failed"}
   ```

   The other routes' entries hold their normal results.

## 10. The finished flow

On the canvas, inside the flow box:

```text
Listener /scattergather
  → Start Logger
  → Set Payload  "SG Payload"
  → Set Variable  test = "before SG"
  → Scatter-Gather
      route 1: Try [ Route 1 Logger → Set Variable → Transform ]  On Error Continue → Set Payload {errorMessage, route1: failed}
      route 2: Try [ Route 2 Logger → Set Variable(s) → Transform ]  On Error Continue → Set Payload {errorMessage, route2: failed}
      route 3: Try [ Route 3 Logger → Transform ]  On Error Continue → Set Payload {errorMessage, route3: failed}
  → Transform Message  (payload → JSON)
  → End Logger
```
