# Day 49 Deep dive: For Each with a database, bulk insert and Parallel For Each, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the employee-insert flow, the duplicate-key run, the bulk insert with Batch Size 2, the Parallel For Each demo and the max concurrency formula. This page explains the topic: where the time goes when you insert records one by one, why bulk is faster, what Parallel For Each really does when a route fails, and how to choose its concurrency against the systems you call. Two points from class are corrected against MuleSoft's documentation (§4.4 and §4.5). For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day49.md).

## 1. The problem in one minute

Day 48's employee API works: For Each, one Insert per employee, Try + On Error Continue, a list of successes and failures. Then the HR system sends 5,000 employees in one request. Each insert takes about 20 ms of real work, but the request takes minutes and the caller times out at 60 seconds.

Nothing is broken. The design just pays a fixed cost **per record**, one after another. This lesson gives you three ways to pay less:

1. **Pay the fixed cost less often:** bulk insert, many rows per call.
2. **Pay it at the same time for several records:** Parallel For Each.
3. **Don't make the caller wait at all:** batch processing, on Day 50.

Each one gives something up. Knowing what is the whole skill.

## 2. The idea that makes everything else make sense

**Time per record = fixed overhead + real work.** The overhead is everything that isn't the insert itself: getting a database connection, the network round trip, preparing the statement, the commit. For a single-row insert the overhead is often larger than the work.

- **For Each** pays overhead + work for every record, in sequence.
- **Bulk insert** pays the overhead once for a whole chunk of rows.
- **Parallel For Each** still pays it for every record, but several at the same time.

So the choice comes down to a few questions about your records:

```mermaid
flowchart TD
  S[A list of records] --> Q1{Only reshaping data?}
  Q1 -->|yes| M[DataWeave map]
  Q1 -->|no| Q2{Connector takes many?}
  Q2 -->|yes| B[Batch Size + bulk call]
  Q2 -->|no| Q3{Order matters?}
  Q3 -->|yes| F[For Each]
  Q3 -->|no| P[Parallel For Each]
```

What follows from it:

- **The connection cost is real here.** MuleSoft's *Tuning Pooling Profiles* page says the Database connector **does not pool connections unless you add a pooling profile**: every statement opens a connection and closes it. So the class's picture (create, establish, insert, close, five times for five records) is exactly what happens with the default configuration. Adding a pooling profile is the first, cheapest speed-up.
- **Bulk trades detail for speed.** One call for 500 rows means one answer for 500 rows. If row 312 fails, you get one error for the call, not a neat list of 499 successes.
- **Parallel trades order and memory for speed**, and it multiplies the load on the database. Ten routes at once means ten connections at once.

## 3. Build it, with a check after each step

### Step 1: the For Each insert, keeping the employee

The class's flow ([super-detailed §2](../super-detailed-notes/day49.md#2-the-use-case--insert-employees-with-for-each)): validate, create `successResponse = []` and `errorResponse = []`, then For Each → Try → Insert → collect.

The Insert's own result is only `affectedRows` (and generated keys, if asked for). It doesn't tell you *which* employee. The class set a **target variable** on the Insert (`dbResponse`), so the payload stays the current employee:

```dataweave
// successResponse, after the Insert
vars.successResponse ++ [payload.empId]
```

```dataweave
// errorResponse, in On Error Continue
vars.errorResponse ++ [{ empId: payload.empId, reason: error.description }]
```

**You should see:** `{"success": [1000, 1001, 1002, 1003], "error": []}` on the first run. Send the same ids again and the database's primary key rejects them, and each failure is listed with `Duplicate entry '…' for key 'employees_info.PRIMARY'`.

Collect only the id and the reason, not the whole employee. With 5,000 records, that's the difference between a small list and a copy of the whole request held in memory.

### Step 2: add a pooling profile

On the Database config: Connection → **Pooling profile**, for example Max pool size 5, Min pool size 1.

