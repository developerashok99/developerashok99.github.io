# Day 6 Super steps: HTTP methods, request parts, status codes and JSON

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

Most of this class was slides and drawings. The only hands-on parts were two Postman calls to the Day 5 app and a look at its Listener config. The rest is a compact reference.

## 1. See where HTTP or HTTPS is set

1. **Project Explorer** (left) → open the Day 5 project `db-select-demo` with the **>** arrow → double-click its flow file under `src/main/mule` if the canvas is not open. Under the canvas → click the **Global Elements** tab (next to Message Flow). A list of the project's configurations appears → click **HTTP_Listener_config** → **Edit**. A window opens.
2. **General** tab → Connection:

| Field | Value |
|---|---|
| Protocol | HTTP (Default) |
| Host | All Interfaces [0.0.0.0] (default) |
| Port | `8081` |
| Read timeout | `30000` |

3. Look at the [TLS](#tip "HTTPS uses the same HTTP connector with a TLS context and certificates. Configured in a later class, not today.") tab next to **General**. Nothing to change today: close the window with **Cancel**, then click **Message Flow** to get the canvas back.

Calling this Listener with `https://` will [not work](#tip "The Listener was built with Protocol HTTP, so it only understands plain http:// calls.").

## 2. Send a query parameter to the Day 5 app

1. Run `db-select-demo`: **Project Explorer** → right-click it → **Run As** → **Mule Application**. Wait for `DEPLOYED` in the **Console** tab (bottom panel).
2. Postman: method dropdown (left of the address bar) → **GET**. Address bar: `http://localhost:8081/empdetails`.
3. Under the address bar → **Params** tab → **Query Params** table → **Key** `empid`, **Value** `123`. As you type, the address bar changes to `http://localhost:8081/empdetails?empid=123` by itself.
4. Same row of tabs → **Body** → **raw** → **JSON** (dropdown at the right end of that row). Type:

   ```json
   { "empid": 120 }
   ```

5. **Send** (blue button, right of the address bar). Expected, in the lower half: `200 OK` at the top right, and in the body employee **120** (ravi), not 123. The [query parameter is ignored](#tip "The Day 5 flow reads payload.empid, which is the body. A query parameter goes into attributes, read on Day 7.").

The GET with a body [still worked](#tip "By convention a GET carries no body; use query or URI parameters. Nothing in the default Listener stops it, which is why it worked.").

## 3. Send a wrong path

1. Same request. In the address bar, change the path to `http://localhost:8081/empdetails1?empid=123` → **Send**.
2. Expected, in the response area:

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

In Postman the request parts are the tabs in the row under the address bar (Params, Authorization, Headers, Body…):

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

In Postman the code and its text show at the top right of the response area (for example `200 OK`).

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

The values and types are from class; some key names were not recorded, so these are stand-ins. To try it, type it in Postman's **Body** → **raw** → **JSON**.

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
