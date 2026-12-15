# Day 53 Steps: watermarking with the Object Store

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. The flow to build

New flow `object-store-demo`:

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

1. Drag **Scheduler** into the source area.
2. Scheduling strategy: **Fixed Frequency** → Frequency `5` → Time unit **MINUTES**.

## 3. Add the Object Store module

Mule Palette → **Add Modules** → **Object Store** → drag it into the project.

Operations you'll see: **Store**, **Retrieve**, Retrieve All, Retrieve All Keys, Contains, Remove, Clear. This use case needs only Store and Retrieve.

## 4. Retrieve with a default value

Drag **Object Store → Retrieve** after the Scheduler:

| Field | Value |
|---|---|
| Key | `empWatermark` |
| Default value | `99` |
| Object store | `Object_store` (next step) |
| Advanced → Target variable | `empWatermark` |

The [default value](#tip "Nothing is stored yet on the very first run. Without a default, Retrieve fails with OS:KEY_NOT_FOUND.") covers the first run. The target variable has the [same name as the key](#tip "Easier to remember. The target keeps the value in vars.empWatermark instead of replacing the payload.").

The Deep dive tab suggests typing the default as `#[99]` so it is a number, the same type the Store saves later.

## 5. The Object Store configuration

Retrieve → Object store → **+** (or Global Elements → **Create** → Object Store):

| Field | Value |
|---|---|
| Name | `Object_store` |
| Persistent | **Checked** (the default) |
| Max entries | Empty |
| Entry TTL (+ unit) | Empty |
| Expiration interval (+ unit) | Empty / default |

Keep it [persistent](#tip "Unchecked makes it transient: values are lost on restart. A watermark must survive restarts."). The class left the expiry settings alone because [a watermark must not expire](#tip "Empty Entry TTL means no expiry on your own runtime. The class's 'around 30 days' is the CloudHub Object Store v2 limit, not a default.").

What the expiry fields mean, if you set them (example only, not used for a watermark):

| Entry TTL | Expiration interval | Effect |
|---|---|---|
| 1 hour | 30 minutes | Expired values removed within 30 minutes |
| 1 hour | 2 hours | Stored 10:00, expires 11:00, removed at the 12:00 check |

Keep the [interval shorter than the TTL](#tip "The interval is how often a background check deletes expired values. An expired value can linger up to one interval.").

## 6. Logger after Retrieve

Logger → Message (for practice):

```dataweave
#["Watermark: " ++ (vars.empWatermark as String)]
```

## 7. Database Select using the watermark

Drag **Database → Select** (the `muledb` MySQL config from earlier days):

```sql
select * from EMPLOYEES_INFO where emp_id > :emp_id
```

Input parameters:

```dataweave
#[{ emp_id: vars.empWatermark }]
```

Add a Logger after it (for practice: `#[payload]`).

## 8. Transform Message

A **Transform Message** after the Select. The class's mapping wasn't recorded; this is where the records are shaped for Salesforce.

## 9. Store the new maximum

Drag **Object Store → Store** at the end:

| Field | Value |
|---|---|
| Key | `empWatermark` |
| Value | `#[max(payload.emp_id)]` |
| Object store | `Object_store` |

Use the [same key](#tip "Storing under the same key overwrites the old value, for example 99 → 106.") as Retrieve. Add a last Logger (for practice: `#["Stored watermark"]`).

The watermark column must be [incremental](#tip "An auto-increment ID or serial number. Gaps are fine; it must only grow.").

## 10. Run it in debug

1. MySQL Workbench → check the table:

```sql
use muledb;
select count(*) from EMPLOYEES_INFO;
```

Class: **38** rows.

2. Breakpoint on Retrieve → **Debug** the project → wait for the Scheduler.
3. What the class saw:

| Step | Value |
|---|---|
| Retrieved watermark | **120**, not 99 |
| Rows from Select | **17** (IDs up to 1009) |
| Stored watermark | **1009** |
| Next Scheduler run | Retrieve shows **1009** |

It was [120, not 99](#tip "The store is persistent, so a value stored by an earlier run survived stopping and redeploying the app.").

To check the row count yourself, use the job's own condition:

```sql
select count(*) from EMPLOYEES_INFO where emp_id > 120;
```

## 11. The error when nothing is new

The second run found nothing above 1009. Error on the Store:

```text
You called the function 'max' with these arguments:
  1: Null (null)
But it expects arguments of these types:
  1: Array
```

`payload` was empty, so `payload.emp_id` was null.

## 12. Fix it with a Choice

1. Drag a **Choice** after the Transform Message.
2. Move the Store and its Logger into the **When** branch.
3. When → expression (as typed in class):

```dataweave
#[sizeOf(payload) > 0]
```

The class said [isEmpty is better](#tip "sizeOf loads the whole payload to count it. isEmpty only checks whether there is anything."):

```dataweave
#[not isEmpty(payload)]
```

4. **Default** branch → Logger → Message `no data`.

```text
Choice
  when  #[sizeOf(payload) > 0]
      (Salesforce Create)
      Store  empWatermark = max(payload.emp_id)
      Logger
  default
      Logger  "no data"
```

5. Run again and watch the logs every 5 minutes: either a new watermark or `no data`.

## 13. Homework: the access-token use case

Build Day 52's token flow with a **transient** store: Object Store config → **uncheck Persistent**. Stop and redeploy: the value is gone and a fresh token is fetched.

## 14. The finished XML (key parts)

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
