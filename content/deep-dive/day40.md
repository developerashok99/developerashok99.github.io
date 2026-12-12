# Day 40 Deep dive: error-handler tests and full coverage, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the PATCH and POST recordings, the ten copied error tests, and the DB:CONNECTIVITY test that wouldn't pass. This page explains the topic: how a test can make a processor fail on purpose, **why** the error test passes, **why** the class's assertion-based error test failed and how to write it so it works, and how to get the whole project covered. It also covers running everything from a Linux terminal. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day40.md).

## 1. The problem in one minute

On Day 39 every test was a success story: the request arrived, the database answered, the employee came back. But half of the code in a real API is the **error handler**: the `APIKIT:BAD_REQUEST` branch that returns 400, the `DB:CONNECTIVITY` branch that returns 500, the `ANY` branch that catches the rest. In production, that half is what customers see on a bad day.

You can't record those paths. The recorder only captures runs that ended successfully, and you can't ask the real database to go down on cue every time the build runs.

So you **fake the failure**. A mock can return an error instead of a payload: "when the APIkit Router is called, raise `APIKIT:BAD_REQUEST`". The flow then behaves exactly as if the router had rejected a real request, and your error handler runs. You check that it did the right thing.

**Rule of thumb:** for each `on-error-*` branch in your handlers, there should be at least one test that makes that error happen and checks the result.

## 2. The idea that makes everything else make sense

An error test can check its result in **two places**, and which one works depends on whether the error **leaves the flow**.

```mermaid
flowchart TD
  M["Mock raises APIKIT:BAD_REQUEST"] --> H["Handler: On Error Propagate"]
  H --> Q{"How does the test check?"}
  Q -->|"expectedErrorType"| A["Error leaves flow-ref: pass"]
  Q -->|"asserts only"| B["Validation skipped: test errors"]
  Q -->|"Try in Execution"| C["Error caught: asserts run"]
```

The class's common error handler uses **On Error Propagate**: it builds the error response and then **re-raises** the error. To the test, that looks like the Flow Reference failed. From there:

- **`expectedErrorType` on the test** says "this test *should* end in this error". The error comes out, it matches, the test passes. That's why the ten copied tests were green.
- **Assertions alone in Validation never run.** MuleSoft's *Testing and Mocking Errors* cookbook says it plainly: when the flow propagates the error, the Validation section is skipped. The test ends with an unexpected error. That is what happened to the class's DB:CONNECTIVITY test (§5).
- **A Try with On Error Continue around the Flow Reference**, inside Execution, catches the propagated error, so Execution finishes normally and the assertions run. This is the documented way to verify things after an error.

What follows from it:

- **Know your handler type before you write the test.** With On Error Continue in the flow, the flow-ref returns normally: `expectedErrorType` would *fail* the test ("expected an error, none was thrown"), and plain assertions work.
- **`expectedErrorType` checks the type only.** It doesn't check the status code or the message. If those matter (they do, for an API), add `expectedErrorDescription` or use the Try approach and assert on them.
- **A mocked error can only be a type the flow knows.** MuleSoft's *Mock When* page says you can return error types from the modules the flow uses; anything else arrives as `MULE:UNKNOWN`.

## 3. Build it, with a check after each step

### Step 1: record PATCH and POST (and know what recording does to your data)

