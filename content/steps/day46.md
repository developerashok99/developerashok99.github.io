# Day 46 Steps: Salesforce trial org, Basic Authentication and a SOQL query

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Create a free trial org

1. Browser → **developer.salesforce.com** → sign up for a free developer / trial org.
2. Fill the **Start your free trial today** form: your own name, job title, email, company.
3. Open the email **Welcome to Salesforce: Verify your account** → **Verify Account**. The mail holds your org URL and username.
4. First login → **Change Your Password** → pick a security question.
5. You land on the Lightning home page.

The trial lasts [30 days](#tip "No credit card needed. When it expires, sign up again with another email."). The org's own address looks like `https://<your-org>.my.salesforce.com`.

## 2. Look around the org

1. **Accounts** → **All Accounts** (empty in a new org).
2. **New** → Account form → fill **Account Name** ([red means mandatory](#tip "Only the red fields must be filled. Website, Type, Description and the addresses are optional.")) → **Save**. Class: account `Mahesh`; later edited with a website and Type **Partner**.
3. **Sales** app → **Leads** → **All Open Leads** (also: My Unread, Recently Viewed, Today's Leads).

## 3. Find object and field names in Object Manager

1. Gear icon → **Advanced Setup** → **Object Manager**.
2. Click **Account** → **Details**: note the object's **API Name**.
3. **Fields & Relationships**: note each field's [Field Name](#tip "Queries use the API name and field name. Labels are only for display and can contain spaces."), not its label.

Fields seen in class (Account): `Name`, `AccountNumber`, `Website`, `Type`, `AnnualRevenue`. A custom object or field ends in `__c`.

## 4. Reset the security token

1. Profile icon → **Settings**.
2. **My Personal Information** → **Reset My Security Token** → **Reset Security Token**.
3. The token arrives by email. Keep it with your username and password.

The class's org username, password and token are not shown here. Use your own.

## 5. New project and the Query operation

1. Studio → new Mule project `salesforce-demo`.
2. Mule Palette → **Add Modules** → **Salesforce** (class: version `10.16.7`).
3. Build the flow:

   | Component | Setting |
   |---|---|
   | HTTP Listener | Path `/sfquery` |
   | Logger | `#[payload]` |
   | Salesforce **Query** | SOQL (section 7) |
   | Transform Message | to JSON (section 8) |

## 6. The Salesforce connector configuration

Query → **Connector configuration** → **+** → Connection: [Basic Authentication](#tip "Ask the Salesforce team which connection type they give you. OAuth JWT is common in real projects; Basic Authentication was used in class.").

| Field | Value |
|---|---|
| Username | `<your-org-username>` |
| Password | `<your-password>` |
| Security token | `<your-security-token>` |
| Authorization URL | leave the default (`https://login.salesforce.com/services/Soap/u/…`) |

Click **Test Connection** → success. The class first [failed here](#tip "The token was copied wrongly. One wrong character gives a login failure, so copy the whole token again.") and passed after copying the token again.

At work, put the three values in [property files](#tip "They differ per environment. Organisations usually give MuleSoft its own service account."), one per environment:

```yaml
salesforce:
  username: "<your-org-username>"
  password: "<your-password>"
  token: "<your-security-token>"
```

Other tabs on the config: General, Connection Pool Config, Security, Advanced. Left at defaults in class.

## 7. Write the SOQL

Query → **Salesforce query**. First try in class:

```sql
select Name, AccountNumber, Website from Account
```

- List every field: [no `*`](#tip "SOQL does not support select *. Copy the field names from Object Manager.").
- No `where` → all records.

Run it. Expected in class:

```text
SALESFORCE:INVALID_INPUT
No such column 'AccountNumber' on entity 'Account'... append the '__c' after the custom field name
```

`AccountNumber` exists in Object Manager, yet it [still failed](#tip "Often the integration user cannot see the field (field-level security). Ask the Salesforce team to check their side."). The class changed the query to:

```sql
select Name, Website, Type from Account
```

## 8. Convert the result to JSON

Transform Message after the Query:

```dataweave
%dw 2.0
output application/json
---
payload
```

## 9. Test it

1. Run the app (console: **BUILD SUCCESS**, deployed).
2. Postman: **GET** `http://localhost:8081/sfquery`.

Expected: `200` and a JSON [array](#tip "A query always returns an array: many records, one record (array of one) or none (empty array)."):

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

In the debugger: payload media type **Java**, a collection of one map, size `1`. The payload is [overwritten](#tip "No target variable is set on the Query, so its result replaces the payload.") by the query result.

3. Add a condition for an account that doesn't exist (class: `Rajesh`; the exact text typed wasn't recorded):

   ```sql
   select Name, Website, Type from Account where Name = 'Rajesh'
   ```

   Expected: size `0`, an empty array `[]`.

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

## 11. The finished XML (Configuration XML tab)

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
