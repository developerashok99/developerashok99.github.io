# Day 53 Super steps: watermarking with the Object Store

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

## 1. The flow to build

New flow `object-store-demo`. When it is done, the flow box on the canvas holds these components from left to right:

```text
Scheduler          fixed frequency, every 5 minutes
  Retrieve         key empWatermark → target variable empWatermark
  Logger
  Database Select  emp_id > watermark
  Logger
  Transform Message
  Store            key empWatermark = max(payload.emp_id)
  Logger
```

In a real project a **Salesforce Create** goes where the records are sent. The class [ran every 5 minutes](#tip "The real requirement was once a day at 8 am. 5 minutes makes it easy to watch.") instead of daily.

## 2. Scheduler

1. **Mule Palette** (right) → **Core** → under the **Endpoints** heading, **Scheduler**. Drag it onto an empty part of the canvas. A new flow box appears with the Scheduler in its **Source** area (left end). Click the flow's blue title bar and rename the flow `object-store-demo` (**Mule Properties** → **Name**).
2. Click the Scheduler → **Mule Properties** → **Scheduling strategy**: **Fixed Frequency** → **Frequency** `5` → **Time unit** **MINUTES**.

## 3. Add the Object Store module

**Mule Palette** → left column → **Add Modules** → find **Object Store** in the right column → drag it into the project (onto the canvas). A new **Object Store** group appears in the palette's left column.

Click it. The right column lists its operations: **Store**, **Retrieve**, Retrieve All, Retrieve All Keys, Contains, Remove, Clear. This use case needs only Store and Retrieve.

## 4. Retrieve with a default value

**Mule Palette** → **Object Store** → drag **Retrieve** to the right of the Scheduler (an arrow joins them). Click it → **Mule Properties**. On the **General** tab:

| Field | Value |
|---|---|
| Key | `empWatermark` |
| Default value | `99` |
| Object store | `Object_store` (next step) |
| Advanced → Target variable | `empWatermark` |

**Target variable** is on the **Advanced** tab (down the left edge of Mule Properties), not on General.

The [default value](#tip "Nothing is stored yet on the very first run. Without a default, Retrieve fails with OS:KEY_NOT_FOUND.") covers the first run. The target variable has the [same name as the key](#tip "Easier to remember. The target keeps the value in vars.empWatermark instead of replacing the payload.").

The Deep dive tab suggests typing the default as `#[99]` so it is a number, the same type the Store saves later.

## 5. The Object Store configuration

1. Retrieve → **General** → **Object store** field → click the **+** at its right end (or, under the canvas, **Global Elements** tab → **Create** → Object Store). The Object Store configuration window opens:

| Field | Value |
|---|---|
| Name | `Object_store` |
| Persistent | **Checked** (the default) |
| Max entries | Empty |
| Entry TTL (+ unit) | Empty |
| Expiration interval (+ unit) | Empty / default |

2. **OK**. The **Object store** field of Retrieve now shows `Object_store`. Under the canvas, the **Global Elements** tab lists it next to your Database Config.

Keep it [persistent](#tip "Unchecked makes it transient: values are lost on restart. A watermark must survive restarts."). The class left the expiry settings alone because [a watermark must not expire](#tip "Empty Entry TTL means no expiry on your own runtime. The class's 'around 30 days' is the CloudHub Object Store v2 limit, not a default.").

What the expiry fields mean, if you set them (example only, not used for a watermark):

| Entry TTL | Expiration interval | Effect |
|---|---|---|
| 1 hour | 30 minutes | Expired values removed within 30 minutes |
| 1 hour | 2 hours | Stored 10:00, expires 11:00, removed at the 12:00 check |

Keep the [interval shorter than the TTL](#tip "The interval is how often a background check deletes expired values. An expired value can linger up to one interval.").

## 6. Logger after Retrieve

**Mule Palette** → **Core** → **Logger** → drag it to the right of Retrieve. Click it → **Message**: **fx** on → (for practice):

```dataweave
#["Watermark: " ++ (vars.empWatermark as String)]
```

## 7. Database Select using the watermark

1. **Mule Palette** → **Database** group (left column; added on earlier days) → drag **Select** to the right of the Logger. Click it → **Mule Properties** → **Connector configuration**: the `muledb` MySQL config from earlier days.
2. **SQL Query Text** box:

```sql
select * from EMPLOYEES_INFO where emp_id > :emp_id
```

3. **Input parameters** box (below the query):

```dataweave
#[{ emp_id: vars.empWatermark }]
```

4. Add a Logger after it (**Core** → **Logger**; for practice: `#[payload]`).

## 8. Transform Message

**Mule Palette** → **Core** → drag **Transform Message** after that Logger. The class's mapping wasn't recorded; this is where the records are shaped for Salesforce.

## 9. Store the new maximum

1. **Mule Palette** → **Object Store** → drag **Store** to the right of the Transform Message. Click it → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Key | `empWatermark` |
| Value | `#[max(payload.emp_id)]` |
| Object store | `Object_store` |

2. Use the [same key](#tip "Storing under the same key overwrites the old value, for example 99 → 106.") as Retrieve. **Object store**: pick `Object_store` from the dropdown (don't press + again).
3. Add a last Logger (for practice: `#["Stored watermark"]`). **Ctrl+S**.

The watermark column must be [incremental](#tip "An auto-increment ID or serial number. Gaps are fine; it must only grow.").

## 10. Run it in debug

1. **MySQL Workbench** → your local instance → in a query tab, type and run (the lightning-bolt button):

```sql
use muledb;
select count(*) from EMPLOYEES_INFO;
```

The result grid below shows the count. Class: **38** rows.

2. On the canvas, right-click **Retrieve** → **Add breakpoint** (a red dot appears on it). **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED`, then for the Scheduler to fire. Studio stops at Retrieve.
3. Step through (**F6**, or the step button in the debugger toolbar) and watch the **Mule Debugger** tab (bottom panel): `vars.empWatermark` after Retrieve, the list of records after Select (emp_salary, emp_status, emp_name, emp_designation, emp_id). What the class saw:

| Step | Value |
|---|---|
| Retrieved watermark | **120**, not 99 |
| Rows from Select | **17** (IDs up to 1009) |
| Stored watermark | **1009** |
| Next Scheduler run | Retrieve shows **1009** |

It was [120, not 99](#tip "The store is persistent, so a value stored by an earlier run survived stopping and redeploying the app.").

To check the row count yourself, run the job's own condition in MySQL Workbench:

```sql
select count(*) from EMPLOYEES_INFO where emp_id > 120;
```

## 11. The error when nothing is new

The second run found nothing above 1009. The **Console** showed an error on the Store:

```text
You called the function 'max' with these arguments:
  1: Null (null)
But it expects arguments of these types:
  1: Array
```

`payload` was empty, so `payload.emp_id` was null.

## 12. Fix it with a Choice

1. **Mule Palette** → **Core** → under **Flow Control**, **Choice**. Drag it to the right of the Transform Message. On the canvas it shows two lanes: **When** and **Default**.
2. Drag the Store and its Logger into the **When** lane.
3. Click the Choice → **Mule Properties** → the **When** row → **Expression** (as typed in class):

```dataweave
#[sizeOf(payload) > 0]
```

The class said [isEmpty is better](#tip "sizeOf loads the whole payload to count it. isEmpty only checks whether there is anything."):

```dataweave
#[not isEmpty(payload)]
```

4. **Mule Palette** → **Core** → **Logger** → drag it into the **Default** lane → **Message** `no data`.

The finished Choice on the canvas:

```text
Choice
  when  #[sizeOf(payload) > 0]
      (Salesforce Create)
      Store  empWatermark = max(payload.emp_id)
      Logger
  default
      Logger  "no data"
```

5. **Ctrl+S**, run again and watch the **Console** every 5 minutes: either a new watermark or `no data`.

## 13. Homework: the access-token use case

Build Day 52's token flow with a **transient** store: **Global Elements** tab → double-click `Object_store` (or make a new one) → **uncheck Persistent** → **OK**. Stop and redeploy: the value is gone and a fresh token is fetched.

## 14. The finished XML (key parts)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<os:object-store name="Object_store" persistent="true"/>

<flow name="object-store-demo">
  <scheduler>
    <scheduling-strategy>
      <fixed-frequency frequency="5" timeUnit="MINUTES"/>
    </scheduling-strategy>
  </scheduler>

  <os:retrieve key="empWatermark" objectStore="Object_store" target="empWatermark">
    <os:default-value>#[99]</os:default-value>
  </os:retrieve>

  <db:select config-ref="Database_Config">
    <db:sql>select * from EMPLOYEES_INFO where emp_id > :emp_id</db:sql>
    <db:input-parameters>#[{ emp_id: vars.empWatermark }]</db:input-parameters>
  </db:select>

  <choice>
    <when expression="#[not isEmpty(payload)]">
      <!-- Salesforce Create goes here -->
      <os:store key="empWatermark" objectStore="Object_store">
        <os:value>#[max(payload.emp_id)]</os:value>
      </os:store>
    </when>
    <otherwise>
      <logger level="INFO" message="no data"/>
    </otherwise>
  </choice>
</flow>
```
