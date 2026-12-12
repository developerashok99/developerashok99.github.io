# Day 48 Deep dive: the For Each scope, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the configuration screen, the `[1,2,3,4,5] × 20` demo, the error on `"a"` and the results collected in variables. This page explains the topic: what For Each does to the payload and to variables and why, when you should not use it at all, and how to collect results without surprises. It also corrects the numbers in the class's error demo (§4.1). For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day48.md).

## 1. The problem in one minute

An HR system posts a list of new employees to your API: sometimes 3, sometimes 300. Each one must be inserted into the database, and the Salesforce team wants each one created as a Contact too. The Database Insert takes **one** row. Salesforce Create takes at most **200** records.

You need a way to say "do these steps for each employee in the list". That is For Each. The questions that come straight after are the ones this page answers: what is the payload after the loop, how do you know which employees failed, and what happens when employee number 7 breaks.

## 2. The idea that makes everything else make sense

**For Each borrows the payload and gives it back.** On the way in it puts the whole list aside, then hands the steps inside one item at a time as the payload. On the way out it puts the original list back. Variables are different: they are **shared** across all iterations and with the rest of the flow.

```mermaid
flowchart TD
  In["payload = the whole list"] --> Save[List saved as rootMessage]
  Save --> Item[payload = one item]
  Item --> Steps[Steps inside run]
  Steps --> More{More items?}
  More -->|yes| Item
  More -->|no| Back["payload = the list again"]
  Back --> After[Variables keep their changes]
```

What follows from it:

- **For Each has no output.** Whatever the steps inside produce is thrown away when the next item starts, and the original list comes back at the end. MuleSoft's *For Each Scope* page says it plainly: the output payload is the same as the input.
- **Anything you want to keep must go into a variable.** Results, counts, failures: put them in a variable that exists before the loop, and add to it inside.
- **Changes to variables survive.** A variable changed in iteration 3 is seen by iteration 4, and after the loop. That is what makes collecting results possible.
- **`counter` and `rootMessage` are the scope's own variables.** They exist only while the loop runs. `rootMessage` holds the whole message from before the split (which is how For Each can give the list back); `counter` is the number of the current iteration, starting at 1.

## 3. Build it, with a check after each step

The class's demo was `POST /foreach` with a list of numbers, multiplying each by 20 ([super-detailed §7](../super-detailed-notes/day48.md#7-simple-demo--12345--20)).

### Step 1: a plain loop

Listener → Logger → For Each (defaults) [Logger → Set Payload `#[payload * 20]` → Logger] → Logger.

**You should see**, for `[1,2,3,4,5]`: inside the loop the loggers print `1` then `20`, `2` then `40`, and so on, in order. After the loop the logger prints `[1,2,3,4,5]`, and that's also what Postman gets back. The 20s, 40s and 100 are gone.

### Step 2: a bad item, no error handling

Send `[1, 2, "a", 4, "b"]`.

**You should see:** `20` and `40`, then the error *You called the function '\*' with these arguments* for `"a"`. The loop **stops**: `4` and `"b"` are never touched. The error goes to the flow's error handler, and the caller gets an error. Note that anything done for items 1 and 2 (a database insert, say) **stays done**; For Each doesn't undo earlier iterations.

### Step 3: keep going past bad items

Wrap the steps inside in a **Try** with **On Error Continue**, logging the failure.

**You should see:** `20`, `40`, the error logged for `"a"`, `80`, the error logged for `"b"`. The loop finishes and the response is again the original list. Every item was tried, but you still don't know the results.

### Step 4: collect the results

Before the loop, one Transform with two variables:

```dataweave
// variable successResponse
[]
// variable errorResponse
[]
```

Inside the Try, after the multiplication, set **the same variable** again:

```dataweave
// variable successResponse
vars.successResponse ++ [payload]
```

In On Error Continue:

```dataweave
// variable errorResponse
vars.errorResponse ++ [{ value: payload, reason: error.description }]
```

After the loop, build the response from the variables:

```dataweave
%dw 2.0
output application/json
---
{ success: vars.successResponse, failed: vars.errorResponse }
```

**You should see**, for `[1, 2, "a", 4, "b"]`: `success` is `[20, 40, 80]` and `failed` has two entries, for `"a"` and `"b"`.

Two small choices in that code, both deliberate:

