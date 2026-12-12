# Day 50 Deep dive: batch processing, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the drawings, the Batch Job properties, the eight-record demo and the On Complete result. This page explains the topic: what happens to one record on its way through a batch job, why a failed record doesn't stop the job (and when it does), what "reliable" really promises, and how to design steps that are safe to run again. It corrects one default value from class against MuleSoft's reference (§4.2). For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day50.md).

## 1. The problem in one minute

Every Friday night a partner drops a CSV of customers on an FTP server: usually 5,000 rows, sometimes 12,500. Each row must go into the database and into Salesforce. Some rows are bad. And one Friday, at row 7,000, the server restarts for patching.

Try it with what you know so far:

- **For Each** takes rows one by one, inside one flow run. After the restart, rows 7,001 onwards are simply never processed, and nothing remembers where it stopped.
- **Parallel For Each** is faster, but holds every result in memory, and a restart loses the same way.

What you need is a job that **writes the work down before doing it**, works through it in the background with several threads, keeps going past bad rows, and can **pick up where it stopped**. That is a Batch Job.

## 2. The idea that makes everything else make sense

**A batch job turns your list into records in a queue on disk, and each record walks through the steps on its own.** It doesn't process "the list"; it processes many separate records, each with its own status: not yet processed, succeeded so far, or failed.

```mermaid
flowchart TD
  In[List arrives] --> Load["Load: records queued on disk"]
  Load --> S1["Step 1: insert"]
  S1 -->|succeeded| S2["Step 2: notify"]
  S1 -->|failed| SF["Failure step: ONLY_FAILURES"]
  S2 --> OC["On Complete: counts only"]
  SF --> OC
```

What follows from it:

- **The flow doesn't wait.** Once the records are queued, the Batch Job hands control back and the flow continues at once. MuleSoft's *Batch Processing* page says the job instance runs asynchronously from the rest of the flow. That's why the class saw job instance details (record count, status "executing") right after the Batch Job, not results.
- **A failed record is a status, not a stop.** When a record fails in a step, it is marked failed and the job carries on with the other records. Later steps skip it by default (Accept Policy `NO_FAILURES`) unless a step asks for failures (`ONLY_FAILURES` or `ALL`).
- **Restarts are survivable.** Because the records sit in a persistent queue, MuleSoft's docs say the job can **resume at the point it stopped** if the app is redeployed or Mule crashes.
- **There is no per-record response.** On Complete gets a summary (`BatchJobResult`: loaded, processed, successful, failed records, elapsed time), not each record's output. If you need per-record results, the steps must write them somewhere.
- **Order is not guaranteed.** Several threads take blocks of records, so record 4 can finish before record 1, as the class saw.

## 3. Build it, with a check after each step

