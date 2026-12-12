# Day 29 Deep dive: masking, a real database and the first end-to-end POST, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the Playground tests, the SQL in Workbench and every debugger stop. This page explains the topic. It says **why** each piece works (`mask`, input parameters, service accounts, reconnection), **what you see when it works**, and **what breaks**, including the parts the class glossed over: SQL injection, money columns, the wrong HTTP status for a duplicate, and MySQL on Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day29.md).

## 1. The problem in one minute

Day 28 left two loose ends. The logs must not show sensitive fields, and the POST flow has an Insert operation with no SQL and nothing to talk to. Today both are closed, and the API inserts a real row for the first time.

That first real write is where a whole class of new failures appears. Until now, every response came from your own code. From here on, a request can fail because of **another system**: the row already exists, the value is too long for the column, the database is down, the credentials are wrong. A good API turns each of those into a clear, honest answer to the caller, and recovers by itself from the ones that are temporary. The tests at the end of the class (duplicate, database down, database back) are exactly those three cases.

## 2. The idea that makes everything else make sense

**Every outcome of an external call needs a planned answer.** Write down, before testing, what the caller should get in each case. Then the tests are just checking the plan.

```mermaid
flowchart TD
  Req[POST /api/employees] --> Ins[Database Insert]
  Ins -->|row written| OK[201 Created]
  Ins -->|duplicate key| Dup["DB:QUERY_EXECUTION"]
  Dup --> C409["409 Conflict, safe message"]
  Ins -->|database down| Retry[Reconnection attempts]
  Retry -->|back in time| OK
  Retry -->|still down| Conn["DB:CONNECTIVITY"]
  Conn --> S503["503 or 500, try later"]
```

What follows from it:

- **Errors from the database arrive as Mule error types**, not SQL codes: `DB:QUERY_EXECUTION` (the query ran and the database refused it), `DB:CONNECTIVITY` (no usable connection), `DB:BAD_SQL_SYNTAX`, `DB:INVALID_CREDENTIALS`, `DB:RETRY_EXHAUSTED` and others. Your error handler matches on these.
- **Temporary failures deserve a retry; permanent ones don't.** A database restart is temporary, so the reconnection strategy retries. A duplicate key will never succeed, however often you retry.
- **The caller should learn what to do, not what your database said.** "Employee 1000 already exists" helps; `Duplicate entry '1000' for key 'employees_info.PRIMARY'` tells an outsider your table name and engine.

## 3. Masking: what `mask` does and where to put it

`mask` lives in the `dw::util::Values` module, which isn't loaded by default (it was added in DataWeave 2.2.2, so any Mule 4.2.2 or later runtime has it):

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json indent = false
---
{
  tracePoint: "START",
  request: vars.requestPayload
    mask field("empSalary") with "****"
    mask field("mobileNumber") with "****"
}
```

Three things the class didn't spell out:

1. **It replaces the field wherever it appears.** MuleSoft's example masks `password` in every object of an array. A nested `employee.empSalary` is masked too, so you don't need to know the exact path.
2. **It returns a copy.** `vars.requestPayload` is unchanged; only what you log is masked. That's what you want: the real value still goes to the database.
3. **A wrong field name fails silently.** `field("empsalary")` masks nothing and raises no error. After adding a mask, look at one real log line to prove it works.

`mask` replaces the whole value. To keep the last four digits of a phone number, build the string yourself:

```dataweave
"******" ++ (vars.requestPayload.mobileNumber as String)[-4 to -1]
```

**Where to put it:** in one place. With the core Logger, put the masking in a shared sub flow or a small DataWeave module that every logger uses. With JSON Logger, the global configuration has **Content fields data masking**: a comma-separated list of JSON keys or JSON paths (such as `password,$.card.number`), applied to content fields with JSON output. Either way, adding a new sensitive field is a one-line change, not fifty.

## 4. Build the database side, with a check after each step

### Step 1: the database and table

The class created `mule12` and `EMPLOYEES_INFO` ([super-detailed §5](../super-detailed-notes/day29.md#5-creating-the-database-and-table-mysql-workbench)). Two design notes for real work:

- **Money is not a `double`.** `double` is a binary floating-point type and can't store most decimal amounts exactly, so sums drift by fractions of a paisa. Use `DECIMAL(12,2)` for salaries and amounts. The class's response even shows `100000.0`, a sign of the floating-point type.
- **Every NOT NULL column needs a value in every insert.** `emp_status` is NOT NULL, which is why the insert maps `active` to `"active"`/`"inactive"` instead of leaving it out.

**You should see:** `SELECT * FROM EMPLOYEES_INFO;` returns an empty result, then the test row you insert by hand.

### Step 2: the connector configuration

Host, port and database name from the property file; user and password from secure properties; a reconnection strategy of **Standard**. MuleSoft's default for Standard is 2 attempts, 2000 ms apart; the class chose 3. Pick a total wait that's shorter than the caller's timeout: three attempts at 2 s is about 6 s extra on top of the request.

**You should see:** Test Connection succeeds. If it fails with `Couldn't find configuration property value for key ${mule.env}`, Studio's design-time check can't see your Run Configuration (see §5.3).

