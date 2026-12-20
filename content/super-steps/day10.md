# Day 10 Super steps: URI parameters, query parameters and strict validation

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

This class was mostly slides and drawings. In Studio it only showed an APIkit Router config and two RAML files from an existing project. Shown, not built. Sections 1 to 3 are reference tables: you see these values in Postman's address bar and in the **Mule Debugger** under **attributes**. Sections 4 to 6 are in Studio.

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

## 1. URI parameters: reference

| Listener path | Request | Read it with |
|---|---|---|
| `/employees/{empid}` | `GET http://localhost:8081/employees/101` | `attributes.uriParams.empid` |
| `/branches/{branchId}/accounts/{acId}` | `GET /branches/101/accounts/12345` | `attributes.uriParams.branchId`, `attributes.uriParams.acId` |

The Listener path is the **Path** field of the Listener (click the Listener on the canvas → **Mule Properties**). The expressions go in any **fx** field or Transform Message:

```dataweave
attributes.uriParams.empid     // "101"
attributes.uriParams           // all of them, as key-value pairs
```

- Use one when the value [uniquely identifies](#tip "An employee ID matches one employee. A name like Mahesh can match ten.") the resource and is mandatory.
- `uriParams`: lower-case u, upper-case P. The key must match the name in the [curly braces](#tip "The braces tell the Listener that this part of the path varies and gives it a name.") exactly.
- The value arrives as [text](#tip "A URL is text, so '101' is a string. Use 'as Number' if you need a number.").

## 2. Query parameters: reference

In Postman these go after the `?` in the address bar (the **Params** tab under the address bar shows them as rows).

| Purpose | Request |
|---|---|
| Filter | `GET /employees?status=inactive` |
| Filter by dates | `GET /statement?fromDate=2024-11-10&toDate=2024-11-12` |
| Sort | `GET /employees?status=active&orderBySalary=asc` |
| Paginate | `GET /phones?offset=15&limit=15` |

```dataweave
attributes.queryParams.status  // "inactive"
attributes.queryParams         // all of them
```

Used in a Database Select (the SQL box of the Select's **Mule Properties**):

```sql
SELECT * FROM employees WHERE status = :status
```

and its **Input Parameters** field (fx on):

```dataweave
{ status: attributes.queryParams.status }
```

The class wrote the dates as `10-11-2024`; the [ISO form](#tip "10-11-2024 could be 10 November or 11 October. RAML's date-only type expects 2024-11-10.") above is clearer.

Rule from class: mandatory and unique → URI parameter; optional (filter, sort, paginate) → query parameter. In RAML 1.0 a declared query parameter is [required by default](#tip "Mark an optional one with 'required: false' or a ? after the name (status?:), or APIkit answers 400 when it is left out.").

## 3. Pagination values

`limit` = records per page, `offset` = records to skip. Page n: offset = (n − 1) × limit.

| Page | offset | limit | Records |
|---|---|---|---|
| 1 | 0 | 15 | 1–15 |
| 2 | 15 | 15 | 16–30 |
| 3 | 30 | 15 | 31–45 |
| 4 | 45 | 15 | 46–50 (what is left) |

The page size is set after [performance testing](#tip "Not chosen at random. The team checks how fast a page of 25, 50 or 100 loads.").

## 4. Turn on strict validation in the APIkit Router

Shown on the `hr-employees-sapi` project (APIkit comes in a later class):

1. **Project Explorer** (left) → expand the project → `src/main/mule` → double-click the main XML. It opens as a tab on the canvas.
2. Under the canvas → **Global Elements** tab (between Message Flow and Configuration XML). A list of the project's configs appears.
3. Click the **Router** config in the list → **Edit** (button on the right of the list; double-clicking the row also opens it). A **Global Element Properties** window opens on the **Router** configuration. As on screen:

| Field | Value |
|---|---|
| Name | `hr-employees-sapi-config` |
| API Definition | `hr-employees-sapi` |
| Outbound headers map name | `outboundHeaders` |
| HTTP status var name | `httpStatus` |
| Keep RAML/OAS base URI | unticked |
| Disable Validations | unticked |
| Query parameters Strict Validations | **tick** |
| Headers Strict Validations | **tick** |
| Parser | AUTO (Default) |

4. **OK** (bottom right of the window) → the window closes → **Ctrl+S**.

With both ticked, a query parameter or header that the RAML does not declare is rejected with **400 Bad Request** (Postman shows it at the top right of the response). Unticked (the [default](#tip "Declaring 5 query parameters does not block a sixth. Extra ones are accepted unless strict validation is on.")), extras are let through.

Headers strict validation can break [callers that send extra headers](#tip "APIkit accepts declared headers and a set of well-known ones; any other custom header must be declared or the call gets 400.").

URI parameters need no strict option: an extra one changes the path, so it matches no resource.

## 5. Reject extra body fields in RAML

The class's request type, `dataTypes/requests/createEmpReqDataType.raml`, opened from the project's API spec files in **Project Explorer** (it opens as a text tab in the middle):

```raml
#%RAML 1.0 DataType
type: object
properties:
  empId:
    description: emp id indicates the employee id of an employee and it should be unique
    type: string
    required: true
    example: P10300
  empName:
    type: string
    required: true
    example: mahesh
  empSalary:
    type: number
    required: true
    example: 50000
  active:
    type: boolean
    required: true
  # … empDesignation follows
```

Example request body (Postman → **Body** tab → **raw** → **JSON**):

```json
{"empId": "P10300", "empName": "Suresh", "empSalary": 80000, "active": true, "empDesignation": "software engineer"}
```

To reject fields the type does not declare, add one line under `type: object`:

```raml
type: object
additionalProperties: false
properties:
  ...
```

Without it, [extra fields pass](#tip "additionalProperties defaults to true in RAML 1.0, so an unknown field travels into your flow.").

## 6. Limit lengths and values in RAML

The class's header trait, `traits/headersTraits.raml` (same API spec files, another text tab):

```raml
#%RAML 1.0 Trait
headers:
  transaction-id:
    description: transaction id is used to track the request in the api led architecture
    type: string
    required: true
    minLength: 20
    maxLength: 20
    example: abc12345qqqqqqqqqqbb
  origin:
    description: origin header helps to identify the system from where the transaction is initiated
    type: string
    required: true
    enum:
      - mobile
      - webApp
    example: webApp
```

- `minLength: 20` + `maxLength: 20` → exactly 20 characters.
- `enum` → only `mobile` or `webApp`.

In Postman these headers go in the **Headers** tab under the address bar (Key `transaction-id`, Key `origin`).

The same idea on a body field:

```raml
employeeId:
  type: string
  minLength: 20
  maxLength: 50
```

Add lengths even on [secured APIs](#tip "A caller with valid credentials can still send a huge value. A length limit rejects it at validation, before it reaches the flow.").

| Where | What it restricts |
|---|---|
| RAML type | Body fields: `additionalProperties`, `minLength`, `maxLength`, `enum` |
| APIkit Router config | Extra query parameters and headers |
