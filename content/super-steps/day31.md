# Day 31 Super steps: API Manager instance and API Autodiscovery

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

Today also uses **API Manager** (Anypoint Platform, in the browser):

- Open it from the Anypoint Platform menu at the top left, like Design Center, Exchange and Runtime Manager.
- **API administration** is the list of every API with its status and instance ID; **Add API** is the button above that list.
- Click an API in the list to open it; its own pages (**Summary**, **Policies**, **Contracts**…) are listed down the left side.

## 1. GET "not found" with if/else in Transform Message

An alternative to the Choice router for the GET-by-ID flow.

1. On the canvas, open the GET-by-ID implementation flow → click the Transform Message after the **Select**.
2. Bottom panel → the **Output** script on the right → replace it with:

```dataweave
%dw 2.0
output application/json
---
if(!isEmpty(payload)) {
  empId: payload[0].emp_id,
  empName: payload[0].emp_name,
  empSalary: payload[0].emp_salary,
  active: if(payload[0].emp_status=="active") true else false,
  empDesignation: payload[0].emp_designation
} else {
  "message": "employee details not found in the database"
}
```

3. **Ctrl+S**. One Transform Message now does what the Choice with two routes did.

[Error or success](#tip "Return an error, or a success with a 'not found' message: the business requirement decides. The Validation module is another way.") is up to the requirement.

## 2. Create the API instance in API Manager

The four steps the class drew:

```text
1. Publish the API spec to Exchange          (done earlier)
2. Create the API in API Manager             → API instance ID
3. Add API Autodiscovery in the app          → uses that ID
4. Deploy the app to Runtime Manager         → status becomes Active
```

1. Browser → Anypoint Platform → **API Manager** → **Add API** → **Add new API**. A setup page opens; you go through it one step at a time.
2. **Runtime** step: two choices, **Flex Gateway** ("Ultrafast API gateway designed to manage and secure APIs running anywhere") and **Mule Gateway** ("API gateway embedded in Mule runtime"). Pick **Mule Gateway** ([not Flex Gateway](#tip "Mule Gateway is built into the Mule runtime, so nothing extra to install. Flex Gateway is a separate gateway for Mule and non-Mule APIs.")).
3. Proxy type, on the same step: **Connect to existing application (basic endpoint)** ([no proxy](#tip "A proxy is a second app with its own workers, CPU and memory. The class kept it only for outward-facing experience APIs.")).
4. Mule version: **Mule 4 (recommended)**.
5. **API** step: **Select API from Exchange** → find `hr-employees-sapi-7303` in the list → select it. The fields under it fill in:

| Field | Value |
|---|---|
| Asset type | RAML/OAS |
| API version | v1 (Latest) |
| Asset version | `1.0.1` (latest; 1.0.0 also exists) |
| Other fields | Filled in for you; keep the defaults |

6. **Client provider** dropdown: **Anypoint** (default) ([what it does](#tip "It generates the client ID and secret given to each consumer when the Client ID Enforcement policy is used.")).
7. **Review** step: check Runtime type: Mule Gateway, Proxy type: Basic Endpoint → **Save**.

Expected: the **API Summary** page opens. It shows asset version 1.0.1, API version v1, an **API Instance ID** (an 8-digit number), status **Unregistered**, and a banner: "To complete the registration process, you need to connect this API to your Mule application using Autodiscovery". Copy the instance ID.

Back in **API administration** (the list), the API now appears with its status and instance ID.

## 3. Put the instance ID in the property file

1. Studio → **Project Explorer** (left) → `src/main/resources` → double-click the project's YAML. It opens as a tab on the canvas.
2. Find the `#### Autodiscovery Details #####` comment and set the key under it:

```yaml
#### Autodiscovery Details #####
autodiscovery.id: "<your-instance-id>"
```

3. **Ctrl+S**.

The class file still held an [old ID](#tip "The key was copied from another app, so it held that app's instance ID. Replace it with the new one, or the app links to the wrong API or none.") from the sys-app; replace it with the new instance ID.

## 4. Add the API Autodiscovery global element

1. **Project Explorer** → `src/main/mule` → double-click the global config file (`globall-config.xml` in class). It opens on the canvas.
2. Under the canvas, click the **Global Elements** tab → **Create** (button at the right of the list). A window opens with a search box at the top.
3. Type `API Autodiscovery` → select it → **OK**. Its settings window opens:

| Field | Value |
|---|---|
| API ID | `${autodiscovery.id}` |
| Flow name | the main flow |

   For **Flow name**, use the [main flow](#tip "The flow that has the HTTP Listener and the APIkit Router. Policies wrap the flow that receives the request."), not a sub-flow.

4. **OK** → **Ctrl+S**.

Global Elements now lists **API Autodiscovery** next to the Listener config, the Router, `MySQL80_Database_Config`, the Configuration properties, `Secure_Properties_Config`, `mule.env` and `secure.key`.

## 5. Deploy with the platform client ID and secret

Explained, not done in class (homework, then done on Days 35–36). Runtime Manager → your app → **Properties**, next to `mule.env` and `secure.key`:

```properties
anypoint.platform.client_id=<your-platform-client-id>
anypoint.platform.client_secret=<your-platform-client-secret>
```

These are the [platform credentials](#tip "The environment's or organisation's credentials from Access Management. They let the runtime sign in to API Manager. They are not a consumer's client ID from Client ID Enforcement.").

Expected after deploying: in API Manager, the status on the API Summary changes **Unregistered → Active**, and policies can be applied.

```text
Runtime Manager (deployed app)                         API Manager
  anypoint.platform.client_id / secret          ───►  signs in
  Autodiscovery: apiId = ${autodiscovery.id}    ───►  finds the API instance → policies
```

## 6. Policy list to look at

API Manager → click your API in the list → **Policies** (left side) → **Add policy**. A list of policies opens, grouped by category. Just browsed in class:

| Category | Policies shown |
|---|---|
| Security | OAuth 2.0 access token enforcement, JWT validation, XML/JSON threat protection, Tokenization, Basic Authentication – Simple, Basic Authentication – LDAP, IP allowlist / blocklist |
| Quality of service | HTTP caching, Spike control, Rate limiting, Rate limiting – SLA based |
| Compliance | Client ID enforcement, CORS |
| Troubleshooting | Message logging |
| Transformation | Header injection, Header removal |

[Tokenization](#tip "On screen it said 'You need permissions to apply this policy'. A trial account cannot use it.") needs extra permissions.

## 7. Basic Authentication vs Client ID Enforcement

Explained only; applied on Day 36.

| | Basic Authentication | Client ID Enforcement |
|---|---|---|
| Consumer sends | one username and password | its own client ID and client secret |
| Shared by | all consumers | one pair per consumer |
| Security | less | more (you know which client called) |
| Effort | fewer steps | generate a pair per consumer |

Basic Authentication is weaker because the pair is shared by [all consumers](#tip "Everyone gets the same pair, so you cannot tell consumers apart and it can be passed on.").

## 8. The finished XML

To compare with yours: open the global config file → under the canvas, click the **Configuration XML** tab.

```xml
<api-gateway:autodiscovery apiId="${autodiscovery.id}"
                           flowRef="<your-main-flow>"
                           doc:name="API Autodiscovery"/>
```
