# Day 36 Super steps: fixing the CloudHub 2.0 deployment, Basic Authentication and Client ID Enforcement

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

Today also uses these screens in the browser and Postman:

- **API Manager**: **API administration** lists your APIs. Inside an API, its pages (**Summary**, **Policies**, **Contracts**…) are down the left side. On **Policies**, each applied policy is a row with a three-dots menu at its right end.
- **Runtime Manager**: the list of applications, with **Deploy Application** above it. Click an app to see its status, its public endpoint and its **Logs**.
- **Exchange**: click an asset to open its page; **Request access** is on that page. **My applications** is in Exchange's left menu.
- **Postman**: under the address bar are the tabs **Params**, **Authorization**, **Headers**, **Body**. On **Authorization**, the auth type dropdown is on the left and its fields (Username, Password) on the right. The response is in the lower half, status at its top right.

## 1. Fix the Day 35 deployment

Three things were corrected:

| What | Wrong | Right |
|---|---|---|
| Property keys | `anypoint.platform.clientid` | `anypoint.platform.client_id`, `anypoint.platform.client_secret` |
| Instance ID in API Autodiscovery | had stray digits | copy it again from API Manager |
| App name | same as the API's Exchange asset | a new name, with a matching `artifactId` |

The [name clash](#tip "CloudHub 2.0 will not deploy an app with the same name as an Exchange asset. Create new API in API Manager had made an asset with that name. This is what made the deployment hang.") is the one that made the deployment hang. After the rename, the deployment went through and the logs showed the app starting.

## 2. Rename the project and its artifactId

1. **Project Explorer** (left) → right-click the project → **Refactor** → **Rename**. A small window opens with the name in a box → type the new name → **OK**. The project shows its new name in Project Explorer.
2. Expand the project (> arrow) → double-click `pom.xml` (near the bottom of the project). It opens as a tab on the canvas. Change `<artifactId>` to the [same new name](#tip "Rename changes the project name and the pom's name tag, but not the artifactId. You must edit it yourself."). On the class screen: groupId `com.mycompany`, artifactId `policies-demo-app-test`.
3. **Ctrl+S**.

Class suggestion: keep the artifactId and the application name the same.

## 3. See the artifactId clash (demo)

1. Import the same JAR again (**File** → **Import** → the Anypoint Studio packaged Mule application (.jar) option) → rename the project to `…-1`.
2. Both projects in **Project Explorer** get red marks, and the error reads `Conflicting Maven coordinates with other projects`.
3. In one project's `pom.xml`, change `<artifactId>` → **Ctrl+S**. The red marks and the error disappear.

## 4. Build a fresh app: policies-demo-api

1. **File** → **New** → **Mule Project** → name `policies-demo-api` → **Finish**. Build one flow on the canvas, left to right, dragging each item from the **Mule Palette** (right):

   | Component | Value |
   |---|---|
   | HTTP Listener | path `/policy` |
   | Logger | `policy demo flow started` |
   | Transform Message | `{"message": "policy tested successfully"}` |
   | Logger | `policy demo flow ended` |

   Listener is in the **HTTP** group; Logger and Transform Message are in **Core** under Components. Click each one and set its value in **Mule Properties** (bottom): the Listener's **Path** (connector config with **+**: `0.0.0.0`, `8081`), each Logger's **Message**.

2. Click the Transform Message → replace the **Output** script (right of the bottom panel):

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     message: "policy tested successfully"
   }
   ```

3. Browser → **API Manager** → **Add API** → **Add new API** → Mule Gateway, connect to existing application, Mule 4 → **Create new API** → same name `policies-demo-api` → **Save**. The **API Summary** shows the new **API instance ID** and status **Unregistered**. Copy the ID.
4. Studio → under the canvas, **Global Elements** tab → **Create** → search `API Autodiscovery` → **OK** → API ID: `<your-api-instance-id>` → Flow name: the main flow → **OK** → **Ctrl+S**.
5. **Project Explorer** → right-click the project → **Export** → **Mule** → **Anypoint Studio Project to Mule Deployable Archive** → save the JAR to Downloads (replace the old one) → **Finish**.

## 5. Deploy to CloudHub 2.0

1. Browser → **Runtime Manager** → **Deploy Application** → choose the JAR as the application file → target: the [shared space](#tip "The class used the shared space. A private space is faster but is a paid option.").
2. **Properties** tab (lower part of the deploy page) → switch to **Text view** → type:

   ```properties
   anypoint.platform.client_id=<your-org-client-id>
   anypoint.platform.client_secret=<your-org-client-secret>
   ```

3. Deployment strategy: [Rolling update](#tip "The old version keeps serving until the new one is up, so no gap. Recreate kills the running app first, so consumers get errors while it redeploys.") (the usual choice; in real projects the CI/CD pipeline sets it).
4. Click **Deploy Application**. You land on the app's page → open its **Logs**. Ignore warnings, look for errors. Wait until the status shows **Running** (green).

Expected: the logs show API autodiscovery for your instance ID (the gateway getting the policies), and in API Manager the API shows **Active**.

## 6. Test before any policy

1. **Runtime Manager** → click the application → copy its **public endpoint** ([HTTPS](#tip "CloudHub 2.0 gives an HTTPS endpoint by default.")).
2. Postman: method dropdown → **GET** → address bar: `https://<your-app-endpoint>/policy` → **Send**.

Expected, in the lower half:

```json
{ "message": "policy tested successfully" }
```

## 7. Apply Basic Authentication – Simple

1. **API Manager** → click `policies-demo-api` → **Policies** (left side) → **Add policy**. A list of policies opens with a search box → type `basic` → pick **Basic Authentication – Simple** ([not the LDAP one](#tip "There is also an LDAP variant. The class used Simple: one username and password stored in the policy.")) → go on to its settings.
2. Values:

   | Field | Value |
   |---|---|
   | User Name | `<your-username>` |
   | User Password | `<your-password>` |
   | Advanced options | Apply to all API methods & resources |

   **Advanced options** is a section under the two fields; it also shows the policy version (Latest by default).

3. **Apply**. The policy appears as a row on the **Policies** page. Wait 1–2 minutes.

Keep [all methods](#tip "If you pick specific methods or resources, the others stay open.") for this practice.

Expected in Runtime Manager → the app → **Logs**: `Applied policy http-basic-authentication … to API policies-demo-api (<your-api-instance-id>)`.

## 8. Test Basic Authentication

Postman → same GET → **Authorization** tab → auth type dropdown (left) → **Basic Auth** → **Username** and **Password** fields (right) → **Send**:

| Request | Expected |
|---|---|
| Right username and password | `200` `policy tested successfully` |
| Wrong password | `401` `{"error": "Authentication Attempt Failed"}` |
| No credentials | `401` |

A 401 leaves [nothing in the app's logs](#tip "The gateway rejects the request before it reaches the flow, so no logger runs.") (check the **Logs** in Runtime Manager: no "flow started" line for it).

## 9. Send the Authorization header by hand

Postman's Basic Auth sends this header:

```text
Authorization: Basic <Base64 of username:password>
```

1. Base64-encode `username:password` (for example with Notepad++ **Plugins** → **MIME Tools** → **Base64 Encode**, as on Day 34).
2. Postman → **Authorization** tab → set the type back to [No Auth](#tip "Otherwise the Authorization tab writes its own header over the one you type."). Then **Headers** tab → new row: Key `Authorization`, Value `Basic ` + the encoded text → **Send**.

| Test | Result in class |
|---|---|
| Header name `authorization` (lower case) | Works |
| Header name misspelt (`authorizatio`) | 401 |
| Prefix `basic` (lower case) | 401 |

Always [write `Basic`](#tip "The HTTP standard says the scheme is case-insensitive, but the gateway rejected lower case in class.") with a capital B.

If both the Authorization tab and a manual header are set, the [header gets overwritten](#tip "Postman's Authorization tab writes its own Authorization header over yours.").

## 10. Get a client ID and secret (Request access)

1. Browser → **Exchange** → click `policies-demo-api` → **Request access** on the asset page (sometimes under the three-dots menu there). A Request access window opens.
2. **API instance**: the Sandbox instance (your instance ID).
3. **Create new application** → name `consumer-1` → keep the defaults → confirm.
4. Expected: the window says `Your request has been received and approved`, and shows a client ID and client secret.
5. Repeat for `consumer-2`: it gets [its own pair](#tip "Each consumer gets its own client ID and secret, so you know who called and can cut off just one.").

Check:

1. **API Manager** → the API → **Contracts** (left side). Each request is a row: `consumer-1` **Approved** ([automatic approval](#tip "With manual approval the contract stays pending until someone approves it.") here). Expanding the row shows the client ID, not the secret.
2. The secret: **Exchange** → **My applications** (left menu) → click the application → its client ID and client secret are shown.

## 11. Apply Client ID Enforcement (basic header)

1. **API Manager** → **Policies** → the `Basic Authentication – Simple` row → three dots at its right end → untick **enable** ([disable](#tip "A disabled policy stays listed but is not applied. Remove policy deletes it.")). The row stays in the list.
2. **Add policy** → **Client ID Enforcement**. Its settings show **Credentials origin** with two choices: **HTTP Basic Authentication Header** and **Custom Expression**. Pick **HTTP Basic Authentication Header** → **Apply**.
3. Postman → **Authorization** tab → **Basic Auth** → Username: `<consumer-1-client-id>`, Password: `<consumer-1-client-secret>` → **Send**.

Expected: `200` `policy tested successfully`.

## 12. Switch to custom headers

1. **Policies** → the Client ID Enforcement row → three dots → **Edit configuration** → Credentials origin: **Custom Expression**. Two boxes appear with these defaults:

   ```dataweave
   #[attributes.headers['client_id']]
   #[attributes.headers['client_secret']]
   ```

2. Demo: rename them to `c_id` and `c_secret` → **Apply**:

   ```dataweave
   #[attributes.headers['c_id']]
   #[attributes.headers['c_secret']]
   ```

3. Postman → **Authorization** tab → **No Auth**. **Headers** tab → two new rows: `c_id` = `<consumer-1-client-id>`, `c_secret` = `<consumer-1-client-secret>` → **Send**.

| Request | Expected |
|---|---|
| `c_id` / `c_secret` with consumer-1's values | `200` |
| No client headers, or Authorization header only | `401` `Invalid Client` |
| Old names `client_id` / `client_secret` | `401` |
| consumer-2's own pair | `200` |

The header [names must match](#tip "Consumers must send exactly the header names in the expression. Share them in a cURL or Postman collection.").

Class suggestion: keep the defaults `client_id` / `client_secret`; the rename only showed it can be changed.

## 13. The finished app (Configuration XML)

To compare with yours: under the canvas, click the **Configuration XML** tab.

```xml
<api-gateway:autodiscovery apiId="<your-api-instance-id>" flowRef="policies-demo-api-main"
    doc:name="API Autodiscovery"/>

<flow name="policies-demo-api-main">
  <http:listener config-ref="HTTP_Listener_config" path="/policy"/>
  <logger level="INFO" message="policy demo flow started"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
{ message: "policy tested successfully" }]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <logger level="INFO" message="policy demo flow ended"/>
</flow>
```

The flow name `policies-demo-api-main` is for practice; the class's name wasn't recorded.
