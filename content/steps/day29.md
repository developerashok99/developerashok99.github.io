# Day 29 Steps: masking, the MySQL table, the Database config and testing POST

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Try mask in the DataWeave Playground

1. Playground → input payload:

```json
{ "message": "Hello world!", "mobileNumber": "1234567890", "memberId": "1234" }
```

2. Script without the import:

```dataweave
%dw 2.0
output application/json
---
{
  "requestpayload": (payload mask field("mobileNumber") with "#####" mask field("memberId") with "#####")
}
```

Expected: `Unable to resolve reference of: mask`.

3. Add the [import](#tip "mask is not available by default. It lives in the dw::util::Values module, with a capital V.") and run again:

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json
---
{
  "requestpayload": (payload mask field("mobileNumber") with "#####" mask field("memberId") with "#####")
}
```

Expected:

```json
{ "requestpayload": { "message": "Hello world!", "mobileNumber": "#####", "memberId": "#####" } }
```

- Use `payload`, not `vars`, in the Playground (`vars` doesn't exist there).
- The field name must match the key [exactly](#tip "A wrong name masks nothing and gives no error.").

## 2. Mask inside a logger message

The reference project's Start Logger (core Logger):

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json indent = false
---
{
  "applicationName": app.name,
  "flowName": flow.name,
  "requestpayload": (vars.requestPayload mask field("mobileNumber") with "********" mask field("memberId") with "********"),
  "tracePoint": "START",
  "message": "post members transactions flow started"
}
```

With the JSON Logger connector, you list the [fields to mask once](#tip "A comma-separated list in its global configuration, e.g. mobileNumber,memberId. Every logger then masks them.") in its global config. Explained, not built.

## 3. Create the database and table (MySQL Workbench)

Workbench → **Local instance MySQL80** → select a statement → **Execute** (lightning icon). Green = success, red = error.

```sql
CREATE DATABASE mule12;
USE mule12;
```

Expected: `1 row(s) affected`. Running `CREATE DATABASE mule12;` again gives `Can't create database 'mule12'; database exists`.

```sql
CREATE TABLE `EMPLOYEES_INFO` (
  `emp_id` int NOT NULL,
  `emp_name` varchar(255) DEFAULT NULL,
  `emp_status` varchar(20) NOT NULL,
  `emp_salary` double DEFAULT NULL,
  `emp_designation` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`emp_id`)
)
```

- [Primary key](#tip "Cannot be null and must be unique. Inserting the same emp_id twice fails.") on `emp_id`.
- `emp_salary` is `double` as in class. For money, [DECIMAL is better](#tip "double cannot store most decimal amounts exactly. Use DECIMAL(12,2) for salaries.").

## 4. Insert and select a test row

```sql
SELECT * FROM EMPLOYEES_INFO;
INSERT INTO EMPLOYEES_INFO VALUES (120, 'ravi', 'active', 80000, 'software engineer');
SELECT * FROM EMPLOYEES_INFO;
```

Expected: `120 | ravi | active | 80000 | software engineer`.

Errors the class hit:

| Mistake | Error |
|---|---|
| A very long name | `Error Code: 1406. Data too long for column 'emp_name' at row 1` |
| Wrong table name | `Error Code: 1146. Table 'mule12.employee_info' doesn't exist` |

## 5. Property file values

`dev.yaml` / `prod.yaml`:

```yaml
#### MySQL Database Config Details #####
database:
  host: "localhost"
  port: "3306"
  db: "mule12"
  username: "![<encrypted-username>]"
  password: "![<encrypted-password>]"
```

- `db` was `mule8` (copied from the sys-app) until changed to `mule12` in class.
- The class typed port `330`, the instructor's own setup. MySQL's default is [`3306`](#tip "Use the port your MySQL server actually listens on.").
- Encrypt your own DB username and password with your own key (Day 14).

## 6. Database Config in global-config

`global-config.xml` → **Global Elements** → the Database Config (**MySQL Connection**), name `MySQL80_Database_Config`:

| Field | Value |
|---|---|
| Host | `${database.host}` |
| Port | `${database.port}` |
| User | `${secure::database.username}` |
| Password | `${secure::database.password}` |
| Database | `${database.db}` |

**Connection** → **Reconnection** → [**Standard**](#tip "Not Forever: a caller is waiting for this request. Forever only fits a source or an async step at the end."):

| Field | Value |
|---|---|
| Reconnection attempts | `3` |
| Frequency (ms) | `2000` |

Use a [service account](#tip "The class used root. Real projects get a non-human DB user with only the permissions the app needs, never root or a person's account.") in real projects.

## 7. Global properties for local testing

**Test Connection** failed in class with `Couldn't find configuration property value for key ${mule.env}` ([why](#tip "Studio's design-time Test Connection does not see the Run Configuration arguments.")).

1. **Global Elements** → **Create** → **Global Property** → Name `mule.env`, Value `dev` (for practice, matching `dev.yaml`).
2. **Create** → **Global Property** → Name `secure.key`, Value `<your-secure-key>`.
3. **Test Connection** again.

[Remove them before pushing](#tip "They sit in global-config.xml, a file you commit. Safer: put secure.key in Run Configurations, Environment, as a variable.") to GitHub or Bitbucket.

Not sure which key encrypted the values? Secure Properties Generator → **Operation**: **Decrypt**, **Algorithm**: **AES**, **State**: **CBC**, your key, the encrypted text. Only with practice values, never real ones.

## 8. The Insert query

POST implementation flow → **Insert** → rename `Create Employee Record in HR DB` → Connector configuration `MySQL80_Database_Config`.

**SQL Query Text**:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation);
```

**Input Parameters** ([fx mode on](#tip "payload.empId is an expression. Without fx it is taken as plain text and does not work.")):

```dataweave
{
  "emp_id": payload.empId,
  "emp_name": payload.empName,
  "emp_status": if(payload.active == true) "active" else "inactive",
  "emp_salary": payload.empSalary,
  "emp_designation": payload.empDesignation
}
```

[Keys = placeholders](#tip "Each key must match a :placeholder in the query. Using the DB column names avoids confusion with many columns.").

Lingering red marks after edits: delete the component and add it again.

## 9. Fix the deploy failure

1. Run the app. Expected (class): `Could not find ErrorType for the given identifier: 'DATABASE:NO_DATA_FOUND'`, status **FAILED**.
2. `common/common-error-handler.xml` → **Configuration XML** → comment out that block:

```xml
<!--
<on-error-propagate type="DATABASE:NO_DATA_FOUND">
  ...
</on-error-propagate>
-->
```

3. Run again. Expected: the app starts ([why it failed](#tip "A custom error type cannot be used in a handler until something in the app can raise it. Day 30 adds that.")).

## 10. Test POST (Debug mode)

Postman → **POST** `http://localhost:8081/api/employees`, the Day 25 headers, body:

```json
{ "empId": 1000, "empName": "Suresh", "empSalary": 80000, "active": true, "empDesignation": "software engineer" }
```

Expected: **201 Created**, `{"statusCode": 201, "message": "employee details created successfully in the db"}`. In the debugger: the initial variables are set, the router routes to POST, the logger prints START.

## 11. Test: duplicate key

Send the same request again. Expected:

```text
Message    : Duplicate entry '1000' for key 'employees_info.PRIMARY'
Error type : DB:QUERY_EXECUTION
```

The `DB:BAD_SQL_SYNTAX, DB:QUERY_EXECUTION` handler answered **400 Bad Request**, `{"statusCode": 400, "message": "Duplicate entry '1000' for key 'employees_info.PRIMARY'"}`. [409 fits better](#tip "The request is well formed but clashes with existing data. That is 409 Conflict; 400 means a malformed request.").

## 12. Test: DB down

1. `services.msc` → **MySQL80** → **Stop**.
2. Send a POST with a new empId. Expected: **500 Server Error**, `{"statusCode": 500, "message": "Could not obtain connection from data source"}` (the `DB:CONNECTIVITY` handler).

## 13. Test: reconnection

1. Breakpoint at the start of the POST implementation flow.
2. Send a POST with empId `1001` → **Resume** to the breakpoint.
3. MySQL still stopped → step to the Insert → reconnection attempts start.
4. During the attempts: `services.msc` → **MySQL80** → **Start**.
5. Expected: a later attempt connects, the flow goes through the After HR DB logger and **Create Employee Final Response**, and Workbench shows `120 ravi`, `1000 Suresh`, `1001 Suresh`.

No duplicate, because the [failed attempts inserted nothing](#tip "Only the attempt that connected reached the table, so the row was inserted once.").
