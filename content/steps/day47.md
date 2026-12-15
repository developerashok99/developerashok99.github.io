# Day 47 Steps: Salesforce Create, Upsert, On New / On Modified Object and the Scheduler

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. The Create flow

New flow `salesforce-account-demo` (same project and `Salesforce_Config` as Day 46; your own username, password and token):

| Order | Component | Setting |
|---|---|---|
| 1 | HTTP Listener | Path `/create` |
| 2 | Logger | `#[payload]` |
| 3 | Transform Message | to Salesforce's shape (section 2) |
| 4 | Salesforce **Create** | section 3 |
| 5 | Transform Message | result to JSON |
| 6 | Logger | `#[payload]` |

## 2. The Transform before Create

```dataweave
%dw 2.0
output application/java
---
payload map ((item, index) -> {
  Name: item.name,
  AccountNumber: item.accountNumber,
  AnnualRevenue: item.annualRevenue as Number
})
```

- Left side: Salesforce [field names](#tip "Copy them from the mapping sheet or Object Manager, with the exact capitals."); right side: your input.
- [`output application/java`](#tip "With JSON, dates travel as text and can clash with Salesforce's date fields. The class's practice: always send Java to Create.").
- [`as Number`](#tip "annualRevenue arrives as a string; Salesforce expects a number. Fix type clashes before sending.") on the revenue.
- Later in class `AccountNumber` was removed (it failed in the Day 46 query).

Keep this Transform [separate](#tip "Then a Logger can show exactly what you send. Writing DataWeave inside Records works too, but you can't log it.") from the Create.

## 3. Configure Create

| Field | Value |
|---|---|
| Connector configuration | `Salesforce_Config` |
| Type | `Account` |
| Records | `#[payload]` |

If the Type list is empty, [type the API name](#tip "The drop-down fills after a metadata refresh. If it stays empty, type the object's API name.") yourself.

Transform after Create:

```dataweave
%dw 2.0
output application/json
---
payload
```

## 4. Test Create

1. If deploy fails with a duplicate "SfdcCreate" error → **Project** → **Clean**, then run again.
2. Postman: **POST** `http://localhost:8081/create`, body raw JSON. Names from class; the numbers are for practice:

   ```json
   [
     { "name": "ABC Company", "accountNumber": "A100", "annualRevenue": "50000" },
     { "name": "DEF Company", "accountNumber": "A101", "annualRevenue": "60000" },
     { "name": "XYZ Company", "accountNumber": "A102", "annualRevenue": "70000" }
   ]
   ```

3. Debugger after the Transform: an **ArrayList** with items 0, 1, 2; revenue is a Number.

Expected response:

```json
{
  "items": [
    { "id": "...", "success": true, "statusCode": "...", "successful": true },
    { ... },
    { ... }
  ],
  "successful": true
}
```

4. Salesforce → **Accounts** → **All Accounts**: ABC, DEF and XYZ Company are there.
5. To see revenue in the list: list view settings → **Select fields to display** → add **Annual Revenue**.

To create one record, still send an [array of one](#tip "Create takes a list of records, even for a single record.").

## 5. Read the result

| Expression | Gives |
|---|---|
| `payload.successful` | `true` only if all records succeeded |
| `payload.items.successful` | Each record's result, e.g. `[true, true, true]` |
| `payload.items[0].successful` | First record's result |

One failed record makes `payload.successful` [false](#tip "Even when the others were created. Check items to see which one failed."). Branch on these with a **Choice** if needed.

## 6. Try the errors

1. Send revenue as strings without `as Number` (class: GHI, HIJ, IJK Company) → all created; Salesforce converted them. [Convert anyway](#tip "Some field types won't accept text. Relying on Salesforce converting it is risky.").
2. Send a revenue too big for its field (Annual Revenue is **Currency(18)**; class: X, Y, Z Company). Expected:

   ```text
   SALESFORCE:CONNECTIVITY
   Failed to send request to https://<your-org>.my.salesforce.com...
   ```

   Then click **Test Connection** on the config → it passes, so the [problem is the data](#tip "The error type is misleading. If the connection test passes, look at what you sent and ask the Salesforce team to check their logs for the integration user."), not the connection.
3. Send `"annualRevenue": "abcde"` in one record. Expected in that item:

   ```text
   INVALID_TYPE_ON_FIELD_IN_RECORD
   Annual Revenue: invalid number: abcde
   ```

   `payload.successful` is `false`; `payload.items.successful` has one `false`, the others `true`.

## 7. Upsert, Update, Delete

Configured the same way as Create (config, Type, Records). Not built in class; try them yourself.

| Operation | Does |
|---|---|
| Upsert | Updates the record if it exists, else creates it |
| Update | Updates only |
| Delete | Deletes |

Create takes at most [200 records](#tip "More than 200 in one call fails. Split with For Each and a batch size, ask the source to send less, or use the bulk Create Job.") per call.

## 8. On New Object source

1. New flow. Mule Palette → **Salesforce** → drag **On New Object** into the flow's **Source** (where the Listener goes).
2. Settings:

   | Field | Value |
   |---|---|
   | Connector configuration | `Salesforce_Config` |
   | Object type | `Account` |
   | Scheduling strategy | **Fixed Frequency** |
   | Frequency | `1000` |
   | Start delay | `0` |
   | Time unit | MILLISECONDS |

   That is [every second](#tip "Class value, to see results fast. Every poll is an API call; real projects poll every few minutes.").

3. **Advanced** → Reconnection strategy → [**Reconnect Forever**](#tip "On a source nobody waits for a response, so it can keep trying. On Create inside a request, forever would hold the response.").
4. Add a **Logger** `#[payload]`.
5. Run. Nothing new in Salesforce → nothing happens.
6. Salesforce → **New** account `A Company` (class: Hyderabad address) → **Save**.

Expected: the flow gets the new record in **Java**, all fields (class: 55, including BillingCity, BillingPostalCode, Website, CreatedDate).

7. Create D, E and F Company → each arrives [on its own](#tip "One event per record: a single object, not an array.").

## 9. On Modified Object source

1. Another flow with **On Modified Object** as the source: same config, Object type `Account`, Fixed Frequency, Logger inside.
2. Salesforce → open **A Company** → **Edit** → Website `acompany.com` → **Save** ("Your changes are saved").

Expected: the On Modified Object flow gets the record with all fields. On New Object does [not fire](#tip "An update is not a new record.").

Exercise from class: create an account table in your DB, take 4–5 fields from the new record and insert them.

## 10. Fixed frequency, start delay, cron

Fixed frequency examples from class:

| Setting | Deployed 10:00 → runs at |
|---|---|
| Frequency 5, unit HOURS | 10:00, 15:00, 20:00, 01:00 |
| Same, start delay 1 hour | 11:00, 16:00, 21:00, 02:00 |

Cron fields, in order: seconds, minutes, hours, day of month, month, day of week, year (optional).

| Cron | Runs |
|---|---|
| `0/15 * * * * ?` | Every 15 seconds |
| `0 15 10 ? * *` | 10:15 every day |
| `0 15 10 * * ? 2019` | 10:15 every day in 2019 only |
| `0 0 20 * * ?` | 20:00 (8 PM) every day |

Set the **Time zone** on the cron: India is [`Asia/Kolkata`](#tip "On CloudHub the Scheduler uses UTC in every region unless you set a time zone; on your own server, the machine's time zone.").

## 11. The Scheduler component

Shown, not built: a flow with no Salesforce at all, e.g. every day at 10, copy DB 1 to DB 2.

1. **Scheduler** (Core) → Scheduling strategy **Cron** → Expression `0 0 10 * * ?` → Time zone `Asia/Kolkata`.
2. Database **Select** (DB 1).
3. Transform Message.
4. Database **Insert** (DB 2).
5. Logger.

## 12. The finished XML (Create part)

```xml
<flow name="salesforce-account-demo">
  <http:listener config-ref="HTTP_Listener_config" path="/create"/>
  <logger level="INFO" message="#[payload]"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/java
---
payload map ((item, index) -> {
  Name: item.name,
  AnnualRevenue: item.annualRevenue as Number
})]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <salesforce:create config-ref="Salesforce_Config" type="Account"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
payload]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <logger level="INFO" message="#[payload]"/>
</flow>

<flow name="daily-scheduler-flow">
  <scheduler>
    <scheduling-strategy>
      <cron expression="0 0 10 * * ?" timeZone="Asia/Kolkata"/>
    </scheduling-strategy>
  </scheduler>
  <!-- DB select, Transform, DB insert, Logger -->
</flow>
```