### Step 3: the Insert with input parameters

```sql
INSERT INTO EMPLOYEES_INFO (emp_id, emp_name, emp_status, emp_salary, emp_designation)
VALUES (:emp_id, :emp_name, :emp_status, :emp_salary, :emp_designation)
```

```dataweave
{
  emp_id: payload.empId,
  emp_name: payload.empName,
  emp_status: if (payload.active == true) "active" else "inactive",
  emp_salary: payload.empSalary,
  emp_designation: payload.empDesignation
}
```

Why input parameters and not `#[payload.empName]` inside the SQL text: the connector sends the SQL and the values **separately** to the database, which never treats a value as SQL. MuleSoft's documentation says this makes the query immune to SQL injection and also lets the driver optimise it. An employee called `O'Brien` just works; with values pasted into the text, that apostrophe breaks the query, and a crafted value could change what the query does.

The version above **names the columns** in the INSERT; the class's version didn't. Without column names the values must follow the table's column order exactly, and the day someone adds a column, every insert breaks.

**You should see:** POST returns 201, and `SELECT` shows the new row.

### Step 4: the three tests

1. **Duplicate.** Send the same empId twice. The second gets `DB:QUERY_EXECUTION` with the duplicate-entry message from MySQL.
2. **Database down.** Stop MySQL and send a request. After the retries, `DB:CONNECTIVITY`, "Could not obtain connection from data source".
3. **Database back during retries.** Stop MySQL, send a request, start MySQL within the retry window. The Insert succeeds and the caller never knows. No duplicate appears, because the failed attempts never reached the table.

## 5. The doubts you will have

### 5.1 How do I find which module a function is in?

Search MuleSoft's DataWeave reference for the function name. Each function page shows its module (`dw::util::Values`, `dw::core::Strings`, `dw::core::Arrays`...), its signatures and runnable examples. Functions in `dw::Core` (like `sizeOf`, `isEmpty`, `now`) need no import; everything else does. A practical routine: try the example in the DataWeave Playground first, then copy it into Studio.

The class advised starting with community articles and videos and growing into the official documentation over a few months. That's reasonable for concepts. For exact syntax, versions and error types, go to the official documentation from day one: articles go out of date and are often written for older versions.

### 5.2 Why not use root, if it works?

Root can drop tables, read every database on the server and create users. If the app's credentials ever leak, or a bug runs the wrong statement, the damage is limited only by what the account may do. The **principle of least privilege** says the app's account gets exactly what the app needs: here `SELECT`, `INSERT`, `UPDATE` (and `DELETE` only if an operation deletes). And it's a **service account**, owned by the application, not by a person, so it doesn't stop working when someone leaves.

### 5.3 Is a Global Property for `secure.key` acceptable for local testing?

For `mule.env`, a Global Property default is fine (Day 14). For `secure.key`, it's risky: it sits in `global-config.xml`, a file you commit, so "remove it before pushing" depends on nobody ever forgetting. Put the key in your Run Configuration's environment instead. The class also checked the values by pasting the key and the encrypted text into a website; that's fine for course values, never for real ones ([Day 14 Deep dive §6](../deep-dive/day14.md#never-paste-a-real-secret-into-a-website)).

### 5.4 Is 400 right for a duplicate employee?

Not quite. 400 means "your request is malformed". The request was well formed; it clashes with the current state of the server, which is what **409 Conflict** means in HTTP. Match `DB:QUERY_EXECUTION` in a handler for the insert, and if the message says duplicate, answer 409 with a message like "Employee 1000 already exists". Better still, give the handler a business error type with error mapping (Day 30) so it doesn't depend on message text.

### 5.5 Should the caller see `error.description`?

Not for database errors. The class's handlers return `error.description`, so the caller learned the table name and key name. Log the full description (masked); send the caller a short message you wrote, plus the transaction ID so support can find the log.

### 5.6 Why Standard and not Forever?

A caller is waiting. Forever would keep the request open until the database returns or the caller times out, and meanwhile requests pile up. Forever fits when nobody waits: a listener that polls, or work after the response has gone. The class's rule is right.

### 5.7 Mule has four environments and the database team three. Now what?

Agree it in writing and put it in the property files: for example, Mule SIT uses the DB team's UAT. The property file per environment makes the mapping visible: `sit.yaml` contains UAT's host. Note it in the project's README so nobody "fixes" it later.

### 5.8 Why can't my CloudHub app reach the database on my laptop?

Your laptop isn't reachable from the internet, and it shouldn't be. Apps on CloudHub reach company databases over a private connection the platform team sets up (a VPC or private space linked to the company network, and the database's firewall opened to it). For practice on CloudHub, use a cloud database that allows your app's outbound address, never your laptop.

## 6. When it breaks

**`Could not find ErrorType for the given identifier: 'DATABASE:NO_DATA_FOUND'` and the app won't deploy**
- *Why:* A handler names a custom error type that nothing in the app raises or maps to yet
- *Fix:* Add the error mapping or Raise Error that produces it (Day 30), or comment out the handler until then, as the class did

**`Duplicate entry '1000' for key 'employees_info.PRIMARY'` (`DB:QUERY_EXECUTION`)**
- *Why:* That primary key already exists
- *Fix:* It's a business outcome, not a bug: answer 409 with your own message

**`Error Code: 1406. Data too long for column 'emp_name'`**
- *Why:* The value is longer than the column allows
- *Fix:* Put the same limit in the RAML type (`maxLength: 255`), so APIkit rejects it with a 400 before the database sees it

**`Error Code: 1146. Table 'mule12.employee_info' doesn't exist`**
- *Why:* A misspelt table name, or on Linux, a difference in **case** (see On Linux)
- *Fix:* Use the exact name, in the same case everywhere

