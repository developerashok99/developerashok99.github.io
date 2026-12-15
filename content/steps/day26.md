# Day 26 Steps: publish the spec to Exchange, import it into Studio, scaffold with APIkit

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Publish the spec to Exchange

1. Design Center → open the spec `hr-employees-sapi-7303` → **Publish** → **Publish to Exchange**.
2. Fill the form:

| Field | Value |
|---|---|
| Asset version | `1.0.0` |
| API version | `v1` |
| LifeCycle State | **Stable** |

3. **Publish**. [Asset version vs API version](#tip "Asset version is the package in Exchange and must be new on every publish. API version is the v1 written in the RAML.").
4. Expected: the asset page shows `hr-employees-sapi-7303`, **REST API**, v1, Latest 1.0.0, Stable, with endpoints `/employees` and `/{empid}`.

Use your own asset name (the class added `7303` to keep it unique).

## 2. Look around Exchange

1. Anypoint Platform → menu (☰) → **Exchange**.
2. Left panel:

| Section | What you see |
|---|---|
| **All assets** | MuleSoft's assets plus your organisation's |
| Your organisation's name | Your REST API and Fragment |
| **Provided by MuleSoft** | Connectors, templates, examples, policies |
| **Shared with me** | Assets others shared with you |
| **Public portal** | Specs shared outside the organisation |

3. Your organisation → filter by type → only **REST API** and **Fragment** show.
4. **Provided by MuleSoft** → type **Connector** → Salesforce, SAP, Amazon S3, Workday, and more.

**Publish new asset** (name, asset type, lifecycle state) is for things not made in Design Center. Shown, not used.

## 3. Test and share from Exchange

1. Open the API asset → endpoints in the left panel (e.g. **employees** → **post**) → try the request.
2. Expected: removing a comma from the body gives "Invalid schema".
3. **Share** → **Collaborators**: invite a colleague by email ([where it shows](#tip "It appears in their 'Shared with me' section.")).
4. **Share** → **Public** → select the version → **Save** → copy the public portal URL ([anyone can open it](#tip "Anyone with the URL can view and test the spec, no login needed. Use it for people outside the organisation.")).

**Download** on the asset page gives the spec as a file.

## 4. Create the project and import the spec

1. Studio → **File** → **New** → **Mule Project**.
2. Project Name: `hr-employees-sapi-7303`.
3. Runtime: **4.4.0** (the class version). **Install Runtimes** adds other versions.
4. **API implementation** → [Import a published API](#tip "Used most. The other two options, local ZIP and Design Center, are fallbacks, e.g. when the company network blocks Studio from the platform.") → **+** → **From Exchange**.
5. **Add account** → sign in with your Anypoint Platform user.
   Company accounts: choose the [custom domain](#tip "Organisations often use SSO. Get the domain from Access Management or ask colleagues.") → enter it → continue → sign in.
6. Search `hr-employees-sapi-7303` → select version **1.0.0** → **Add**.
7. Keep **Use default location** ticked (the class workspace was `D:\WSAPS`).
8. Keep [Scaffold flows from these API specifications](#tip "This ticks the box that generates the main flow, the APIkit Router and one flow per resource and method.") ticked → **Finish**.

## 5. Check what scaffolding built

1. Right-click the canvas → **Collapse all**, then **Expand all**, to see every flow.
2. Expected flows:

```text
hr-employees-sapi-7303-main
  Listener (path /api/*) → APIkit Router
  Error handling: On Error Propagate for APIKIT:BAD_REQUEST, APIKIT:NOT_FOUND,
    APIKIT:METHOD_NOT_ALLOWED, APIKIT:NOT_ACCEPTABLE,
    APIKIT:UNSUPPORTED_MEDIA_TYPE, APIKIT:NOT_IMPLEMENTED
post:\employees:application\json:hr-employees-sapi-7303-config
patch:\employees:application\json:hr-employees-sapi-7303-config
get:\employees\(empid):hr-employees-sapi-7303-config
(console flow)
```

3. [Never rename](#tip "The router finds a flow by its name: method, resource, media type and config. Rename it and requests are not routed. Your own flows can have any name.") the generated `post:\…`, `patch:\…`, `get:\…` flows.
4. The [console flow](#tip "A second main flow for a browser test console. The instructor said it is not needed 90% of the time and is deleted in real projects.") can be deleted.
5. Open the POST flow → its Transform Message returns the spec's example:

```dataweave
%dw 2.0
output application/json
---
{
  statusCode: 201,
  message: "employee details created successfully in the db"
}
```

The GET flow has two Transform Messages: the first stores the `empid` URI parameter in a variable, the second returns the example employee.

## 6. Check the router configuration

**Global Elements** → the APIkit Router config:

| Field | Value |
|---|---|
| Name | `hr-employees-sapi-7303-config` |
| API Definition | `hr-employees-sapi-7303` (the imported spec) |
| Outbound headers map name | `outboundHeaders` |
| HTTP status var name | `httpStatus` |
| Keep RAML/OAS base URI | unticked |
| Disable Validations | unticked |
| Parser | AUTO (Default) |

The generated error handlers set [`httpStatus`](#tip "The Listener's Error Response uses this variable as the status code.").

## 7. Check pom.xml

Two dependencies were added:

```xml
<dependency>
  <groupId><your-org-id></groupId>
  <artifactId>hr-employees-sapi-7303</artifactId>
  <version>1.0.0</version>
  <classifier>raml</classifier>
  <type>zip</type>
</dependency>
<dependency>
  <groupId>org.mule.modules</groupId>
  <artifactId>mule-apikit-module</artifactId>
  <version>1.5.11</version>
  <classifier>mule-plugin</classifier>
</dependency>
```

The spec's [groupId](#tip "Exchange uses your organisation ID as the groupId. Studio fills it in for you.") is your organisation ID.

## 8. Test in Debug mode

1. Add two Loggers to see the routing.
2. Right-click the project → **Debug As** → **Mule Application**.
3. Postman → headers: copy the headers from the Day 25 mock test (Ctrl+A, Ctrl+C) → **Headers** → [Bulk edit](#tip "Paste all headers as text at once instead of adding each key by hand.") → paste. Required: `transaction-id`, `origin` (`language` is optional).

| Request | Expected |
|---|---|
| **GET** `http://localhost:8081/api/employees/1000` (any empid, for practice) | 200, the example employee |
| **POST** `http://localhost:8081/api/employees` with the body below | 201 Created, `{"statusCode": 201, "message": "employee details created successfully in the db"}` |
| **GET** `http://localhost:8081/api/employees1` | 404 Not Found, `{"message": "Resource not found"}` |
| **POST** with a slightly wrong body | 400 Bad Request |
| A method in the spec with no flow wired | 501 Not Implemented, `{"message": "Not Implemented"}` |

POST body:

```json
{
  "empId": 1000,
  "empName": "Suresh",
  "empSalary": 80000,
  "active": true,
  "empDesignation": "software engineer"
}
```

The 404 now comes from the [router, not the Listener](#tip "The Listener accepts everything under /api/*. The router checks the path against the spec.").

## 9. See where the error response comes from

1. Main flow → **Error handling** → open an On Error Propagate (e.g. `APIKIT:BAD_REQUEST`) → its Transform Message sets the payload (message) and the variable `httpStatus` (e.g. `400`).
2. Listener → **Responses** → **Error Response**:

| Field | Value |
|---|---|
| Body | `#[payload]` |
| Status code | `#[vars.httpStatus default 500]` |

Check the variable names [match exactly](#tip "A mismatched variable name in this mapping cost the instructor half an hour of debugging.").

## 10. Folder layout (shown, built next session)

```text
src/main/mule/
├── hr-employees-sapi.xml          generated flows, each with only a Flow Reference
├── implementation/
│   ├── post-employee.xml
│   ├── patch-employee.xml
│   └── get-employee.xml
└── common/
    ├── common-error-handler.xml
    └── global-config.xml
```

Create a folder: right-click `src/main/mule` → **New** → **Folder**.
