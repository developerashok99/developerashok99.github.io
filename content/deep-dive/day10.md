# Day 10 Deep dive: URI parameters, query parameters and validation, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the employee and bank drawings, the pagination tables and the APIkit Router screen. This page explains **why the path and the query string do different jobs**, **what APIkit checks for you and what it lets through**, and **what breaks when a parameter is designed or read the wrong way**. For the exact drawings and screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day10.md).

## 1. The problem in one minute

Two things go wrong in almost every team.

**The first is design.** One developer builds `GET /employees?id=101`, another builds `GET /employee/101`, a third builds `GET /getEmployeeById?empId=101`. All three work. But every consumer now has to learn three styles, caches and gateways treat them differently, and nobody can guess the next endpoint. The class's rule (mandatory, unique identifier → path; optional filter, sort or page → query) exists so that anyone can guess your URLs before reading the documentation.

**The second is trust.** A team writes a careful RAML with five query parameters and believes the API now accepts only those five. It doesn't. Out of the box, an extra parameter, an extra header or an extra JSON field passes straight through to your flow. The specification **describes** the API; it only **enforces** what you tell it to enforce. The class called this out as a myth even experienced developers believe ([super-detailed §5.2](../super-detailed-notes/day10.md#52-the-common-misconception)).

## 2. The idea that makes everything else make sense

**The path names a thing; the query string asks a question about it.**

- `/employees/101`: *this* employee. Remove `101` and you are naming a different thing (the whole collection), not asking a vaguer question.
- `/employees?status=active&limit=20`: *the employees collection*, filtered and cut into a page. Remove `status` and you still have a valid request, only a broader answer.

That's the real reason behind "mandatory → URI, optional → query". A URI parameter is part of the resource's **name**, so it can't be optional; a query parameter shapes the **answer**, so it usually is.

The second half of the idea is about **who checks the request**. When your API is built from RAML, the APIkit Router sits between the Listener and your flows and checks every request against the specification before your code runs:

```mermaid
flowchart TD
  Req[Request arrives] --> Route[Match resource and method]
  Route --> Uri[Check URI parameters]
  Uri --> Query[Check declared query params]
  Query --> Head[Check declared headers]
  Head --> Body[Check body against its type]
  Body --> Flow[Your method flow runs]
```

What follows from it:

- **APIkit checks what is declared, not what is missing from the declaration.** A declared query parameter with the wrong type, a value outside its `enum`, or a string longer than its `maxLength` is rejected. An **undeclared** query parameter or header is ignored and passed on, unless you turn on strict validation (§3, Step 5).
- **The same rule applies to the body.** A JSON field that the type doesn't declare is accepted, because `additionalProperties` defaults to `true` in RAML 1.0 (Step 6).
- **Rejections never reach your flow.** APIkit raises an error such as `APIKIT:BAD_REQUEST`, and the error handler generated with the project turns it into **400 Bad Request**. A path that matches no resource gives `APIKIT:NOT_FOUND` (404); a known path with an undeclared method gives `APIKIT:METHOD_NOT_ALLOWED` (405).

### A word on the name

URI stands for **Uniform Resource Identifier** (RFC 3986). The class expanded it as "Unique Resource Identifier", which describes how a path parameter is used, but isn't the name. Interviewers notice.

## 3. Design and build it, with a check after each step

The class mostly drew this on the board. Here it is as something you can build in Studio and test with Postman or `curl`.

### Step 1: a URI parameter in the Listener path

Listener path: `/employees/{empId}`. In a Logger or Transform Message, read `attributes.uriParams.empId`.

**Why the curly braces:** they tell the Listener "this segment varies; capture whatever is here under the name `empId`".

**You should see:** `GET http://localhost:8081/employees/101` logs `"101"`, **as a string**. Every URI and query parameter arrives as text, because a URL is text. If you need a number, convert it: `attributes.uriParams.empId as Number`.

Then try `GET /employees` with no ID. **You should see:** a 404 from the Listener, saying no listener matches that path, because `/employees` and `/employees/{empId}` are different paths. That 404 is the proof that the ID is part of the name.

### Step 2: query parameters on the collection

A second Listener on `/employees`. Read `attributes.queryParams.status`.

**You should see:** `GET /employees?status=inactive` gives `"inactive"`. `GET /employees` gives `null` for `status`, and the flow still runs. That is "optional" in practice: **your flow must decide what a missing value means**, for example `attributes.queryParams.status default "active"`.

Two details the class didn't cover:

- **Repeated keys.** `?status=active&status=inactive` is legal HTTP. `attributes.queryParams` is a MultiMap: `attributes.queryParams.status` gives the first value, `attributes.queryParams.*status` gives all of them as an array.
- **Special characters must be encoded.** A value containing `&`, `=`, `#`, a space or non-English letters must be percent-encoded by the client (`&` → `%26`, space → `%20`). Mule decodes it for you. Postman encodes most of it automatically; with `curl`, quote the whole URL (see the exercises).

