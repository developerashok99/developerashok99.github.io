# Day 39 Deep dive: MUnit, mocks and coverage, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every screen, file and hiccup while recording the GET test. This page explains the topic: what an MUnit test really is, **why** each part of a recorded test exists, **what you see when it works**, and **what breaks if you skip a step**. It also covers what the class didn't: running the tests with Maven on Linux, the coverage gate in the pom, and how real projects organise tests. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day39.md).

## 1. The problem in one minute

Your HR system API works. You tested it in Postman: `GET /api/employees/1000` returns Suresh. Three months later someone changes the DataWeave in the POST flow, and a shared variable that GET also uses is renamed. Nobody opens Postman for GET again, because nobody touched GET. It breaks in UAT, or worse, in production.

Manual Postman checks have two weaknesses. They are done **once**, when the feature is new, and they need **real systems**: the database must be up and hold employee 1000.

An MUnit test fixes both. It is a small piece of the project that:

- feeds a flow a fixed input,
- replaces every outside call (the database, another API) with a stored answer,
- checks the result against what you expect,

and it runs again, in seconds, every time anyone builds the project. Because the outside calls are replaced, it runs on a build server that has no route to your database.

**Rule of thumb:** a unit test checks **your logic**: the routing, the mapping, the error handling. It does not check that the database or the other API is alive. That is integration testing, which QA does in SIT.

## 2. The idea that makes everything else make sense

An MUnit test is a **flow that runs another flow** under controlled conditions. It has three sections, and they always run in this order:

```mermaid
flowchart TD
  B["Behavior: mocks and input"] --> E["Execution: flow-ref to your flow"]
  E --> F["Your flow runs"]
  F --> M{"Reaches a mocked processor?"}
  M -->|"yes"| R["Stored answer returned"]
  M -->|"no"| F
  R --> V["Validation: asserts"]
  V --> P["Pass or fail"]
```

- **Behavior** prepares the world: "when the Select on the HR database is called, don't call it, return this instead", and "the incoming event has these attributes".
- **Execution** calls your flow with a Flow Reference, exactly as another flow would.
- **Validation** looks at the event that came back and decides pass or fail.

What follows from it:

- **A mock is set up before the flow runs.** It is a rule ("when X is called, return Y"), not a step in the flow. That's why mocks live in Behavior and not in Execution.
- **Anything not mocked runs for real.** If you forget to mock the database Select, the test calls the database. It passes on your laptop and fails on the build server. That is the most common MUnit surprise.
- **The flow under test doesn't know it's being tested.** You change nothing in `src/main/mule` to make it testable. Tests live in `src/test/munit`, their files in `src/test/resources`, and none of it is packaged into the deployable jar.
- **Pass means "the result matched what you asserted", nothing more.** A test with no assertion passes as long as nothing throws an error. A green tick with an empty Validation section proves only that the flow didn't crash.

### Mock, spy and verify, in one line each

The class introduced these three; here is the precise job of each:

- **Mock when**: replaces a processor's result (payload, attributes, variables or an error) so the real call never happens. You can't mock a Logger or a Transform Message; MuleSoft's docs say so, and you wouldn't want to: they are your logic.
- **Spy**: runs assertions **before and/or after** a processor executes, without changing the event. Use it to check what was *sent* to the database, not only what came back.
- **Verify call**: checks **how many times** a processor ran (`times`, `atLeast`, `atMost`). Use it to prove the Choice took the route you think it did, or that a retry happened exactly three times.

## 3. Build it, with a check after each step

