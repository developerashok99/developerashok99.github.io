# Day 35 Super steps: API instance, Autodiscovery and deploying to CloudHub 2.0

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

Today also uses three Anypoint Platform screens in the browser. Switch between them with the Anypoint Platform menu at the top left; the environment (Sandbox in class) shows near the top.

- **API Manager**: **API administration** lists your APIs; **Add API** is above that list. Inside an API, its pages (**Summary**, **Policies**…) are down the left side.
- **Runtime Manager**: the list of applications, with **Deploy Application** above it. **Private Spaces** is in its left menu.
- **Access Management**: **Business Groups** in its left menu; the org's **Settings** hold its client ID and secret.

## 1. The four steps for every policy

```text
1. Publish the API spec to Exchange            (skipped today: Create new API instead)
2. Create the API in API Manager               → API instance ID
3. Add API Autodiscovery with that ID          → points at the main flow
4. Deploy to Runtime Manager                   → API Manager shows Active
```

## 2. Build a small policies-demo-app

A [dummy app](#tip "The HR project still pointed at assets in the old, expired Anypoint account, so it could not deploy to the new one.") with no RAML and no APIkit Router.

1. Studio menu bar → **File** → **New** → **Mule Project** (or **Shift+Alt+N**). In the window, name: `policies-demo-app` → **Finish**. The project appears in **Project Explorer** (left) and an empty canvas opens in the middle.
2. **Mule Palette** (right) → left column → **HTTP** → drag **Listener** onto the canvas. A flow box with a blue title bar appears around it.
3. Click the Listener → **Mule Properties** (bottom) → **Connector configuration** → the **+** beside it → Host `0.0.0.0`, Port `8081` → **OK**. Back in **General**, Path: `/policy` ([for practice](#tip "The path was not recorded today. Day 36's rebuilt app used /policy.")).
4. **Mule Palette** → **Core** → **Logger** (under Components) → drag it to the right of the Listener. An arrow joins them.
5. **Core** → **Transform Message** → drag it after the Logger → click it → replace the **Output** script (right of the bottom panel) with:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     "message": "policy executed successfully"
   }
   ```

6. **Ctrl+S**. The canvas shows Listener → Logger → Transform Message.

Tip from class: to copy the app's exact name, right-click the project in **Project Explorer** → **Refactor** → **Rename** → copy the name from the box in the window that opens → **Cancel**.

## 3. Create the API in API Manager (no Exchange spec)

Browser → **API Manager** → **Add API** → **Add new API**. Go through the steps:

| Step | Choice |
|---|---|
| Runtime | **Mule Gateway**, connect to existing application (no proxy), Mule 4 |
| API | **Create new API** (the spec isn't in Exchange) |
| Name | `policies-demo-app` (same as the app) |
| Asset type | **HTTP API** |
| Client provider | **Anypoint** (default) |
| Upstream URL | leave empty (optional) |

→ **Save**. Asset type [HTTP API](#tip "A plain API with no RAML. Policies only look at the HTTP request, so they still work. A full implementation would be a REST API.") is fine without a spec.

Expected: the **API Summary** page opens: `policies-demo-app` (v1), asset `1.0.0`, an **API Instance ID**, status **Unregistered**. Copy the instance ID.

[Client provider](#tip "Who generates consumer client IDs and secrets for Client ID Enforcement. Anypoint by default; Okta or Auth0 if an admin set them up in Access Management.") is usually set up once by admins.

## 4. Add API Autodiscovery

1. Studio → under the canvas, click the **Global Elements** tab → **Create** (button at the right of the list). A window with a search box opens.
2. Type `API Autodiscovery` → select it → **OK**. Its settings window opens:

| Field | Value |
|---|---|
| API ID | `<your-instance-id>` |
| Flow name | the main flow, the one with the HTTP Listener (with APIkit: the flow with the Listener and APIkit Router) |

The ID was [hard-coded today](#tip "Normally it comes from a property file, because each environment has its own API instance and ID.").

3. **OK** → **Ctrl+S**. The Global Elements list now shows the HTTP Listener config and **API Autodiscovery**.
4. **Project Explorer** → right-click the project → **Export**. A window opens with a list of export types: open **Mule** → **Anypoint Studio Project to Mule Deployable Archive** → **Next** → choose where to save the JAR (class: Downloads) → **Finish**.

Other ways to deploy, mentioned only: right-click → **Anypoint Platform** → **Deploy to CloudHub** (needs the Studio login), and a CI/CD pipeline (real projects).

## 5. Deploy to CloudHub 2.0

Browser → **Runtime Manager** → **Deploy Application**. The deploy page opens:

| Field | Value in class |
|---|---|
| Application file | the JAR from Downloads (fix the name if needed) |
| Target | **Shared Space** US East (Ohio), CloudHub 2.0 |
| Java | 8 |
| Replicas | 1 × 0.1 vCores |
| Update strategy | rolling update |
| Release channel | default |
| `mule.env`, `secure.key` | not needed (no environments or encrypted properties in this app) |

The [release channel](#tip "Edge offered 4.8.x, Long Term Support 4.6.x, None lets you pick e.g. 4.4.0. The pipeline sets it in real projects.") default is fine.

## 6. Add the platform client ID and secret

1. Get the values: a second browser tab → **Access Management** → **Business Groups** (left) → click your org → **Settings**. The page shows the Business Group ID, **Client ID**, and **Client Secret** (hidden; click **Show**). These are the [org's credentials](#tip "They let the runtime sign in to API Manager. Not the consumer client IDs from Client ID Enforcement. Developers often get them from colleagues or the pipeline.").
2. Back on the deploy page → **Properties** tab (lower part of the page) → add:

   ```properties
   anypoint.platform.client_id=<your-platform-client-id>
   anypoint.platform.client_secret=<your-platform-client-secret>
   ```

   Use [underscores](#tip "The class typed clientid, and a search result on screen showed clientId. Both are wrong; Day 36 fixed them to client_id and client_secret.").
3. Tick **Protect value** on the secret's row. Its value is then hidden like a password. A protected value [can't be unprotected](#tip "You can only delete it and enter it again, so keep the original somewhere safe.").
4. Switch to **Text view**: the same properties show as plain lines, one per line.
5. Click **Deploy Application**. You go to the app's page; its status shows while it deploys.

Expected (once working, Day 36): status **Running** (green), and in API Manager the API Summary shows **Active**.

## 7. What happened in class

The deployment kept waiting, with no logs. Not finished in class. Tried without success: another student's account, another environment, recreating the API, re-entering the properties, removing Autodiscovery and the Listener config.

Fixed on Day 36:

| Problem | Fix |
|---|---|
| App name same as an Exchange asset | Use a different app name |
| Property keys typed wrong | `anypoint.platform.client_id`, `anypoint.platform.client_secret` |
| Stray digits in the instance ID | Copy the ID exactly |

The name clash is the one to remember: [Exchange asset](#tip "Creating the API in API Manager makes an Exchange asset with that name in the background. CloudHub 2.0 won't deploy an app with the same name as an Exchange asset.") names and app names must differ.

## 8. Call it over HTTPS

On CloudHub 2.0 the public endpoint is [HTTPS](#tip "The shared space's load balancer accepts only HTTPS on 443. The Listener inside the app is still plain HTTP on 8081.") by default. Runtime Manager → click the app → copy its public endpoint → Postman → method **GET** → address bar:

```text
GET https://<your-app-endpoint>.cloudhub.io/policy
```

## 9. Shared space vs private space

Runtime Manager → **Private Spaces** (left menu) → **Create private space** (opened, not created). The page says "Public spaces are shared with other Anypoint Platform customers. Use a private space if your applications need to access external private networks."

| | Shared space | Private space |
|---|---|---|
| Who uses it | other Anypoint customers too | only your organization |
| Load balancer, logs | shared | your own |
| Used for | practice | real organizations |

## 10. The finished XML (Configuration XML tab)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

`policies-demo-appFlow` is Studio's default flow name (assumed; not recorded).

```xml
<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="0.0.0.0" port="8081"/>
</http:listener-config>

<api-gateway:autodiscovery apiId="<your-instance-id>"
                           flowRef="policies-demo-appFlow"
                           doc:name="API Autodiscovery"/>

<flow name="policies-demo-appFlow">
  <http:listener config-ref="HTTP_Listener_config" path="/policy"/>
  <logger level="INFO"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
{ "message": "policy executed successfully" }]]></ee:set-payload>
    </ee:message>
  </ee:transform>
</flow>
```
