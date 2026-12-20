# Day 47 Super steps: Salesforce Create, Upsert, On New / On Modified Object and the Scheduler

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

In Salesforce (browser): the app's tabs (Home, Accounts…) run along the top; the **New** button is at the top right of a list; the gear and profile icons are at the top right of the page.

## 1. The Create flow

Same project and `Salesforce_Config` as Day 46 (your own username, password and token).

1. **Mule Palette** (right) → **Core** → under **Scopes**, drag **Flow** onto an empty part of the canvas, below the Day 46 flow. A new empty flow box appears. Click its blue title bar → **Mule Properties** → **Name**: `salesforce-account-demo`.
2. Fill the flow from left to right, dropping each component on the arrow after the last one:

| Order | Component | Where in the palette | Setting |
|---|---|---|---|
| 1 | HTTP Listener | **HTTP** → **Listener** | Path `/create` |
| 2 | Logger | **Core** → **Logger** | Message, **fx** on: `#[payload]` |
| 3 | Transform Message | **Core** → **Transform Message** | to Salesforce's shape (section 2) |
| 4 | Salesforce **Create** | **Salesforce** → **Create** | section 3 |
| 5 | Transform Message | **Core** → **Transform Message** | result to JSON |
| 6 | Logger | **Core** → **Logger** | `#[payload]` |

The flow box shows six round icons joined by arrows: Listener → Logger → Transform Message → Create → Transform Message → Logger.

## 2. The Transform before Create

Click the first Transform Message. Bottom panel: Input (left), mapping lines (middle), Output script (right). Replace the script with:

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
- Later in class `AccountNumber` was removed (it failed in the Day 46 query): delete that line.