**You should see:** the same results, faster. Time a run of 100 records before and after (see "On Linux" at the bottom for a timing command). Connections are now opened once and reused.

### Step 3: bulk insert in chunks

For Each with **Batch Size** set (the class used 2 to make it visible; real values are in the hundreds), then a Transform that maps each chunk to the statement's parameter names, then **Bulk insert**:

```dataweave
%dw 2.0
output application/java
---
payload map (e) -> {
  emp_id: e.empId as Number,
  emp_name: e.empName,
  emp_status: if (e.empStatus == true) "active" else "inactive",
  emp_salary: e.empSalary,
  emp_designation: e.empDesignation
}
```

```sql
insert into EMPLOYEES_INFO values (:emp_id, :emp_name, :emp_status, :emp_salary, :emp_designation)
```

**You should see:** with Batch Size 2 and 3 employees, two Bulk inserts: one with two rows and one with a list of one row. With Batch Size 500 and 5,000 employees, ten calls instead of 5,000.

Bulk insert takes **one SQL statement and a list of parameter sets**, and the driver sends them together. That is where the saving comes from: one call, many rows.

### Step 4: Parallel For Each

Swap For Each for **Parallel For Each** (same steps inside, single-row Insert).

**You should see:**

- Logs in a mixed order, from several threads (the class saw `4, b, 5, 1, a`).
- After the scope, the payload is **replaced**: it's now a list with one Mule message per item, **in the original order** (MuleSoft's page says results are aggregated in the order they had before the split). Each element has its own `payload`; to get just the values, `payload map $.payload`.
- Variables changed inside are **back to their old values** after the scope, and variables created inside don't exist after it. So the success/error lists from Step 1 **don't work here**: read the results from the output list instead.

## 4. The doubts you will have

### 4.1 Target variable, rootMessage, or a variable: which should keep the employee?

All three work; the target variable is the cleanest.

- **Target variable on the Insert:** the Insert's result goes into a variable, and the payload stays the employee. Nothing else to remember.
- **A variable set before the Insert** (`vars.currentEmpId`): fine, but one more step to keep in sync.
- **`vars.rootMessage`:** that's the **whole** list, not the current employee. You'd need `counter` to find the item, so it's the most fragile.

### 4.2 If one row in a bulk insert fails, what happens?

The whole call fails with one error. Which of the other rows stay saved depends on the database, the driver and whether a transaction is open, so **don't design around it**. Two clean patterns:

- **All or nothing:** run the bulk insert in a transaction. If it fails, nothing in that chunk is saved, and you retry or reject the chunk as a unit.
- **Fall back to row by row:** if a chunk fails, insert that chunk's rows one at a time with For Each + Try to find the bad one. Fast when all is well, detailed when it isn't.

### 4.3 Why is Parallel For Each not always faster?

Because the work has to go somewhere. If the database has a pool of 5 connections, ten routes just queue for those 5. If the database itself is the bottleneck, more routes make every insert slower. Parallel helps when each record spends most of its time **waiting** (on a network call, a slow API) and the other side can take more calls at once.

### 4.4 What happens when a route fails in Parallel For Each?

The class said it waits for the routes running at that moment, then stops and doesn't start further iterations. MuleSoft's *Parallel For Each Scope* page describes it differently: **a failure in one route doesn't stop the others; processing continues in all routes until every one has finished**, and only then does the scope raise one error, `MULE:COMPOSITE_ROUTING`, that carries the results and the errors together (the same way Scatter-Gather reports). The practical consequences:

- Every record is tried, even after a failure.
- Without a Try inside, one bad record turns the whole result into an error, and you have to dig the good results out of the error.
- With **Try + On Error Continue inside** (as the class did), no route fails, and each failed item's entry in the output list holds whatever On Error Continue left as the payload (the class set it to `error.description`). This is usually easier to work with.

### 4.5 What is max concurrency by default, and what should I set?

