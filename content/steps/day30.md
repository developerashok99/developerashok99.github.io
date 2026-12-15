# Day 30 Steps: spec update to 1.0.1, PATCH and GET queries, Validation and error mapping

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Remove Variable (demo)

1. Mule Palette → **Core** → **Remove Variable** → drop it after the **APIkit Router** in `hr-employees-sapi-7303-main`.
2. **Name**: the variable to remove (one component per variable).

Shown to explain it; [worth it for big variables](#tip "It frees the memory of a large saved payload in a long flow. At the end of a flow it is not needed, everything is cleared anyway.").

## 2. Insert query (unchanged)

The class kept `:emp_status` as an input parameter:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation);
```

Spoken alternative, [status hard-coded](#tip "Every new employee starts active, so the value can be written in the SQL. Other values stay as input parameters for neat code."):

```sql
insert into EMPLOYEES_INFO values (:emp_id, :emp_name, 'active', :emp_salary, :emp_designation);
```

## 3. Richer POST response

POST implementation flow → **Create Employee Final Response** (Transform Message):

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

The response now has fields the RAML doesn't have, so [update the spec first](#tip "The spec and the implementation must match. A new team member reads the RAML first and would give consumers the wrong structure.").

## 4. Update the spec in Design Center and publish 1.0.1

1. Design Center → `hr-employees-sapi-7303` → the POST response example under `examples/responses/` → add the two fields:

```json
{
  "statusCode": 201,
  "message": "employee details created successfully in the db",
  "transactionId": "abcdefgh-jxbv8599-sjdf762-3746bb",
  "employeeId": 1000
}
```

2. The POST response data type → add `transactionId` and `employeeId` as properties.
3. Errors you may see:

| Error | Fix |
|---|---|
| "should have required property transactionId" | Example and type don't match yet; finish both |
| `Syntax error : Expecting '"' but 'statusCode' found` | Put the keys in double quotes (the class pasted them from DataWeave) |

4. **Publish** → **Publish to Exchange**:

| Field | Value |
|---|---|
| Asset version | `1.0.1` |
| API version | `v1` |
| LifeCycle State | **Stable** |

The example values above are for practice (the transaction ID is the trait's example).

## 5. Update the dependency in Studio

Studio does [not update by itself](#tip "The spec is a versioned dependency in pom.xml. A new version in Exchange changes nothing until you pick it.").

1. Right-click the project → **Manage Dependencies** → API specs → select `hr-employees-sapi-7303` → **Update version** → `1.0.1` → **Apply and Close**.
2. If that option is missing, edit `pom.xml`:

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

What the class hit: requests failed, console `Raml not found at: resource::…`.

1. `global-config.xml` → **Global Elements** → the APIkit Router config `hr-employees-sapi-7303-config` → **Edit**.
2. **API Definition** still had the [old version](#tip "This value includes the version, so it kept looking for 1.0.0 after pom.xml moved to 1.0.1."):

```text
resource::<your-org-id>:hr-employees-sapi-7303:1.0.0:raml:zip:hr-employees-sapi-7303.raml
```

3. Change `1.0.0` to `1.0.1` → **OK** → save → run again. Expected: works.

## 7. PATCH: the Update query

PATCH implementation flow → **Update** → rename `Update Employee Details in HR DB` → Connector configuration `MySQL80_Database_Config`.

**SQL Query Text**:

```sql
UPDATE EMPLOYEES_INFO SET emp_salary = :emp_salary, emp_designation = :emp_designation WHERE emp_id= :emp_id;
```

**Input Parameters** (fx on):

```dataweave
{
  emp_salary: payload.empSalary,
  emp_designation: payload.empDesignation,
  emp_id: payload.empId
}
```

- [Left = column names, right = our values](#tip "Keys on the left are the :placeholders, named like the table columns. Values on the right come from our payload or variables.").
- [A missing field becomes NULL](#tip "This UPDATE sets both columns. A PATCH body without empDesignation writes NULL. To keep the old value: SET emp_designation = COALESCE(:emp_designation, emp_designation).").
- Same loggers as POST: start, before DB, after DB, end.

## 8. Test PATCH

Postman → **PATCH** `http://localhost:8081/api/employees`, headers, body:

```json
{ "empId": 1000, "empSalary": 100000, "empDesignation": "senior software engineer" }
```