Keep this Transform [separate](#tip "Then a Logger can show exactly what you send. Writing DataWeave inside Records works too, but you can't log it.") from the Create.

## 3. Configure Create

Click the **Create** on the canvas → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Connector configuration | `Salesforce_Config` (pick it from the dropdown) |
| Type | `Account` |
| Records | `#[payload]` (**fx** on) |

If the Type list is empty, [type the API name](#tip "The drop-down fills after a metadata refresh. If it stays empty, type the object's API name.") yourself.

Click the Transform Message after Create and replace its script:

```dataweave
%dw 2.0
output application/json
---
payload
```

**Ctrl+S**.

## 4. Test Create

1. Run: **Project Explorer** (left) → right-click the project → **Run As** → **Mule Application**. If deploy fails with a duplicate "SfdcCreate" error in the **Console** → menu bar → **Project** → **Clean** → confirm, then run again. Wait for `DEPLOYED`.
2. Postman: **POST**, address `http://localhost:8081/create` → **Body** tab → **raw** → **JSON**. Names from class; the numbers are for practice:

   ```json
   [
     { "name": "ABC Company", "accountNumber": "A100", "annualRevenue": "50000" },
     { "name": "DEF Company", "accountNumber": "A101", "annualRevenue": "60000" },
     { "name": "XYZ Company", "accountNumber": "A102", "annualRevenue": "70000" }
   ]
   ```

   → **Send**.

3. Debugger (run with **Debug As** and a breakpoint after the first Transform; bottom panel → **Mule Debugger**): the payload is an **ArrayList** with items 0, 1, 2; expand one and the revenue is a Number.

Expected response (lower half of Postman, status 200):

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

4. Salesforce → **Accounts** tab → list view **All Accounts**: ABC, DEF and XYZ Company are in the list.
5. To see revenue in the list: the list view settings (gear icon above the list, on the right) → **Select fields to display** → move **Annual Revenue** to the shown fields → **Save**. A new column **Annual Revenue** appears.

To create one record, still send an [array of one](#tip "Create takes a list of records, even for a single record.").

## 5. Read the result

Type these in a Logger's **fx** Message after the Create (or check them in the **Mule Debugger**):

| Expression | Gives |
|---|---|
| `payload.successful` | `true` only if all records succeeded |
| `payload.items.successful` | Each record's result, e.g. `[true, true, true]` |
| `payload.items[0].successful` | First record's result |

One failed record makes `payload.successful` [false](#tip "Even when the others were created. Check items to see which one failed."). Branch on these with a **Choice** (**Core** → **Flow Control**) if needed.

## 6. Try the errors

1. In the first Transform, remove `as Number`. Send revenue as strings (class: GHI, HIJ, IJK Company) → all created; Salesforce converted them. [Convert anyway](#tip "Some field types won't accept text. Relying on Salesforce converting it is risky.").
2. Send a revenue too big for its field (Object Manager → Account → Fields & Relationships shows Annual Revenue as **Currency(18)**; class: X, Y, Z Company). Expected in the **Console**:

   ```text
   SALESFORCE:CONNECTIVITY
   Failed to send request to https://<your-org>.my.salesforce.com...
   ```

   Then open the config (**Global Elements** tab under the canvas → double-click `Salesforce_Config`) → **Test Connection** → it passes, so the [problem is the data](#tip "The error type is misleading. If the connection test passes, look at what you sent and ask the Salesforce team to check their logs for the integration user."), not the connection.
3. Send `"annualRevenue": "abcde"` in one record. Expected in that item of the response:

   ```text
   INVALID_TYPE_ON_FIELD_IN_RECORD
   Annual Revenue: invalid number: abcde
   ```

   `payload.successful` is `false`; `payload.items.successful` has one `false`, the others `true`.

## 7. Upsert, Update, Delete

They are in the palette's **Salesforce** group, next to Create. Configured the same way as Create (config, Type, Records). Not built in class; try them yourself.

| Operation | Does |
|---|---|
| Upsert | Updates the record if it exists, else creates it |
| Update | Updates only |
| Delete | Deletes |

Create takes at most [200 records](#tip "More than 200 in one call fails. Split with For Each and a batch size, ask the source to send less, or use the bulk Create Job.") per call.

## 8. On New Object source

1. New flow: **Core** → **Scopes** → drag **Flow** onto the canvas. **Mule Palette** → **Salesforce** → drag **On New Object** into the flow's **Source** (the left end of the flow box, where the Listener goes).
2. Click it → **Mule Properties** → **General**:

   | Field | Value |
   |---|---|
   | Connector configuration | `Salesforce_Config` |
   | Object type | `Account` |
   | Scheduling strategy | **Fixed Frequency** |
   | Frequency | `1000` |
   | Start delay | `0` |
   | Time unit | MILLISECONDS |

   That is [every second](#tip "Class value, to see results fast. Every poll is an API call; real projects poll every few minutes.").

3. Tabs down the left edge → **Advanced** → Reconnection strategy → [**Reconnect Forever**](#tip "On a source nobody waits for a response, so it can keep trying. On Create inside a request, forever would hold the response.").
4. **Core** → drag a **Logger** after it → Message `#[payload]`.
5. **Ctrl+S**, run. Nothing new in Salesforce → nothing happens; the Console stays quiet.
6. Salesforce → **Accounts** → **New** → account `A Company` (class: Hyderabad address) → **Save**. Salesforce shows "Account 'A Company' was created".

Expected: within a second the flow gets the new record in **Java**, all fields (class: 55, including BillingCity, BillingPostalCode, Website, CreatedDate). The Logger prints it in the **Console**.

7. Create D, E and F Company → each arrives [on its own](#tip "One event per record: a single object, not an array.").

## 9. On Modified Object source

1. Another flow (**Core** → **Scopes** → **Flow**) with **On Modified Object** (palette **Salesforce** group) as the source: same config, Object type `Account`, Fixed Frequency, a Logger inside.
2. Salesforce → open **A Company** → **Edit** → Website `acompany.com` → **Save**. Salesforce shows "Your changes are saved".

Expected: the On Modified Object flow's Logger prints the record with all fields in the **Console**. On New Object does [not fire](#tip "An update is not a new record.").

Exercise from class: create an account table in your DB, take 4–5 fields from the new record and insert them.

## 10. Fixed frequency, start delay, cron

These are the **Scheduling strategy** fields on a source's **General** tab (Fixed Frequency or Cron). Fixed frequency examples from class:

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

1. **Mule Palette** → **Core** → under **Endpoints**, drag **Scheduler** into a new flow's source → Scheduling strategy **Cron** → Expression `0 0 10 * * ?` → Time zone `Asia/Kolkata`.
2. Database **Select** (DB 1).
3. Transform Message.
4. Database **Insert** (DB 2).
5. Logger.

The flow box would show: Scheduler → Select → Transform Message → Insert → Logger.

## 12. The finished XML (Create part)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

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
