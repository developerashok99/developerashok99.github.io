# Day 35 Steps: API instance, Autodiscovery and deploying to CloudHub 2.0

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. The four steps for every policy

```text
1. Publish the API spec to Exchange            (skipped today: Create new API instead)
2. Create the API in API Manager               → API instance ID
3. Add API Autodiscovery with that ID          → points at the main flow
4. Deploy to Runtime Manager                   → API Manager shows Active
```

## 2. Build a small policies-demo-app

A [dummy app](#tip "The HR project still pointed at assets in the old, expired Anypoint account, so it could not deploy to the new one.") with no RAML and no APIkit Router.

1. Studio → **File** → **New** → **Mule Project** → name `policies-demo-app`.
2. Drag in an **HTTP Listener** → new connector config (`0.0.0.0`, port `8081`) → Path: `/policy` ([for practice](#tip "The path was not recorded today. Day 36's rebuilt app used /policy.")).
3. Add a **Logger**.
4. Add a **Transform Message** → payload:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     "message": "policy executed successfully"
   }
   ```

Tip from class: to copy the app's exact name, right-click the project → **Refactor** → **Rename** → copy the name from the dialog → **Cancel**.

## 3. Create the API in API Manager (no Exchange spec)

**API Manager** → **Add API** → **Add new API**:

| Step | Choice |
|---|---|
| Runtime | **Mule Gateway**, connect to existing application (no proxy), Mule 4 |
| API | **Create new API** (the spec isn't in Exchange) |
| Name | `policies-demo-app` (same as the app) |
| Asset type | **HTTP API** |
| Client provider | **Anypoint** (default) |
| Upstream URL | leave empty (optional) |

→ **Save**. Asset type [HTTP API](#tip "A plain API with no RAML. Policies only look at the HTTP request, so they still work. A full implementation would be a REST API.") is fine without a spec.

Expected: API Summary: `policies-demo-app` (v1), asset `1.0.0`, an **API Instance ID**, status **Unregistered**.

[Client provider](#tip "Who generates consumer client IDs and secrets for Client ID Enforcement. Anypoint by default; Okta or Auth0 if an admin set them up in Access Management.") is usually set up once by admins.

## 4. Add API Autodiscovery

1. **Global Elements** → **Create** → **API Autodiscovery** → OK.

| Field | Value |
|---|---|
| API ID | `<your-instance-id>` |
| Flow name | the main flow, the one with the HTTP Listener (with APIkit: the flow with the Listener and APIkit Router) |

The ID was [hard-coded today](#tip "Normally it comes from a property file, because each environment has its own API instance and ID.").

2. Global Elements now shows the HTTP Listener config and **API Autodiscovery**.
3. Right-click the project → **Export** → **Mule** → **Anypoint Studio Project to Mule Deployable Archive** → save the JAR (class: Downloads).

Other ways to deploy, mentioned only: right-click → **Anypoint Platform** → **Deploy to CloudHub** (needs the Studio login), and a CI/CD pipeline (real projects).

## 5. Deploy to CloudHub 2.0

**Runtime Manager** → **Deploy Application**:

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

1. Get the values: **Access Management** → **Business Groups** → your org → **Settings** → **Client ID**, **Client Secret** (**Show**). These are the [org's credentials](#tip "They let the runtime sign in to API Manager. Not the consumer client IDs from Client ID Enforcement. Developers often get them from colleagues or the pipeline.").
2. Deploy Application → **Properties** tab:

   ```properties
   anypoint.platform.client_id=<your-platform-client-id>
   anypoint.platform.client_secret=<your-platform-client-secret>
   ```

   Use [underscores](#tip "The class typed clientid, and a search result on screen showed clientId. Both are wrong; Day 36 fixed them to client_id and client_secret.").
3. Tick **Protect value** on the secret. A protected value [can't be unprotected](#tip "You can only delete it and enter it again, so keep the original somewhere safe.").
4. **Text view** shows the same properties as plain lines.
5. **Deploy Application**.

Expected (once working, Day 36): status **Running**, and API Manager shows the API as **Active**.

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

On CloudHub 2.0 the public endpoint is [HTTPS](#tip "The shared space's load balancer accepts only HTTPS on 443. The Listener inside the app is still plain HTTP on 8081.") by default:

```text
GET https://<your-app-endpoint>.cloudhub.io/policy
```

## 9. Shared space vs private space

Runtime Manager → **Private Spaces** → **Create private space** (opened, not created):

| | Shared space | Private space |
|---|---|---|
| Who uses it | other Anypoint customers too | only your organization |
| Load balancer, logs | shared | your own |
| Used for | practice | real organizations |

## 10. The finished XML (Configuration XML tab)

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