The recordings are a repeat of Day 39 ([super-detailed §4–5](../super-detailed-notes/day40.md#4-patch-tests)): main flows mock the Flow Reference, implementation flows mock the database processor.

**Recording runs the flow for real.** The PATCH really updates employee data and the POST really inserts a row. That's why the class used **1050** for one POST recording and **1051** for the other: inserting the same ID twice fails on the primary key, and a failed run can't be recorded.

**You should see:** new rows in `EMPLOYEES_INFO` after each POST recording, and new tests in the main suite and in the implementation suite. Delete the test rows afterwards, or record against a database you can reset.

### Step 2: create a blank test for the main flow

Right-click the main flow → MUnit → **Create blank test for this flow**. Name it `apikit-bad-request-test` and put it in its own suite, `hr-employees-sapi-7303-error-test-suite`.

**Why a separate suite:** error tests share setup and are easy to run together. Keeping them apart from the recorded success tests also stops a re-recording from touching them.

**You should see:** a test with an empty Behavior, an empty Validation, and a Flow Reference to `hr-employees-sapi-7303-main` in Execution.

**Where does that Flow Reference start?** At the **first processor** of the main flow, the APIkit Router. The HTTP Listener (the source) never runs, so you don't need a real HTTP request. This also means nothing turns `vars.httpStatus` into an HTTP status code: there's no listener response. In a test you check the variable itself.

### Step 3: make the router fail

Drag **Mock when** (MUnit Tools) into Behavior. *Pick target processor* → the APIkit Router in the main flow. Identify it by an attribute, **config-ref**. In the mock's Error section, set the type to `APIKIT:BAD_REQUEST`. Save.

```xml
<munit-tools:mock-when processor="apikit:router">
  <munit-tools:with-attributes>
    <munit-tools:with-attribute attributeName="config-ref"
        whereValue="#['hr-employees-sapi-7303-config']"/>
  </munit-tools:with-attributes>
  <munit-tools:then-return>
    <munit-tools:error typeId="APIKIT:BAD_REQUEST"/>
  </munit-tools:then-return>
</munit-tools:mock-when>
```

**Why match by an attribute:** an app can have several routers or several database Selects. The attribute says *which* one. `config-ref` matches every processor using that configuration; `doc:id` matches exactly one. For a database mock in an implementation flow with several queries, `doc:id` is the safer choice.

**You should see:** after saving, the target processor still shown in the mock. The class lost it once because the file wasn't saved before running.

### Step 4: say what you expect

Click the test → **Expected error type** = `APIKIT:BAD_REQUEST`.

**Run it.** **You should see:** green; in a debug run, the router raises the error, the matching On Error Propagate branch runs, and the error-handler processors get green ticks.

One rule from MuleSoft's *MUnit test* page: for error types that belong to the **runtime itself** (the `MULE:` namespace), don't write the namespace in `expectedErrorType`: `RETRY_EXHAUSTED`, not `MULE:RETRY_EXHAUSTED`. Connector types such as `APIKIT:…` and `DB:…` keep their namespace. The same page says a test with an error type that doesn't exist in your app **doesn't run** at all.

### Step 5: one test per handler branch

The class copied the test nine times in the XML view and changed three things in each copy: the test name, the mocked error type and the expected error type.

**Why copy in XML but edit in the UI:** copying ten blocks is fast in XML; editing quotes and angle brackets by hand is where mistakes creep in. Studio's property panels keep the XML valid.

**You should see:** ten green tests in the error suite, the common error handler at 100%, and the overall coverage up to about 38%.

**Covering the `ANY` branch:** `ANY` catches whatever the branches above it didn't. To reach it, mock an error type that **no earlier branch lists** and expect that same type back. If you mock a type an earlier branch handles, that branch runs instead and `ANY` stays uncovered.

### Step 6: check the message and status, the way that works

To check what the handler built, wrap the Flow Reference in a **Try** inside Execution:

```xml
<munit:execution>
  <try>
    <flow-ref name="hr-employees-sapi-7303-main"/>
    <error-handler>
      <on-error-continue type="DB:CONNECTIVITY"/>
    </error-handler>
  </try>
</munit:execution>
<munit:validation>
  <munit-tools:assert-equals actual="#[vars.httpStatus]" expected="#[500]"/>
  <munit-tools:verify-call processor="mule:logger" atLeast="1"/>
</munit:validation>
```

**Why it works:** the propagated error is caught inside the test, Execution ends normally, and Validation runs.

**Check what survives before you assert.** Variables set by the handler are normally still on the event. Whether the payload the handler built is still there after the Try depends on your handler, so look once in a debug run (breakpoint on the first assertion) and assert on what you see.

**`expected="#[500]"`, not `expected="500"`.** Without `#[...]`, the expected value is the text `"500"`, and if your handler stores the status as a number, the comparison fails.

### Step 7: run everything

Run → Run Configurations → **MUnit** → your project. On the right is the list of suites to run. After you ran one suite, **only that suite is listed**. Remove it: an empty list means **all suites**.

**You should see:** every test in the project run (18 in class), all green, and *MUnit Coverage → Generate report* showing the per-file and overall figures. The class reached 100%.

## 4. The doubts you will have

### 4.1 Why did the test pass without any Set Event?

The router was mocked, so nothing read the request. Processors before the failure point only needed what they had, and DataWeave reading a missing field returns `null` rather than failing. If a processor before the mocked one does need input, add a Set Event. The quick way, as in class: record any test for that flow and copy its Set Event.

### 4.2 Expected error type, or assertions?

Use `expectedErrorType` to prove **the right branch fired**. Use the Try approach (or `expectedErrorDescription`) when you also care about **what the handler produced**: the status variable, the message, that the error was logged. A good error test usually does both: one test per branch with `expectedErrorType`, plus one or two detailed tests for the branches your consumers depend on.

### 4.3 Why was the error message empty?

A mocked error has only what you give it. The class's mock had a type but no **cause**, so the error's description was empty, and the handler's `message` field came out empty. MuleSoft's *Mock When* page shows the `cause` parameter, which takes an exception with a message:

```xml
<munit-tools:error typeId="DB:CONNECTIVITY"
    cause="#[java!java::lang::Exception::new('Database is down')]"/>
```

The error's description normally comes from that cause's message, so the handler has something to report and you have something to assert. Check it once in a debug run.

### 4.4 Ten copies of one test: isn't there a better way?

MUnit has **parameterized suites**: one test, several named sets of values in `munit:config`, read with `${name}` in attributes or `p('name')` in DataWeave. It suits tests that differ only in input data. MuleSoft's page doesn't say whether `expectedErrorType` accepts a parameter, so for error-type tests the plain copies are the safe choice.

### 4.5 The report says 100%. Is the API fully tested?

It says every counted processor ran in at least one test. It doesn't say any assertion checked the result: ten tests with no Validation can still produce 100%. In code reviews, coverage is the minimum; the assertions are what catch bugs. The class also noticed that the Choice itself didn't seem to be counted as a component; MuleSoft's coverage page doesn't spell out which processor types count, so don't rely on that detail.

### 4.6 What do "Containers" and "Weight" mean in the report?

Containers are the flows in a file. Weight is that file's share of all the processors in the project. A file with a high weight and low coverage drags the total down the most, so it is the best place to add tests.

### 4.7 Ignore, or delete?

**Ignore** (`ignore="true"`, or right-click → Ignore test) keeps the test in the file but skips it. Useful while a dependency is being fixed. An ignored test is easy to forget, so add a `description` saying why, and treat it as a to-do. The class deleted the failing DB:CONNECTIVITY test; with the Try approach in Step 6, it could have been fixed instead.

## 5. When it breaks

**The error test "errors" instead of passing, and MUnit Errors shows an `InterceptionException` with the mocked type (the class's DB:CONNECTIVITY test)**
- *Why:* The handler propagated the error, and the test had no `expectedErrorType`, so the error was unexpected. The assertions in Validation never ran, because Validation is skipped when the error propagates
- *Fix:* Set `expectedErrorType`, or wrap the Flow Reference in a Try with On Error Continue in Execution (Step 6)

**A test with `expectedErrorType` fails, saying no error was thrown**
- *Why:* The branch that handled the error is On Error Continue, so the flow ended normally
- *Fix:* Remove `expectedErrorType` and assert on the result instead

**The mocked error comes out as `MULE:UNKNOWN`**
- *Why:* The type you mocked doesn't belong to any module the flow under test uses
- *Fix:* Mock a type from a module that flow really uses, or test the flow that does

**The test doesn't run at all**
- *Why:* `expectedErrorType` names a type that doesn't exist in your app, or a runtime type was written with `MULE:`
- *Fix:* Copy the type exactly from your error handler; for runtime types drop the `MULE:` prefix

**A different branch ran from the one you mocked for**
- *Why:* Branches are checked in order; an earlier branch's type list includes your mocked type (or it's `ANY`)
- *Fix:* Read the handler top to bottom; for the `ANY` branch, mock a type nothing earlier lists

**Assert equals on the status fails, showing 500 expected and 500 actual**
- *Why:* One side is text, the other a number
- *Fix:* `expected="#[500]"`

**The second POST recording fails**
- *Why:* The ID already exists, so the insert hits the primary key and the run isn't successful
- *Fix:* A new ID for every recording (the class's 1050, 1051, 1052)

**Running "all tests" runs only one suite**
- *Why:* The MUnit run configuration still lists the suite from your last run
- *Fix:* Remove it from the list; empty means everything

**Recording fails with `Cannot load class 'javax.activation.MimeTypeParseException'` (the student's Mule 4.8.0 setup)**
- *Why:* Not settled in class. The pom's `app.runtime` (4.8.0) didn't match the runtime Studio was using, and the MUnit version must also suit the runtime
- *Fix:* Make the pom's runtime match an installed Studio runtime. MuleSoft states MUnit 3.0 and later works with every Mule version since 4.3, so moving an old MUnit 2.x dependency to a current 3.x is a sensible first try on newer runtimes

## 6. How real projects do it

### What "fully tested" means on a real team

- Every flow has at least one success test.
- Every **error-handler branch** has a test that raises its error, usually with `expectedErrorType`.
- The branches consumers depend on (400, 404, 500) also have a test that asserts the **status and message** the API returns.
- Every **outside call** is mocked; a test that reaches a real system belongs in a separate integration-test stage, not in the unit-test run.

### Where the 80% comes from

The coverage gate sits in the pom's MUnit plugin configuration (`requiredApplicationCoverage`, `failBuild`; see the [Day 39 Deep dive §6](../deep-dive/day39.md#6-how-real-projects-do-it)). Some teams also set `requiredFlowCoverage` so a well-tested project can't hide one completely untested flow behind a good total.

### Error tests and shared error handlers

Many projects keep the common error handler in a **shared library** used by every API. Then its tests live with the library, once, and each API only tests its own branches. If every API carries the same ten copied tests, a change to the shared handler means editing ten tests in every project.

### In the pipeline

The pipeline runs `mvn clean test` (or a `deploy` that includes it). On failure, it keeps `target/surefire-reports/` and the coverage report as build artifacts, so whoever broke the build can see which test failed without rerunning it. Tags help split stages: `-Dmunit.tags=smoke` for a fast first check, then the full run.

## 7. Interview corner

These questions go beyond the six in the super-detailed notes:

1. **Your error handler uses On Error Propagate. What happens to your Validation section when the test triggers that error?** It is skipped, because the error leaves the flow. Use `expectedErrorType`, or catch the error with a Try in Execution and assert after it.
2. **How do you make a mock return an error with a message?** Set the error's `cause` to an exception with that message, for example `#[java!java::lang::Exception::new('Database is down')]`.
3. **How do you choose which processor a mock replaces?** By its processor name plus attributes such as `config-ref` or `doc:id`; `doc:id` matches exactly one processor.
4. **Can a mocked error be any type?** No. It must be a type from a module the flow under test uses; otherwise it arrives as `MULE:UNKNOWN`.
5. **What do `expectedErrorType` and `expectedErrorDescription` check?** The type of the error that ended the test, and that its description equals or contains the given text.
6. **What's a parameterized suite?** One set of tests run several times with different named parameter sets defined in `munit:config`.
7. **Does 100% coverage mean the API is tested?** No. It means every counted processor ran. Without assertions, nothing was checked.
8. **How do you run just the error tests in the pipeline?** Tag them (`tags="error"`) and run `mvn clean test -Dmunit.tags=error`, or select the suite with `-Dmunit.test=<suite-regex>`.

## 8. Try it yourself

1. **See Validation being skipped.** Create a DB:CONNECTIVITY error test with only `assert-equals` on `vars.httpStatus` and no expected error type. *Expected:* the test errors. Now wrap the Flow Reference in a Try with On Error Continue. *Expected:* it passes, and if you change the expected value to 501, it fails with expected vs. actual.
2. **Give the error a message.** Add a `cause` with the message `Database is down` to that mock. *Expected:* the handler's `message` field now contains it (check in a debug run); prove it with `expectedErrorDescription="Database is down"` on a test without the Try.
3. **Cover `ANY`.** Write the test that reaches the `ANY` branch of the common error handler. *Expected:* only that branch's processors get green ticks in the debug run.

## 9. Where to read more

- The exact screens from class: [super-detailed notes for Day 40](../super-detailed-notes/day40.md).
- How the blank error test was built: [§7 Error-handler tests](../super-detailed-notes/day40.md#7-error-handler-tests-manual).
- The test that failed, as it happened: [§10 The DB:CONNECTIVITY test](../super-detailed-notes/day40.md#10-the-dbconnectivity-test-that-failed).
- Running all suites and reading the report: [§11 Running all suites](../super-detailed-notes/day40.md#11-running-all-suites).
- Mocks, coverage and the pipeline gate: [Day 39 Deep dive](../deep-dive/day39.md#2-the-idea-that-makes-everything-else-make-sense).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Run every suite from a terminal:** `mvn clean test -Dmule.env=dev -Dsecure.key="$KEY"` in the project folder (key read with `read -rs KEY`). This does what the cleared MUnit run configuration does in Studio.
- **Run only the error suite:** `mvn clean test -Dmunit.test='hr-employees-sapi-7303-error-test-suite.*'`; add `#apikit-bad-request-test` after the suite pattern for one test.
- **Find the failure:** `ls target/surefire-reports/`, then read the report file for the failing suite with `less`.
- **Coverage report:** the HTML report is in `target/site/munit/coverage/` (it needs `runCoverage` and the `html` format in the pom); open it with `xdg-open`.
- **Checking the test rows the POST recordings created:** `mysql -u <user> -p -e 'SELECT * FROM EMPLOYEES_INFO WHERE ...'` against your database, instead of MySQL Workbench.
- **Quotes in the shell:** put `-Dmunit.test=` patterns in single quotes so bash doesn't expand `*` or `#` against your files.
