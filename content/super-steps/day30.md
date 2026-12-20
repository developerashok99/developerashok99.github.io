# Day 30 Super steps: spec update to 1.0.1, PATCH and GET queries, Validation and error mapping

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

Two other screens are used today:

- **Design Center** (in the browser): the spec's files are listed down the **left** side, the open file's text is in the **middle**, and the **Publish** button is at the **top right**.
- **Postman**: method dropdown at the left of the address bar, **Send** (blue) at its right, the **Headers** and **Body** tabs under it, and the response in the lower half with the status at its top right.

## 1. Remove Variable (demo)

1. On the canvas, open `hr-employees-sapi-7303-main` (the flow with the Listener and the **APIkit Router**).
2. **Mule Palette** (right) → **Search in palette** box at the top → type `Remove Variable`. It is a **Core** item.
3. Drag it onto the canvas and drop it on the arrow just **after the APIkit Router**. A new round icon named **Remove Variable** appears there.
4. Click it. Bottom panel → **Mule Properties** → **Name**: the variable to remove (it is the only setting, and required). One component per variable.

Shown to explain it; [worth it for big variables](#tip "It frees the memory of a large saved payload in a long flow. At the end of a flow it is not needed, everything is cleared anyway."). [Delete it again](#tip "The class dropped it only to show it. Nothing in this flow needs a variable removed.") if you only wanted to see it (click it → **Delete** key).

## 2. Insert query (unchanged)

Click the **Insert** in the POST implementation flow → **Mule Properties** → **SQL Query Text**. The class kept `:emp_status` as an input parameter:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation);
```

Spoken alternative, [status hard-coded](#tip "Every new employee starts active, so the value can be written in the SQL. Other values stay as input parameters for neat code."):

```sql
insert into EMPLOYEES_INFO values (:emp_id, :emp_name, 'active', :emp_salary, :emp_designation);
```

## 3. Richer POST response

1. On the canvas, find the POST implementation flow → click its last component, the Transform Message **Create Employee Final Response**.
2. The bottom panel shows **Input** (left), the mapping lines (middle) and the **Output** script (right). Replace the script with:

```dataweave
%dw 2.0
output application/json
---
{
  statusCode: 201,
  message: "employee details created successfully in the db",
  transactionId: vars.headers.'transaction-id',
  employeeId: vars.requestPayload.empId
}
```

3. **Ctrl+S**.

The response now has fields the RAML doesn't have, so [update the spec first](#tip "The spec and the implementation must match. A new team member reads the RAML first and would give consumers the wrong structure.").

## 4. Update the spec in Design Center and publish 1.0.1

1. Browser → **Design Center** → click `hr-employees-sapi-7303`. The editor opens with the file list on the left.
2. In the file list on the left, open the `examples` folder → `responses` → click the POST response example. Its JSON shows in the middle. Add the two fields so it reads:

```json
{
  "statusCode": 201,
  "message": "employee details created successfully in the db",
  "transactionId": "abcdefgh-jxbv8599-sjdf762-3746bb",
  "employeeId": 1000
}
```

3. In the file list, click the POST response data type → under its properties add `transactionId` and `employeeId`.
4. Errors you may see (Design Center marks the line in the editor):

| Error | Fix |
|---|---|
| "should have required property transactionId" | Example and type don't match yet; finish both |
| `Syntax error : Expecting '"' but 'statusCode' found` | Put the keys in double quotes (the class pasted them from DataWeave) |

   When both files are done, the error marks go away.

5. **Publish** (top right) → **Publish to Exchange**. A small window opens:

| Field | Value |
|---|---|
| Asset version | `1.0.1` |
| API version | `v1` |
| LifeCycle State | **Stable** |

   On the class screen it also said "1.0.0 published 5 days ago" next to the version. Click **Publish** in that window.

The example values above are for practice (the transaction ID is the trait's example).

## 5. Update the dependency in Studio

Studio does [not update by itself](#tip "The spec is a versioned dependency in pom.xml. A new version in Exchange changes nothing until you pick it.").

1. **Project Explorer** (left) → right-click the project → **Manage Dependencies** → API specs. A window lists the specs the project uses.
2. Select `hr-employees-sapi-7303` → **Update version** → pick `1.0.1` → **Apply and Close**.
3. If that option is missing: in **Project Explorer**, double-click `pom.xml` (at the bottom of the project). It opens as a new tab on the canvas. Change the version in this block, then **Ctrl+S**:

```xml
<dependency>
  <groupId><your-org-id></groupId>
  <artifactId>hr-employees-sapi-7303</artifactId>
  <version>1.0.1</version>
  <classifier>raml</classifier>
  <type>zip</type>
