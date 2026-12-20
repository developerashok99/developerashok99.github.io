# Day 29 Super steps: masking, the MySQL table, the Database config and testing POST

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

Two other screens today:

- **DataWeave Playground** (browser): the input payload on the left, the script in the middle, the output on the right.
- **MySQL Workbench**: its home screen has a tile **Local instance MySQL80**; click it to open a query tab. You type SQL in the editor at the top; results show in a grid under it, and the **Output** panel at the bottom lists each statement run with a green (success) or red (error) mark and its message.

## 1. Try mask in the DataWeave Playground

1. Playground → input payload (left):

```json
{ "message": "Hello world!", "mobileNumber": "1234567890", "memberId": "1234" }
```

2. Script (middle), without the import:

```dataweave
%dw 2.0
output application/json
---
{
  "requestpayload": (payload mask field("mobileNumber") with "#####" mask field("memberId") with "#####")
}
```

Expected, in the output (right): `Unable to resolve reference of: mask`.

3. Add the [import](#tip "mask is not available by default. It lives in the dw::util::Values module, with a capital V.") as line 2 of the script and run again:

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json
---
{
  "requestpayload": (payload mask field("mobileNumber") with "#####" mask field("memberId") with "#####")
}
```

Expected, in the output:

```json
{ "requestpayload": { "message": "Hello world!", "mobileNumber": "#####", "memberId": "#####" } }
```

- Use `payload`, not `vars`, in the Playground (`vars` doesn't exist there).
- The field name must match the key [exactly](#tip "A wrong name masks nothing and gives no error.").

## 2. Mask inside a logger message

Shown from the reference project. In Studio this is a core Logger's **Message** field (**Mule Properties** → **General**, **fx** on):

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

Workbench home → click **Local instance MySQL80** (enter the root password if asked) → a query tab opens. Type the statements in the editor, select one with the mouse → **Execute** (the lightning icon in the editor's toolbar). The **Output** panel (bottom) adds a line: green = success, red = error.

```sql
CREATE DATABASE mule12;
USE mule12;
```

Expected in **Output**: `1 row(s) affected`. Running `CREATE DATABASE mule12;` again gives a red line: `Can't create database 'mule12'; database exists`.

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

Same query tab. Select each line → **Execute**:

```sql
SELECT * FROM EMPLOYEES_INFO;
INSERT INTO EMPLOYEES_INFO VALUES (120, 'ravi', 'active', 80000, 'software engineer');
SELECT * FROM EMPLOYEES_INFO;
```

Expected in the result grid (under the editor): `120 | ravi | active | 80000 | software engineer`.

Errors the class hit (red lines in **Output**):

| Mistake | Error |
|---|---|
| A very long name | `Error Code: 1406. Data too long for column 'emp_name' at row 1` |
| Wrong table name | `Error Code: 1146. Table 'mule12.employee_info' doesn't exist` |

## 5. Property file values

Studio → **Project Explorer** (left) → `src/main/resources` → `config` → double-click `dev.yaml` (then `prod.yaml`). Each opens as a tab over the canvas:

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

Canvas tabs → `global-config.xml` → under the canvas → **Global Elements** tab → double-click the Database Config (**MySQL Connection**) in the list. Its window opens; **Name**: `MySQL80_Database_Config`:

| Field | Value |
|---|---|
| Host | `${database.host}` |
| Port | `${database.port}` |
| User | `${secure::database.username}` |
| Password | `${secure::database.password}` |
| Database | `${database.db}` |

Same window → **Connection** → **Reconnection** → [**Standard**](#tip "Not Forever: a caller is waiting for this request. Forever only fits a source or an async step at the end."):

| Field | Value |
|---|---|
| Reconnection attempts | `3` |
| Frequency (ms) | `2000` |

Use a [service account](#tip "The class used root. Real projects get a non-human DB user with only the permissions the app needs, never root or a person's account.") in real projects.

## 7. Global properties for local testing

In the Database Config window → **Test Connection**. It failed in class with `Couldn't find configuration property value for key ${mule.env}` ([why](#tip "Studio's design-time Test Connection does not see the Run Configuration arguments.")). Close the window (**OK**).

1. **Global Elements** tab → **Create** → in the list, **Global Property** → Name `mule.env`, Value `dev` (for practice, matching `dev.yaml`) → **OK**.
2. **Create** → **Global Property** → Name `secure.key`, Value `<your-secure-key>` → **OK**. Both now show in the Global Elements list.
3. Double-click the Database Config → **Test Connection** again.

[Remove them before pushing](#tip "They sit in global-config.xml, a file you commit. Safer: put secure.key in Run Configurations, Environment, as a variable.") to GitHub or Bitbucket.

Not sure which key encrypted the values? Secure Properties Generator (browser) → **Operation**: **Decrypt**, **Algorithm**: **AES**, **State**: **CBC**, your key, the encrypted text. Only with practice values, never real ones.

## 8. The Insert query

1. Canvas tabs → `post-employee-implementation.xml` → click the **Insert** → right-click → **Rename** → `Create Employee Record in HR DB`.
2. **Mule Properties** → **General** → **Connector configuration** dropdown → `MySQL80_Database_Config`.
3. **SQL Query Text** box:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation);
```

4. **Input Parameters** box, with **fx** on ([fx mode on](#tip "payload.empId is an expression. Without fx it is taken as plain text and does not work.")):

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

1. **Project Explorer** → right-click the project → **Run As** → **Mule Application**. Expected (class), in the **Console** (bottom panel): `Could not find ErrorType for the given identifier: 'DATABASE:NO_DATA_FOUND'`, status **FAILED**.
2. **Project Explorer** → `common/common-error-handler.xml` → double-click → under the canvas → **Configuration XML** → find the block and wrap it in `<!--` … `-->`:

```xml
<!--
<on-error-propagate type="DATABASE:NO_DATA_FOUND">
  ...
</on-error-propagate>
-->
```

3. **Ctrl+S** → run again. Expected: the app starts; the **Console** prints `DEPLOYED` ([why it failed](#tip "A custom error type cannot be used in a handler until something in the app can raise it. Day 30 adds that.")).

## 10. Test POST (Debug mode)

1. **Project Explorer** → right-click the project → **Debug As** → **Mule Application** → wait for `DEPLOYED` in the **Console**.
2. Postman: method dropdown → **POST**. Address: `http://localhost:8081/api/employees`. **Headers** tab: the Day 25 headers. **Body** tab → **raw** → **JSON**:

```json
{ "empId": 1000, "empName": "Suresh", "empSalary": 80000, "active": true, "empDesignation": "software engineer" }
```

3. **Send**. Expected: **201 Created** (top right of the response), `{"statusCode": 201, "message": "employee details created successfully in the db"}`. In Studio's **Mule Debugger** tab (bottom panel, "Variables and watches"): the initial variables are set, the router routes to POST, and the **Console** shows the logger's START line.

## 11. Test: duplicate key

Postman → same request → **Send** again. Expected in the Studio **Console**:

```text
Message    : Duplicate entry '1000' for key 'employees_info.PRIMARY'
Error type : DB:QUERY_EXECUTION
```

The `DB:BAD_SQL_SYNTAX, DB:QUERY_EXECUTION` handler answered **400 Bad Request**, `{"statusCode": 400, "message": "Duplicate entry '1000' for key 'employees_info.PRIMARY'"}`. [409 fits better](#tip "The request is well formed but clashes with existing data. That is 409 Conflict; 400 means a malformed request.").

## 12. Test: DB down

1. Windows → **Run** → `services.msc` → find **MySQL80** in the list → right-click → **Stop**.
2. Postman: change `empId` in the body to a new number → **Send**. Expected: **500 Server Error**, `{"statusCode": 500, "message": "Could not obtain connection from data source"}` (the `DB:CONNECTIVITY` handler).

## 13. Test: reconnection

1. Canvas → `post-employee-implementation-flow` → right-click its first component → **Add breakpoint**. A red dot shows on the component.
2. Postman: body `empId` `1001` → **Send**. Studio stops at the breakpoint; use **Resume** to reach it if it stops earlier.
3. MySQL still stopped → step to the Insert → reconnection attempts start.
4. During the attempts: `services.msc` → **MySQL80** → right-click → **Start**.
5. Expected: a later attempt connects, the flow goes through the After HR DB logger and **Create Employee Final Response**. In Workbench, run `SELECT * FROM EMPLOYEES_INFO;` → the grid shows `120 ravi`, `1000 Suresh`, `1001 Suresh`.

No duplicate, because the [failed attempts inserted nothing](#tip "Only the attempt that connected reached the table, so the row was inserted once.").
