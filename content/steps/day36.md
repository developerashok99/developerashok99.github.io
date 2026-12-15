# Day 36 Steps: fixing the CloudHub 2.0 deployment, Basic Authentication and Client ID Enforcement

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Fix the Day 35 deployment

Three things were corrected:

| What | Wrong | Right |
|---|---|---|
| Property keys | `anypoint.platform.clientid` | `anypoint.platform.client_id`, `anypoint.platform.client_secret` |
| Instance ID in API Autodiscovery | had stray digits | copy it again from API Manager |
| App name | same as the API's Exchange asset | a new name, with a matching `artifactId` |

The [name clash](#tip "CloudHub 2.0 will not deploy an app with the same name as an Exchange asset. Create new API in API Manager had made an asset with that name. This is what made the deployment hang.") is the one that made the deployment hang.

## 2. Rename the project and its artifactId

1. Right-click the project → **Refactor** → **Rename** → new name.
2. Open `pom.xml` → change `<artifactId>` to the [same new name](#tip "Rename changes the project name and the pom's name tag, but not the artifactId. You must edit it yourself.").
3. Save.

Class suggestion: keep the artifactId and the application name the same.

## 3. See the artifactId clash (demo)

1. Import the same JAR again → rename the project to `…-1`.
2. Both projects get red marks: `Conflicting Maven coordinates with other projects`.
3. In one `pom.xml`, change `<artifactId>` → save. The error disappears.

## 4. Build a fresh app: policies-demo-api

1. New Mule project `policies-demo-api`, one flow:

   | Component | Value |
   |---|---|
   | HTTP Listener | path `/policy` |
   | Logger | `policy demo flow started` |
   | Transform Message | `{"message": "policy tested successfully"}` |
   | Logger | `policy demo flow ended` |

2. Transform Message payload:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     message: "policy tested successfully"
   }
   ```

3. **API Manager** → **Add API** → **Create new API** → same name `policies-demo-api` → copy the new **API instance ID**. Status: **Unregistered**.
4. Studio → **Global Elements** → **Create** → **API Autodiscovery** → API ID: `<your-api-instance-id>` → Flow name: the main flow.
5. **Export** the JAR (Downloads → replace the old one).

## 5. Deploy to CloudHub 2.0

1. **Runtime Manager** → **Deploy application** → upload the JAR → target: the [shared space](#tip "The class used the shared space. A private space is faster but is a paid option.").
2. **Properties** tab → text view:

   ```properties
   anypoint.platform.client_id=<your-org-client-id>
   anypoint.platform.client_secret=<your-org-client-secret>
   ```

3. Deployment strategy: [Rolling update](#tip "The old version keeps serving until the new one is up, so no gap. Recreate kills the running app first, so consumers get errors while it redeploys.") (the usual choice; in real projects the CI/CD pipeline sets it).
4. **Deploy**. Logs: ignore warnings, look for errors. Wait for **Running** (green).

Expected: the logs show API autodiscovery for your instance ID, and API Manager shows the API as **Active**.

## 6. Test before any policy

1. Runtime Manager → the application → copy the **public endpoint** ([HTTPS](#tip "CloudHub 2.0 gives an HTTPS endpoint by default.")).
2. Postman: **GET** `https://<your-app-endpoint>/policy`

Expected:

```json
{ "message": "policy tested successfully" }
```

## 7. Apply Basic Authentication – Simple

1. API Manager → `policies-demo-api` → **Policies** → **Add policy** → search `basic` → **Basic Authentication – Simple** ([not the LDAP one](#tip "There is also an LDAP variant. The class used Simple: one username and password stored in the policy.")).
2. Values:

   | Field | Value |
   |---|---|
   | User Name | `<your-username>` |
   | User Password | `<your-password>` |
   | Advanced options | Apply to all API methods & resources |

3. **Apply**. Wait 1–2 minutes.

Keep [all methods](#tip "If you pick specific methods or resources, the others stay open.") for this practice.

Expected in Runtime Manager logs: `Applied policy http-basic-authentication … to API policies-demo-api (<your-api-instance-id>)`.

## 8. Test Basic Authentication

Postman → **Authorization** → **Basic Auth**:

| Request | Expected |
|---|---|
| Right username and password | `200` `policy tested successfully` |
| Wrong password | `401` `{"error": "Authentication Attempt Failed"}` |
| No credentials | `401` |

A 401 leaves [nothing in the app's logs](#tip "The gateway rejects the request before it reaches the flow, so no logger runs.").

## 9. Send the Authorization header by hand

Postman's Basic Auth sends this header:

```text
Authorization: Basic <Base64 of username:password>
```

1. Base64-encode `username:password`.
2. **Headers** → `Authorization` → `Basic ` + the encoded text.

| Test | Result in class |
|---|---|
| Header name `authorization` (lower case) | Works |
| Header name misspelt (`authorizatio`) | 401 |
| Prefix `basic` (lower case) | 401 |

Always [write `Basic`](#tip "The HTTP standard says the scheme is case-insensitive, but the gateway rejected lower case in class.") with a capital B.

If both the Authorization tab and a manual header are set, the [header gets overwritten](#tip "Postman's Authorization tab writes its own Authorization header over yours.").

## 10. Get a client ID and secret (Request access)

1. **Exchange** → `policies-demo-api` → **Request access** (sometimes under the three-dots menu).
2. **API instance**: the Sandbox instance (your instance ID).
3. **Create new application** → name `consumer-1` → defaults.
4. Expected: `Your request has been received and approved`, with a client ID and client secret.
5. Repeat for `consumer-2`: it gets [its own pair](#tip "Each consumer gets its own client ID and secret, so you know who called and can cut off just one.").

Check:

1. API Manager → the API → **Contracts** → `consumer-1` **Approved** ([automatic approval](#tip "With manual approval the contract stays pending until someone approves it.") here). Expanding it shows the client ID, not the secret.
2. The secret: **Exchange** → **My applications** → the application → client ID and client secret.

## 11. Apply Client ID Enforcement (basic header)

1. API Manager → **Policies** → `Basic Authentication – Simple` → three dots → untick **enable** ([disable](#tip "A disabled policy stays listed but is not applied. Remove policy deletes it.")).
2. **Add policy** → **Client ID Enforcement** → Credentials origin: **HTTP Basic Authentication Header** → **Apply**.
3. Postman → **Basic Auth** → Username: `<consumer-1-client-id>`, Password: `<consumer-1-client-secret>`.

Expected: `200` `policy tested successfully`.

## 12. Switch to custom headers

1. Client ID Enforcement → **Edit configuration** → Credentials origin: **Custom Expression**. Defaults:

   ```dataweave
   #[attributes.headers['client_id']]
   #[attributes.headers['client_secret']]
   ```

2. Demo: rename them to `c_id` and `c_secret`:

   ```dataweave
   #[attributes.headers['c_id']]
   #[attributes.headers['c_secret']]
   ```

3. Postman → **Headers**: `c_id` = `<consumer-1-client-id>`, `c_secret` = `<consumer-1-client-secret>`.

| Request | Expected |
|---|---|
| `c_id` / `c_secret` with consumer-1's values | `200` |
| No client headers, or Authorization header only | `401` `Invalid Client` |
| Old names `client_id` / `client_secret` | `401` |
| consumer-2's own pair | `200` |

The header [names must match](#tip "Consumers must send exactly the header names in the expression. Share them in a cURL or Postman collection.").

Class suggestion: keep the defaults `client_id` / `client_secret`; the rename only showed it can be changed.

## 13. The finished app (Configuration XML)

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
