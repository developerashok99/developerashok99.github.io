# Day 6 Steps: HTTP methods, request parts, status codes and JSON

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Most of this class was slides and drawings. The only hands-on parts were two Postman calls to the Day 5 app and a look at its Listener config. The rest is a compact reference.

## 1. See where HTTP or HTTPS is set

1. Open the Day 5 project `db-select-demo` → **Global Elements** → **HTTP_Listener_config** → **Edit**.
2. **General** tab → Connection:

| Field | Value |
|---|---|
| Protocol | HTTP (Default) |
| Host | All Interfaces [0.0.0.0] (default) |
| Port | `8081` |
| Read timeout | `30000` |

3. Look at the [TLS](#tip "HTTPS uses the same HTTP connector with a TLS context and certificates. Configured in a later class, not today.") tab next to **General**. Nothing to change today.

Calling this Listener with `https://` will [not work](#tip "The Listener was built with Protocol HTTP, so it only understands plain http:// calls.").

## 2. Send a query parameter to the Day 5 app

1. Run `db-select-demo`.
2. Postman → **GET** `http://localhost:8081/empdetails`.
3. **Params** tab → Query Params → Key `empid`, Value `123`. The URL becomes `http://localhost:8081/empdetails?empid=123` by itself.
4. **Body** → **raw** → **JSON**:

   ```json
   { "empid": 120 }
   ```

5. **Send**. Expected: `200 OK` with employee **120** (ravi), not 123. The [query parameter is ignored](#tip "The Day 5 flow reads payload.empid, which is the body. A query parameter goes into attributes, read on Day 7.").

The GET with a body [still worked](#tip "By convention a GET carries no body; use query or URI parameters. Nothing in the default Listener stops it, which is why it worked.").

## 3. Send a wrong path

1. Same request, URL `http://localhost:8081/empdetails1?empid=123` → **Send**.
2. Expected:

   ```text
   404 Not Found
   No listener for endpoint: /empdetails1
   ```

Every part of the URL must match the Listener: protocol, host, port and path.

## 4. URL and request parts: reference

```text
http://localhost:8081/empdetails?empid=123&dept=IT
└─┬─┘  └───┬───┘ └┬─┘ └───┬────┘ └───── query parameters ─┘
protocol   host   port  resource path
```

| Request part | Postman tab | Example from class |
|---|---|---|
| Method | dropdown left of the URL | GET, POST, PUT, PATCH, DELETE |
| Query parameters | Params | `?fromDate=2024-10-15&toDate=2024-10-31` |
| URI parameters | in the path | `/employees/{empid}` → `/employees/100` |
| Headers | Headers | `Content-Type: application/json`, `source: mobile-application` |
| Authorization | Authorization | username and password (example only) |
| Body | Body → raw → JSON / XML / Text | `{ "empid": 120 }` |

Which parts are mandatory is [decided at design time](#tip "None is compulsory by default. The API owner decides the mandatory and optional headers, parameters and body fields when designing the API.").

## 5. Methods: reference

| Method | Use | Usual success code |
|---|---|---|
| GET | Fetch | 200 |
| POST | Create a new resource | 201 |
| PUT | Replace the whole resource, or create if missing | 200 (201 if it created) |
| PATCH | Change some fields | 200 |
| DELETE | Remove | 200 or 204 |

PUT [creating a missing resource](#tip "Allowed by the HTTP standard, not required. Many APIs answer 404 to a PUT for an ID that does not exist.") is the API's choice.

## 6. Status codes: reference

| Code | Meaning | Class example |
|---|---|---|
| 200 OK | Success, data returned | Get employee 120 |
| 201 Created | New resource created | POST a new employee |
| 204 No Content | Success, no body | |
| 400 Bad Request | Request invalid | Mandatory field missing; salary sent as `"80000"` |
| 401 Unauthorized | Credentials missing or wrong | Wrong password |
| 403 Forbidden | Known user, not allowed here | Access to resource 1 only, calls resource 2 |
| 404 Not Found | No such resource | `/empdetails1` |
| 405 Method Not Allowed | Wrong method | API takes GET, client sends POST |
| 415 Unsupported Media Type | Wrong body format | API takes JSON, client sends XML |
| 500 Internal Server Error | Server-side problem | Database is down |
| 501 Not Implemented | Not supported | |
| 502 Bad Gateway | Gateway got an invalid answer | |
| 503 Service Unavailable | API is down | |
| 504 Gateway Timeout | No answer in time | Gateway waits 100 ms, API takes 150 ms |

- 204 is [not for an empty search](#tip "A search with no matches is normally 200 with an empty array.").
- The class used the timeout example for 502 too; by the [standard](#tip "A timeout is 504. 502 means an invalid response from the API, or no connection to it.") it is 504.
- 1xx and 3xx are [rarely used in APIs](#tip "'Request accepted, processing later' is normally 202 Accepted, not a 1xx code.").

## 7. JSON built in class

The values and types are from class; some key names were not recorded, so these are stand-ins.

```json
{
  "name": "Mahesh",
  "designation": "Software Engineer",
  "salary": 100000,
  "employeeCode": "XYZ1000",
  "hobbies": ["reading books", "watching movies", "learning new things"],
  "resigned": false,
  "joiningDate": "25 October 2024",
  "address": null
}
```

| Type | Written as |
|---|---|
| String | `"Mahesh"` (double quotes) |
| Number | `100000` (no quotes) |
| Boolean | `true` / `false` (no quotes) |
| Null | `null` |
| Object | `{ "city": "Hyderabad" }` |
| Array | `["reading books", "watching movies"]` |

Keys always in double quotes. `true` and `null` take [no quotes](#tip "Quoted, 'true' and 'null' become plain strings."). Dates are [just strings](#tip "JSON has no date type. DataWeave converts date strings inside Mule.").
