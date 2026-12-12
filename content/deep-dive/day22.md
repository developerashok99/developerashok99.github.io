# Day 22 Deep dive: from requirement to design document, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the API-count example, the naming drawing, the JSON that wouldn't validate, and the sample design document. This page explains the reasoning: how to count APIs for any scenario, why names are shaped the way they are, how each row of a design document becomes a line of RAML, and where tokens and IDs belong and why. For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day22.md).

## 1. The problem in one minute

You are handed a requirement: "HR needs to create, update and fetch employees from the web portal and the mobile app. Employee data lives in the HR database; some of it is also kept in Salesforce." Before you can open Design Center you must answer four questions, and the class spent this session on them:

1. **How many APIs**, and in which layers?
2. **What are they called?** Names end up in URLs, Runtime Manager, Exchange and logs, and some can't be changed later.
3. **What exactly does each request and response contain?** Every field: type, length, mandatory or not, where it sits.
4. **Where does each piece of information travel?** Business data in the body; tokens and tracking IDs in headers.

The answers go into a **design document**. If it is vague, the RAML is guesswork, and the guesses come back as defects in testing.

## 2. Counting APIs: the rule behind the "five"

The class's scenario: a mobile app and a web app, a database and Salesforce, one simple business function.

```mermaid
flowchart TD
  Mob[Mobile app] --> EM[Mobile experience API]
  Web[Web app] --> EW[Web experience API]
  EM --> P[Employee process API]
  EW --> P
  P --> SD[Database system API]
  P --> SS[Salesforce system API]
```

What follows from it:

- **Experience APIs follow consumers.** One per kind of consumer whose needs differ (the web screen shows more, the mobile app wants a smaller payload, a partner needs a different format or security).
- **System APIs follow back ends.** One per system of record, so the details of that system (SQL, Salesforce objects, credentials) live in exactly one place.
- **Process APIs follow business functions.** One per function, shared by every experience API that needs it. That sharing is why the count is 2 + 1 + 2 = 5 and not 2 × 2.