- **`++ [payload]` rather than `++ payload`.** With a number, both give the same array. But if `payload` is itself an array (Batch Size above 1, or a list returned by a connector), `++ payload` would merge its items in loose, while `++ [payload]` keeps it as one entry. Wrapping always does what you mean.
- **Errors keep the value and the reason.** "Item failed" is useless to whoever fixes the data. `error.description` says why.

## 4. The doubts you will have

### 4.1 The class's numbers for the error demo don't add up. Which are right?

For the input `[1, 2, "a", 4, "b"]`, the class (and the notes made from it) described the run as "20, 40, error for `a`, 60, error for `b`, 100". Those are the numbers for a different list, `[1, 2, "a", 3, "b", 5]`. With the list actually sent, the right numbers are:

- **The run:** `20`, `40`, error for `"a"`, `80`, error for `"b"`. Five iterations, three successes.
- **Collected results:** `success: [20, 40, 80]`, `failed: ["a", "b"]`. The Postman screenshot in class showed `[20, 40, 80 …]`; there is nothing after `80`.
- **The "variable set inside the loop" run:** the success variable ends as **`80`**, not `100`: the last item, `"b"`, fails before its success variable is set, so the last *successful* value, `80`, is what remains. The error variable ends as `"b"`.

The lesson the class drew is unchanged: a variable created fresh inside the loop keeps only the last value it was given.

### 4.2 Why exactly is the payload restored?

Because For Each was designed to run steps *for* each item, not to *build* something. Think of it as a loop statement, not a function. If you want a new list built from the old one, that's DataWeave's `map`, which returns the new list. For Each keeps the incoming message in `rootMessage` and makes it the payload again when it finishes.

### 4.3 Should I use For Each at all here?

Ask: **does each item need a connector call?**

- **No, it's only data reshaping** (multiply, rename fields, filter): use one Transform with `map`/`filter`. `payload map ($ * 20)` does the whole demo in one step, with an output you can use.
- **Yes, one call per item** (one DB insert, one HTTP call): For Each.
- **Yes, but the connector accepts many at once** (Bulk Insert, Salesforce Create with up to 200): For Each with a **Batch Size**, or no loop at all if the list is small enough. That's Day 49.
- **Yes, and the order doesn't matter and speed does:** Parallel For Each (Day 49).
- **Thousands of records, or they must survive a restart:** Batch Job (Day 50).

### 4.4 What does Batch Size really do?

It cuts the list into pieces of that size, and each piece is an iteration. MuleSoft's example: 200 items with Batch Size 50 give 4 iterations. With `[1,2,3,4,5]` and Batch Size 2 you get `[1,2]`, `[3,4]`, `[5]`. Each piece is **a list, even the last single one**, so the steps inside must expect a list. `payload * 20` then fails on the first piece. This is the setting you use to send 200 records per Salesforce Create, or 500 rows per Bulk Insert.

Don't confuse it with batch *processing* (Day 50). For Each with Batch Size 200 is still one thread, still in order, still inside the request.

### 4.5 Can the collection be something other than the payload?

Yes. Collection accepts any expression that gives a list, for example `#[payload.employees]` or `#[vars.orders]`. `rootMessage` still holds the whole message, and the payload still comes back unchanged afterwards. Using an expression here is cleaner than creating a variable just to feed the loop.

### 4.6 What about a variable created inside the loop?

It exists after the loop with the value from the **last iteration that set it**. That's rarely what you want, which is why results go into variables created before the loop. A good habit: create every variable you'll read after the loop *before* the loop, so the reader of your flow sees it.

### 4.7 Is it really one at a time?

Yes. For Each runs the items **one after another, in the list's order, on one thread**. A Flow Reference inside works the same way: the called flow finishes before the next item starts. If each item waits 200 ms for a database, 500 items take at least 100 seconds. Remember that number when you're tempted to loop over a big list inside an HTTP request.

### 4.8 What about loops inside loops?

They work. Give the inner For Each its own counter name (`lineCounter`, say) so you can tell the two counters apart in the debugger and in logs.

## 5. When it breaks

**You called the function '\*' with these arguments: … String ("a")**
- *Why:* An item of the wrong type; with no Try inside, the loop stops at that item
- *Fix:* Validate input before the loop, or Try + On Error Continue inside it

**The response is the original list, not your results**
- *Why:* For Each has no output; the payload is restored after it
- *Fix:* Collect in variables created before the loop; build the response after it

