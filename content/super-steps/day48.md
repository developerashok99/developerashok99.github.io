# Day 48 Super steps: the For Each scope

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

For a component not named in the palette lists here (Set Payload, Set Variable, Try), type its name in **Search in palette** at the top of the Mule Palette and drag it from the results.

## 1. The demo flow

New project / flow `for-each-demo-7303` (menu bar → **File** → **New** → **Mule Project**; the empty flow opens on the canvas).

1. **Mule Palette** → **HTTP** → drag **Listener** into the flow box → **Mule Properties** → Path `/foreach`.
2. **Core** → **Logger** → drop it after the Listener → Message, **fx** on: `#[payload]`.
3. **Core** → under **Scopes**, **For Each** → drag it after the Logger. A rectangle labelled **For Each** appears in the flow, with an empty area inside it.
4. Drop these **inside** the For Each rectangle, left to right:
   - **Logger** → `#[payload]`
   - **Set Payload** → Value, **fx** on: `#[payload * 20]`
   - **Logger** → `#[payload]`
5. After the For Each (on the arrow to the right of the rectangle, outside it): **Logger** → `#[payload]`.

The canvas shows: Listener → Logger → [ For Each: Logger → Set Payload → Logger ] → Logger.

## 2. For Each settings

Click the For Each's title → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Collection | `#[payload]` |
| Counter Variable Name | `counter` |
| Batch Size | `1` |
| Root Message Variable Name | `rootMessage` |

All four are the defaults. Leave them.