So the general rule is: **experience APIs = distinct consumer needs, process APIs = business functions, system APIs = back-end systems**. Then remove what would be empty: if the two consumers really want the same contract, one experience API can serve both; if there is no logic between experience and system, the process layer may go ([Day 21 Deep dive §6](../deep-dive/day21.md#6-how-many-layers-does-this-need) explains the cost side).

Consumers are not only screens. Another company's system, another department's API (finance, marketing) and your own experience API calling your process API are all consumers. That's why contracts must be explicit: you often won't meet the people calling you.

## 3. Names: why kebab-case, why short

The class's formula: **context + layer (+ target)**, for example `hr-employees-sapi` or `hr-employees-db-sapi`. Why this shape is more than taste:

- **CloudHub only accepts certain characters.** MuleSoft's deployment pages for CloudHub 1.0 and 2.0 allow 3 to 42 letters, digits and dashes in an application name; no spaces, no underscores. On CloudHub 2.0 it must also start with a letter and not end with a dash. So kebab-case isn't only a style there, it's what the platform accepts, and the 42-character limit is why `mobile-hr-employees-db-sapi` gets shortened.
- **The name is part of a URL.** On CloudHub 1.0 the app name becomes the host name under `cloudhub.io` and must be **globally unique across CloudHub**, not just in your company. That is why real names carry a company prefix or an environment suffix (`acme-hr-employees-sapi-dev`), and why the class added a batch number.
- **A deployed app can't be renamed.** You delete and redeploy under the new name, which changes its URL for every consumer. Pick the name carefully once.
- **The same name appears everywhere**: the Design Center project, the Exchange asset, the Studio project, the Runtime Manager app, API Manager. Consistency lets anyone trace an error from a log line back to the spec.

Inside the app, other conventions apply: flow and variable names in camelCase (`dbGetResponse`), property keys with dots (Day 14). **Follow your team's convention first**; the class's names are a sensible default when there is none.

## 4. From a design-document row to RAML

The sample document in class listed each field with name, description, mandatory, type, length and an example. Each column maps to one RAML facet, which is why a good document makes the RAML almost mechanical.

- **Name** → the property or header key, spelled exactly
- **Type** → `type: string | number | integer | boolean | object | array | date-only ...`
- **Mandatory Y/N** → `required: true` (the default) or `required: false`
- **Length "String 32"** → `minLength` / `maxLength`
- **Allowed values ("mobile/webApp")** → `enum`
- **A fixed format** (an id like `P` plus 5 digits) → `pattern` with a regular expression
- **Level 2 (inside `data`)** → a nested `type: object` with its own `properties`
- **Example** → `example`

Worked example, the `x-transaction-id` and `x-channel` rows from the class document plus the employee id:

```raml
headers:
  x-transaction-id:
    description: Tracks one request across all layers and logs
    type: string
    minLength: 32
    maxLength: 32
    example: "abcdefgh-jxbv8599-sjdf762-3746bb"
  x-channel:
    type: string
    enum: [mobile, webApp]
body:
  application/json:
    type: object
    properties:
      empId:
        type: string
        pattern: "^P[0-9]{5}$"
        example: "P10300"
      empSalary:
        type: number
        minimum: 0
      dateOfJoining:
        type: date-only
        required: false
        example: "2025-01-25"
```

Three details worth knowing:

1. **`required` defaults to `true` in RAML 1.0.** A field you forget to mark becomes mandatory, and the mock rejects requests without it. Read each "N" in the document and write `required: false` for it (or put `?` at the end of the property name, `dateOfJoining?:`).
2. **IDs are usually strings, even when they look like numbers.** The class document's id is `"P10300"`, which can only be a string. In Day 23 the RAML typed `empId` as a number; that works for `1000` but would reject `P10300`, and it loses leading zeros (`00123` becomes `123`). Ask, and prefer `string` with a `pattern`.
3. **JSON has no date type, but RAML does.** In JSON a date is text. Declaring it `date-only` in RAML still sends text, but the text is now checked against the `yyyy-mm-dd` format (`2025-01-25`). The `25-01-2025` drawn in class would fail that check; agree on the format in the document.

Who decides mandatory and optional? **The business and the leads**, as the class said. A field is mandatory when the target can't work without it (the primary key) or the business rule says so. Your job is to make sure every field has a decision written down.

## 5. Headers or body: where each piece belongs

The class answered "can a token go in the body?" with: it works, but it's against the standard. Here is why the standard exists.

- **Tokens go in the `Authorization` header**, normally as `Authorization: Bearer <token>` (that is how the OAuth bearer-token standard defines it). The gateway (API Manager policies) checks it **before** your flow runs. A token in the body would force the gateway to parse every body, and a GET has no body at all.
- **Tracking IDs go in headers** because they are about the request, not about the employee. They pass through every layer unchanged while the body is transformed at each step.
- **Business data goes in the body.** It is what the API actually processes.
- **Never put secrets in query parameters.** URLs end up in access logs, browser history and monitoring tools.

### Correlation and transaction IDs, connected to Mule

A correlation ID ties together the log lines of one request across experience, process and system APIs. Mule helps here: MuleSoft's *Correlation ID* page says that when an HTTP Listener receives an `X-Correlation-ID` header, Mule uses it as the event's correlation ID, and generates one only when the header is missing. So if your organisation's tracking header is named differently (the class used `transaction-id`), decide in the design whether you also send `X-Correlation-ID`, or copy the value across in each API. Otherwise every layer logs a different ID and tracing breaks.

## 6. Responses and errors

The class's create response was `{"statusCode": 201, "message": "..."}`, with 400 for bad data and 500 when the database is down. A design document should go one step further:

- **201** for a successful create, **200** for a successful update or fetch.
- **400** when the request breaks the contract (missing field, wrong type).
- **404** when `GET /employees/{empId}` finds no employee. The sample document in class showed a 404 with `errorType RESOURCE_NOT_FOUND`; the Employee API should have one too.
- **409** when a create uses an id that already exists, if the business wants that distinguished from other 400s.
- **500** for an unexpected failure on your side. Some teams use **503** when a back end is down, so callers know a retry may help. Pick one convention for the whole organisation.

Keep **one error shape for every API** (code, message, a correlation ID, maybe a list of field errors). Consumers then write their error handling once. Day 24 and 25 show how to share that shape as a reusable type.

## 7. JSON that won't parse: checking it yourself

The class hit two classic faults: a **trailing comma** after the last field (`Expecting 'EOF'`) and **curly quotes** copied from a slide. Things to check by eye:

- Keys and strings in straight double quotes `"`, never `'`, `“` or `”`.
- A comma between items, none after the last one.
- `true`, `false` and `null` in lower case, without quotes (with quotes they become text).
- Numbers without thousands separators (`80000`, not `80,000`).
- Every `{` and `[` closed in the right order.

If online validators are blocked at work, you don't need them. Postman's raw JSON body highlights errors, Design Center flags a bad example at once, and any machine with Python or `jq` can check a file locally: `python3 -m json.tool employee.json` or `jq . employee.json` prints the JSON back, or the line and column of the first error. Nothing leaves your machine, which matters when the payload contains real employee data.

## 8. Documents beyond the spec

The RAML says what one API accepts and returns. It doesn't say **in which order** APIs call each other or **which** API owns a rule. That's what the other documents are for:

- **High-level diagram:** all systems and how they connect.
- **API landscape:** every API in the solution, by layer.
- **Sequence diagram:** the order of calls for one operation.
- **Mapping sheet:** each API field against its target column or field (`empSalary` → `employee_salary`).
- **Postman collections** per environment, so testers and other teams can call the API.

The class's real example shows why the sequence diagram matters: of four endpoints, only the one routed to the `cprv` system API needed the new token check. Read from the API list alone, you would build the check four times; the sequence diagram shows it belongs in one place.

Mapping sheets matter most in system APIs, where the API's clean names meet the back end's real ones. When a column's meaning is unclear (`employee_status` might be `A`/`I`, `1`/`0` or `ACTIVE`), ask for the values in writing; that's the transformation you'll write in DataWeave when the system API is implemented.

## 9. The doubts you will have

### 9.1 Do I always need separate mobile and web experience APIs?

No. Separate them when the two consumers need different shapes, data volumes or security. If they want exactly the same contract, one experience API is simpler and cheaper.

### 9.2 Who else might call my system API?

Any process API in the organisation that needs the same back end. That is the point of the layer, and why its contract should be general, not shaped for today's screen.

### 9.3 Are header names case-sensitive?

**No, in HTTP header names are case-insensitive**: `Transaction-Id` and `transaction-id` are the same header. The class's warning is still right for its examples: `TransactionId` and `transactionID` have no hyphen, so they are different names and won't match. **JSON keys in the body, however, are case-sensitive**: `empId` and `EmpId` are different fields.

### 9.4 Should the custom headers start with `x-`?

The sample document used `x-transaction-id`, `x-channel`. It is a widespread convention, though the current HTTP standards advise against the `x-` prefix for new names. What matters more is consistency inside the organisation and avoiding names that already mean something in HTTP (Day 23 shows what happens with `origin`).

### 9.5 Is copy-paste really fine?

Yes, if you understand each line you paste and change what must change. The risk is copying a header block and forgetting to rename it, or copying a 201 response into a PATCH that should return 200. Reuse through types and traits (Days 24–25) is safer than copy-paste because there is only one copy.

### 9.6 The document has a typo. Do I follow it?

No. Raise it, fix it in the document and the RAML together, and tell the people who build against it. The document and the spec must agree.

## 10. Common mistakes

**Fields with no mandatory/optional decision**
- *Why it hurts:* RAML makes them mandatory by default, and consumers are rejected for leaving out fields nobody needed.
- *Fix:* a "Mandatory" column with Y or N for every field, agreed with the business.

**An ID typed as a number**
- *Why it hurts:* letters are rejected, leading zeros vanish.
- *Fix:* `type: string` plus a `pattern`.

**Dates in local formats**
- *Why it hurts:* `25-01-2025` and `01-25-2025` look alike; systems disagree silently.
- *Fix:* ISO format (`2025-01-25`) and `date-only` (or `datetime` with a time zone).

**Tokens or passwords in the body or the URL**
- *Why it hurts:* the gateway can't check them before the flow; URLs are logged everywhere.
- *Fix:* `Authorization` header.

**Every layer generates its own request ID**
- *Why it hurts:* one customer complaint can't be traced across logs.
- *Fix:* one correlation ID created at the edge and passed on by every API.

**App names that only fit on your laptop**
- *Why it hurts:* underscores or 50 characters are rejected at deployment, and names can't be changed afterwards.
- *Fix:* kebab-case, short, checked against the CloudHub rules before the first deploy.

## 11. How real projects do it

- **A design-document template** in Confluence with fixed sections: purpose, resources, headers table, request and response field rules, errors, sequence diagram, mapping sheet, policies. You fill it in, the lead reviews it, then you write the RAML.
- **An organisation-wide header standard** (transaction or correlation ID, channel, client ID headers) and **one error format**, published once as shared fragments (Day 25).
- **Naming standards written down**, often `<business>-<context>-<layer>` with an environment suffix on CloudHub.
- **Mapping sheets as spreadsheets** next to the design document, signed off by the data owner.
- **Postman collections in a shared, approved workspace or exported to the repository**, one environment file per stage, with secrets left out.

## 12. Interview corner

These questions go beyond the eight in the super-detailed notes:

1. **Three consumers, one function, two back ends: how many APIs?** Up to 3 experience + 1 process + 2 system = 6; fewer if consumers share a contract or the process layer has no logic.
2. **Why are CloudHub app names usually kebab-case?** Names allow only letters, digits and dashes, 3–42 characters; on CloudHub 1.0 they're also globally unique because they form the host name.
3. **How does Mule pick up a correlation ID from a caller?** An HTTP Listener uses an incoming `X-Correlation-ID` header as the event's correlation ID, and generates one if it's missing.
4. **Where does an OAuth access token go?** In `Authorization: Bearer <token>`; the gateway policy validates it before the flow runs.
5. **How do you express "string, exactly 32 characters, mandatory" in RAML?** `type: string`, `minLength: 32`, `maxLength: 32`; `required` is true by default.
6. **What is the default of `required` in RAML 1.0, and what of `additionalProperties`?** Both `true`: fields are mandatory unless marked optional, and extra fields are accepted unless you set `additionalProperties: false`.
7. **What is a sequence diagram for in an integration project?** It shows the order of calls between APIs for one operation, so you know which API owns which rule or check.
8. **How would you represent a date in a JSON API defined in RAML?** As a JSON string, declared `date-only` (or `datetime`) in RAML so its format is validated.

## 13. Try it yourself

1. **Count and name.** A partner portal and the internal web app both read customer data from SAP and a MySQL database; there is a rule that merges the two records. *Expected:* 2 experience APIs (different consumers and security), 1 process API (the merge rule), 2 system APIs; names like `cust-partner-eapi`, `cust-web-eapi`, `cust-merge-papi`, `cust-sap-sapi`, `cust-mysql-sapi`, all under 42 characters.
2. **Translate three rows.** Turn these into RAML properties: `customerId` string, 10 characters, mandatory; `email` string, optional; `tier` one of GOLD, SILVER, BRONZE, mandatory. *Expected:* `customerId` with `type: string`, `minLength: 10`, `maxLength: 10`; `email` with `required: false`; `tier` with `enum: [GOLD, SILVER, BRONZE]`.
3. **Break and check JSON locally.** Save the class's create-employee request with a trailing comma after the last field and run `python3 -m json.tool employee.json`. *Expected:* an error naming the line and column near the closing brace. Remove the comma. *Expected:* the formatted JSON is printed.

## 14. Where to read more

- Counting APIs and who calls them: [super-detailed §2](../super-detailed-notes/day22.md#2-how-many-apis-are-needed).
- Naming: [super-detailed §3](../super-detailed-notes/day22.md#3-naming-conventions).
- The JSON debugging from class: [super-detailed §4.3](../super-detailed-notes/day22.md#43-live-debugging).
- The sample design document and the mapping sheet: [super-detailed §8.3](../super-detailed-notes/day22.md#83-system-api-section-of-the-document) and [§8.4](../super-detailed-notes/day22.md#84-mapping-sheet).
- `additionalProperties` and length rules, first met on Day 10: [Day 10 §6](../super-detailed-notes/day10.md#6-restricting-the-body-additionalproperties).
- Why design comes first and how to choose layers: [Day 21 Deep dive](../deep-dive/day21.md#6-how-many-layers-does-this-need).
- Turning this document into RAML: [Day 23 Deep dive](../deep-dive/day23.md).