The class built `batch-process-demo` with `[1, 2, 3, 4, 5, "a", "b", 6]` and a step that multiplies by 20 ([super-detailed §6](../super-detailed-notes/day50.md#6-components)).

### Step 1: a job with one step

Scheduler (or Listener) → Set Payload with the list → **Batch Job** with one **Batch Step** [Logger → Set Payload `#[payload * 20]` → Logger] → On Complete [Transform to JSON → Logger].

**You should see:** "Starting loading phase", "8 records were loaded", then the step's logs in a mixed order. The flow after the Batch Job carries on straight away. On Complete logs the summary.

### Step 2: let failures through, on purpose

Set **Max Failed Records** to `-1` (no limit), as the class had it.

**You should see** in On Complete: 8 processed, **6 successful, 2 failed** (`"a"` and `"b"`). Those are the right numbers for this input: six numbers succeed, two letters fail.

### Step 3: a step for the failures

Add a second Batch Step with **Accept Policy = ONLY_FAILURES**, with a Logger (in real life, an insert into an error table).

**You should see:** only `"a"` and `"b"` reach the second step. The successful numbers skip it.

### Step 4: a filter instead of a failure

On the first step, set **Accept Expression** to `#[payload is Number]`. The class described this as an `isNumber` check; in DataWeave the type check is written `payload is Number`.

**You should see:** the letters never enter the first step, so nothing fails: On Complete now reports 0 failed records. A filtered record is **skipped**, not failed. That's a real difference in the summary, and in the second step: `ONLY_FAILURES` now gets nothing.

### Step 5: an aggregator for group writes

In the first step's Aggregator section, add a **Batch Aggregator** with Size 4 and a Logger.

**You should see:** the logger gets lists of 4 results (like `[20, 40, 80, 100]`, in whatever order they finished) and a smaller last list with the rest. Only records that succeeded in the step reach it. This is where you put a **bulk insert** or a Salesforce Create of up to 200: one call per group instead of one per record.

## 4. The doubts you will have

### 4.1 When is batch the right tool and not just a bigger For Each?

The class gave two reasons, and both are right:

- **Size:** more data than the app can comfortably hold and process in one go.
- **Reliability:** the work must not be lost if the app restarts mid-way.

Add a third: **nobody is waiting for the answer.** Batch is asynchronous, so it fits scheduled jobs, file drops and nightly syncs, and fits badly behind an HTTP request whose caller wants per-record results. For a request that brings 50 records and wants an answer, For Each or Parallel For Each is still the right tool.

### 4.2 Max Failed Records: what is the default?

In class the field showed **-1**, described as the default. MuleSoft's *Batch Component Reference* gives the default as **0**: if the attribute isn't set, the job **stops at the first failed record**. Studio may fill a value in when you drop the component, so read your XML rather than trusting either:

```xml
<batch:job jobName="customersBatch" maxFailedRecords="-1">
```

- `0`: stop at the first failure. Right when one bad record means the whole file is suspect.
- `-1`: never stop for failures. Right when failures are expected and handled in a failure step.
- A number, say `100`: keep going until more than 100 fail, then stop. A good middle ground: a few bad rows are normal, hundreds mean the file is broken.

### 4.3 What do block size and max concurrency do together?

The job's threads take records from the queue in **blocks** (default **100**). Each thread works through its block, record by record, step by step, then takes the next block. **Max concurrency** is how many threads (MuleSoft's reference: default twice the number of CPU cores).

- Bigger blocks: fewer trips to the queue, but more records held in memory per thread, and uneven finishing at the end.
- Smaller blocks: work spreads more evenly over the threads, at the cost of more trips to the queue.

The class's advice is sound: leave block size alone until a performance test says otherwise.

### 4.4 What are the two scheduling strategies?

They decide what happens when **several job instances** are waiting, for example a Scheduler that fires every 5 minutes for a job that takes 10. `ORDERED_SEQUENTIAL` (the default) runs instances one after the other in the order they were created; `ROUND_ROBIN` shares the threads among them. If instances pile up, the fix is a slower schedule or a faster job, not a strategy switch.

### 4.5 What happens to variables inside a batch job?

Each record starts with the flow variables that existed when the job was triggered. A variable set in a step belongs to **that record** and travels with it to the next steps. MuleSoft's docs say changes made while processing don't carry into On Complete. So On Complete can't add up a variable across records; it gets the summary, nothing more.

### 4.6 What does "resume after a crash" really promise?

That records still in the queue are processed when the app comes back, and records already finished aren't done again. Two honest caveats:

- A record that was **in the middle of a step** when the crash came may be processed again. Make steps **idempotent**: upsert instead of insert, or check before you write, so a second run changes nothing.
- Resume depends on the queue still being there. On your own server, it is on that server's disk. On cloud workers that may be replaced, check MuleSoft's guidance for your platform before you promise the business "no data loss".

### 4.7 Where should the FTP read go: inside or outside the job?

Outside, before the Batch Job, as the class drew it. The Load phase needs the whole collection to queue it. The Batch Job accepts Java iterables, iterators and arrays, plus JSON and XML (MuleSoft's *Batch Processing* page); for CSV, transform to Java first. For very large files, keep it streaming (an iterator) so the whole file never has to sit in memory before loading.

### 4.8 The class's On Complete log said 7 successful, 1 failed. Why not 6 and 2?

The log line shown on screen ("Total Records processed: 8. Successful records: 7. Failed Records: 1") came from a run with a different setup than the one discussed aloud (8 processed, 6 successful, 2 failed). For `[1, 2, 3, 4, 5, "a", "b", 6]` with the multiply step and no filter, **6 and 2** is what you should get. If you see a different split, check the Accept Expression and the input.

## 5. When it breaks

**The job stops after the first bad record**
- *Why:* Max Failed Records is `0` (the documented default when the attribute is missing)
- *Fix:* Set `-1` or a sensible number, and add a failure step

**On Complete shows failures but nobody knows which records**
- *Why:* The summary has only counts
- *Fix:* An `ONLY_FAILURES` step that writes each failed record and its error to a table or queue

**A later step never sees some records**
- *Why:* They failed earlier, and the step's Accept Policy is `NO_FAILURES`
- *Fix:* Expected; use `ALL` or `ONLY_FAILURES` on steps that must see them

**The aggregator gets fewer records than were loaded**
- *Why:* Only records that succeeded in the step reach it; filtered and failed ones don't
- *Fix:* Expected; count failures in On Complete

**The job doesn't start, and the error mentions the input type**
- *Why:* A payload the Load phase can't split, such as a CSV string
- *Fix:* Transform to Java (a list) before the Batch Job

**Duplicates after a crash and restart**
- *Why:* A record was half-processed when the app stopped and ran again on resume
- *Fix:* Idempotent steps: upsert, or check-then-write

**Instances pile up and the job never catches up**
- *Why:* The Scheduler fires again before the previous instance has finished
- *Fix:* A slower schedule, or faster steps (aggregators with bulk calls). The Scheduler's own overlap setting doesn't help here: the flow that starts the job finishes as soon as the records are queued

**The flow's response doesn't include the results**
- *Why:* The Batch Job is asynchronous; the flow continues before any record is processed
- *Fix:* Don't put batch behind a request that needs results; report from On Complete (email, table, queue)

## 6. How real projects do it

- **Trigger:** a Scheduler with a cron and a time zone, or a file arriving. Nightly or weekly, outside business hours, as in the class's Friday 10 PM example.
- **Steps:** one step per target system (database, then Salesforce), each with an **aggregator** doing a bulk call: a bulk insert of a few hundred rows, a Salesforce Create of at most 200.
- **Failures:** Max Failed Records set on purpose; an `ONLY_FAILURES` step writes the record, the step name and `error.description` to an error table; someone owns that table.
- **Reporting:** On Complete sends the counts somewhere people look: a log line with the job instance id, an email, a monitoring alert when `failedRecords` is above zero.
- **Safety:** idempotent steps (upsert on a business key), because resume and reruns happen.
- **Naming:** a clear `jobName` like `customers-weekly-load`, because it appears in every log line for the instance.
- **EDI:** the class's aside holds: EDI files (X12, EDIFACT) need MuleSoft's X12/EDIFACT connectors or Anypoint Partner Manager, which are licensed separately. Batch can still be the engine that processes the parsed records.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **What is the default of Max Failed Records?** 0 per MuleSoft's reference: the job stops at the first failure. `-1` means no limit.
2. **What is the difference between a record filtered by an Accept Expression and a failed record?** A filtered record skips the step and isn't counted as failed; a failed record is marked failed and, by default, skips later steps.
3. **Can On Complete read a variable you set in a step?** No; changes made during processing don't carry into On Complete. It gets the `BatchJobResult` summary.
4. **What is the default block size and max concurrency?** Block size 100 records; max concurrency twice the number of CPU cores.
5. **Why make batch steps idempotent?** Because after a crash a record may be processed again on resume; an upsert makes the second run harmless.
6. **Where would you do a bulk insert in a batch job?** In a Batch Aggregator inside the step, so each group of records is written in one call.
7. **What do the two scheduling strategies decide?** How several waiting job instances are run: `ORDERED_SEQUENTIAL` (default) one after another, `ROUND_ROBIN` sharing threads.
8. **A caller sends 30 records and wants to know which failed. Batch?** No. It's asynchronous with summary-only results; use For Each or Parallel For Each and return per-record results.

## 8. Try it yourself

1. **Find the real default.** Remove the `maxFailedRecords` attribute from your job's XML and run the demo. *Expected:* the log reports that the instance stopped because of a failed record, and On Complete's counts no longer show all 8 records handled normally. Put `-1` back. *Expected:* 6 successful, 2 failed.
2. **Filter vs fail.** Add `#[payload is Number]` as the first step's Accept Expression. *Expected:* 0 failed records, and an `ONLY_FAILURES` step receives nothing.
3. **Group writes.** Load 1,000 numbers (`#[(1 to 1000) as Array]` as the payload), Batch Aggregator size 100, log `sizeOf(payload)` in the aggregator. *Expected:* ten logs of 100 each, and On Complete showing 1,000 successful.

## 9. Where to read more

- Why batch, and the reliability drawing: [super-detailed §3](../super-detailed-notes/day50.md#3-when-to-use-batch).
- The three phases and persistent queues: [super-detailed §5](../super-detailed-notes/day50.md#5-the-three-phases).
- Batch Job properties as shown in class (Max Failed Records is corrected in §4.2 above): [super-detailed §7](../super-detailed-notes/day50.md#7-batch-job-properties).
- Accept Expression and Accept Policy: [super-detailed §8](../super-detailed-notes/day50.md#8-batch-step--accept-expression-and-accept-policy).
- The demo and the On Complete result: [super-detailed §10](../super-detailed-notes/day50.md#10-the-demo).
- The weekly customer file design: [super-detailed §11](../super-detailed-notes/day50.md#11-use-case--weekly-customer-file).
- Bulk inserts and concurrency, which the aggregator and the job reuse: [Day 49 Deep dive](../deep-dive/day49.md#2-the-idea-that-makes-everything-else-make-sense).
- Schedules, cron and CloudHub's UTC: [Day 47 Deep dive §4.6](../deep-dive/day47.md#46-fixed-frequency-or-cron).