- Collection [can be a variable](#tip "e.g. vars.employees set earlier from payload.employees. Then rootMessage holds that variable's value.").
- [counter](#tip "Starts at 1 and goes up each iteration. Handy in the debugger to see which iteration you are in.") counts the iterations.
- [rootMessage](#tip "Holds the For Each's whole input. That is why the payload after the loop is the same as before.") keeps the input.

## 3. Run it with five numbers

1. Put a breakpoint on the first Logger inside the For Each (right-click it → **Add breakpoint**; a red dot appears on it). Run in debug: **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
2. Postman: **POST** `http://localhost:8081/foreach` → **Body** → **raw** → **JSON**:

   ```json
   [1, 2, 3, 4, 5]
   ```

   → **Send**. Studio stops at the breakpoint; the bottom panel's **Mule Debugger** tab shows the payload and the variables.

3. Step through (the debugger's step / resume buttons) and watch the values change:

| Iteration | payload | counter | rootMessage |
|---|---|---|---|
| 1 | 1 → 20 | 1 | `[1,2,3,4,5]` |
| 2 | 2 → 40 | 2 | unchanged |
| … | … | … | … |

After the loop (at the last Logger): `counter` and `rootMessage` are [gone](#tip "For Each removes both when it finishes.") from the variables list, the payload is `[1, 2, 3, 4, 5]` again, and that is the [response](#tip "For Each returns nothing. Its work happens inside; the payload after it is the payload before it.") Postman shows.

## 4. Try Batch Size 2

Click the For Each → **Batch Size** → `2` → **Ctrl+S**. Same request. In the debugger, each iteration's payload is now an [array](#tip "Even the last leftover is an array: [5], not 5."):

| Batch Size | Iterations of `[1,2,3,4,5]` |
|---|---|
| 1 | 1 · 2 · 3 · 4 · 5 |
| 2 | `[1,2]` · `[3,4]` · `[5]` |
| 3 | `[1,2,3]` · `[4,5]` |

`payload * 20` now fails: an array can't be multiplied. Set Batch Size back to `1`.

## 5. Send a bad value

Postman body:

```json
[1, 2, "a", 4, "b"]
```

→ **Send**. Expected in the **Console**: 20 and 40 are logged, then the error:

```text
You called the function '*' with these arguments:
  1: String ("a")
  2: Number (20)
```

The loop [stops](#tip "An error inside For Each ends the loop. 4 and 'b' are never processed; the error goes to the flow's error handling.") at `"a"`.

## 6. Keep going with Try + On Error Continue

1. **Mule Palette** → search **Try** → drag it inside the For Each rectangle. A **Try** box appears there, with its own folding **Error handling** section at its bottom.
2. Drag the Logger, Set Payload and Logger into the Try box (in the same order).
3. **Core** → **Error Handling** → drag **On Error Continue** into the Try's **Error handling** section. A bar reading **On Error Continue** appears there.
4. Inside On Error Continue: **Logger** → Message, **fx** on: `error.description` (the field shows `#[error.description]`).
5. **Ctrl+S** → same request with `[1, 2, "a", 4, "b"]`.

Expected in the **Console**: 20, 40, error logged for `"a"`, [80](#tip "The class said 60 and 100 here; those belong to [1,2,3,4,5]. With 4 in the list the result is 80."), error logged for `"b"`, then the loop ends.

## 7. Collect results: the wrong way first

Inside the loop, add **Set Variable** components (search **Set Variable** in the palette):

- in the Try, after Set Payload: Name `successResponse`, Value `#[payload]`
- in On Error Continue, after its Logger: Name `errorResponse`, Value `#[payload]`

Run again. Expected after the loop (Mule Debugger, variables list): `successResponse` = `80`, `errorResponse` = `"b"`. A variable [set fresh inside](#tip "It is visible after the loop, but only with the last iteration's value.") keeps only the last value.

## 8. Collect results: initialise outside, add with ++

1. Before the For Each (on the arrow between the first Logger and the For Each), a **Transform Message** (**Core**). Click it; above the script, click **Add new target** (the **+** next to **Output Payload**) → Output **Variable** → name `successResponse` → **OK** → script `[]`. **+** again → **Variable** `errorResponse` → **OK** → script `[]`.
2. Click the Set Variable inside the Try. Keep the [same name](#tip "A different name would start from empty each time and nothing would add up.") `successResponse`; Value, **fx** on:

   ```dataweave
   vars.successResponse ++ payload
   ```

3. Click the Set Variable inside On Error Continue: name `errorResponse`, Value:

   ```dataweave
   vars.errorResponse ++ payload
   ```

   The class typed `++ payload`. Writing [`++ [payload]`](#tip "Same result for a number. If the payload is itself an array (Batch Size above 1), ++ payload merges its items in; ++ [payload] keeps it as one entry.") is safer.

4. After the For Each (outside the rectangle), a **Transform Message** with the script:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     successResponseResults: vars.successResponse,
     failedResponseResults: vars.errorResponse
   }
   ```

5. **Ctrl+S**. Run with `[1, 2, "a", 4, "b"]`. Expected in Postman, `200` at the top right of the response, body:

```json
{"successResponseResults": [20, 40, 80], "failedResponseResults": ["a", "b"]}
```

## 9. What comes out of a For Each

| Case | After For Each |
|---|---|
| Payload | Same as before |
| Variable created outside, changed inside | Changed value |
| Variable created inside | Visible, last iteration's value |
| `counter`, `rootMessage` | Removed |

A **Flow Reference** (**Core** → **Components**) inside the loop runs that flow and comes back before the next iteration.

## 10. Preview: the employee-insert design (run on Day 49)

Shown, not run in this session. Flow `foreach-db-insert-demo`, as the canvas showed it:

```text
Listener
  Start Logger (payload)
  Is not empty collection
  Transform Message   → vars successResponse = [], errorResponse = []
  For Each
    Try
      Before DB Insert Logger
      Create employee records into DB  (Insert)
      After DB Insert Logger
      Success Response
    On Error Continue
      Fail Logger
      Error Response
  Final Response
```

**Is not empty collection** (Validation module): Values `#[payload]`, Message `No data to process`.

Insert:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

Success Response (variable `successResponse`):

```dataweave
vars.successResponse ++ payload
```

Error Response (variable `errorResponse`):

```dataweave
vars.errorResponse ++ payload ++ {"errorReason": error.description}
```

Final Response:

```dataweave
{"success": vars.successResponse, "error": vars.errorResponse}
```

## 11. The finished XML (demo flow)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<flow name="for-each-demo-7303">
  <http:listener config-ref="HTTP_Listener_config" path="/foreach"/>
  <logger level="INFO" message="#[payload]"/>
  <ee:transform>
    <ee:variables>
      <ee:set-variable variableName="successResponse"><![CDATA[[]]]></ee:set-variable>
      <ee:set-variable variableName="errorResponse"><![CDATA[[]]]></ee:set-variable>
    </ee:variables>
  </ee:transform>
  <foreach collection="#[payload]">
    <try>
      <logger level="INFO" message="#[payload]"/>
      <set-payload value="#[payload * 20]"/>
      <logger level="INFO" message="#[payload]"/>
      <set-variable variableName="successResponse" value="#[vars.successResponse ++ [payload]]"/>
      <error-handler>
        <on-error-continue type="ANY">
          <logger level="INFO" message="#[error.description]"/>
          <set-variable variableName="errorResponse" value="#[vars.errorResponse ++ [payload]]"/>
        </on-error-continue>
      </error-handler>
    </try>
  </foreach>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
{
  successResponseResults: vars.successResponse,
  failedResponseResults: vars.errorResponse
}]]></ee:set-payload>
    </ee:message>
  </ee:transform>
</flow>
```
