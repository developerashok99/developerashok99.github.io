# Day 22 Super steps: the Employee API design document

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Most of this class was discussion and drawings. The part you can practise is checking the JSON, in Postman. The rest is the design that Day 23 turns into RAML.

## 0. Where things are in Postman

- The **method** dropdown is at the left of the address bar; **Send** (blue button) is at its right.
- Under the address bar is a row of tabs (Params, Authorization, Headers, **Body**, …).
- **Body** → **raw** → a dropdown at the right end of that row → **JSON**. The big box under it is where you paste the JSON.
- The response shows in the lower half of the window.

## 1. Count the APIs: the class example

Two front-ends (mobile, web), two back-ends (database, Salesforce), one feature:

| Layer | Count |
|---|---|
| Experience | 2 (one per front-end) |
| Process | 1 (shared) |
| System | 2 (one per back-end) |
| Total | 5 |

The process API is [shared](#tip "Both experience APIs call the same process API. Each experience API then shapes the data for its own screen.").

## 2. Write the request and responses

Create employee, request body (from the slide):

```json
{
  "empId": "P10300",
  "empName": "Suresh",
  "empSalary": 80000,
  "active": true,
  "empDesignation": "software engineer"
}
```

Success response:

```json
{ "statusCode": 201, "message": "employee details created successfully in the db" }
```

Error response:

```json
{ "statusCode": 400, "message": "bad request" }
```

| Situation | Status code |
|---|---|
| Consumer sends wrong data | 400 |
| Our database is down | 500 |

Note: here `empId` is a string. In the Day 23 RAML the class typed it as a [number](#tip "The two differ. Decide with your lead which one the database expects, then use it in both places.").

## 3. Validate the JSON

1. Postman → open a new request tab → under the address bar, **Body** tab → **raw** → dropdown at the right end of that row → **JSON**. Paste the JSON into the big box. Invalid JSON is [highlighted](#tip "Postman marks that something is wrong, but not always the exact position.") in that box.
2. Or an online JSON validator in the browser: paste into its box and press its validate button (some companies [block them](#tip "Pasting company data into an outside website can leak it, so many offices block these sites.")).

The class's mistake, a comma after the last field:

```text
  "active": true,
}
```

The validator said `Error: Parse error … Expecting 'EOF'`. Remove the comma and validate again.

Then "bad string" errors came from [copied double quotes](#tip "Quotes copied from slides or documents can be curly quote characters. They look the same but are not valid in JSON. Retype them."). Delete each quote and type it again with the keyboard.

Check yourself:

- Objects in `{ }`, arrays in `[ ]`.
- Keys in double quotes.
- A comma between fields, none after the last.

## 4. Field rules for each field

Nothing to click: write these down in the design document, one row per field. For every field note: name, type, mandatory or optional, length, level.

- [Mandatory or optional](#tip "Decided by the team lead and the business, not by the developer alone.").
- `empId` is mandatory: it is the [primary key](#tip "Without it the database row cannot be inserted.").
- Level 1 = directly in the root object; level 2 = inside a nested object such as `data`.
- `String 32` = a string of up to 32 characters (RAML `minLength` / `maxLength`).

## 5. Headers for the Employee API

From the class drawing, sent as headers, [not in the body](#tip "Tokens and tracing IDs go in headers by convention. The body carries the business data."). In Postman they go in the **Headers** tab under the address bar, not the Body tab:

1. Source (e.g. HR web app)
2. Correlation ID
3. Transaction ID

| Method | Query params | URI params | Body | Headers |
|---|---|---|---|---|
| POST `/employees` | none | none | employee JSON | yes |
| PATCH `/employees` | none | none | changed fields | yes |
| GET `/employees/{empid}` | none | `empid` | none | yes |

Data format: JSON. Each method has a success and an error response, each with a schema and an example.

## 6. The sample system API document (shown, not built)

The class looked at another project's document on screen. Its headers table:

| Header | Rule | Mandatory | Type |
|---|---|---|---|
| `x-transaction-id` | min length 32, max length 32 | Y | String |
| `x-channel` | enum: mobile / webApp | Y | String |
| `x-origin-language` | e.g. English | Y | String |
| `x-origin-market` | e.g. IND | Y | String |

## 7. Mapping sheet

A two-column table in the design document:

| API field | DB column |
|---|---|
| `empId` | `employee_ID` |
| `empDesignation` | `employee_designation` |
| `empSalary` | `employee_salary` |
| `empName` | `employee_name` |
| `active` | `employee_status` |

If a mapping is [unclear](#tip "Real API field names often don't match the column names. Ask the business for a call instead of guessing."), ask.