Expected:
- Debugger, after the Update: payload `affectedRows: 1`.
- Postman: **200**, `{"statusCode": 200, "message": "employee details updated successfully in the db"}`.
- Workbench: `SELECT * FROM EMPLOYEES_INFO;` shows the new salary and designation.

## 9. Catch "no row updated" with Validation

1. Mule Palette → **Add Modules** → **Validation**.
2. Drag **Is number** after the Update:

| Field | Value |
|---|---|
| Value | `#[payload.affectedRows]` |
| Number type | `INTEGER` |
| Minimum value | `1` |
| Maximum value | `1` |
| Message | `Employee doesn't exist in HR database` |

If `affectedRows` is not exactly 1, it raises `VALIDATION:INVALID_NUMBER`. Test the boundaries (e.g. 18 and 65 for an age range of 18 to 65).

## 10. Map the error to the custom type

1. **Is number** → **Error Mapping** tab → **+**.
2. Source: `VALIDATION:INVALID_NUMBER`.
3. Target: **Mapping to custom error** → Namespace `DATABASE` (replace the default `APP`) → Identifier `NO_DATA_FOUND`.
4. `common/common-error-handler.xml` → uncomment the `DATABASE:NO_DATA_FOUND` On Error Propagate block (commented out on Day 29).
5. Run. Expected: the app [now deploys](#tip "A custom type must be raised or mapped somewhere in the app. The mapping now produces it.").

[About the namespace](#tip "DB and HTTP can't be used, they belong to connectors. DATABASE works, but APP:EMPLOYEE_NOT_FOUND says better what happened.").

## 11. Test PATCH with a missing employee

Same PATCH with `"empId": 10000`. Expected:
- Debugger: `VALIDATION:INVALID_NUMBER`, description "Employee doesn't exist in HR database".
- Postman: **500**, `{"statusCode": 500, "message": "Employee doesn't exist in HR database"}`.

The class picked 500 [at random](#tip "Decide with the team. A missing employee is usually 404 Not Found; 500 means the server broke.").

Alternative, not built: a **Choice** on `payload.affectedRows == 0` with **Raise Error**, or Validation **Is false**.

## 12. GET: the Select query

GET implementation flow `get-employee-implementation-flow` → **Select**.

**SQL Query Text**:

```sql
select * from EMPLOYEES_INFO where emp_id=:emp_id;
```

**Input Parameters** (fx on):

```dataweave
{ emp_id: attributes.uriParams.empid }
```

(`vars.uriParams.empid` works too.)

Debugger after the Select: [an array](#tip "A Select returns a list of rows in Java format, even when only one row matches. Each row is a map of columns.") with `size: 1`, element `[0]` a map of columns.

## 13. Map the result and handle "not found"

1. After the Select → **Choice**.
2. **When**: `#[!isEmpty(payload)]` ([isEmpty, not sizeOf](#tip "isEmpty only checks whether a first row exists. sizeOf counts every row, which costs more on streamed results.")) → Transform Message `Get Employee Final Response`:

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

3. **Default** → Transform Message:

```dataweave
%dw 2.0
output application/json
---
{
  message: "employee details not found in the database"
}
```

- Right side = [DB column names](#tip "The class first wrote payload[0].empId and got every field null except active. No column has that name.").
- Keep `output application/json` in [both](#tip "The class's first try at the default route returned Java because that line was missing.").
- The class returned 200 for not found, [a team choice](#tip "Most REST APIs answer a missing GET /employees/{id} with 404 Not Found.").

## 14. Test GET

| Request | Expected |
|---|---|
| **GET** `http://localhost:8081/api/employees/1000` | 200, `{"empId": 1000, "empName": "Suresh", "empSalary": 100000.0, "active": true, "empDesignation": "senior software engineer"}` |
| **GET** `http://localhost:8081/api/employees/1000111` | 200, `{"message": "employee details not found in the database"}` |

Port **6666** (the debugger) busy when starting Debug: the app was already running, stop it first.

## 15. Student bug: error handler without a name

`mvn clean package` → BUILD FAILURE:

```text
[common/common-error-handling.xml:8]: Global element 'error-handler' does not provide a name attribute
```

Fix: give the second top-level `<error-handler>` a `name` (or move its On Error Propagate blocks into the named one), and make sure flows reference that exact name.