**`Could not obtain connection from data source` (`DB:CONNECTIVITY`)**
- *Why:* The database is down, the port is wrong, or the network blocks it
- *Fix:* Check the service and port; the reconnection strategy covers short outages only

**Every insert fails with a type or parameter error**
- *Why:* An input-parameter key doesn't match the `:name` in the SQL, or `fx` was off so the map was taken as plain text
- *Fix:* Same names on both sides; turn on expression mode for the input parameters

**Test Connection fails with `Couldn't find configuration property value for key ${mule.env}`**
- *Why:* Studio's design-time test doesn't see Run Configuration values
- *Fix:* A `mule.env` Global Property default for local work

**Decryption fails or gives garbage**
- *Why:* The values were encrypted with a different key (the class copied them from another project)
- *Fix:* Re-encrypt your own values with your own key; never reuse another project's encrypted values

## 7. How real projects do it

### Database work

- The DB team owns schema changes, through reviewed scripts; the API team asks for table names, column types and lengths in writing and mirrors the lengths in the RAML.
- One **service account per app per environment**, least privilege, password rotated on a schedule.
- SQL always with input parameters; column lists in every INSERT; `DECIMAL` for money.
- Integration tests run against a disposable database (often a container) in the pipeline.

### Errors

- A small agreed mapping from DB errors to HTTP: duplicate → 409, not found → 404, unavailable → 503, anything unexpected → 500.
- The caller gets a short message and the transaction ID; the full error is logged, masked.

