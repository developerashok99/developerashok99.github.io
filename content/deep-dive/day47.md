# Day 47 Deep dive: writing to Salesforce and reacting to its changes, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the Create flow, the responses on screen, the misleading error, the polling sources and the cron examples. This page explains the topic: why one bad record doesn't stop a Create, how to read the result properly, what Upsert needs that Create doesn't, what polling costs you in Salesforce API calls, and how schedules really behave on CloudHub. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day47.md).

## 1. The problem in one minute

Two jobs land on your desk in the same week.

**Job one:** the web shop sends new business customers to your API in batches, and each one must become an Account in Salesforce. Some batches have 3 customers, some have 600. Some customers have a revenue of `"abc"` because a form wasn't validated.

**Job two:** whenever a salesperson creates or edits an Account in Salesforce, the billing database must get the change within minutes.

Job one is about **writing**: mapping to Salesforce's field names and types, the 200-record ceiling, and records that fail one by one. Job two is about **noticing changes** in a system that won't call you: you have to keep asking it. Both have a cost you can't see in Studio: every call uses part of the org's **daily API allowance** ([Day 46 Deep dive §6](../deep-dive/day46.md#6-how-real-projects-do-it)).

## 2. The idea that makes everything else make sense

**Salesforce answers record by record, and a failed record is not a Mule error.** When you send 3 accounts to Create, Salesforce tries each one on its own and reports back for each. If the second one fails validation, the first and third are still created, the Create operation still finishes normally, and your flow carries on to the next component. Nothing goes to your error handler.

```mermaid
flowchart TD
  In["3 accounts in"] --> C[Salesforce Create]
  C --> R1["Record 1: created"]
  C --> R2["Record 2: rejected"]
  C --> R3["Record 3: created"]
  R1 --> Res["One result: successful=false"]
  R2 --> Res
  R3 --> Res
  Res --> Next["Flow continues normally"]
```

What follows from it:

- **You must read the result yourself.** `payload.successful` is `true` only if every record worked. When it's `false`, `payload.items` tells you which ones failed. If you skip this check, your API will say "done" while some customers were never created.
- **Results come back in the same order as the records you sent.** Item 0 is your record 0. That is how you match a failure to the customer that caused it.
- **Real Mule errors are for problems with the whole call:** a bad login, a network failure, or more than 200 records (`SALESFORCE:LIMIT_EXCEEDED`). Those do go to your error handler.

## 3. Build it, with a check after each step

The class built `salesforce-account-demo`: `POST /create` → Transform → Create → Transform → response ([super-detailed §4](../super-detailed-notes/day47.md#4-the-create-operation)).

### Step 1: get the mapping sheet first

Before any DataWeave, get the sheet from the Salesforce team: object API name, field API names, types, lengths, and which fields are **required**. Compare it with what your source actually sends. A required field your source doesn't have is a design problem to raise now, not a bug to find in UAT.

**You should see:** every required Salesforce field has a source, either from the input or a default agreed with the business.

### Step 2: the Transform to Salesforce's shape

```dataweave
%dw 2.0
output application/java
---
payload map (c) -> {
  Name: c.name,
  AnnualRevenue: c.annualRevenue as Number,
  Website: c.website
}
```

Three choices here, each with a reason:

- **Left side = Salesforce API names, exactly.** `AnnualRevenue`, not `annualRevenue` or "Annual Revenue".
- **`output application/java`.** The connector wants a list of records. With Java output, a value you convert with `as Number` or `as Date` stays a real number or date when it reaches the connector. With JSON output it is just text again, and a Date field may refuse text. The class's experience was that JSON works until dates appear; Java avoids the question.
- **Convert types here, on purpose.** The class showed Salesforce accepting `"50000"` for a number field. Don't rely on that: some field types won't convert, and a mistake then shows up as a rejected record in production.

Keeping this in its own Transform (rather than inside the Records field) lets you log exactly what you send, which is the first thing you need when a record is rejected.

**You should see:** in the debugger before Create, a Java `ArrayList` of maps, with `AnnualRevenue` shown as a number.

### Step 3: the Create operation

Type = `Account`, Records = `#[payload]`. If the Type drop-down is empty (metadata not loaded), type the API name yourself.

**You should see:** a result with `successful` and `items`, and new Account Ids in each item.

### Step 4: build a useful response

Don't send the raw result back. Pair each item with the input it came from:

```dataweave
%dw 2.0
output application/json
var sent = vars.accounts   // saved from the request before the Transform
---
{
  allCreated: payload.successful,
  results: payload.items map (item, i) -> {
    name: sent[i].name,
    created: item.successful,
    salesforceId: item.id
  }
}
```

**You should see:** for a request with one bad revenue (`"abcde"`), `allCreated: false`, and only that customer with `created: false`. In the debugger, the failing item carries Salesforce's code `INVALID_TYPE_ON_FIELD_IN_RECORD`, as it did in class.

### Step 5: decide what a partial failure means

This is a business decision, not a technical one. Common answers:

- Return **207 Multi-Status** or 200 with the per-record list, and let the caller resend the failed ones.
- Return **400** if nothing was created, **201** if everything was.
- Send failed records to a queue or table for someone to fix.

Write the rule down in the API's description so callers know what to expect.

## 4. The doubts you will have

### 4.1 What do I do with more than 200 records?

Salesforce's standard Create accepts at most 200 records per call; MuleSoft's troubleshooting page lists `LIMIT_EXCEEDED` for exactly this. Three ways out:

- **Chunks of 200** with For Each and Batch Size 200 (Day 48): 600 records become 3 calls.
- **The Bulk API** (Create Job and its relatives): you hand Salesforce a job, get a job id back, and check the job later. It's asynchronous, so you don't get per-record answers in the same request. It suits nightly loads of thousands of records.
- **Ask the source to send less**, if they can.

### 4.2 Create, Update, Upsert: which one?

- **Create** always makes a new record. Sending the same customer twice makes a **duplicate**.
- **Update** needs the Salesforce `Id` of each record. You must know it already.
- **Upsert** matches on an **External Id field**: a field on the object, marked as an External ID, that holds *your* system's key (say `Customer_Number__c`). If a record with that value exists, it is updated; if not, it is created. The connector's Upsert asks for this field's name.

For integrations that may resend data (retries, replays, daily full loads), **Upsert on an external id is almost always the right choice**, because sending the same record twice is harmless. Ask the Salesforce team to create the External ID field if it doesn't exist.

### 4.3 Why did a bad amount give a CONNECTIVITY error?

In class, an AnnualRevenue too large for its Currency field made the call fail with `SALESFORCE:CONNECTIVITY` and "Failed to send request", while Test Connection still passed. The connector's error type didn't describe the real cause. The class's debugging order is the useful part: if Test Connection passes, it is not really connectivity, so look at the data you sent (that's why you log it in Step 2) and ask the Salesforce team to check what their side recorded for your integration user.

### 4.4 How do On New Object and On Modified Object know what's new?

They are **polling sources**: on each tick of their schedule they ask Salesforce for records created (or modified) since they last looked, and start the flow **once per record**. That's why the class saw one Account object per event, not an array, even when several accounts were created close together.

Two settings worth knowing from MuleSoft's reference:

- **Since:** where to start. If empty, the source picks up records from the time the app started, so records created while the app was down may not be picked up. Test how your connector version behaves across a restart before you rely on it.
- **Primary Node Only:** in a cluster, poll from one node only, so two nodes don't process the same record twice.

Expect On Modified Object to see brand-new records too (a new record has a last-modified time as well), so test this with your connector version. And an edit made by your own integration counts as a modification. If Mule writes back to the same object, guard against reacting to your own change.

### 4.5 What does polling every second cost?

The class's source polled every 1,000 ms. That is 86,400 polls a day, and each poll is a query to Salesforce. A Developer Edition org's whole daily API allowance is 15,000 calls (Salesforce's *API Request Limits and Allocations* page). Even in a large org, one integration should not eat that much of a shared allowance. Pick the slowest schedule the business accepts: every 1–5 minutes is typical.

For near-real-time needs, ask the Salesforce team about **push** instead of poll: Change Data Capture or Platform Events, which the connector receives through its streaming listeners (Replay Channel Listener, Replay Topic Listener). Salesforce then sends changes to you; no polling calls.

### 4.6 Fixed frequency or cron?

- **Fixed frequency:** "every N units since the app started". Good for "every 5 minutes". The first run is at start-up unless you set a start delay.
- **Cron:** "at these clock times". Good for "every day at 20:00" or "Fridays at 22:00".

Mule's cron is the **Quartz** format: seconds first, then minutes, hours, day of month, month, day of week, and an optional year. That's 6 or 7 fields. A Linux crontab line has 5 fields and starts with minutes, so don't paste one into the other. Quartz also needs a `?` in either day-of-month or day-of-week: `0 0 20 * * ?` (every day at 20:00), `0 0 22 ? * FRI` (Fridays at 22:00).

### 4.7 Which time zone does the schedule use?

The class said a CloudHub app in a US region runs in US time. More precisely, MuleSoft's Scheduler page says that **on CloudHub the Scheduler uses UTC, whatever the region**; on your own server it uses the machine's time zone. So "20:00 India time" on CloudHub needs either a `timeZone` on the cron (`Asia/Kolkata`) or the UTC time written in (`0 30 14 * * ?`). Setting `timeZone` is clearer.

### 4.8 What if a scheduled run is still busy when the next one is due?

By default the next run starts anyway, so two runs can overlap and process the same data. MuleSoft's Scheduler has `disallowConcurrentExecution="true"` to skip a tick while the previous run is still going. Use it for any job that reads "everything since last time".

### 4.9 Why reconnection "forever" on a source but not on Create?

A source has no caller waiting. If Salesforce is unreachable, retrying forever just delays the next poll. Create runs inside an HTTP request: retrying forever would leave the caller hanging until their own timeout, then they retry, and you may create the record twice. On request-reply flows, use a small, bounded reconnection and fail fast.

## 5. When it breaks

**`SALESFORCE:LIMIT_EXCEEDED`**
- *Why:* More than 200 records in one Create
- *Fix:* Chunk with For Each (Batch Size 200) or use the Bulk API

**The API says "done" but some accounts are missing in Salesforce**
- *Why:* Nobody checked `payload.successful`; failed records don't raise a Mule error
- *Fix:* Check it and report `items` per record (Step 4)

**An item shows `INVALID_TYPE_ON_FIELD_IN_RECORD`**
- *Why:* A value of the wrong type for that field (text in a number field)
- *Fix:* Convert and validate in the Transform; reject bad input before Create

**An item says a required field is missing**
- *Why:* The mapping skipped a required field, or the source sent it empty
- *Fix:* Recheck against the mapping sheet; agree on defaults with the business

**Duplicate accounts after a retry**
- *Why:* Create was called twice for the same customer
- *Fix:* Use Upsert on an External Id field

**`SALESFORCE:CONNECTIVITY` while Test Connection passes**
- *Why:* The real problem is in the data or on the Salesforce side, reported as connectivity
- *Fix:* Log what you sent, retry one record at a time, and ask the Salesforce team to check their logs for the integration user

**The source never fires**
- *Why:* Wrong object type, the integration user can't see the records, or Since is later than the records
- *Fix:* Check the object API name and the user's access; create a fresh record while the app is running

**The nightly job runs at the wrong hour on CloudHub**
- *Why:* CloudHub schedules in UTC
- *Fix:* Set `timeZone` on the cron

**The app fails to deploy after you edit the cron**
- *Why:* An invalid Quartz expression, for example a 5-field Linux crontab line, or `*` in both day fields
- *Fix:* Six or seven fields, seconds first, `?` in one of the day fields

## 6. How real projects do it

### Writing to Salesforce

- Upsert on an External Id is the default for system-to-system data; Create only when duplicates are impossible.
- Chunk to 200 for the standard API; switch to the Bulk API for large scheduled loads.
- Every response reports per-record results; failed records go to a dead-letter queue or a table that someone owns.
- Log the record's business key (customer number), never the whole record, especially when it holds personal data.

### Reacting to changes

- Polling sources (On New / On Modified Object) for simple cases, with a schedule of minutes, not seconds.
- Change Data Capture or Platform Events for near-real-time, agreed with the Salesforce team.
- Make the receiving side **idempotent**: an upsert into the database keyed on the Salesforce Id, so receiving the same change twice does no harm.

### Schedules

- The cron expression and the time zone come from the property file, so ops can change them without a new build.
- `disallowConcurrentExecution="true"` on jobs that must not overlap.
- On CloudHub with several workers, and in a cluster, the Scheduler runs on one node only (MuleSoft's Scheduler page), so you don't need extra locking for that.

### Integration vs API

The class's point holds: a scheduled Salesforce-to-database sync is an **integration**, not an API, because no consumer calls it. In API-led terms it would usually live in a process or system layer app with no HTTP listener at all. It still needs the same care: logs, alerts when it fails, and a way to rerun it.

## 7. Interview corner

These go beyond the nine questions in the super-detailed notes:

1. **If one record in a Create fails, does the flow go to the error handler?** No. The operation succeeds with `successful: false`; you find the failure in `items`.
2. **Why is Upsert safer than Create for integrations?** It matches on an External Id, so a retry or a resend updates the same record instead of creating a duplicate.
3. **What do you need to configure for Upsert?** The object type and the External Id field name, and that field must exist on the object, marked as External ID.
4. **How would you sync Salesforce changes to a database in near real time?** Change Data Capture or Platform Events through the connector's streaming listeners; polling sources if a delay of minutes is fine.
5. **What does polling every second cost?** About 86,400 queries a day against a daily API allowance shared by the whole org.
6. **What time zone does a CloudHub Scheduler use?** UTC, regardless of region, unless you set `timeZone` on the cron.
7. **How is Mule's cron different from Linux cron?** Quartz format: seconds first, 6–7 fields, `?` in one day field.
8. **How do you stop two scheduled runs overlapping?** `disallowConcurrentExecution="true"` on the Scheduler.

## 8. Try it yourself

1. **A partial failure.** Send 3 accounts where the second has `annualRevenue: "abcde"`. *Expected:* the flow completes with no error, `payload.successful` is `false`, items 0 and 2 have Ids, item 1 has `INVALID_TYPE_ON_FIELD_IN_RECORD`. Check Salesforce: two new accounts.
2. **Hit the ceiling.** Generate 201 accounts with DataWeave (`(1 to 201) map { Name: "Test " ++ $ }`) and send them to Create. *Expected:* `SALESFORCE:LIMIT_EXCEEDED`, and nothing created. Then wrap Create in a For Each with Batch Size 200. *Expected:* two calls, 201 accounts.
3. **Polling in practice.** Start an On New Object flow with a 1-minute fixed frequency, create two accounts in the browser within the same minute. *Expected:* two separate flow runs, each with one Account object. Then edit one of them. *Expected:* On New Object stays quiet; an On Modified Object flow fires.

## 9. Where to read more

- The Create flow and the Transform from class: [super-detailed §4](../super-detailed-notes/day47.md#4-the-create-operation).
- The 200-record limit and the options discussed: [super-detailed §5](../super-detailed-notes/day47.md#5-the-200-record-limit).
- The misleading CONNECTIVITY error and the partial success: [super-detailed §7](../super-detailed-notes/day47.md#7-errors).
- Polling sources and the scheduler alternative: [super-detailed §9–10](../super-detailed-notes/day47.md#9-source-operations).
- Cron and time zones: [super-detailed §12](../super-detailed-notes/day47.md#12-fixed-frequency-start-delay-and-cron).
- Connecting, the integration user and API limits: [Day 46 Deep dive](../deep-dive/day46.md#6-how-real-projects-do-it).
- Splitting records into chunks of 200: [Day 48 Deep dive](../deep-dive/day48.md#2-the-idea-that-makes-everything-else-make-sense).