### Step 3: pagination that the database does for you

Pagination only saves memory and time if **the database** returns one page. Fetching 8,500 rows and then slicing them in DataWeave saves nothing.

```xml
<db:select config-ref="Database_Config">
  <db:sql>SELECT emp_id, emp_name, status FROM employees
          WHERE status = :status
          ORDER BY emp_id
          LIMIT :limit OFFSET :offset</db:sql>
  <db:input-parameters><![CDATA[#[{
    status: attributes.queryParams.status default "active",
    limit:  (attributes.queryParams.limit  default "20") as Number,
    offset: (attributes.queryParams.offset default "0")  as Number
  }]]]></db:input-parameters>
</db:select>
```

Why each part is there:

- **`ORDER BY` is required for paging to make sense.** Without it, the database may return rows in any order, so page 2 can repeat rows from page 1 or skip some.
- **`as Number`** because the values arrive as text, and some database drivers refuse a quoted value after `LIMIT`.
- **Input parameters, never string-joining.** Building the SQL with `++ attributes.queryParams.status ++` lets a caller inject SQL. The `:status` placeholder sends the value separately from the statement.
- `LIMIT … OFFSET …` is MySQL and PostgreSQL syntax. Oracle and SQL Server use `OFFSET n ROWS FETCH NEXT m ROWS ONLY`.

