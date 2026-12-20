# Day 26 Super steps: publish the spec to Exchange, import it into Studio, scaffold with APIkit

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

Sections 1 to 3 are in the browser:

- **Design Center**, inside a project: files on the left, editor in the middle, documentation on the right; **Publish** is a button of the open project.
- **Exchange**: a left panel of sections (All assets, your organisation, Provided by MuleSoft, Shared with me, Public portal) and the assets on the right. An asset's page lists its endpoints in its own left panel and has **Share** and **Download**.

## 1. Publish the spec to Exchange

1. Design Center → **Projects** page → click the spec `hr-employees-sapi-7303` → it opens in the editor → **Publish** → **Publish to Exchange**. A form opens.
2. Fill the form:

| Field | Value |
|---|---|
| Asset version | `1.0.0` |
| API version | `v1` |
| LifeCycle State | **Stable** |

3. Click **Publish**. [Asset version vs API version](#tip "Asset version is the package in Exchange and must be new on every publish. API version is the v1 written in the RAML.").
4. Expected: the asset page shows `hr-employees-sapi-7303`, **REST API**, v1, Latest 1.0.0, Stable, with endpoints `/employees` and `/{empid}`.

Use your own asset name (the class added `7303` to keep it unique).

## 2. Look around Exchange

1. Anypoint Platform → menu (☰, top left) → **Exchange**. The asset list opens.
2. Left panel, top to bottom:

| Section | What you see |
|---|---|
| **All assets** | MuleSoft's assets plus your organisation's |
| Your organisation's name | Your REST API and Fragment |
| **Provided by MuleSoft** | Connectors, templates, examples, policies |
| **Shared with me** | Assets others shared with you |
| **Public portal** | Specs shared outside the organisation |

3. Left panel → click your organisation → filter by type → only **REST API** (`hr-employees-sapi-7303`) and **Fragment** (`common-headers-fragment`) show.
4. Left panel → **Provided by MuleSoft** → type **Connector** → the list shows Salesforce, SAP, Amazon S3, Workday, and more.

**Publish new asset** (name, asset type, lifecycle state) is for things not made in Design Center. Shown, not used.

## 3. Test and share from Exchange

1. Click the API asset → its page opens. Its left panel lists the endpoints: click **employees** → **post** → a request form opens on the right → try the request.
2. Expected: removing a comma from the body gives "Invalid schema".
3. On the asset page → **Share** → **Collaborators**: invite a colleague by email ([where it shows](#tip "It appears in their 'Shared with me' section.")).
4. **Share** → **Public** → select the version → **Save** → copy the public portal URL ([anyone can open it](#tip "Anyone with the URL can view and test the spec, no login needed. Use it for people outside the organisation.")).

**Download** on the asset page gives the spec as a file.

## 4. Create the project and import the spec

Back in Studio.

1. Menu bar → **File** → **New** → **Mule Project** (or Shift+Alt+N). The new project window opens.
2. Project Name: `hr-employees-sapi-7303`.
3. Runtime: **4.4.0** (the class version). **Install Runtimes** adds other versions.
4. Lower in the same window, the **API implementation** part → choose [Import a published API](#tip "Used most. The other two options, local ZIP and Design Center, are fallbacks, e.g. when the company network blocks Studio from the platform.") → click the **+** beside the list → **From Exchange**. An Exchange window opens.
5. **Add account** → sign in with your Anypoint Platform user.
   Company accounts: choose the [custom domain](#tip "Organisations often use SSO. Get the domain from Access Management or ask colleagues.") → enter it → continue → sign in.
6. In the Exchange window's search box type `hr-employees-sapi-7303` → click the asset → select version **1.0.0** → **Add** → finish that window. The spec now shows in the API implementation list.
7. Keep **Use default location** ticked (the class workspace was `D:\WSAPS`).
8. Keep [Scaffold flows from these API specifications](#tip "This ticks the box that generates the main flow, the APIkit Router and one flow per resource and method.") ticked → **Finish**.

What you see: the project appears in **Project Explorer** (left) and its XML opens on the canvas, full of generated flows. If the folders in Project Explorer look re-ordered, that is only how they are shown.

## 5. Check what scaffolding built

1. Right-click an empty spot on the canvas → **Collapse all**, then right-click again → **Expand all**, to see every flow box.
2. Expected flows, top to bottom:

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

   Each name shows in the blue title bar of its flow box; the six handlers show as orange **On Error Propagate** bars in the main flow's **Error handling** section.

3. [Never rename](#tip "The router finds a flow by its name: method, resource, media type and config. Rename it and requests are not routed. Your own flows can have any name.") the generated `post:\…`, `patch:\…`, `get:\…` flows.
4. The [console flow](#tip "A second main flow for a browser test console. The instructor said it is not needed 90% of the time and is deleted in real projects.") can be deleted: right-click its blue title bar → **Delete**.
5. In the POST flow box, click its **Transform Message** → the bottom panel shows the script on the right. It returns the spec's example:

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

Under the canvas → **Global Elements** tab → double-click the APIkit Router config in the list. Its settings window shows:

| Field | Value |
|---|---|
| Name | `hr-employees-sapi-7303-config` |
| API Definition | `hr-employees-sapi-7303` (the imported spec) |
| Outbound headers map name | `outboundHeaders` |
| HTTP status var name | `httpStatus` |
| Keep RAML/OAS base URI | unticked |
| Disable Validations | unticked |
| Parser | AUTO (Default) |

The generated error handlers set [`httpStatus`](#tip "The Listener's Error Response uses this variable as the status code."). Go back to the canvas with the **Message Flow** tab.

## 7. Check pom.xml

**Project Explorer** (left) → your project → double-click `pom.xml` (near the bottom of the project). It opens as a new tab on the canvas. Two dependencies were added:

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

1. **Mule Palette** (right) → **Core** → **Logger** (under Components). Drag two Loggers into the flows to see the routing (the class's placement wasn't recorded; for practice, one in the POST flow and one in the GET flow).
2. **Project Explorer** (left) → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console** tab (bottom panel).
3. Postman headers: in the Day 25 mock test request → **Headers** tab → **Bulk edit** → select all the text (Ctrl+A) → **Ctrl+C**. In the new request → **Headers** tab → [Bulk edit](#tip "Paste all headers as text at once instead of adding each key by hand.") → **Ctrl+V**. Required: `transaction-id`, `origin` (`language` is optional).
4. For each row: method dropdown (left of the address bar) → address → **Send**. The status shows at the top right of the response area.

| Request | Expected |
|---|---|
| **GET** `http://localhost:8081/api/employees/1000` (any empid, for practice) | 200, the example employee |
| **POST** `http://localhost:8081/api/employees` with the body below | 201 Created, `{"statusCode": 201, "message": "employee details created successfully in the db"}` |
| **GET** `http://localhost:8081/api/employees1` | 404 Not Found, `{"message": "Resource not found"}` |
| **POST** with a slightly wrong body | 400 Bad Request |
| A method in the spec with no flow wired | 501 Not Implemented, `{"message": "Not Implemented"}` |

POST body (**Body** tab → **raw** → **JSON**):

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

1. Main flow box → **Error handling** section at its bottom (click the ▸ arrow if folded) → click an orange On Error Propagate bar (e.g. `APIKIT:BAD_REQUEST`) → click its Transform Message. In the bottom panel, the dropdown above the script switches between the payload (the message) and the variable `httpStatus` (e.g. `400`).
2. Click the **Listener** (first component of the main flow) → **Mule Properties** → tabs down the left edge → **Responses** → scroll down to the **Error Response** box:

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

Create a folder: **Project Explorer** (left) → expand the project → right-click `src/main/mule` → **New** → **Folder** → type the name → **Finish**. The folder appears under `src/main/mule`.
