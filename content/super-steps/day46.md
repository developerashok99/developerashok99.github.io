# Day 46 Super steps: Salesforce trial org, Basic Authentication and a SOQL query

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

Sections 1 to 4 happen in the browser, in Salesforce. Where things are there:

- **Top right** of every Salesforce page: the **gear icon** (setup) and your **profile icon** (round picture).
- **Along the top**, under the Salesforce logo: the app's tabs (Home, Accounts, Leads…). The app's name is at the left end of that row.
- In **Setup**, **Object Manager** is a tab at the top of the page; inside an object, its sections (Details, Fields & Relationships…) are listed down the **left side**.

## 1. Create a free trial org

1. Browser → **developer.salesforce.com** → sign up for a free developer / trial org.
2. You see the **Start your free trial today** form. Fill it: your own name, job title, email, company → submit.
3. Open your mailbox. Open the email **Welcome to Salesforce: Verify your account** → click the **Verify Account** button in it. The mail also holds your org URL and username: keep them.
4. A browser tab opens on the first login → **Change Your Password** page → type a new password, pick a security question and its answer → save.
5. You land on the Lightning home page, with a welcome message and tiles to create your first contact, lead or deal.

The trial lasts [30 days](#tip "No credit card needed. When it expires, sign up again with another email."). The org's own address looks like `https://<your-org>.my.salesforce.com` (in the browser's address bar).

## 2. Look around the org

1. Tabs along the top → **Accounts**. Under the tab's title, the list view dropdown → **All Accounts**. The list is empty in a new org.
2. **New** button (top right of the list) → the **New Account** form opens in a window over the page. Fill **Account Name** ([red means mandatory](#tip "Only the red fields must be filled. Website, Type, Description and the addresses are optional.")) → **Save** (bottom right of the form). The account's own page opens. Class: account `Mahesh`; later edited with a website and Type **Partner**.
3. Open the **Sales** app → **Leads** tab → list view **All Open Leads** (the same dropdown also has My Unread, Recently Viewed, Today's Leads).

## 3. Find object and field names in Object Manager

1. **Gear icon** (top right) → **Advanced Setup**. Setup opens → **Object Manager** tab (top of the page). A list of objects appears (Account, Activity, Address, Asset…), each with Type **Standard Object**.
2. Click **Account** → left side → **Details**: note the object's **API Name**.
3. Left side → **Fields & Relationships**: a table with each field's label, name and data type. Note each field's [Field Name](#tip "Queries use the API name and field name. Labels are only for display and can contain spaces."), not its label.

Fields seen in class (Account): `Name`, `AccountNumber`, `Website`, `Type`, `AnnualRevenue`. A custom object or field ends in `__c`.

## 4. Reset the security token

1. **Profile icon** (top right) → **Settings**.
2. Left side → **My Personal Information** → **Reset My Security Token** → click the **Reset Security Token** button.
3. The page says the token has been sent: it arrives by email. Keep it with your username and password.

The class's org username, password and token are not shown here. Use your own.

## 5. New project and the Query operation

1. Studio → menu bar → **File** → **New** → **Mule Project** → name `salesforce-demo` → **Finish**. The project appears in **Project Explorer** (left) and its empty flow file opens on the canvas.
2. **Mule Palette** (right) → left column → **Add Modules**. The right column lists the modules → drag **Salesforce** into the left column. Studio fetches it (class: version `10.16.7`); **Salesforce** now shows as a group in the left column. Click it: the right column lists its operations (Query, Create, Upsert, Update…).
3. Build the flow on the canvas, left to right (drag each from the palette onto the arrow after the previous one):

   | Component | Where in the palette | Setting (Mule Properties → General) |
   |---|---|---|
   | HTTP Listener | **HTTP** → **Listener** | Path `/sfquery` |
   | Logger | **Core** → **Logger** | Message, **fx** on: `#[payload]` |
   | Salesforce **Query** | **Salesforce** → **Query** | SOQL (section 7) |
   | Transform Message | **Core** → **Transform Message** | to JSON (section 8) |

   The flow box now shows four round icons joined by arrows: Listener → Logger → Query → Transform Message.

## 6. The Salesforce connector configuration

1. Click the **Query** on the canvas. Bottom panel → **Mule Properties** → **General** → **Connector configuration** → click the **+** at the right of that field. A configuration window opens.
2. **Connection** dropdown → [Basic Authentication](#tip "Ask the Salesforce team which connection type they give you. OAuth JWT is common in real projects; Basic Authentication was used in class."). The fields for it appear below:

| Field | Value |
|---|---|
| Username | `<your-org-username>` |
| Password | `<your-password>` |
| Security token | `<your-security-token>` |
| Authorization URL | leave the default (`https://login.salesforce.com/services/Soap/u/…`) |

3. Click **Test Connection** (bottom of the window) → a small window says the test was successful → **OK**. The class first [failed here](#tip "The token was copied wrongly. One wrong character gives a login failure, so copy the whole token again.") and passed after copying the token again.
4. **OK** to close the configuration. The Query's **Connector configuration** now shows `Salesforce_Config`.

At work, put the three values in [property files](#tip "They differ per environment. Organisations usually give MuleSoft its own service account."), one per environment:

```yaml
salesforce:
  username: "<your-org-username>"
  password: "<your-password>"
  token: "<your-security-token>"
```

Other tabs on the config window: General, Connection Pool Config, Security, Advanced. Left at defaults in class.

## 7. Write the SOQL

1. Click the **Query** → **Mule Properties** → **General** → the **Salesforce query** box. First try in class:

   ```sql
   select Name, AccountNumber, Website from Account
   ```

   - List every field: [no `*`](#tip "SOQL does not support select *. Copy the field names from Object Manager.").
   - No `where` → all records.

2. **Ctrl+S**, run the app and send the request (section 9). The request fails, and the error shows in the **Console** (bottom panel). Expected in class:

   ```text
   SALESFORCE:INVALID_INPUT
   No such column 'AccountNumber' on entity 'Account'... append the '__c' after the custom field name
   ```

   `AccountNumber` exists in Object Manager (Fields & Relationships shows it, Text(40)), yet it [still failed](#tip "Often the integration user cannot see the field (field-level security). Ask the Salesforce team to check their side."). The class changed the query to:

   ```sql
   select Name, Website, Type from Account
   ```

## 8. Convert the result to JSON

Click the Transform Message after the Query. The bottom panel shows Input (left), the mapping lines (middle) and the Output script (right). Replace the script with:

```dataweave
%dw 2.0
output application/json
---
payload
```

**Ctrl+S**.

## 9. Test it

1. Run the app: **Project Explorer** (left) → right-click `salesforce-demo` → **Run As** → **Mule Application**. The **Console** prints **BUILD SUCCESS**, then `DEPLOYED`.
2. Postman: method dropdown → **GET**. Address bar: `http://localhost:8081/sfquery` → **Send**.

Expected: `200` at the top right of the response area, and a JSON [array](#tip "A query always returns an array: many records, one record (array of one) or none (empty array).") in the body:

```json
[
  {
    "Id": "...",
    "type": "...",
    "Name": "Mahesh",
    "Website": "...",
    "Type": "Partner"
  }
]
```

The `Id` and `type` keys are [added by Salesforce](#tip "You did not ask for them. Every record comes back with its Id and its object type.") (the class's exact values weren't recorded; yours will differ).

In the debugger (run with **Debug As** → **Mule Application**, a breakpoint after the Query; bottom panel → **Mule Debugger**): payload media type **Java**, a collection of one map, size `1`. The payload is [overwritten](#tip "No target variable is set on the Query, so its result replaces the payload.") by the query result.

3. Add a condition for an account that doesn't exist (class: `Rajesh`; the exact text typed wasn't recorded). Change the **Salesforce query** box to:

   ```sql
   select Name, Website, Type from Account where Name = 'Rajesh'
   ```

   **Ctrl+S** → send again. Expected: size `0` in the debugger, and an empty array `[]` in Postman.

## 10. Quick reference

| Database | Salesforce |
|---|---|
| Table | Object (standard, or custom `__c`) |
| Column | Field |
| Row | Record |
| SELECT | Query (SOQL) |
| INSERT | Create |

Environments mapping drawn in class (check yours with the Salesforce team):

| MuleSoft | Salesforce |
|---|---|
| Dev | Dev |
| SIT | Testing / QA |
| UAT | QA |
| Prod | Prod |

## 11. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<salesforce:sfdc-config name="Salesforce_Config">
  <salesforce:basic-connection
      username="${salesforce.username}"
      password="${salesforce.password}"
      securityToken="${salesforce.token}"/>
</salesforce:sfdc-config>

<flow name="salesforce-demo-flow">
  <http:listener config-ref="HTTP_Listener_config" path="/sfquery"/>
  <logger level="INFO" message="#[payload]"/>
  <salesforce:query config-ref="Salesforce_Config">
    <salesforce:salesforce-query><![CDATA[select Name, Website, Type from Account]]></salesforce:salesforce-query>
  </salesforce:query>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
payload]]></ee:set-payload>
    </ee:message>
  </ee:transform>
</flow>
```
