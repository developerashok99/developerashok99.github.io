# Day 42 Steps: Scatter-Gather routes, variables and route errors

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. New project and listener

1. **File** → **New** → **Mule Project** → name `scatter-gather-demo`.
2. Drag an **HTTP Listener** → default config (port 8081) → Path:

   ```text
   /scattergather
   ```

3. Add a **Logger** after it: `Start Logger`.

## 2. Add the Scatter-Gather with three routes

1. Mule Palette → **Core** → **Routers** → drag **Scatter-Gather** after the Start Logger.
2. Add a third route the same way as routes in a Choice router (drag a component into the empty route area).
3. In each route: a **Logger** (`Route 1 Logger`, `Route 2 Logger`, `Route 3 Logger`) and a **Transform Message**. Route 1's Transform:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {"route1": "route 1 executed successfully"}
   ```

   Same in routes 2 and 3 with `route2` / `route3`. [Label each route by its own number](#tip "In class one route's Transform said route3: 'route 2 executed successfully'. A wrong label makes the output look reordered later.").
4. After the Scatter-Gather: a **Logger**: `End Logger`.
5. Click the Scatter-Gather and look at its properties. Leave them [empty](#tip "Mostly left at default in real projects. Set Target only when you must keep the original payload."):

| Property | What it does |
|---|---|
| Timeout | Milliseconds each route may take before it times out |
| Target | Puts the whole result in a variable instead of the payload |
| Max Concurrency | How many routes run at once |

## 3. Debug what goes in and what comes out

1. Before the Scatter-Gather add a **Set Payload** → Value `SG Payload`.
2. Toggle breakpoints, **Debug** the project. Postman → **GET** `http://localhost:8081/scattergather`.
3. Before it: payload `SG Payload`, vars size 0.
4. Inside each route: the [same payload](#tip "Every route gets its own copy of the same payload, attributes and variables.") `SG Payload`.
5. After it: payload is a **LinkedHashMap** of size 3, keys `"0"`, `"1"`, `"2"`. Each key holds a whole Mule message (attributes, payload, …):

   ```json
   {
     "0": { "attributes": {}, "payload": {"route1": "route 1 executed successfully"} },
     "1": { "attributes": {}, "payload": {"route2": "route 2 executed successfully"} },
     "2": { "attributes": {}, "payload": {"route3": "route 3 executed successfully"} }
   }
   ```

   Shortened. Keys start at [`"0"`](#tip "Each key is the route's position in the XML, starting at 0. It is an object of objects, not an array.").

## 4. Convert the result to JSON

The Postman response is unreadable at first: the gathered map is Java.

1. After the Scatter-Gather add a **Transform Message**:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   payload
   ```

2. Send again. Expected: **200** with all three route results as JSON, keys `0`, `1`, `2`.

## 5. Variables across routes

1. Before the Scatter-Gather add a **Set Variable** → Name `test` → Value `before SG`.
2. Debug: `vars.test` is `before SG` in every route.
3. Route 1: add a **Set Variable** → Name `test` → Value `inside route1 SG`.
4. Route 2: a **Set Variable** that sets `test` to another value (for practice, `inside route2 SG`), and a second **Set Variable** that creates a new variable (for practice, `route2Var`).
5. Route 3: no change.
6. Debug and look after the Scatter-Gather. Evaluate `vars.test` as JSON: it is a [list](#tip "An array with route 1's and route 2's values. Code after the Scatter-Gather that expects a string gets a list.").

| Case | Value after the Scatter-Gather |
|---|---|
| Changed in one route | That single value |
| Changed in two routes (`test`) | A list of both values |
| New variable in a route | Available after it |

## 6. Max Concurrency = 1

Scatter-Gather → **Max Concurrency** → `1` → debug again: routes run [one after another](#tip "It still runs all three routes, just sequentially. Empty means Mule decides and runs them in parallel."), route 1, then 2, then 3.

Clear the field again afterwards.

## 7. Make route 2 fail

1. Route 2 → add a **Set Variable** → Value:

   ```dataweave
   1 * "a"
   ```

2. Send the request. Routes 1 and 3 [still finish](#tip "The Scatter-Gather waits for all routes, then raises one error. The components after it do not run."). Expected (default error handler):

   ```text
   500
   Exception(s) were found for route(s):
   Route 2: ... You called the function '*' with these arguments:
     1: Number (1)
     2: String ("a")
   ```

   The error type is `MULE:COMPOSITE_ROUTING`.

## 8. First try: the whole Scatter-Gather in a Try

1. Right-click the Scatter-Gather → **Wrap in** → **Try**.
2. Try's error handling → **On Error Continue**, Type empty (any error).
3. The flow goes on, but the class [saw no route results](#tip "The class concluded the results were lost. Correction: the COMPOSITE_ROUTING error carries them in error.errorMessage.payload.results and .failures, keyed by route index.").
4. Drag the Scatter-Gather back out and delete the Try.

## 9. Fix: a Try with On Error Continue in every route

1. In a route, select its components → right-click → **Wrap in** → **Try**.
2. Try → **On Error Continue** → inside it a **Set Payload** → Value:

   ```dataweave
   output json
   ---
   {"errorMessage": error.description, "route1": "failed"}
   ```

3. With an [empty On Error Continue](#tip "Then that route's result is just the input payload, with no sign that it failed.") the route gives back only its input, so the Set Payload is needed.
4. Copy the Set Payload (Ctrl+C / Ctrl+V) into the same Try setup in [every route](#tip "Class interview answer: to continue without failing, use a Try with On Error Continue in each and every route.") → change the label to `route2`, `route3`.
5. Make one route fail (`1 * "a"`) and send the request. Expected: **200**; the failed route's entry holds:

   ```json
   {"errorMessage": "You called the function '*' with these arguments: ...", "route1": "failed"}
   ```

   The other routes' entries hold their normal results.

## 10. The finished flow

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