The class said it's set automatically. MuleSoft's page says the default is **no limit: all routes run in parallel**. In practice the runtime's thread pools cap how many really run at once, but the scope itself won't hold back, so 5,000 records can mean far more simultaneous calls than the database or the API can take.

**Set it on purpose.** The class's formula is a general rule from Java concurrency, not a MuleSoft setting:

- **CPU-bound work** (heavy DataWeave): about the number of cores.
- **Waiting work** (database, HTTP, Salesforce): cores ÷ (1 − blocking factor). With 4 cores and 25% of each task spent waiting: 4 ÷ 0.75 ≈ 5. With 90% waiting: 4 ÷ 0.1 = 40.

Then apply the limit that usually matters more: **the other side's capacity**. If the Database pool max is 5, more than 5 routes doing inserts just wait. Salesforce limits how many long-running requests (20 seconds or more) an org accepts at once; its limits page gives 25 for production orgs. Pick the smaller of the formula and the downstream limit, then measure. The class's interview tip stands: you don't type 100 because it sounds fast.

### 4.6 Where does the memory go in Parallel For Each?

Into the output. It keeps a full Mule message (payload, attributes, error information) for every item until all are done, and MuleSoft's page warns that this can cause out-of-memory errors for a high number of entries and suggests batch processing for large sets. 10,000 items means 10,000 messages in memory at once. Use a **target variable**, or reduce the output (`payload map $.payload`) right after the scope.

### 4.7 For Each, Parallel For Each or bulk: what's a rough guide?

There's no fixed number; it depends on record size, worker memory and the systems involved. A reasonable starting point:

- A few hundred records, per-record results needed: For Each (with a pooling profile).
- Thousands of rows into one table: bulk insert in chunks.
- Hundreds of independent slow calls (an API per record): Parallel For Each with a sensible max concurrency.
- Tens of thousands, or it must survive a restart, or the caller can't wait: Batch Job (Day 50).

Then test with the volumes from the non-functional requirements, as the class said, before you trust any of it.

## 5. When it breaks

**`Cannot coerce Array ([]) to Number`**
- *Why:* The inside got the whole list instead of one employee (Collection wrong, or the For Each config not saved)
- *Fix:* Check the payload in the debugger in iteration 1; it should be one object

**`Duplicate entry '1003' for key 'employees_info.PRIMARY'`**
- *Why:* An id that already exists in the table
- *Fix:* Expected for resends; collect it as a failure, or use an upsert-style statement if resends should update

**Bulk insert fails and you can't tell which row**
- *Why:* One error for the whole chunk
- *Fix:* Retry that chunk row by row with Try, or validate the rows before the call

**Parallel For Each raises `MULE:COMPOSITE_ROUTING`**
- *Why:* At least one route failed and there was no Try inside
- *Fix:* Try + On Error Continue inside, or read the results and failures from the error in the handler

**A variable is empty or `null` after Parallel For Each** (the class got `Expecting Array or Object but got Null`)
- *Why:* Variables set inside Parallel For Each don't survive the scope
- *Fix:* Use the scope's output list (or its target variable) instead

**Database timeouts or "too many connections" with Parallel For Each**
- *Why:* No max concurrency, so more simultaneous inserts than the pool or the database allows
- *Fix:* Max concurrency at or below the pool size; size the pool with the DBA

**Out of memory on large lists**
- *Why:* Parallel For Each keeps every result message
- *Fix:* Target variable, smaller output, chunks, or a Batch Job

**`Address already in use` when you deploy the demo**
- *Why:* Another app (often the previous project) still holds port 8081, as in class
- *Fix:* Stop it, or change the port in the property file

## 6. How real projects do it

- **Always a pooling profile** on Database configs that see real traffic, sized with the DBA.
- **Bulk insert in chunks of a few hundred** for loads into one table, inside a transaction if the chunk must be all-or-nothing.
- **Parallel For Each with a stated max concurrency**, taken from a property so it can be tuned per environment, never left unlimited against a database.
- **Collect ids and reasons**, not records. Return per-record results to the caller, or write failures to a table someone owns.
- **Performance-test with production-like volumes** from the non-functional requirements before go-live, and record the times, so you know when a change makes things slower.
- **Move long work out of the request.** If a request can carry thousands of records, accept it, answer 202 Accepted, and process in the background (Async, a queue, or a Batch Job). Callers shouldn't wait minutes for an HTTP response.