### Masking

- The list of sensitive fields lives in configuration, owned by the team, reviewed by security.
- Masking is tested: a test sends a request with a known card or salary and checks the log doesn't contain it.

## 8. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Does `mask field("x")` mask nested fields?** Yes, it replaces matching fields throughout the value, including inside arrays and nested objects, and returns a masked copy.
2. **How do input parameters prevent SQL injection?** The SQL and the values are sent separately; the database never parses a value as SQL.
3. **Which HTTP status for a duplicate key, and why?** 409 Conflict: the request is valid but conflicts with existing data.
4. **What's the default Standard reconnection?** 2 attempts, 2000 ms apart, adjustable per connector configuration.
5. **Why is `double` a poor type for salaries?** Binary floating point can't represent most decimal amounts exactly; use `DECIMAL`.
6. **What's the risk of returning `error.description` to clients?** It leaks internal details (table names, hosts, SQL) and can change between versions.
7. **What is least privilege, applied to a Mule app's DB user?** Only the statements the app runs, on only its schema, from only its hosts.
8. **Why did the class's reconnection test produce no duplicate?** The failed attempts never reached the table; the only successful attempt inserted once.

## 9. Try it yourself

1. **Prove masking.** Log `vars.requestPayload mask field("empSalary") with "****"` and send a POST. *Expected:* the log shows `"empSalary": "****"` and the database row has the real salary.
2. **Try an injection, safely.** Send `"empName": "O'Brien'); DROP TABLE x; --"`. *Expected:* with input parameters, the row is inserted with that odd name and nothing else happens.
3. **Time the retries.** Set reconnection to 3 attempts every 2000 ms, stop MySQL and send a POST. *Expected:* the error after roughly 6 seconds; then start MySQL mid-way through a second request. *Expected:* 201.

## 10. Where to read more

- The exact steps, SQL and test results from class: [super-detailed notes for Day 29](../super-detailed-notes/day29.md); the three test scenarios in [§12](../super-detailed-notes/day29.md#12-testing-the-post-flow-debug).
- Reconnection strategies: [Day 13 §2](../super-detailed-notes/day13.md#2-reconnection-strategy).
- Secure properties and keys: [Day 14 Deep dive](../deep-dive/day14.md).
- What the logs should contain: [Day 28 Deep dive](../deep-dive/day28.md).
- Raising and mapping the custom `DATABASE:NO_DATA_FOUND` type: [Day 30 Deep dive](../deep-dive/day30.md).

## On Linux

The class was taught on Windows with MySQL Workbench and `services.msc`. On Linux, these are the only things that change for this lesson:

- **Run SQL from a terminal:** `mysql -u hr_app -p mule12`, then the same `CREATE TABLE`, `INSERT` and `SELECT` statements. A script runs with `mysql -u hr_app -p mule12 < create-table.sql`.
- **Table names are case-sensitive on Linux.** MySQL follows the file system's case rules for table names, so on Linux `EMPLOYEES_INFO` and `employees_info` are **different tables**. On Windows they're the same, which is why the class's error mentioned `employees_info` while the SQL said `EMPLOYEES_INFO`. Choose one case and use it everywhere: in your SQL in Studio as well as in the terminal.
- **Stopping and starting for the reconnection test:** `sudo systemctl stop mysql`, send the request, then `sudo systemctl start mysql` while the retries run. With Docker: `docker stop hr-mysql` / `docker start hr-mysql`.
- **Is it listening?** `ss -ltnp | grep 3306`. If it only listens on `127.0.0.1`, that's fine for Studio on the same machine.
- **Create the app user** rather than using root: see the [Day 27 Deep dive's Linux section](../deep-dive/day27.md#on-linux).
