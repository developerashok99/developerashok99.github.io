# Day 49 Super steps: For Each with a database insert, bulk insert and Parallel For Each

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

For a component not named in the palette lists here (Set Payload, Set Variable, Try, Is not empty collection), type its name in **Search in palette** at the top of the Mule Palette and drag it from the results. Database and Validation operations show up in the palette's left column once those modules are in the project (**Add Modules**).

## 1. The employee-insert flow

Flow `foreach-db-insert-demo` (HR employees app, MySQL database `mule`, table `EMPLOYEES_INFO`). On the canvas it reads, top to bottom and left to right:

```text
Listener
  Start Logger
  Is not empty collection        (Validation module)
  Transform  → vars successResponse = [], errorResponse = []
  For Each
    Try
      Before DB Insert Logger
      Create employee records into DB   (Insert, target variable dbResponse)
      After DB Insert Logger
      Success Response   (Transform → vars.successResponse)
    On Error Continue
      Fail Logger
      Error Response     (Transform → vars.errorResponse)
  Final response { success, error }
```

The For Each is a rectangle in the flow; the Try is a box inside it, and On Error Continue is a bar in the Try's **Error handling** section at the Try's bottom.

1. Click **Is not empty collection** → **Mule Properties** → Values `#[payload]`, Message `No data to process`.
2. Click the Transform before the loop → above the script, **Add new target** (the **+** next to **Output Payload**) → Output **Variable** → name `successResponse` → **OK** → script `[]`. **+** again → **Variable** `errorResponse` → **OK** → script `[]`. The dropdown above the script now lists Payload, `successResponse` and `errorResponse`.
3. Click the For Each's title → **General** → Collection `#[payload]`, Batch Size `1`.

## 2. The Insert

1. Palette → **Database** → drag **Insert** into the Try, after the Before DB Insert Logger. Right-click it → **Rename**: `Create employee records into DB`.
2. Click it → **Mule Properties** → **General** → **SQL Query Text**:

   ```sql
   insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
   ```

3. Same tab, **Input Parameters** (with **fx** on):

   ```dataweave
   {
     emp_id: payload.empId as Number,
     emp_name: payload.empName,
     emp_status: if (payload.empStatus == true) "active" else "inactive",
     emp_salary: payload.empSalary,
     emp_designation: payload.empDesignation
   }
   ```