**You should see:** `?limit=15&offset=0` returns rows 1–15, `?limit=15&offset=15` rows 16–30, and the formula from class holds: offset for page *n* = (*n* − 1) × limit ([super-detailed §3.6](../super-detailed-notes/day10.md#36-paginate)).

### Step 4: declare the parameters in RAML, with limits

In a real project the parameters are declared in the API specification, and APIkit checks them:

```raml
/employees:
  get:
    queryParameters:
      status:
        type: string
        enum: [active, inactive, resigned]
        required: false
      sortBy:
        type: string
        enum: [salary, name]
        required: false
      limit:
        type: integer
        minimum: 1
        maximum: 100
        default: 20
        required: false
      offset:
        type: integer
        minimum: 0
        default: 0
        required: false
  /{empId}:
    uriParameters:
      empId:
        type: string
        pattern: ^P[0-9]{5}$
    get:
```

**Watch out: in RAML 1.0 a declared query parameter is required unless you say otherwise.** The specification's default for `required` is `true`. So "query parameters are optional" is a design rule, not RAML's behaviour: write `required: false` (or put a `?` after the name, `status?:`) for every optional one, or clients get a 400 for leaving it out.

**You should see** (once the project is generated from this RAML): `?limit=500` and `?status=gone` are rejected with 400 before your flow runs; `?limit=20` passes.

### Step 5: strict validation for query parameters and headers

On the APIkit Router's configuration (Global Elements → the Router config), tick **Query parameters Strict Validations** and **Headers Strict Validations** ([super-detailed §5.4](../super-detailed-notes/day10.md#54-where-to-fix-it)).

**You should see:** `GET /employees?status=active&debug=true` now returns 400, because `debug` isn't declared. Without the tick, the same request returned 200 and `debug` was simply available in `attributes.queryParams`.

Two things to know before you turn on headers strict validation:

- Clients and proxies add headers you never declared (`User-Agent`, `Accept-Encoding`, tracing headers from gateways). MuleSoft's APIkit reference says strict header validation accepts headers declared in the RAML **or belonging to a well-known set of headers**; any other custom header your consumers or gateways send must be declared, or they get 400.
- Test this with every real consumer before production. It's the setting most likely to break a working integration on the day it's switched on.

### Step 6: `additionalProperties: false` for the body

```raml
#%RAML 1.0 DataType
type: object
additionalProperties: false
properties:
  empId:
    type: string
    minLength: 6
    maxLength: 6
  empName:
    type: string
    maxLength: 100
```

**You should see:** a POST with an extra field `"bonus": 99999` is rejected with 400. Without the line, it is accepted and the extra field travels into your flow. If your DataWeave copies the whole payload into a database insert or another API call, that unchecked field goes along with it. Setting `additionalProperties: false` stops it.

## 4. The doubts you will have

### 4.1 Isn't `/employees?id=101` just as good as `/employees/101`?

It works, but it says something different. The query version reads as "search the collection for id 101", which could return a list of zero or one. The path version reads as "employee 101", which is one thing or a 404. Consumers, gateways and caches all understand the path version without explanation, and it lets you add nested resources naturally: `/employees/101/payslips`.

### 4.2 Can a URI parameter be optional?

No. If the segment is missing, it's a different path. When both forms are needed (all employees, one employee), you declare two resources: `/employees` and `/employees/{empId}`. That is exactly what the RAML in Step 4 does.

### 4.3 Should I filter by name with a URI parameter?

No, for the reason the class gave: names aren't unique. `/employees?name=Mahesh` returns a list, possibly of ten. Only something that is guaranteed unique (an ID, an account number) belongs in the path.

### 4.4 The bank statement example sent the account number in the body of a GET. Is that right?

It isn't a good design. HTTP (RFC 9110) gives a body on a GET **no defined meaning**: some proxies and libraries drop it, and some servers reject it. The account is the resource being read, so it belongs in the path: `GET /accounts/{accountId}/statements?fromDate=2024-11-10&toDate=2024-11-12`. If the account number must not appear in URLs (they end up in logs), the usual answer is a POST to a search resource with the criteria in the body, not a GET with a body.

### 4.5 What date format should query parameters use?

The class wrote `10-11-2024`. Is that 10 November or 11 October? Use **ISO 8601, `2024-11-10`**. RAML's `date-only` type uses exactly that form, so declaring `fromDate: date-only` lets APIkit reject `10-11-2024` for you.

### 4.6 Offset and limit, or page and size?

Both are common. `page=3&size=20` is friendlier for a UI; `offset=40&limit=20` is closer to SQL. Pick one per organisation and use it everywhere. Very large collections often use **cursor** pagination instead (`?after=P10300&limit=20`): the next page starts after the last ID you saw, which stays fast at any depth and doesn't skip or repeat rows when new records arrive between pages.

### 4.7 How does the client know how many pages there are?

The API has to tell it. Common options are a wrapper object (`{"total": 8500, "offset": 0, "limit": 100, "items": [...]}`) or response headers. Decide this in the specification; otherwise every consumer guesses.

### 4.8 Can a sort parameter be passed into SQL as a placeholder?

No. Placeholders carry **values**, not column names or `ASC`/`DESC`. Declare `sortBy` and `order` with an `enum` in RAML, then map each allowed value to a fixed piece of SQL in your flow. Never join the raw text into the query.

### 4.9 Does strict validation protect me from huge values?

Not by itself. Strict validation rejects **unknown names**; it says nothing about the **size of known values**. A declared `status` parameter with no `maxLength` or `enum` still accepts a very long string. That's why the class paired strict validation with length limits ([super-detailed §6.2](../super-detailed-notes/day10.md#62-length-restrictions)). Very long URLs are usually refused by the HTTP layer anyway, because servers cap how long a request line can be; the bigger risk is an unbounded JSON body, which is where `maxLength`, `maxItems` and a gateway policy such as JSON threat protection (Day 32) come in.

### 4.10 Are parameter names case-sensitive?

Query parameter names and URI template names are matched exactly: `?Status=active` does not fill `queryParams.status`. HTTP **header** names are case-insensitive by the standard. Pick one naming style (camelCase is common in MuleSoft projects) and keep it.

## 5. When it breaks

**`attributes.uriParams.empId` is `null`**
- *Why:* The name differs from the one in braces (`{empid}` vs `empId`); case matters
- *Fix:* Copy the name exactly from the Listener path or RAML

**Every request without a query parameter gets 400 from APIkit**
- *Why:* The parameter is declared without `required: false`, and RAML makes it required by default
- *Fix:* Add `required: false` (or `name?:`) and regenerate or update the project

**A query parameter is declared as `integer` but your comparison fails**
- *Why:* APIkit checks that the text looks like an integer, but `attributes.queryParams` still holds text
- *Fix:* Convert in DataWeave: `attributes.queryParams.limit as Number`

**Page 2 contains rows you already saw on page 1**
- *Why:* No `ORDER BY`, or ordering by a column that isn't unique
- *Fix:* Order by a unique column, or add one as a tie-breaker (`ORDER BY salary, emp_id`)

**The database rejects the `LIMIT` value**
- *Why:* The value was passed as text, so the driver quoted it
- *Fix:* Convert with `as Number` before passing it as an input parameter

**After turning on strict header validation, one consumer gets 400 on every call**
- *Why:* Its client or a gateway in between sends a custom header not declared in the RAML
- *Fix:* Declare the header (often in a trait shared by all resources), or confirm with the consumer it can be removed

**An extra JSON field reached the database**
- *Why:* `additionalProperties` defaults to `true`, and the flow copied the whole payload
- *Fix:* Set `additionalProperties: false` on the type, and map fields explicitly in DataWeave instead of passing the payload through

**`curl` drops everything after the first parameter**
- *Why:* An unquoted `&` in bash ends the command and runs the rest in the background
- *Fix:* Put the URL in single quotes: `curl 'http://localhost:8081/employees?status=active&limit=10'`

## 6. How real projects do it

### Conventions written down once

- Plural nouns for collections (`/employees`), an ID segment for one item (`/employees/{employeeId}`), nesting only where ownership is real (`/accounts/{accountId}/transactions`).
- One pagination style, one sort style (`sortBy` + `order`), one date format (ISO 8601) for the whole organisation, usually in a shared RAML **trait** or **library** published to Exchange so every API uses the same declaration (Day 25 covers traits and fragments).
- A maximum page size declared in the spec (`maximum: 100`), so no consumer can ask for 1,000,000 rows.

### Validation in layers

No single check is enough. Real APIs stack them:

1. **The gateway** (API Manager policies, Days 31–38): authentication, rate limiting, and threat protection that limits body size and nesting.
2. **APIkit**: types, `required`, `enum`, `pattern`, lengths; strict query and header validation; `additionalProperties: false` where consumers are external.
3. **Your flow**: business rules the spec can't express ("toDate must be after fromDate").
4. **The database**: column sizes and constraints, the last line of defence.

The class's insider example ([super-detailed §7](../super-detailed-notes/day10.md#attack-scenario--security-alone-is-not-enough)) is the reason for layer 2: authentication proves who is calling, not that what they send is sensible.

### Where strictness pays off most

- **Experience APIs facing the internet or partners** (the class's bank and NBFC example): strict validation and closed types are worth the extra care.
- **System APIs called only by your own Process APIs**: teams often stay lenient here, so a new optional field added upstream doesn't break the chain. Whichever you choose, choose it in the specification, not by accident.

### Changing the contract

Adding an optional query parameter is backward-compatible. Making one required, removing one, or switching on strict validation can break existing consumers, so it goes into a new version of the API or is agreed with every consumer first.

## 7. Interview corner

These questions go beyond the nine in the super-detailed notes:

1. **What does URI stand for?** Uniform Resource Identifier (RFC 3986). A URL is a URI that also tells you where to find the resource.
2. **In RAML 1.0, is a declared query parameter optional by default?** No. `required` defaults to `true`; you must write `required: false` or use a trailing `?`.
3. **What does APIkit validate without strict validation?** The route and method, declared URI and query parameters and headers (presence, type, facets such as `enum` and `maxLength`), and the body against its declared type. It ignores undeclared query parameters and headers.
4. **What status does a failed APIkit validation return?** APIkit raises `APIKIT:BAD_REQUEST`, which the generated error handler maps to 400. Unknown resource → 404, undeclared method → 405, unsupported content type → 415, unacceptable `Accept` → 406.
5. **What is the default of `additionalProperties`, and what does `false` do?** Default `true`. `false` makes the body invalid if it contains fields the type doesn't declare.
6. **Why must a paginated query have `ORDER BY`?** Without a stable order, the database may return rows in a different order on each call, so pages overlap or skip rows.
7. **Offset vs cursor pagination?** Offset is simple and allows jumping to page *n*, but gets slower on deep pages and shifts when rows are inserted. Cursor pagination continues after the last seen key: fast at any depth, but no random page jumps.
8. **Should a GET carry a body?** No. RFC 9110 gives it no defined meaning and intermediaries may drop it. Use path and query parameters, or a POST to a search resource.

## 8. Try it yourself

1. **See the default leniency.** Generate a small API from RAML with one declared query parameter `status`. Call it with `?status=active&debug=true`. *Expected:* 200, and `attributes.queryParams.debug` is `"true"` in your flow. Tick *Query parameters Strict Validations* and call again. *Expected:* 400 before your flow runs.
2. **Find the required trap.** Declare `limit: integer` without `required: false`. Call without `limit`. *Expected:* 400. Add `required: false`. *Expected:* 200.
3. **Prove the page arithmetic.** With 50 rows and `limit=15`, call offsets 0, 15, 30, 45 from a terminal: `curl 'http://localhost:8081/employees?limit=15&offset=45'`. *Expected:* 15, 15, 15 and 5 rows, no ID appearing twice. Then remove `ORDER BY` and compare on a database with many updates. *Expected:* order is no longer guaranteed (on a small, quiet table it may look the same, which is why the bug hides until production).

## 9. Where to read more

- The class's examples and drawings: [super-detailed §2](../super-detailed-notes/day10.md#2-uri-parameters) and [§3](../super-detailed-notes/day10.md#3-query-parameters).
- The APIkit Router screen with the strict validation boxes: [super-detailed §5.4](../super-detailed-notes/day10.md#54-where-to-fix-it).
- `additionalProperties` on the class's employee type: [super-detailed §6.1](../super-detailed-notes/day10.md#61-the-same-myth-for-the-request-body).
- Why these parameters land in `attributes`: [Day 7 §2.4](../super-detailed-notes/day07.md#24-how-http-parts-map-into-the-mule-event).
- The same parameters sent the other way, from the HTTP Request connector: [Day 11 §5](../super-detailed-notes/day11.md#5-what-you-need-to-call-any-rest-api).
