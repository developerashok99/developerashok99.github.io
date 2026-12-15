# Day 49 Steps: For Each with a database insert, bulk insert and Parallel For Each

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. The employee-insert flow

Flow `foreach-db-insert-demo` (HR employees app, MySQL database `mule`, table `EMPLOYEES_INFO`):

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

1. **Is not empty collection** → Values `#[payload]`, Message `No data to process`.
2. Transform before the loop → **Add new target** → Variable `successResponse` = `[]`, Variable `errorResponse` = `[]`.
3. For Each → Collection `#[payload]`, Batch Size `1`.

## 2. The Insert

Database **Insert** (rename: `Create employee records into DB`) → SQL Query Text:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

Input Parameters:

```dataweave
{
  emp_id: payload.empId as Number,
  emp_name: payload.empName,
  emp_status: if (payload.empStatus == true) "active" else "inactive",
  emp_salary: payload.empSalary,
  emp_designation: payload.empDesignation
}
```

Insert → **Advanced** → **Target Variable** → [`dbResponse`](#tip "The insert's result only says how many rows were affected, not which employee. With a target variable the payload keeps the employee record.").

## 3. Collect the employee IDs

Success Response (Transform → variable `successResponse`):

```dataweave
vars.successResponse ++ [payload.empId]
```

Error Response, inside On Error Continue (Transform → variable `errorResponse`):

```dataweave
vars.errorResponse ++ [{"errorReason": error.description} ++ payload]
```

Collect [only the ID](#tip "Collecting 100 full records wastes memory. The ID is enough to know which one went in.") on success.

Final response (after the For Each):

```dataweave
%dw 2.0
output application/json
---
{"success": vars.successResponse, "error": vars.errorResponse}
```

## 4. Build the request

1. `src/main/resources` → the HR employees API spec (RAML) → copy the **POST example** (one employee).
2. Wrap it in `[ ]` and paste copies separated by commas → an array.
3. Give every employee a [unique `empId`](#tip "empId is the table's primary key. Check existing IDs first.").
4. MySQL Workbench, database `mule`:

   ```sql
   select * from employees_info
   ```

Postman: **POST** to the app's employees path (the 7303 app), body raw JSON. Fields per employee: `empId`, `empName`, `empSalary`, `empStatus`, `empDesignation` (values for practice):

```json
[
  { "empId": 1000, "empName": "Ravi", "empSalary": 50000, "empStatus": true, "empDesignation": "Developer" },
  { "empId": 1001, "empName": "Sita", "empSalary": 55000, "empStatus": true, "empDesignation": "Tester" }
]
```

The class's screen showed the status field as `active`; the Insert reads `payload.empStatus`. Use the name your RAML example has in both places.

## 5. Run it

1. First run gave:

   ```text
   Cannot coerce Array ([]) to Number
   ```

   [Fix](#tip "payload.empId was read on the whole array, not one employee. Saving the For Each settings again made the payload inside a single object."): open the For Each, check Collection `#[payload]`, **save**, run again.

2. Debugger inside the loop: variables `counter`, `dbResponse`, `rootMessage`, `successResponse`, `errorResponse`; the payload is one employee.

Expected (first run, four employees):

```json
{"success": [1000, 1001, 1002, 1003], "error": []}
```

3. Second run, reusing `1003` in the last record. Expected:

   ```json
   {"success": [1004, 1005, 1006],
    "error": [{ "errorReason": "Duplicate entry '1003' for key 'employees_info.PRIMARY'", ... }]}
   ```

The last iteration failed, On Error Continue caught it, and the loop finished.

## 6. Bulk insert with Batch Size 2

Alternative flow:

1. For Each → **Batch Size** `2` ([each iteration gets an array](#tip "4 records give 2 bulk inserts, 9 give 5, 3 give 2 (the second is an array of one).") of 2).
2. Inside: **Transform Message** that renames every employee's keys to the query's names, in the query's order.
3. Database **Bulk insert** with the same SQL:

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

Test with new IDs (class: 1007, 1008, 1009). Bulk is faster because the DB connection is [opened and closed once](#tip "Create, establish, insert, close happens once per call instead of once per record.") per batch.

## 7. Parallel For Each demo

Flow `parallel-for-each`:

1. **HTTP Listener** → Path `/PFE` (class wrote "PFE"; [stop the other app](#tip "Another app was already using port 8081. Stop it before running this one.") first).
2. **Logger** (Start Logger).
3. **Set Payload** → a list of numbers and strings (class: 7 items, two of them `"a"` and `"b"`; for practice):

   ```dataweave
   [1, 2, 3, "a", 4, "b", 5]
   ```

4. **Set Variable** `outsidePFE` (any value, for practice `"before"`).
5. Mule Palette → **Core** → **Parallel For Each**. Inside:
   - **Try**
     - **Logger** `#[payload]`
     - **Set Variable** `insidePFE` (for practice `#[payload]`)
     - **Transform Message** → `payload * 10`
     - **On Error Continue** → **Transform Message** → `error.description`
6. After the scope: **Logger** `#[payload]`.

Settings:

| Field | Value |
|---|---|
| Collection | `#[payload]` |
| Timeout | default |
| Max Concurrency | default |
| Target | empty (the result replaces the payload) |

The Max Concurrency default is [no limit](#tip "The class said it is set automatically. MuleSoft's docs say the default is no limit, so set it on purpose in real projects.") (section 9).

## 8. Run the Parallel For Each

Expected:

- Console: logs in [random order](#tip "Each item runs on its own thread. The debugger can't really show five threads at once.") (class: 4, b, 5, 1, a), on different threads.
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

Check your cores: **Task Manager** → **Performance** → CPU.

| Task type | Examples | Max concurrency |
|---|---|---|
| CPU-intensive | heavy DataWeave | ≤ number of cores |
| Blocking (I/O) | Database, HTTP, Salesforce | cores / (1 − blocking factor) |

Class example: 4 cores, DB waits 100 ms of 400 ms → [blocking factor](#tip "Must be above 0 and below 1. At 1 you would divide by zero.") 0.25 → 4 / 0.75 ≈ 5.3 → about **5**.

## 10. Assignment from class

1. Insert **100 records** with For Each, then with Parallel For Each.
2. Use **Run** mode, not Debug.
3. Log a timestamp at the start and end (or read Postman's response time).
4. Compare the two times.