4. Tabs down the left edge → **Advanced** → **Target Variable** → [`dbResponse`](#tip "The insert's result only says how many rows were affected, not which employee. With a target variable the payload keeps the employee record.").

## 3. Collect the employee IDs

1. Click **Success Response** (a Transform in the Try, after the After DB Insert Logger). Use the dropdown above the script to pick the variable `successResponse`, then type:

   ```dataweave
   vars.successResponse ++ [payload.empId]
   ```

2. Click **Error Response**, inside On Error Continue → variable `errorResponse`:

   ```dataweave
   vars.errorResponse ++ [{"errorReason": error.description} ++ payload]
   ```

   Collect [only the ID](#tip "Collecting 100 full records wastes memory. The ID is enough to know which one went in.") on success.

3. Click **Final response** (after the For Each, outside the rectangle):

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {"success": vars.successResponse, "error": vars.errorResponse}
   ```

4. **Ctrl+S**.

## 4. Build the request

1. **Project Explorer** (left) → expand the project → `src/main/resources` → open the HR employees API spec (RAML). It opens in a new tab over the canvas. Copy the **POST example** (one employee).
2. In Postman, wrap it in `[ ]` and paste copies separated by commas → an array.
3. Give every employee a [unique `empId`](#tip "empId is the table's primary key. Check existing IDs first.").
4. MySQL Workbench, database `mule`. In a query tab type:

   ```sql
   select * from employees_info
   ```

   Run it (the lightning icon above the query). The result grid under the query lists the employees already there: pick IDs that are not in it.

Postman: **POST** to the app's employees path (the 7303 app) → **Body** → **raw** → **JSON**. Fields per employee: `empId`, `empName`, `empSalary`, `empStatus`, `empDesignation` (values for practice):

```json
[
  { "empId": 1000, "empName": "Ravi", "empSalary": 50000, "empStatus": true, "empDesignation": "Developer" },
  { "empId": 1001, "empName": "Sita", "empSalary": 55000, "empStatus": true, "empDesignation": "Tester" }
]
```

The class's screen showed the status field as `active`; the Insert reads `payload.empStatus`. Use the name your RAML example has in both places.

## 5. Run it

1. Run in debug (**Project Explorer** → right-click the project → **Debug As** → **Mule Application**), with a breakpoint inside the For Each. **Send** in Postman. First run gave:

   ```text
   Cannot coerce Array ([]) to Number
   ```

   [Fix](#tip "payload.empId was read on the whole array, not one employee. Saving the For Each settings again made the payload inside a single object."): click the For Each, check Collection `#[payload]`, **Ctrl+S**, run again.

2. Studio stops inside the loop. Bottom panel → **Mule Debugger**: variables `counter`, `dbResponse`, `rootMessage`, `successResponse`, `errorResponse`; the payload is one employee.

Expected in Postman (first run, four employees), status `200`:

```json
{"success": [1000, 1001, 1002, 1003], "error": []}
```

Run the Workbench `select` again: the new rows are in the grid.

3. Second run, reusing `1003` in the last record. Expected:

   ```json
   {"success": [1004, 1005, 1006],
    "error": [{ "errorReason": "Duplicate entry '1003' for key 'employees_info.PRIMARY'", ... }]}
   ```

The last iteration failed, On Error Continue caught it, and the loop finished.

## 6. Bulk insert with Batch Size 2

Alternative flow. On the canvas: For Each [ Transform Message → Bulk insert ].

1. Click the For Each → **Batch Size** `2` ([each iteration gets an array](#tip "4 records give 2 bulk inserts, 9 give 5, 3 give 2 (the second is an array of one).") of 2).
2. Inside the For Each: **Transform Message** that renames every employee's keys to the query's names, in the query's order.
3. After it, inside the loop: Palette → **Database** → **Bulk insert**, with the same SQL in **SQL Query Text**:

   ```sql
   insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
   ```

The class's exact Transform wasn't recorded. This one maps the same keys:

```dataweave
%dw 2.0
output application/java
---
payload map (e) -> {
  emp_id: e.empId as Number,
  emp_name: e.empName,
  emp_status: if (e.empStatus == true) "active" else "inactive",
  emp_salary: e.empSalary,
  emp_designation: e.empDesignation
}
```

Test with new IDs (class: 1007, 1008, 1009); check them with the Workbench `select`. Bulk is faster because the DB connection is [opened and closed once](#tip "Create, establish, insert, close happens once per call instead of once per record.") per batch.

## 7. Parallel For Each demo

New flow `parallel-for-each` (**Core** → **Scopes** → drag **Flow** onto the canvas; name it in **Mule Properties**):

1. **HTTP** → **Listener** → Path `/PFE` (class wrote "PFE"; [stop the other app](#tip "Another app was already using port 8081. Stop it before running this one.") first: the red stop button on the **Console** tab).
2. **Logger** (Start Logger).
3. **Set Payload** → Value, **fx** on: a list of numbers and strings (class: 7 items, two of them `"a"` and `"b"`; for practice):

   ```dataweave
   [1, 2, 3, "a", 4, "b", 5]
   ```

4. **Set Variable** `outsidePFE` (any value, for practice `"before"`).
5. **Mule Palette** → **Core** → under **Scopes**, **Parallel For Each** → drag it after the Set Variable. A rectangle appears. Inside it:
   - **Try** (a box with its own Error handling section)
     - **Logger** `#[payload]`
     - **Set Variable** `insidePFE` (for practice `#[payload]`)
     - **Transform Message** → `payload * 10`
     - **On Error Continue** (in the Try's Error handling) → **Transform Message** → `error.description`
6. After the scope (outside the rectangle): **Logger** `#[payload]`.

Click the Parallel For Each's title → **Mule Properties**:

| Field | Value |
|---|---|
| Collection | `#[payload]` |
| Timeout | default |
| Max Concurrency | default |
| Target | empty (the result replaces the payload) |

The Max Concurrency default is [no limit](#tip "The class said it is set automatically. MuleSoft's docs say the default is no limit, so set it on purpose in real projects.") (section 9).

## 8. Run the Parallel For Each

**Ctrl+S**, run, Postman → the `/PFE` address on port 8081 → **Send**. Expected:

- **Console**: logs in [random order](#tip "Each item runs on its own thread. The debugger can't really show five threads at once.") (class: 4, b, 5, 1, a), on different threads (each log line shows its thread's name).
- Output: an **array of Mule messages**, one per item (7), each with payload and attributes, in the order given.
- The `"a"` element's payload holds `You called the function '*' with these arguments: ...`. The others succeed.
- After the scope: `outsidePFE` is unchanged; the payload is overwritten.

Then use `vars.insidePFE` in a component after the scope (the class's exact script wasn't recorded). Expected in Postman:

```text
500
Expecting Array or Object but got Null
```

A variable set inside a Parallel For Each is [not visible](#tip "Unlike For Each. With many threads in no order there is no single 'last' value to keep.") outside.

## 9. Choosing Max Concurrency

Check your cores (Windows): **Ctrl+Shift+Esc** opens **Task Manager** → **Performance** tab → **CPU**. The number of cores is listed under the graph.

| Task type | Examples | Max concurrency |
|---|---|---|
| CPU-intensive | heavy DataWeave | ≤ number of cores |
| Blocking (I/O) | Database, HTTP, Salesforce | cores / (1 − blocking factor) |

Class example: 4 cores, DB waits 100 ms of 400 ms → [blocking factor](#tip "Must be above 0 and below 1. At 1 you would divide by zero.") 0.25 → 4 / 0.75 ≈ 5.3 → about **5**.

## 10. Assignment from class

1. Insert **100 records** with For Each, then with Parallel For Each.
2. Use **Run** mode (**Run As** → **Mule Application**), not Debug.
3. Log a timestamp at the start and end (or read Postman's response time, shown next to the status at the top right of the response).
4. Compare the two times.