</dependency>
```

Re-scaffolding is safe: existing resource flows are kept; only a new resource gets a new empty flow.

## 6. Fix the router's API definition

What the class hit: requests failed, and the **Console** tab (bottom panel) printed `Raml not found at: resource::…`.

1. **Project Explorer** → `src/main/mule` → double-click `global-config.xml`. It opens on the canvas.
2. Under the canvas, click the **Global Elements** tab. A list of global configs appears.
3. Click the APIkit Router config `hr-employees-sapi-7303-config` → **Edit** (button at the right of the list). Its settings window opens.
4. **API Definition** still had the [old version](#tip "This value includes the version, so it kept looking for 1.0.0 after pom.xml moved to 1.0.1."):

```text
resource::<your-org-id>:hr-employees-sapi-7303:1.0.0:raml:zip:hr-employees-sapi-7303.raml
```

5. Change `1.0.0` to `1.0.1` → **OK** → **Ctrl+S** → run again (right-click the project → **Run As** → **Mule Application**, wait for `DEPLOYED` in the **Console**). Expected: works.

## 7. PATCH: the Update query

1. On the canvas, find the PATCH implementation flow.
2. **Mule Palette** → the **Database** group in the left column (added earlier) → drag **Update** into the flow, between its start and end loggers.
3. Click it → **Mule Properties**:
   - **Display Name** (top of the General tab): `Update Employee Details in HR DB`. The name under the icon changes.
   - **Connector configuration** dropdown: `MySQL80_Database_Config`.
   - **SQL Query Text**:

```sql
UPDATE EMPLOYEES_INFO SET emp_salary = :emp_salary, emp_designation = :emp_designation WHERE emp_id= :emp_id;
```

4. **Input Parameters** (under the query; click **fx** so it turns on):

```dataweave
{
  emp_salary: payload.empSalary,
  emp_designation: payload.empDesignation,
  emp_id: payload.empId
}
```

- [Left = column names, right = our values](#tip "Keys on the left are the :placeholders, named like the table columns. Values on the right come from our payload or variables.").
- [A missing field becomes NULL](#tip "This UPDATE sets both columns. A PATCH body without empDesignation writes NULL. To keep the old value: SET emp_designation = COALESCE(:emp_designation, emp_designation).").
- Same loggers as POST: start, before DB, after DB, end (four Logger icons around the Update on the canvas).

5. **Ctrl+S**.

## 8. Test PATCH

1. Right-click the **after DB** Logger (just after the Update) on the canvas → **Add breakpoint** (a red dot appears on it). Right-click the project → **Debug As** → **Mule Application**.
2. Postman: method dropdown → **PATCH**. Address bar: `http://localhost:8081/api/employees`. **Headers** tab: the same headers as for POST. **Body** → **raw** → **JSON**:

```json
{ "empId": 1000, "empSalary": 100000, "empDesignation": "senior software engineer" }
```

3. **Send**. Studio stops at that Logger, after the Update has run. Look in the **Mule Debugger** tab (bottom panel): payload `affectedRows: 1`.
4. **Resume**. Postman, lower half: **200**, `{"statusCode": 200, "message": "employee details updated successfully in the db"}`.
5. MySQL Workbench → query tab → type `SELECT * FROM EMPLOYEES_INFO;` → run it (lightning icon above the editor). The result grid below shows the new salary and designation for 1000.

## 9. Catch "no row updated" with Validation

1. **Mule Palette** → left column → **Add Modules**. The right column lists modules; drag **Validation** into the left column. A new **Validation** group appears there.
2. Click **Validation** → in the right column find **Is number** → drag it onto the arrow just **after the Update**.
3. Click it → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Value | `#[payload.affectedRows]` |
| Number type | `INTEGER` |
| Minimum value | `1` |
| Maximum value | `1` |
| Message | `Employee doesn't exist in HR database` |

   **Value** needs **fx** turned on. **Number type** is a dropdown (DOUBLE, FLOAT, INTEGER, LONG, SHORT).

If `affectedRows` is not exactly 1, it raises `VALIDATION:INVALID_NUMBER`. Test the boundaries (e.g. 18 and 65 for an age range of 18 to 65).

## 10. Map the error to the custom type

