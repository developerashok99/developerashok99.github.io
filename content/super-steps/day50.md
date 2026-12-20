# Day 50 Super steps: batch processing with Batch Job, Batch Step and Batch Aggregator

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

For Set Payload, type its name in **Search in palette** at the top of the Mule Palette and drag it from the results.

## 1. Find the components

**Mule Palette** (right) → **Search in palette** box at the top → type `batch`. The results list, under **Core**: **Batch Job**, **Batch Step**, **Batch Aggregator** (they are also under Core's **Batch** heading). Ignore the [Salesforce batch items](#tip "They belong to the Salesforce module, not to Mule's batch processing.") that the search also shows.

## 2. Build the flow

Flow `batch-process-demo`:

1. **HTTP** → **Listener** into the flow box (replaced by a Scheduler in section 7).
2. **Set Payload** after it → Value, **fx** on:

   ```dataweave
   [1, 2, 3, 4, 5, "a", "b", 6]
   ```

3. Drag a **Batch Job** after it. A big box appears in the flow with two sections, one under the other: **Process Records** (with one Batch Step box inside) and **On Complete**. [Load and Dispatch](#tip "The first phase runs on its own in the background: the input is split into records and saved in a persistent queue. It has no box in Studio.") isn't shown.
4. Inside the first step (`Batch_Step`), left to right:
   - **Logger** → `#[payload]`
   - **Set Payload** → `#[payload * 20]`
   - **Logger** → `#[payload]`
5. Drag a second **Batch Step** into Process Records, under the first. It is named `Batch_Step1`. Put a **Logger** in it with Message: `Exclude other than numeric values`.
6. `Batch_Step` has an **Aggregator** section at its end (right side of the step box). Drag a **Batch Aggregator** there ([only fits there](#tip "A Batch Aggregator can only go in a step's aggregator section. It is optional.")) → put a **Logger** `#[payload]` inside it.
7. In **On Complete**: **Transform Message** (to JSON) → **Logger** `#[payload]`.

The canvas now reads:

```text
Listener → Set Payload → Batch Job
  Process Records
    Batch_Step:  Logger → Set Payload → Logger   | Aggregator: Batch Aggregator [Logger]
    Batch_Step1: Logger
  On Complete:  Transform Message → Logger
```

The batch input must be [Java, JSON or XML](#tip "Per MuleSoft's docs. For CSV, add a Transform Message to Java before the Batch Job."). A Java list here.

## 3. Batch Job settings

Click the Batch Job's title bar → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Max Failed Records | `-1` |
| Scheduling Strategy | `ORDERED_SEQUENTIAL` |
| Job Instance Id | empty (generated) |
| Batch Block Size | `100` |
| Max Concurrency | default |
| Target | empty |

- Max Failed Records [-1](#tip "Keep going however many fail. 0 stops at the first failure. The class called -1 the default; MuleSoft's reference says the default is 0 when the attribute isn't set."): type it in, don't trust the default.
- Block size [100](#tip "How many records each thread takes from the queue at a time. Leave the default unless a performance test says otherwise.") is the default.
- Renaming the job changes its name in the logs.

## 4. Batch Step settings

Click a Batch Step's title → **Mule Properties**:

| Field | Value |
|---|---|
| Accept Expression | empty (filter: see section 9) |
| Accept Policy | `NO_FAILURES` (default) |

The **Accept Policy** dropdown has three choices:

| Accept Policy | Records let into the step |
|---|---|
| NO_FAILURES | Only records that haven't failed |
| ONLY_FAILURES | Only records that failed in earlier steps |
| ALL | Everything |

The class's settings for `Batch_Step1` weren't recorded. To make it handle the strings, click `Batch_Step1` and set its Accept Policy to [`ONLY_FAILURES`](#tip "Then only 'a' and 'b', which failed in Batch_Step, reach it. Real projects insert them into a failure table.").

## 5. Batch Aggregator settings

Click the Batch Aggregator → **Mule Properties** → **Aggregator Size** → `4` (the other choice is **Streaming**).

## 6. On Complete Transform

Click the Transform Message in On Complete and replace the script:

```dataweave
%dw 2.0
output application/json
---
payload
```

[JSON](#tip "The On Complete payload is a Java BatchJobResult. Converting it makes the log readable.") before logging. **Ctrl+S**.

## 7. Trigger it with a Scheduler

1. On the canvas, click the Listener → **Delete** key. The flow's source area is empty.
2. **Mule Palette** → **Core** → under **Endpoints**, **Scheduler** → drag it into the empty **Source** (left end of the flow box).
3. Click it → **Mule Properties** → Scheduling Strategy → **Fixed Frequency** → Frequency `5`, Time unit MINUTES (or choose **Cron**).
4. **Ctrl+S**, run (**Project Explorer** → right-click the project → **Run As** → **Mule Application**). It [runs again](#tip "A Scheduler fires at every interval, so you get a new job instance each time.") at each interval; no Postman needed.

## 8. What you see

Bottom panel → **Console**:

```text
Starting loading phase
8 records were loaded
Started execution of instance ... for job batch-process-demo-3Batch_Job
```

- Records are logged [out of order](#tip "Several threads take blocks of records. Class: 4 first, then b, 1 ... on 3 threads.").
- `"a" * 20` fails: `You called the function '*' with these arguments ...`. The job [keeps going](#tip "With Max Failed Records -1 a failed record is marked failed; the others carry on. No Try needed, unlike Parallel For Each.").
- Aggregator Logger: groups of 4, e.g. `[20, 40, 80, 100]`, then a last group of 2.
- After the Batch Job in the main flow, the payload is the [job instance](#tip "Batch is asynchronous: the flow doesn't wait for results, and its payload is not overwritten with them.") info: record count `8`, status executing.

On Complete payload (BatchJobResult) fields, printed by its Logger: `loadedRecords`, `processedRecords`, `successfulRecords`, `failedRecords`, `elapsedTimeInMillis`, `failedOnCompletePhase`, plus an exception summary (Exception Type, Step `Batch_Step`, Count).

Expected for this input: 8 processed, [6 successful, 2 failed](#tip "A log on screen showed 7 and 1, from a run with a different setup. For this input with the multiply step, 6 and 2 is right.") (`"a"` and `"b"`), in the "Finished execution for instance ..." log line.

## 9. Filter with an Accept Expression

Click `Batch_Step` → **Mule Properties** → **Accept Expression**:

```dataweave
#[payload is Number]
```

The class described an [`isNumber`](#tip "DataWeave has no isNumber function. The type check is written payload is Number.") check.

**Ctrl+S**, let it run. Expected in the Console: `"a"` and `"b"` never enter `Batch_Step`, so no error lines for them there (they are skipped, not failed).

## 10. Homework from class

Try the combinations, e.g. Batch Job → Max Failed Records `0` → the job stops at the first failure.

## 11. Use case drawn in class

Shown, not built. Every Friday 10 PM, a customers CSV (about 5,000, at most 12,500 rows) on FTP → DB and Salesforce:

```text
Scheduler (cron: Friday 10 PM)
  FTP Read  (customers CSV)          ← outside the batch
  Transform  CSV → Java
  Batch Job
    Batch Step 1
      Transform → DB Insert
      Transform → Salesforce Create
    Batch Step 2 (ONLY_FAILURES)
      Insert failures into another table
    On Complete
```

Cron for Friday 10 PM (for practice): `0 0 22 ? * FRI`.

## 12. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<flow name="batch-process-demo">
  <scheduler>
    <scheduling-strategy>
      <fixed-frequency frequency="5" timeUnit="MINUTES"/>
    </scheduling-strategy>
  </scheduler>
  <set-payload value='#[[1, 2, 3, 4, 5, "a", "b", 6]]'/>
  <batch:job jobName="batch-process-demo-3Batch_Job" maxFailedRecords="-1">
    <batch:process-records>
      <batch:step name="Batch_Step">
        <logger level="INFO" message="#[payload]"/>
        <set-payload value="#[payload * 20]"/>
        <logger level="INFO" message="#[payload]"/>
        <batch:aggregator size="4">
          <logger level="INFO" message="#[payload]"/>
        </batch:aggregator>
      </batch:step>
      <batch:step name="Batch_Step1" acceptPolicy="ONLY_FAILURES">
        <logger level="INFO" message="Exclude other than numeric values"/>
      </batch:step>
    </batch:process-records>
    <batch:on-complete>
      <ee:transform>
        <ee:message>
          <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
payload]]></ee:set-payload>
        </ee:message>
      </ee:transform>
      <logger level="INFO" message="#[payload]"/>
    </batch:on-complete>
  </batch:job>
</flow>
```