The class recorded tests for the GET flow of `hr-employees-sapi-7303` ([super-detailed §10–14](../super-detailed-notes/day39.md#10-hands-on-preparing-to-record)). Here are the same steps, each with its reason and what you should see.

### Step 1: make sure the app works before you record

Run the app normally and send the request you plan to record:

```text
GET http://localhost:8081/api/employees/1000
```

**Why:** the recorder captures a **real, successful run**. MuleSoft's *Test Recorder* page states it can't create a test for a flow where a Mule error is raised. If the request fails, there is nothing to record.

**You should see:** HTTP 200 with employee 1000. If you see `No listener for endpoint`, the URL or the listener path is wrong (the class hit exactly this); fix it now, not in the recording pop-up.

Two things that are easy to miss:

- **Postman must point at localhost.** A request saved for CloudHub goes to CloudHub, and the recorder on your laptop never sees it. A separate "local" folder in the collection keeps the two apart.
- **API Autodiscovery** needs a connection to Anypoint Platform with valid client credentials. Locally, the class commented it out. A cleaner option is to leave it in and supply the platform client ID and secret as arguments; either works for practice.

### Step 2: give the MUnit run configuration your properties

Run → Run Configurations → **MUnit** → the entry for your project → Arguments:

```text
-M-Dmule.env=dev -M-Dsecure.key=yourDevKey
```

**Why:** MUnit starts the app in its own run, separate from the Mule Application run configuration you set up on Day 14. The app still reads `config/${mule.env}.yaml` and still needs the secure key. Without them it fails at start-up for the same reason as on Day 14 ([Day 14 Deep dive §3](../deep-dive/day14.md#3-build-it-with-a-check-after-each-step)).

**You should see:** nothing yet. You find out in Step 3 whether the app deploys.

### Step 3: record

Right-click the GET flow's header → MUnit → **Record test for this flow**. Studio deploys the app and shows a pop-up waiting for input. Send the request from Postman.

**Why the rush:** the recorder is waiting for one real request. If none arrives, start again. Have Postman open with the request ready before you right-click.

**You should see:** the pop-up reports that input was recorded, and the *New Recorded Test* wizard opens.

**Minimum versions** (MuleSoft's *Test Recorder* page): Mule runtime 4.3.0, Studio 7.5.0, MUnit 2.2.5. The class's 4.4.0 runtime is fine.

### Step 4: name the test and choose what to mock

The wizard proposes `<flow-name>-test` inside a suite file named after the XML: `hr-employees-sapi-7303-suite.xml`. A **suite** is just one XML file holding several tests. Keep the convention: one suite per Mule XML file makes it obvious where to find the tests for any flow.

Then choose what to mock. In the main GET flow, mock the **Flow Reference** to the implementation flow.

**Why mock the Flow Reference, not the database?** The main flow's job is to receive the request, log, transform and hand over. Its test should check only that. Everything behind the Flow Reference belongs to the implementation flow and gets its own test (Step 7). Mocking at the boundary of each flow keeps every test small.

**You should see:** a preview with *Mock when* and *Set Event* in Behavior, a Flow Reference in Execution, and an *Assert* in Validation. Finish creates the suite in `src/test/munit`.

### Step 5: look at what was generated

Three kinds of things appear:

1. **Dependencies in `pom.xml`**: `munit-runner` and `munit-tools` with `<scope>test</scope>`, and the `munit-maven-plugin`. The test scope keeps them out of the deployable jar.
2. **A folder of `.dwl` files** in `src/test/resources`, one per test. Set Event loads the recorded payload, attributes and variables from them with `readUrl('classpath://…')`, and the mock loads its stored answer from `mock_payload.dwl`.
3. **The test XML**. Read it once in the XML view; it is short and it tells you exactly what the test does.

**Why `.dwl` files instead of values written in the XML?** The attributes of a real HTTP request (headers, URI parameters, query parameters, method) are a big structure. Keeping it in a file keeps the test readable, and you can edit the input without touching the XML.

**Read the generated assertion critically.** A recorded test asserts that the **whole** output equals the recorded output. That's strict: if the output later gains a field, the test fails even though nothing is wrong. For important flows, many teams replace it with a few targeted checks:

```xml
<munit:validation>
  <munit-tools:assert-that expression="#[payload.empId]"
                           is="#[MunitTools::equalTo(1000)]"
                           message="Wrong employee returned"/>
  <munit-tools:verify-call processor="mule:flow-ref" times="1"/>
</munit:validation>
```

### Step 6: run the suite

Right-click the canvas of the suite → **Run MUnit suite**.

**You should see:** the MUnit view reporting 1 run, 0 failures, 0 errors, and **green ticks** on the processors that ran in the main flow. The implementation flow stays unticked, because the Flow Reference was mocked and it never ran.

### Step 7: test the implementation flow and both Choice routes

Record again on the GET **implementation** flow. This time mock the **database Select**, the real outside call. The Choice in that flow has two routes (employee found, not found), and one request only takes one of them.

**Why two tests:** coverage counts processors that actually ran. A request for employee 1000 never enters the "not found" route. Record a second test with an ID that doesn't exist, name it so the route is obvious (`…-default-route-test`), and both routes are covered.

**You should see:** both tests green, and the GET implementation flow at 100% in the coverage report. The class went from 9.52% to 14.2% overall: GET is one flow out of many, which is why Day 40 continues with PATCH, POST and the error handler.

## 4. The doubts you will have

### 4.1 If the database is mocked, does recording still hit the database?

Yes. The recorder runs the flow for real and **captures** what the database returned. Only when the test runs later is the mocked call skipped. For a GET that's harmless. For a POST it really inserts a row, which is why Day 40 uses a new employee ID for each recording.

### 4.2 Why can't I record a failure?

The recorder only records a run that ended successfully. Error tests are built by hand: a mock that returns an **error** instead of a payload. That's Day 40.

### 4.3 The test passed. Does that mean the API works?

It means **your flow's logic** produced what you asserted, given the inputs and mock answers you supplied. It doesn't prove the real database has that table, the SQL is valid against it, or the other API still has the same contract. QA's SIT tests in a real environment cover that.

### 4.4 Should Set Event go in Behavior or Execution?

Either works. Both run before the Flow Reference. The recorder puts it in Behavior. Some teams put it in Execution, just before the Flow Reference, so the test reads "with this input, run this flow". Pick one style per project.

### 4.5 Where does coverage come from, and what counts?

MUnit tracks which **event processors** ran during the test run and reports it at three levels: the whole **application**, each **resource** (Mule XML file) and each **flow**. MuleSoft's coverage page doesn't list exactly which processor types are counted, so treat a single percentage point as approximate; the trend is what matters.

### 4.6 Why did debugging the test fail with a timeout?

A test that takes longer than **2 minutes** fails automatically (120,000 ms). Stepping through in the debugger counts. Raise the test's *Timeout* attribute while you debug a long flow, and put it back afterwards so a really stuck test still fails.

### 4.7 Do the tests go into the deployable jar?

No. Everything under `src/test` and every `test`-scoped dependency stays out of the packaged application. Tests cost nothing at runtime.

### 4.8 Recorded or hand-written: which do real projects use?

Both. Recording is fast for success paths and gives you the input files for free. Hand-written tests are needed for errors and are easier to keep tidy. A common pattern is to record first, then trim the generated assertion to the fields that matter.

## 5. When it breaks

**`No listener for endpoint` when you send the request during recording**
- *Why:* The URL doesn't match the listener path, or the app's path changed
- *Fix:* Test the request with a normal Run first (Step 1), then record

**The app never deploys when you start recording or run a suite**
- *Why:* The MUnit run configuration has no `mule.env` / `secure.key`, or Autodiscovery can't reach the platform
- *Fix:* Add the arguments to the **MUnit** run configuration (Step 2); provide platform credentials or disable Autodiscovery locally

**Recording fails after you sent the request**
- *Why:* The flow raised an error (database down, row not found as an error, duplicate insert)
- *Fix:* Make the request succeed in Postman first; only successful runs can be recorded

**The test passes on your laptop but fails in the pipeline with a connection error**
- *Why:* An outside call wasn't mocked, so the test tried the real database or API from the build server
- *Fix:* Mock every connector call that leaves the app (database, HTTP Request, Salesforce, SFTP); check with a debug run that none of them runs for real

**The MUnit view turns red after a long debug session**
- *Why:* The 2-minute test timeout expired while you were stepping
- *Fix:* Raise the test's Timeout while debugging (Window → Show View → MUnit Errors shows the real reason)

**A recorded test starts failing after a harmless change to the output**
- *Why:* The generated assertion compares the **whole** payload with the recorded one
- *Fix:* Assert the fields that matter with Assert That, or re-record

**The MUnit and MUnit Tools palettes are missing**
- *Why:* They appear only when an MUnit test file is open
- *Fix:* Create or open a test first; the first test also adds the dependencies to the pom

## 6. How real projects do it

### The pipeline gate

The "80% or the deployment fails" rule from class lives in the **pom**, in the MUnit Maven plugin's configuration:

```xml
<coverage>
  <runCoverage>true</runCoverage>
  <failBuild>true</failBuild>
  <requiredApplicationCoverage>80</requiredApplicationCoverage>
  <formats>
    <format>console</format>
    <format>html</format>
  </formats>
</coverage>
```

`requiredResourceCoverage` and `requiredFlowCoverage` set the same kind of minimum per XML file and per flow. A level that isn't set means no requirement. The pipeline (Jenkins, GitHub Actions, Azure DevOps, Bitbucket Pipelines) only runs `mvn clean test` or `mvn clean deploy`; the pom decides whether the build fails.

### What gets left out of coverage

Some flows can't be tested meaningfully on a build server (a scheduler that only starts another flow, for example). The plugin's `<ignoreFlows>` and `<ignoreFiles>` remove them from the count. Use it sparingly and write the reason in the pom; a reviewer should be able to see why a flow is exempt.

### Naming and layout

- One suite per Mule XML: `hr-employees-sapi-7303-suite.xml`, `get-employee-implementation-suite.xml`.
- Test names that say the scenario: `get-employee-found-test`, `get-employee-not-found-test`, `apikit-bad-request-test`.
- Shared input files in a clearly named folder under `src/test/resources`, not one copy per test.
- **Tags** (`success`, `error`, `smoke`) let you run a subset: `mvn clean test -Dmunit.tags=smoke`.

### Test data

Recorded files contain whatever the real system returned. If that was a real person's data, it is now in Git. Record against test data only, and look through the generated `.dwl` files before you commit them.

## 7. Interview corner

These questions go beyond the seven in the super-detailed notes:

1. **What's the difference between Mock when, Spy and Verify call?** Mock replaces a processor's result; Spy runs checks before or after a processor without changing the event; Verify call checks how many times a processor ran.
2. **Which processors can't be mocked?** Logger and Transform Message, according to MuleSoft's docs. They're your logic, so you test them rather than replace them.
3. **Where is the coverage threshold configured?** In the `munit-maven-plugin` configuration in the pom: `requiredApplicationCoverage`, `requiredResourceCoverage`, `requiredFlowCoverage`, with `failBuild` set to true.
4. **How do you run one suite or one test from the command line?** `mvn clean test -Dmunit.test=<suite-regex>`, or `-Dmunit.test=<suite-regex>#<test-regex>` for one test.
5. **What are the limits of the Test Recorder?** Success runs only (no flows that raise errors), Mule 4.3.0+, and it can't mock inside a For Each or set mocks in referenced flows through its UI.
6. **What's the default MUnit test timeout?** 2 minutes; set the test's `timeOut` attribute to change it.
7. **Does an MUnit test need the real database?** Not if every outside call is mocked, and it shouldn't, because the pipeline usually can't reach it.
8. **How do you skip tests in a build?** `-DskipTests` on the Maven command, or `<skipMunitTests>true</skipMunitTests>` in the plugin configuration. Teams usually forbid this for release builds.

## 8. Try it yourself

1. **Prove the mock works.** Stop MySQL and run the GET implementation test. *Expected:* it should still pass, because the Select is mocked and never called. Now delete the Mock when and run again. *Expected:* a database connectivity error, which is what the pipeline would see.
2. **Make an assertion fail on purpose.** In the main GET test, change the expected `empName` in the mock's `mock_payload.dwl` but not in the assertion's expected file. *Expected:* a failure that shows expected vs. actual. Undo it.
3. **Cover the second route.** Record a test for an employee ID that doesn't exist. *Expected:* the "not found" route gets green ticks, and the implementation flow reaches 100% in the coverage report.

## 9. Where to read more

- The exact screens from class, including the generated files: [super-detailed notes for Day 39](../super-detailed-notes/day39.md), especially [§12 What got generated](../super-detailed-notes/day39.md#12-what-got-generated).
- Coverage numbers from class: [§14 Running and coverage](../super-detailed-notes/day39.md#14-running-and-coverage).
- Why the MUnit run needs `mule.env` and the key: [Day 14 Deep dive §2](../deep-dive/day14.md#2-the-idea-that-makes-everything-else-make-sense).
- The next step, error tests and full coverage: [Day 40 Deep dive](../deep-dive/day40.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio and MySQL:** `./AnypointStudio` from its folder; make sure the database is up before you record (`sudo systemctl status mysql`, then `start` if needed).
- **Sending the request without Postman:** `curl -i http://localhost:8081/api/employees/1000` works as the recording input.
- **Maven:** `sudo apt install maven`, then `mvn -v` to check it uses your JDK (set `JAVA_HOME` if not).
- **Running all tests from a terminal:** in the project folder, `mvn clean test -Dmule.env=dev -Dsecure.key="$KEY"` (read the key with `read -rs KEY` so it isn't saved in your shell history). Values passed with `-D` override any other property.
- **Enterprise runtime:** Maven may need credentials for MuleSoft's Enterprise repository in `~/.m2/settings.xml`; the `<server>` `id` must match the repository id in the pom. Ask your team for them.
- **Where the reports land:** the HTML coverage report in `target/site/munit/coverage/` (open its HTML file with `xdg-open`), test results in `target/surefire-reports/`.
- **Paths are case-sensitive:** `readUrl('classpath://…')` paths must match the folder names under `src/test/resources` exactly, or the test passes on Windows and fails on Linux and in the pipeline.