1. With **Is number** still selected → **Mule Properties** → tabs down the left edge → **Error Mapping** → the **+** button.
2. A list of error types opens (ANY, VALIDATION:INVALID_NUMBER, EXPRESSION, STREAM_MAXIMUM_SIZE_EXCEEDED, then **Mapping to custom error**). Source: `VALIDATION:INVALID_NUMBER`.
3. Target: **Mapping to custom error** → **Namespace**: replace the default `APP` with `DATABASE` → **Identifier**: `NO_DATA_FOUND`. The mapping now shows as a row in the Error Mapping tab.
4. **Project Explorer** → open `common/common-error-handler.xml` → under the canvas click **Configuration XML** → uncomment the `DATABASE:NO_DATA_FOUND` On Error Propagate block (commented out on Day 29) → **Ctrl+S**.
5. Run. Expected: the app [now deploys](#tip "A custom type must be raised or mapped somewhere in the app. The mapping now produces it.") (`DEPLOYED` in the **Console**).

[About the namespace](#tip "DB and HTTP can't be used, they belong to connectors. DATABASE works, but APP:EMPLOYEE_NOT_FOUND says better what happened.").

## 11. Test PATCH with a missing employee

Same PATCH in Postman, with `"empId": 10000` → **Send**. Expected:
- **Mule Debugger** tab: `VALIDATION:INVALID_NUMBER`, description "Employee doesn't exist in HR database".
- Postman, lower half: **500**, `{"statusCode": 500, "message": "Employee doesn't exist in HR database"}`.

The class picked 500 [at random](#tip "Decide with the team. A missing employee is usually 404 Not Found; 500 means the server broke.").

Alternative, not built: a **Choice** on `payload.affectedRows == 0` with **Raise Error**, or Validation **Is false**.

## 12. GET: the Select query

1. On the canvas, find `get-employee-implementation-flow`.
2. **Mule Palette** → **Database** → drag **Select** into it.
3. Click it → **Mule Properties** → **SQL Query Text**:

```sql
select * from EMPLOYEES_INFO where emp_id=:emp_id;
```

4. **Input Parameters** (fx on):

```dataweave
{ emp_id: attributes.uriParams.empid }
```

(`vars.uriParams.empid` works too.)

5. Breakpoint on the component after the Select, debug, send a GET. **Mule Debugger** tab: the payload is [an array](#tip "A Select returns a list of rows in Java format, even when only one row matches. Each row is a map of columns.") with `size: 1`; expand it with its arrow and element `[0]` is a map of columns.

## 13. Map the result and handle "not found"

1. **Mule Palette** → **Core** → under **Flow Control** → drag **Choice** onto the arrow after the Select. A Choice box appears with a **When** route and a **Default** route, one under the other.
2. Click the Choice → **Mule Properties** → the **When** row → expression: `#[!isEmpty(payload)]` ([isEmpty, not sizeOf](#tip "isEmpty only checks whether a first row exists. sizeOf counts every row, which costs more on streamed results.")).
3. **Core** → **Transform Message** → drag it into the **When** route → rename it `Get Employee Final Response` → script:

```dataweave
%dw 2.0
output application/json
---
{
  empId: payload[0].emp_id,
  empName: payload[0].emp_name,
  empSalary: payload[0].emp_salary,
  active: if(payload[0].emp_status=="active") true else false,
  empDesignation: payload[0].emp_designation
}
```

4. Drag another **Transform Message** into the **Default** route → script:

```dataweave
%dw 2.0
output application/json
---
{
  message: "employee details not found in the database"
}
```

5. **Ctrl+S**.

- Right side = [DB column names](#tip "The class first wrote payload[0].empId and got every field null except active. No column has that name.").
- Keep `output application/json` in [both](#tip "The class's first try at the default route returned Java because that line was missing.").
- The class returned 200 for not found, [a team choice](#tip "Most REST APIs answer a missing GET /employees/{id} with 404 Not Found.").

## 14. Test GET

Postman → method **GET** → address bar → **Send**:

| Request | Expected |
|---|---|
| **GET** `http://localhost:8081/api/employees/1000` | 200, `{"empId": 1000, "empName": "Suresh", "empSalary": 100000.0, "active": true, "empDesignation": "senior software engineer"}` |
| **GET** `http://localhost:8081/api/employees/1000111` | 200, `{"message": "employee details not found in the database"}` |

Port **6666** (the debugger) busy when starting Debug: the app was already running, stop it first (red square **Terminate** button on the **Console** tab).

## 15. Student bug: error handler without a name

`mvn clean package` (in a terminal, in the project folder) → BUILD FAILURE:

```text
[common/common-error-handling.xml:8]: Global element 'error-handler' does not provide a name attribute
```

Fix: open that file → **Configuration XML** tab under the canvas → give the second top-level `<error-handler>` a `name` (or move its On Error Propagate blocks into the named one), and make sure flows reference that exact name.
