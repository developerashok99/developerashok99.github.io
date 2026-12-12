# Day 53 Deep dive: watermarking that never skips or repeats a record

> **How this page differs from the other notes.** The super-detailed notes record the class: the flow, the configuration screen, the run in the debugger and the `max(null)` error. This page explains the topic: what a watermark **promises**, why the order of the steps decides whether a failure loses records or repeats them, and what the TTL settings really do. It also covers what the class didn't: the demo's numbers checked and corrected, failure in the middle of a run, the traps of ID and timestamp watermarks, and MySQL on Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day53.md). The theory is in the [Day 52 Deep dive](../deep-dive/day52.md).

## 1. The problem in one minute

Every five minutes a job copies new employees from a database into Salesforce. It works for a week. Then one Tuesday Salesforce rejects a call at 14:05 because of a timeout. What should happen at 14:10?

- If the job **forgot** where it was, it sends all 3,000 employees again, and Salesforce either creates duplicates or rejects them all as already existing.
- If the job **moved on anyway**, the employees from the failed call are never sent, and nobody notices until payroll asks why a new hire isn't in Salesforce.
- What you want: the job tries the same employees again, and the ones that did make it through aren't duplicated.

The watermark is how the job remembers. Getting that third outcome depends on **when** you move it.

## 2. The idea that makes everything else make sense

A watermark is a promise: **"everything up to this value is done."** So you may only move it after the work up to that value has actually succeeded.

```mermaid
sequenceDiagram
  participant S as Scheduler
  participant OS as Object Store
  participant DB as Database
  participant SF as Salesforce
  S->>OS: Retrieve watermark (default 99)
  S->>DB: Select rows above watermark
  S->>SF: Create or upsert those rows
  S->>OS: Store max ID of those rows
```

What follows from it:

- **A failure before the Store repeats work; it never loses it.** If Salesforce fails at the third arrow, the fourth never runs, the watermark stays where it was, and the next run selects the same rows again. That is the safe direction.
- **Swap the last two steps and failures lose data.** Store first, then Salesforce fails: the watermark already says "done", and those rows are never selected again.
- **"Repeat" means the target must accept repeats.** If 10 of 17 records were created before the failure, the next run sends those 10 again. With a plain Create, that means duplicates or "already exists" errors. With an **upsert** on a unique key (§7.1), the second attempt just updates them. Watermark plus upsert is what makes the job correct.
- **The value stored must come from the rows processed**, `max(payload.emp_id)`, not the time the job ran or a count.
- **The store must be persistent and must not expire**, or the promise is forgotten (Day 52).

## 3. Build it, with a check after each step

