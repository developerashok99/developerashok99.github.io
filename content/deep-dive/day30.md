# Day 30 Deep dive: finishing PATCH and GET, keeping the spec honest, and turning "nothing happened" into an error, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the queries, the Design Center edits, the debugger stops and the student's build error. This page explains the topic. It says **why** each step works, **what you see when it works**, and **what breaks**, including traps the class didn't hit: PATCH wiping fields, `affectedRows` that lies, and a status code for "not found". For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day30.md).

## 1. The problem in one minute

POST works. PATCH and GET look easy: one UPDATE, one SELECT. Both hide a trap that **returns success when nothing useful happened**.

- PATCH for employee 99999, who doesn't exist: the UPDATE runs without error, changes zero rows, and the flow happily returns 200 "updated successfully". The caller believes a promotion was recorded. It wasn't.
- GET for an employee who doesn't exist: the SELECT returns an empty list, the mapping reads `payload[0].emp_id` from nothing, and the caller gets 200 with every field `null`.

Neither is a Mule error, so no error handler will catch them. You have to **check the result** and decide what it means. That's today's main idea, and the Validation module plus error mapping is the tool for it.

The other half of the day is about **the contract**. The POST response gained two fields. If the RAML still shows the old shape, the spec is now lying to every consumer who reads it.

## 2. The idea that makes everything else make sense

**A database call that "succeeds" only tells you it ran.** What it *did* is in the result: `affectedRows` for an UPDATE, the list of rows for a SELECT. Business rules ("the employee must exist") are checked on that result, by you, and turned into error types your handler already knows.

```mermaid
flowchart TD
  Up[Database Update] --> Res["Result: affectedRows"]
  Res --> Val["Is number, min 1, max 1"]
  Val -->|1 row| OK[200 updated]
  Val -->|0 rows| E1["VALIDATION:INVALID_NUMBER"]
  E1 --> Map[Error mapping]
  Map --> E2["APP:EMPLOYEE_NOT_FOUND"]
  E2 --> H["Handler: 404, clear message"]
```

What follows from it:

- **Validation turns a value into an error.** If the check fails, the Validation operation raises its own error type with your message.
- **Error mapping renames that error** into one that describes the business problem. Your error handler then matches on meaning, not on which component noticed.
- **The same pattern fits many cases:** "rows inserted must be 1", "the response list must not be empty", "the amount must be positive".

## 3. Build it, with a check after each step