## 7. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Does the Database connector pool connections by default?** No; MuleSoft's docs say each statement opens and closes a connection unless you configure a pooling profile.
2. **How does Parallel For Each report a failure in one item?** All routes still run; afterwards it raises `MULE:COMPOSITE_ROUTING` with both the results and the failures.
3. **What is the default max concurrency of Parallel For Each?** No limit; all routes run in parallel, bounded only by the runtime's threads. Set it explicitly.
4. **How do you get just the payloads from Parallel For Each's output?** `payload map $.payload`; the output is a list of messages, in the original order.
5. **How would you find the bad row when a bulk insert fails?** Retry that chunk row by row inside For Each + Try, or validate rows before the bulk call.
6. **What limits max concurrency besides CPU cores?** The downstream system: the database pool size, the database's own limits, the API's rate or concurrency limits.
7. **Bulk insert vs For Each with a pooled single insert: which is faster and why?** Bulk: one call carries many rows, so far fewer round trips and statement executions, even when connections are pooled.

## 8. Try it yourself

1. **Measure the overhead.** Insert 100 employees with For Each, no pooling profile, in run mode (not debug), and note the time. Add a pooling profile and run again with new ids. Then try bulk insert with Batch Size 50. *Expected:* each step is faster than the one before; bulk by the widest margin.
2. **See the order and the output.** Parallel For Each over `[1, 2, 3, 4, 5, 6, 7, 8]` with `payload * 10` inside, a Logger of the payload, and `payload map $.payload` after the scope. *Expected:* the logs in mixed order, the final output `[10, 20, 30, 40, 50, 60, 70, 80]` in the original order.
3. **A failing route.** Remove the Try from inside the Parallel For Each and send `[1, 2, "a", 4]`. *Expected:* the logs show that 1, 2 and 4 were still processed, and the flow ends in `MULE:COMPOSITE_ROUTING`, not at the first failure.

## 9. Where to read more

- The employee-insert flow and its results: [super-detailed §2–4](../super-detailed-notes/day49.md#2-the-use-case--insert-employees-with-for-each).
- Bulk insert and the connection lifecycle: [super-detailed §5](../super-detailed-notes/day49.md#5-bulk-insert).
- Parallel For Each as taught: [super-detailed §7–10](../super-detailed-notes/day49.md#7-parallel-for-each) (the error behaviour there is corrected in §4.4 above).
- The max concurrency formula: [super-detailed §11](../super-detailed-notes/day49.md#11-choosing-max-concurrency).
- How For Each treats payload and variables: [Day 48 Deep dive](../deep-dive/day48.md#2-the-idea-that-makes-everything-else-make-sense).
- When the data is too big for any of these: [Day 50 Deep dive](../deep-dive/day50.md#1-the-problem-in-one-minute).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Counting cores** for the max concurrency formula (the class used Task Manager): `nproc`, or `lscpu` for the details.
- **Checking the table** without MySQL Workbench: `mysql -u root -p mule -e "select count(*) from employees_info"`. Workbench also runs on Linux if you prefer it.
- **Making 100 test employees** for the assignment: `jq -n '[range(2000;2100) | {empId: ., empName: "Emp \(.)", empStatus: true, empSalary: 50000, empDesignation: "Developer"}]' > emp100.json` (install with `sudo apt install jq`).
- **Timing a run** instead of reading Postman: `curl -s -o /dev/null -w '%{time_total}\n' -H 'Content-Type: application/json' -d @emp100.json http://localhost:8081/employees` (use your listener's path).
- **Finding what holds port 8081:** `ss -ltnp | grep 8081`.