The class flow is in [super-detailed §3–10](../super-detailed-notes/day53.md#3-the-use-case). Here it is in full, with the Choice from the end of class already in place.

```xml
<os:object-store name="Watermark_Store" persistent="true" />

<flow name="employees-to-salesforce" maxConcurrency="1">
  <scheduler>
    <scheduling-strategy>
      <fixed-frequency frequency="5" timeUnit="MINUTES" />
    </scheduling-strategy>
  </scheduler>

  <os:retrieve key="empWatermark" objectStore="Watermark_Store" target="empWatermark">
    <os:default-value>#[99]</os:default-value>
  </os:retrieve>

  <db:select config-ref="Database_Config">
    <db:sql>SELECT * FROM EMPLOYEES_INFO WHERE emp_id > :emp_id ORDER BY emp_id</db:sql>
    <db:input-parameters>#[{ emp_id: vars.empWatermark }]</db:input-parameters>
  </db:select>

  <choice>
    <when expression="#[not isEmpty(payload)]">
      <!-- Salesforce upsert goes here -->
      <os:store key="empWatermark" objectStore="Watermark_Store">
        <os:value>#[max(payload.emp_id)]</os:value>
      </os:store>
      <logger level="INFO" message="#['Watermark moved to ' ++ (max(payload.emp_id) as String)]" />
    </when>
    <otherwise>
      <logger level="INFO" message="#['No new employees after ' ++ (vars.empWatermark as String)]" />
    </otherwise>
  </choice>
</flow>
```

### Step 1: a persistent store with no expiry

Persistent is the default, and Entry TTL is empty by default, which on your own runtime means "never expires". Leave both alone for a watermark.

**You should see:** `Watermark_Store` under Global Elements. If you use the connector's default store instead of declaring one, it works too, but a named store makes its settings visible and lets you keep watermarks apart from tokens.

### Step 2: Retrieve with a default and a target

The default covers the very first run, when nothing is stored yet. Without it, the first run fails with `OS:KEY_NOT_FOUND`. The **target variable** keeps the value in `vars.empWatermark` so the payload isn't replaced by it.

Write the default as `#[99]`, an expression, so it is a **number**, the same type as the value Store saves later. A plain `99` typed in the field may be taken as text. MySQL compares it either way, but any DataWeave arithmetic on it (`vars.empWatermark + 1`) would behave differently on the first run than on later ones.

**You should see:** on the very first run, the Logger or debugger shows `99`.

### Step 3: Select only newer rows

`emp_id > :emp_id` with the input parameter from the variable. Add `ORDER BY emp_id`: it doesn't change which rows come back, but it means the records reach Salesforce in order, which makes logs and partial failures easier to reason about.

**You should see:** on the first run, every row with an ID above 99.

### Step 4: the Choice, before anything uses `max`

With no new rows, the Select returns an empty list, `payload.emp_id` gives `null`, and `max(null)` raises the class's error. The Choice sends empty results to a Logger instead. Use `isEmpty(payload)`, as the class recommended.

Why not just write `max(payload.emp_id default [])`? Because `max([])` returns `null`, and the Store operation's **Fail on null value** is on by default: you'd swap the DataWeave error for `OS:NULL_VALUE`. The Choice is the clean fix.

**You should see:** on a run with nothing new, the log line "No new employees after 1009", and no error.

### Step 5: Store the new maximum, after the work

Same key, so it overwrites. Store's **Fail if present** is off by default, which is what allows the overwrite. Turn it on and every run after the first fails with `OS:KEY_ALREADY_EXISTS`.

**You should see:** the log line "Watermark moved to …" with the highest ID of the run, and on the next run the Retrieve returns that number.

### Step 6: `maxConcurrency="1"`

If one run takes longer than five minutes (a big first load, a slow Salesforce), the next trigger could start a second run that reads the **same old watermark** and sends the same rows. One run at a time removes that risk.

## 4. TTL, expiration interval and max entries, precisely

The class explanation of TTL and the expiration interval ([super-detailed §6.1](../super-detailed-notes/day53.md#61-ttl-vs-expiration-interval)) is right. Three details from MuleSoft's Object Store connector reference complete it:

- **Out of the box, nothing expires.** Entry TTL and Max entries are empty by default. The expiration interval defaults to 1 minute, but the cleanup only runs if Max entries or Entry TTL is set.
- **"Around 30 days" is the CloudHub rule, not a connector default.** On CloudHub a persistent store is Object Store v2, where an entry lives at most 30 days. On Mule 4.2.1 and later the TTL is rolling, and Store and Retrieve both extend it, so a watermark read every five minutes doesn't expire. On your own server, it stays until you remove it.
- **Max entries** caps how many keys the store keeps; the same cleanup removes the extra ones. Never set it on a store that holds watermarks: an evicted watermark looks exactly like a first run.

The class rule "keep the expiration interval shorter than the TTL" is about **how late** an expired value can linger. A value is cleaned up at the first check after it expires, so it can survive up to one interval past its TTL.

## 5. The demo's numbers, checked

The class run ([super-detailed §9](../super-detailed-notes/day53.md#9-running-the-demo)) reported: 38 rows in the table, a stored watermark of 120 from an earlier run, 17 rows returned, and 38 − 21 = 17 because the 21 rows from 100 to 120 were skipped.

The notes describe the table as IDs 100–120 plus 1000–1009. **Those numbers don't add up:** 100–120 is 21 rows and 1000–1009 is at most 10 rows, which makes 31, not 38. And with a watermark of 120, the select would return at most 10 rows, not 17.

For the class's own figures to hold, the table must have had 21 rows from 100 to 120 with no gaps, and **17 rows above 120**: the ten in the 1000s (or nine, since the transcript mentions one missing ID there) plus about seven or eight rows just above 120. That matches the transcript, which says the IDs ran up to "120-something" before jumping to 1000. The result itself is right: 17 rows above 120, highest 1009, and 1009 stored.

The lesson worth keeping from this: when you test a watermark job, count the expected rows with the same condition the job uses (`SELECT COUNT(*) FROM EMPLOYEES_INFO WHERE emp_id > 120`), not by subtracting ranges in your head.

## 6. The doubts you will have

### 6.1 ID or timestamp: which column?

- **An auto-increment ID** catches **new** rows only. An employee whose designation changes keeps the same ID and is never sent again.
- **A "last modified" timestamp** catches new **and changed** rows, which is what most syncs need. It brings its own care: use the database's time, not the app's, and handle equal timestamps (next doubt).

Pick by the requirement: "create new employees" → ID; "keep Salesforce in step with the database" → timestamp plus upsert.

### 6.2 Can a watermark skip rows even when everything succeeds?

Yes, in two situations worth knowing:

- **Equal timestamps.** Rows A and B both have `last_modified = 10:00:00`. A run picks up A (B was written a moment later, in the same second) and stores 10:00:00. The next run asks for `> 10:00:00` and never sees B. Fix: use `>=` and let the upsert absorb the repeat, or watermark on (timestamp, ID) together.
- **Late commits.** IDs are handed out when rows are inserted, but transactions commit in a different order. Row 105 can become visible after row 106. If a run sees 106 and stores it, 105 is skipped forever. Fix: select only rows older than a small safety margin (for example, modified more than a minute ago), or re-read a short overlap each run and rely on the upsert.

For a class exercise with one person inserting rows, neither happens. In a busy production database, both do.

### 6.3 What if the first run has 2 million rows?

One Select loads all of them into the flow, and one failure at row 1,900,000 repeats everything. Process in pages instead: `ORDER BY emp_id` with a `LIMIT` of, say, 1,000, store the watermark after each page, and let the next run (or a loop) continue. Each page is then its own small promise. A page size of 200 or less also fits Salesforce's limit of 200 records per create call ([Day 47 §5](../super-detailed-notes/day47.md#5-the-200-record-limit)). For very large loads, the Batch Job from [Day 50](../super-detailed-notes/day50.md#3-when-to-use-batch) is the tool, with the watermark stored in On Complete once you know how many records succeeded.

### 6.4 The app runs on two CloudHub workers. Do both run the scheduler?

No. In a cluster, and on multi-worker CloudHub, the Scheduler source runs on the primary node only, and the persistent store (Object Store v2) is shared, so there is one job and one watermark. Don't replace the Scheduler with something that runs on every node.

### 6.5 How do I reset the watermark for a full resync?

Deliberately, never by accident. Options: a small admin flow that runs Store with a new value (or Remove, so the default applies), changing the key name in a property, or in Studio the run configuration's option to clear the application data. Whatever you use, the target must accept the repeat (upsert), or the resync creates duplicates.

### 6.6 Why did the class get 120 instead of 99?

Because the store is persistent: an earlier run had stored 120, and redeploying the app doesn't clear a persistent store. This surprises people in testing all the time. Before a test that should start from the default, clear the store on purpose (§6.5).

### 6.7 Should I use the Database connector's own polling instead?

The Database connector has an **On Table Row** source with a watermark column: it polls a table and only processes rows with a higher value than last time, keeping the watermark for you. It fits "every new row of one table, one at a time". The Scheduler + Object Store pattern from class is more flexible: any query, any target, a batch at a time, and you control exactly when the watermark moves. Interviewers like candidates who know both.

## 7. When it breaks

**`You called the function 'max' with these arguments: 1: Null (null)`**
- *Why:* No new rows, so `payload.emp_id` is null
- *Fix:* The Choice with `not isEmpty(payload)` before the Store

**`OS:KEY_NOT_FOUND` on the first run**
- *Why:* Retrieve has no default value
- *Fix:* Default `#[99]` (or whatever is below your first real ID)

**`OS:NULL_VALUE` from the Store**
- *Why:* The value to store evaluated to null, for example `max([])`
- *Fix:* Only Store when there were rows

**`OS:KEY_ALREADY_EXISTS` from the second run on**
- *Why:* **Fail if present** is switched on in the Store
- *Fix:* Switch it off; overwriting is the point

**Every run sends everything again**
- *Why:* A transient store and the app restarted, a TTL or Max entries removed the key, a different key name in Retrieve and Store, or the Store never runs (it sits in the wrong Choice branch)
- *Fix:* Persistent, no TTL, one key name in a property, and a log line after the Store

**The first run starts from an old value, not the default**
- *Why:* A persistent value from an earlier run (the class's 120)
- *Fix:* Clear it on purpose before the test

**Salesforce reports duplicates after a failed run**
- *Why:* The rerun sent records that had already been created
- *Fix:* Upsert on an external ID instead of Create (§8)

**Some employees never reach Salesforce, and there was no error**
- *Why:* A record-level failure inside a successful call (check the per-record results the connector returns), the watermark moved past it; or a late commit or equal timestamp (§6.2)
- *Fix:* Check every record's result before storing, and store only up to the last success; use a safety margin or overlap for timestamps

## 8. How real projects do it

### Upsert, not create

Salesforce's **Upsert** operation takes an **external ID** field: a custom field on the Salesforce object marked as External ID, holding the database's employee ID. If a record with that external ID exists, it is updated; otherwise it is created. This is what turns "a failure repeats work" from a problem into a non-event. Ask the Salesforce team for such a field on every object you sync. Day 47 used Upsert in class ([super-detailed §8](../super-detailed-notes/day47.md#8-upsert-update-delete)).

### Read the per-record results

A Salesforce create or upsert of many records can succeed as a call while some records fail (a missing required field, a validation rule); Day 47 saw exactly this ([super-detailed §7.2](../super-detailed-notes/day47.md#72-invalid-type--partial-success)). Look at each record's result. Send failures to an error queue or table, alert on them, and store the watermark only up to what succeeded, or keep the watermark moving and reprocess the failures separately. Decide which with the business; both are valid, silently dropping them isn't.

### Make the watermark visible

Log the old and new watermark and the record count on every run. When someone asks "did employee 1007 go across?", the answer is one log search away. Many teams add a small admin endpoint to read or set the watermark.

### Platform notes

- **CloudHub 1.0 and 2.0:** Object Store v2 (Day 52 §4). One read and one write every five minutes is far below its request limit.
- **Your own servers:** the store is on the server's disk and is lost if the server is rebuilt, so many on-prem teams keep the watermark in a database table instead.
- **Runtime Fabric:** ask your platform team where persistent object stores are kept; it depends on the setup.

## 9. Interview corner

These go beyond the six questions in the super-detailed notes:

1. **Why store the watermark after the target call and not before?** So a failure repeats the records instead of skipping them. Repeats are fixed with an upsert; skips are silent data loss.
2. **How do you make a watermark sync safe to rerun?** Upsert on a unique business key (Salesforce external ID), so a repeated record updates instead of duplicating.
3. **ID vs timestamp watermark?** An ID only catches inserts; a last-modified timestamp catches inserts and updates but needs care with equal values and clock source.
4. **How can a watermark skip a row?** Equal timestamps with `>`, or transactions committing out of ID order. Fix with `>=` plus upsert, or a safety margin.
5. **What stops two runs overlapping?** `maxConcurrency="1"` on the flow; and in a cluster the Scheduler runs on the primary node only.
6. **Alternative to Scheduler + Object Store for a table?** The Database connector's On Table Row source with a watermark column.

## 10. Try it yourself

1. **The happy path.** Create `EMPLOYEES_INFO` with IDs 100–104, run the flow. *Expected:* 5 rows, watermark 104 in the log. Insert 105–108, wait for the next run. *Expected:* 4 rows, watermark 108. Next run: "No new employees after 108".
2. **Fail in the middle.** Put a Raise Error just before the Store (standing in for a Salesforce failure), insert 109–111, wait for a run, then remove the Raise Error. *Expected:* the failed run logs the error and the watermark stays 108; the next run picks up 109–111 again and stores 111. Now move the Store **above** the Raise Error and repeat with 112–114. *Expected:* the watermark jumps to 114 and those three rows are never selected again. That's the lost-data direction.
3. **Prove persistence, then reset.** Stop and redeploy the app. *Expected:* the first Retrieve returns your last watermark, not 99. Then add a one-off Remove of `empWatermark` (or clear the application data in Studio) and run. *Expected:* 99, and every row is selected again.

## 11. Where to read more

- The class flow and the Retrieve settings: [super-detailed §3–5](../super-detailed-notes/day53.md#3-the-use-case).
- The configuration screen and TTL example: [super-detailed §6](../super-detailed-notes/day53.md#6-object-store-configuration).
- The run, the `max(null)` error and the Choice: [super-detailed §9](../super-detailed-notes/day53.md#9-running-the-demo) and [§10](../super-detailed-notes/day53.md#10-the-null-error-and-the-choice-fix).
- Why the store must be persistent, and Object Store v2 on CloudHub: [Day 52 Deep dive §4](../deep-dive/day52.md#4-transient-and-persistent-on-each-platform).
- Making a consumer safe to repeat, the same idea for messages: [Day 51 Deep dive §8](../deep-dive/day51.md#8-duplicates-making-the-consumer-safe-to-repeat).

## On Linux

The class was taught on Windows with MySQL Workbench. On Linux, these are the only things that change for this lesson:

- **Start MySQL:** `sudo systemctl start mysql` (on some distributions the service is `mysqld` or `mariadb`), and `systemctl status mysql` to check it. `ss -ltnp | grep 3306` shows it listening.
- **Use the terminal client if Workbench isn't installed:** `mysql -u root -p muledb`, then `SELECT COUNT(*) FROM EMPLOYEES_INFO WHERE emp_id > 120;` to check what the next run should pick up (§5).
- **Table names are case-sensitive on Linux.** MySQL on Windows treats `employees_info` and `EMPLOYEES_INFO` as the same table; on Linux they are different, so a query typed in lowercase against a table created in capitals fails with a "table doesn't exist" error. Use exactly the name from `SHOW TABLES;`, in the flow and in your tests.
- **Where a persistent store lives on your own runtime:** in the runtime's working folder for the app, under `$MULE_HOME/.mule/<app-name>/`. Stop the app before touching anything there; to reset a watermark, prefer a Remove operation or Studio's clear-application-data option.