The class did these steps on screen ([super-detailed §4–8](../super-detailed-notes/day30.md#4-enriching-the-post-response--update-the-raml-first)).

### Step 1: change the contract first

The POST response now returns `transactionId` and `employeeId`. Before (or right after, if it's urgent) changing the code:

1. In Design Center, add both fields to the response **data type** and to the response **example**. The example is checked against the type; that's what the "should have required property" messages were.
2. **Publish** a new asset version. Adding optional response fields is a backward-compatible change, so a minor or patch bump (the class used `1.0.1`); consumers who ignore unknown fields don't break.
3. In Studio, update the dependency: right-click the project → API spec → **Update version**, or change `<version>` in `pom.xml`.
4. **Check the router configuration.** If its API definition includes the version (`resource::<org-id>:hr-employees-sapi-7303:1.0.0:raml:zip:hr-employees-sapi-7303.raml` in class), change `1.0.0` there too.

```mermaid
flowchart TD
  DC[Edit type and example] --> Pub[Publish 1.0.1 to Exchange]
  Pub --> Pom["pom.xml version 1.0.1"]
  Pom --> Cfg[Router API definition 1.0.1]
  Cfg --> Run[Rebuild and run]
  Run --> Test[POST returns the new fields]
```

**You should see:** the app deploys and the POST response has the new fields. If the console says `Raml not found at: resource::…`, step 4 was missed: the pom has the new version, the router still asks for the old one, and Maven only downloaded the new one.

Why both places? `pom.xml` decides **which files** are downloaded into the build. The router configuration says **which file to load**. They're two settings that must agree; Studio doesn't always update the second.

### Step 2: PATCH

```sql
UPDATE EMPLOYEES_INFO
SET emp_salary = :emp_salary, emp_designation = :emp_designation
WHERE emp_id = :emp_id
```

```dataweave
{
  emp_salary: payload.empSalary,
  emp_designation: payload.empDesignation,
  emp_id: payload.empId
}
```

The left side of the input parameters is the **`:name` in the SQL** (named after columns by convention); the right side is **your data**. The UPDATE returns an object with `affectedRows`.

**You should see:** `{"affectedRows": 1}` in the debugger after the Update, and the new values in `SELECT`.

### Step 3: check that a row was updated

Add **Validation → Is number** after the Update: Value `#[payload.affectedRows]`, Number type `INTEGER`, Min `1`, Max `1`, Message `Employee doesn't exist in HR database`. When the value is outside the range it raises `VALIDATION:INVALID_NUMBER` with your message.

Then, on its **Error Mapping** tab, map `VALIDATION:INVALID_NUMBER` to a custom type, for example namespace `APP`, identifier `EMPLOYEE_NOT_FOUND`. Add an On Error Propagate for that type in the shared handler that returns 404 and the message.

**You should see:** PATCH for a missing employee → the debugger shows the mapped type, and Postman shows your status and message instead of "updated successfully".

Is number reads oddly here (it's really "is this exactly one"). **Is true** with `#[payload.affectedRows == 1]` says the same thing more plainly; it raises `VALIDATION:INVALID_BOOLEAN`, which you map in the same way. Both are fine; pick the one your team reads more easily.

### Step 4: GET

```sql
SELECT emp_id, emp_name, emp_status, emp_salary, emp_designation
FROM EMPLOYEES_INFO WHERE emp_id = :emp_id
```

with `emp_id: attributes.uriParams.empid`. A Select always returns a **list of rows**, each row a map from column name to value, even when the WHERE can only match one row. Then a Choice:

- when `#[not isEmpty(payload)]` → map `payload[0]` to the response;
- otherwise → the "not found" answer.

```dataweave
%dw 2.0
output application/json
---
{
  empId: payload[0].emp_id,
  empName: payload[0].emp_name,
  empSalary: payload[0].emp_salary,
  active: payload[0].emp_status == "active",
  empDesignation: payload[0].emp_designation
}
```

The left side is the **API's** names (from the RAML); the right side is the **database's** names. Using `payload[0].empId` on the right gives `null`, because no column is called that; that was the class's all-null response.

**You should see:** 200 with the employee for an existing ID; your "not found" answer for a missing one.

## 4. The doubts you will have

### 4.1 Should "not found" be 200 or 404?

The class chose 200 with a message. Most REST APIs, and HTTP's own definitions, use **404 Not Found** for `GET /employees/{id}` when that resource doesn't exist; clients, gateways and monitoring all understand it without reading the body. 200-with-a-message forces every consumer to parse the text to learn that nothing was found. Use 404 unless your team's API standard says otherwise, and make the RAML say which (add a 404 response to the method). For **searches** that return a list (`GET /employees?status=inactive`), an empty list with 200 is right: the search worked, it just found nothing.

The same goes for the PATCH case: the class returned 500, chosen at random. 500 means "the server broke". A missing employee is a 404.

### 4.2 Can I map to `DB:NO_DATA_FOUND`, or use `DATABASE:`?

Not `DB:`. MuleSoft's error-handling documentation says custom error types need their own namespace, and that an app using the HTTP and Database connectors can't use the `HTTP` and `DB` namespaces for them. `DATABASE:` works because no connector owns it, but it suggests a database problem when the real meaning is "no such employee". A namespace for your app (`APP`, or the API's name) with a business identifier reads better: `APP:EMPLOYEE_NOT_FOUND`.

### 4.3 Why did the app refuse to deploy before the mapping existed?

Mule checks every error type named in an error handler when the app starts. A custom type only exists once something in the app can produce it: an error mapping or a Raise Error. Until then the handler refers to a type that doesn't exist, and the deploy fails with `Could not find ErrorType for the given identifier`. That's a useful check, not a nuisance: it catches typos in type names.

### 4.4 Can `affectedRows` be 0 even when the employee exists?

It can, depending on the driver. MySQL itself counts only rows whose values actually **changed**; an UPDATE that sets the same salary again changes nothing. The MySQL JDBC driver by default reports rows **matched** instead, so in this setup you get 1. If the driver or its settings change, a repeated PATCH could suddenly look like "not found". If that matters, check existence with a SELECT first, or test this exact case after any driver change.

### 4.5 What does PATCH do with fields the caller didn't send?

With this SQL, it **sets them to NULL**. A PATCH body with only `empSalary` makes `payload.empDesignation` null, and the UPDATE writes NULL into `emp_designation`. PATCH means "change only what I send". Two fixes:

- In SQL: `SET emp_designation = COALESCE(:emp_designation, emp_designation)`, which keeps the old value when the parameter is null.
- In the RAML: make the fields required, which turns PATCH into a full update (then PUT is the more honest method).

### 4.6 `isEmpty` or `sizeOf`?

For a list already in memory, both are instant. The difference the class described matters for **streamed** results: the Database connector streams Select results, and `sizeOf` has to read every row to count them, while `isEmpty` only needs to know whether there is a first one. Use `isEmpty` when the question is "any rows?", and `sizeOf` when you need the number.

### 4.7 Does Remove Variable really matter?

Only for large variables in long flows. A variable holding a big payload keeps that memory busy until the event ends; removing it once you're done lets the memory be reclaimed earlier. For a small ID or a header map, it changes nothing, and a flow full of Remove Variables is just noise. The Day 28 `requestPayload` is the realistic candidate if bodies get large.

### 4.8 Can one Database operation run several statements?

One operation runs one statement. For several, use a **stored procedure** (one call, logic in the database), or the connector's **Execute script** operation for a script of statements. If the statements must succeed or fail together, wrap the operations in a **Transactional** Try scope so they share one database transaction.

### 4.9 Hard-coding `'active'` in the INSERT: fine?

Yes, for a value that is a rule of the system (every new employee starts active). It documents the rule in the SQL. Values that come from the caller always go through input parameters.

## 5. When it breaks

**`Raml not found at: resource::…:1.0.0:…`**
- *Why:* `pom.xml` points to the new spec version but the router configuration still names the old one
- *Fix:* Update the version in the router configuration's API definition, save and rebuild

**200 with every field `null`**
- *Why:* The right side of the mapping uses the API's names (`empId`) instead of the column names (`emp_id`), or the list was empty and `payload[0]` is null
- *Fix:* Read columns on the right side; put the mapping inside the "rows found" branch of the Choice

**PATCH says success for an employee who doesn't exist**
- *Why:* An UPDATE that matches no row isn't an error
- *Fix:* Validate `affectedRows` and map the failure to a business error

**`Could not find ErrorType for the given identifier`**
- *Why:* A handler names a custom type nothing produces yet, or the names differ by one character
- *Fix:* Add the mapping or Raise Error; copy the type name exactly

**The "not found" branch returns Java instead of JSON**
- *Why:* That Transform Message has no `output application/json`
- *Fix:* Every Transform Message that builds a response needs its output type

**`Global element 'error-handler' does not provide a name attribute` (build failure)**
- *Why:* A second top-level `<error-handler>` in a file has no `name`; a global error handler must have one so flows can refer to it
- *Fix:* Name it, or move its On Error Propagate blocks into the named handler

**Debug won't start because port 6666 is busy**
- *Why:* The app is still running from the previous Run; the debugger needs that port
- *Fix:* Stop the running app first

**Design Center: `Expecting '"' but 'statusCode' found`**
- *Why:* An example pasted from DataWeave, where keys don't need quotes; JSON keys do
- *Fix:* Quote every key, or write the example in the DataWeave Playground with `output application/json` and copy the output

## 6. How real projects do it

### Contract first, always

- A response change starts as a spec change, reviewed like code. The implementation follows, and the build's `pom.xml` names the spec version it implements.
- Additive, optional changes get a minor version; anything that can break a consumer gets a major version and a migration plan.
- Teams agree on a standard error body and status codes (400, 404, 409, 500, 503) and put them in a shared RAML library or fragment, so every API answers errors the same way.

### Business checks are explicit

- After every write: check the count. After every lookup: check for emptiness. Each failure becomes a named business error type.
- Error types follow a naming convention per app (`APP:EMPLOYEE_NOT_FOUND`, `APP:EMPLOYEE_EXISTS`), mapped to statuses in one shared handler.

### Partial updates are designed, not accidental

- PATCH bodies with optional fields, SQL that keeps unchanged values, and a test that sends one field and checks the others survive.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **Why can't you use `DB` as the namespace of a custom error?** It belongs to the Database connector; custom types need a namespace of their own.
2. **Error mapping vs Raise Error?** Mapping renames an error a component raised; Raise Error creates one where no component failed (for example in a Choice branch).
3. **Which status for "employee not found" on `GET /employees/{id}`?** 404; an empty search result is 200 with an empty list.
4. **What does a PATCH with missing fields do to an UPDATE that sets every column?** It overwrites them with NULL unless the SQL keeps the old value (`COALESCE`) or the fields are required.
5. **You bumped the spec version and the app can't find the RAML. Why?** The router configuration still names the old version in its API definition.
6. **Is number vs Is true for checking `affectedRows == 1`?** Both work; Is true with a boolean expression is clearer and raises `VALIDATION:INVALID_BOOLEAN`.
7. **When does `sizeOf` cost more than `isEmpty`?** On streamed results, where counting means reading every row.
8. **How do you run several SQL statements atomically?** Separate operations in a Transactional Try scope, or a stored procedure.

## 8. Try it yourself

1. **Catch the missing employee.** PATCH with `empId: 99999` before and after adding the validation. *Expected:* first 200 "updated successfully", then your 404 and message.
2. **See PATCH wipe a field.** PATCH employee 1000 with only `empSalary`, then `SELECT` the row. *Expected:* `emp_designation` is now NULL. Change the SQL to use `COALESCE` and repeat with a fresh designation. *Expected:* the designation survives.
3. **Reproduce the version bug.** Bump the spec version in `pom.xml` only and run. *Expected:* the app fails to find the RAML. Update the router configuration. *Expected:* it deploys.

## 9. Where to read more

- The exact queries, screens and test results from class: [super-detailed notes for Day 30](../super-detailed-notes/day30.md); the router-configuration bug in [§4.5](../super-detailed-notes/day30.md#45-update-the-apikit-router-configuration--a-live-bug) and the validation in [§6](../super-detailed-notes/day30.md#6-when-no-row-is-updated--validation-module).
- Error mapping and Raise Error when they were first taught: [Day 16 §7](../super-detailed-notes/day16.md#7-error-mapping) and [§9](../super-detailed-notes/day16.md#9-raise-error).
- Importing the spec and how the router uses it: [Day 26 Deep dive](../deep-dive/day26.md).
- The insert and the database error types: [Day 29 Deep dive](../deep-dive/day29.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Who holds the debugger port:** `ss -ltnp | grep 6666` shows the process; stop the app in Studio rather than killing the process.
- **Building from a terminal,** as the student did: `mvn clean package` in the project folder. If `mvn` is missing, `sudo apt install maven`; it needs a JDK, not just a JRE.
- **Checking the spec version in the build:** `grep -n -A3 'hr-employees-sapi' pom.xml src/main/mule/common/global-config.xml` shows both places the version appears, side by side.
- **Checking PATCH results in the database:** `mysql -u hr_app -p mule12 -e "SELECT * FROM EMPLOYEES_INFO WHERE emp_id = 1000"`.