**The result variable holds only one value**
- *Why:* The variable is created fresh inside the loop each time (set to `[]` or to a single value), instead of adding to the one created before
- *Fix:* Create it before the loop; inside, `vars.x ++ [value]` with the **same** name

**Steps inside fail only when Batch Size is above 1**
- *Why:* Each iteration now gets a list, not one item
- *Fix:* Write the inside for a list (`payload map …`), or use an operation that takes many (Bulk Insert)

**`Cannot coerce Array … to Number` on the first item**
- *Why:* The loop isn't splitting the way you think: the Collection points at the wrong thing, or the config wasn't saved, so the inside gets the whole list (Day 49 hit this)
- *Fix:* Check Collection, and look at the payload in the debugger in iteration 1

**The request times out on big lists**
- *Why:* One slow call per item, in sequence
- *Fix:* Use bulk operations, Parallel For Each, or a Batch Job that runs in the background

## 6. How real projects do it

- **Validate first.** Is not empty collection (as the class did), plus checks on the items, before the loop. Rejecting a bad request up front is cheaper than half-processing it.
- **Decide what "partial" means.** If item 7 of 10 fails, do you keep 1–6? Return them as success and 7 as failed (the class's design)? Or undo everything (a transaction around the loop)? This is a business decision; write it in the API's description.
- **Store small results.** Collect the business key (employee id) and the error reason, not whole records. Each `++` builds a new array; with thousands of large records, that adds up in memory.
- **Log with the item's key.** "Insert failed for employee 1003: duplicate key" is useful at 2 a.m.; "iteration 4 failed" isn't.
- **Use Batch Size for connectors with limits:** 200 for Salesforce Create, a few hundred for Bulk Insert, tested with realistic volumes.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **How would you return only the doubled values of a list?** No For Each: `payload map ($ * 2)` in a Transform. For Each is for running processors per item.
2. **Does an error in iteration 5 undo iterations 1–4?** No. Their work is done; only a transaction around the scope would roll it back.
3. **With Batch Size 50, what is the payload inside the loop for a list of 120?** Lists of 50, 50 and 20. The last one is still a list.
4. **What is `rootMessage`, exactly?** The whole message before the split, kept by the scope so it can give the original payload back. It's removed when the scope ends.
5. **Why `++ [payload]` instead of `++ payload` when collecting?** If the payload is a list, `++ payload` merges its items in; wrapping keeps one entry per iteration.
6. **Can For Each iterate something other than the payload?** Yes, any expression giving a collection in the Collection field; the payload after the loop is still the original.
7. **For Each vs `map`?** For Each runs processors (connector calls) once per item and returns nothing; `map` is a DataWeave function that returns a new list and can't call connectors.

## 8. Try it yourself

1. **Prove the restore.** Put `#[payload * 20]` inside a For Each and log the payload after it. *Expected:* the original list. Replace the whole loop with a Transform `payload map ($ * 20)`. *Expected:* `[20, 40, 60, 80, 100]` comes out, and you've used one step instead of four.
2. **Watch the counter and the batch.** Set Batch Size 2, log `#["$(vars.counter): $(write(payload, 'application/json', {indent: false}))"]` inside, and send `[1,2,3,4,5]`. *Expected:* `1: [1,2]`, `2: [3,4]`, `3: [5]`.
3. **Collect with reasons.** Build Step 4 and send `[1, 2, "a", 4, "b"]`. *Expected:* `success: [20, 40, 80]` and two failures, each with the value and the multiplication error's description.

## 9. Where to read more

- The For Each configuration from class: [super-detailed §5](../super-detailed-notes/day48.md#5-for-each-configuration).
- Why the payload is unchanged: [super-detailed §6](../super-detailed-notes/day48.md#6-why-the-payload-is-unchanged).
- The failing element and Try + On Error Continue: [super-detailed §8](../super-detailed-notes/day48.md#8-a-failing-element) (the numbers there are the ones corrected in §4.1).
- Collecting results: [super-detailed §9](../super-detailed-notes/day48.md#9-collecting-results).
- The same pattern with real database inserts, bulk inserts and Parallel For Each: [Day 49 Deep dive](../deep-dive/day49.md#1-the-problem-in-one-minute).
- Why Salesforce needs chunks of 200: [Day 47 Deep dive §4.1](../deep-dive/day47.md#41-what-do-i-do-with-more-than-200-records).
