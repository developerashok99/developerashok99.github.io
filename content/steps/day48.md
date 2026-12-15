# Day 48 Steps: the For Each scope

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. The demo flow

New project / flow `for-each-demo-7303`:

1. **HTTP Listener** → Path `/foreach`.
2. **Logger** → `#[payload]`.
3. Mule Palette → **Core** → **For Each** → drag it after the Logger.
4. Inside the For Each:
   - **Logger** → `#[payload]`
   - **Set Payload** → `#[payload * 20]`
   - **Logger** → `#[payload]`
5. After the For Each: **Logger** → `#[payload]`.

## 2. For Each settings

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

Postman: **POST** `http://localhost:8081/foreach`, body raw JSON:

```json
[1, 2, 3, 4, 5]
```

Expected, in the debugger inside the loop:

| Iteration | payload | counter | rootMessage |
|---|---|---|---|
| 1 | 1 → 20 | 1 | `[1,2,3,4,5]` |
| 2 | 2 → 40 | 2 | unchanged |
| … | … | … | … |

After the loop: `counter` and `rootMessage` are [gone](#tip "For Each removes both when it finishes."), the payload is `[1, 2, 3, 4, 5]` again, and that is the [response](#tip "For Each returns nothing. Its work happens inside; the payload after it is the payload before it.").

## 4. Try Batch Size 2

For Each → **Batch Size** → `2`. Same request. Each iteration now gets an [array](#tip "Even the last leftover is an array: [5], not 5."):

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

Expected: 20 and 40 are logged, then the error:

```text
You called the function '*' with these arguments:
  1: String ("a")
  2: Number (20)
```

The loop [stops](#tip "An error inside For Each ends the loop. 4 and 'b' are never processed; the error goes to the flow's error handling.") at `"a"`.

## 6. Keep going with Try + On Error Continue

1. Mule Palette → **Core** → **Try** → drag it inside the For Each.
2. Move the Logger, Set Payload and Logger into the Try.
3. Try → **Error handling** → drag **On Error Continue**.
4. Inside On Error Continue: **Logger** → `#[error.description]`.
5. Same request with `[1, 2, "a", 4, "b"]`.

Expected: 20, 40, error logged for `"a"`, [80](#tip "The class said 60 and 100 here; those belong to [1,2,3,4,5]. With 4 in the list the result is 80."), error logged for `"b"`, then the loop ends.

## 7. Collect results: the wrong way first

Inside the loop, add **Set Variable** components:

- in the Try, after Set Payload: name `successResponse`, value `#[payload]`
- in On Error Continue: name `errorResponse`, value `#[payload]`

Run again. Expected after the loop: `successResponse` = `80`, `errorResponse` = `"b"`. A variable [set fresh inside](#tip "It is visible after the loop, but only with the last iteration's value.") keeps only the last value.

## 8. Collect results: initialise outside, add with ++

1. Before the For Each, a **Transform Message** → **Add new target** → **Variable** `successResponse` → value `[]`; another variable `errorResponse` → value `[]`.
2. Inside the Try, set the [same name](#tip "A different name would start from empty each time and nothing would add up.") `successResponse`:

   ```dataweave
   vars.successResponse ++ payload
   ```

3. Inside On Error Continue, set `errorResponse`:

   ```dataweave
   vars.errorResponse ++ payload
   ```

   The class typed `++ payload`. Writing [`++ [payload]`](#tip "Same result for a number. If the payload is itself an array (Batch Size above 1), ++ payload merges its items in; ++ [payload] keeps it as one entry.") is safer.

4. After the For Each, a **Transform Message**:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     successResponseResults: vars.successResponse,
     failedResponseResults: vars.errorResponse
   }
   ```

Run with `[1, 2, "a", 4, "b"]`. Expected `200`:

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

A **Flow Reference** inside the loop runs that flow and comes back before the next iteration.

## 10. Preview: the employee-insert design (run on Day 49)

Shown, not run in this session. Flow `foreach-db-insert-demo`:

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
