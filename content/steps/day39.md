# Day 39 Steps: MUnit, recording a test for the GET flow

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Project: `hr-employees-sapi-7303` (main flow, and implementation flows for post, patch and get).

## 1. Check the pom before MUnit

Open `pom.xml` → Ctrl+F → `munit` → `String not found`. Nothing is added yet; the first test [adds it for you](#tip "Choosing Record test or Create blank test adds the MUnit dependencies and plugin to the pom.").

## 2. Make the request work locally first

1. Postman → in the collection, add a folder `local`.
2. The GET request → **Save As** → folder `local` → change the URL from CloudHub to [localhost](#tip "The recorder on your laptop only sees requests to your local app. A CloudHub URL never reaches it."):

   ```text
   GET http://localhost:8081/api/employees/1000
   ```

3. Run the app normally → send. Expected: `200` with employee 1000.

If you get `No listener for endpoint`, the path is wrong: [fix it before recording](#tip "In class the API path had been cleared. The recorder needs a request that succeeds.").

## 3. Prepare the MUnit run configuration

1. **Run** → **Run Configurations** → **MUnit** → the test recording configuration for the project.
2. **Arguments**:

   ```text
   -M-Dmule.env=dev -M-Dsecure.key=<your-secure-key>
   ```

3. **Apply**.

[Why](#tip "MUnit starts the app in its own run. It still needs the env and key to read config/dev.yaml and the encrypted values.") it's needed: `config/dev.yaml` holds the listener `0.0.0.0:8081`, `api/*`, the localhost database and encrypted credentials.

## 4. Comment out API Autodiscovery

`globall-config.xml` → the **API Autodiscovery** element → comment it out (Ctrl+Shift+/) to [run locally](#tip "Autodiscovery needs a connection to Anypoint Platform. Locally the class turned it off. In some companies it stays off locally and runs in the pipeline.").

Make sure the local database is running.

## 5. Record the test

1. Have the Postman request ready.
2. Right-click the **GET flow** (`get:\employees\(empid):hr-employees-sapi-7303-config`) → **MUnit** → **Record test for this flow**.
3. The app deploys; a pop-up waits for input.
4. Within [1–2 minutes](#tip "If no request arrives in time, start again.") send the request from Postman.

Recording works [only if the request succeeds](#tip "If the database fails mid-way, recording fails too.").

## 6. The New Recorded Test wizard

| Field | Value |
|---|---|
| Test name | the flow name + `-test` (proposed) |
| File name | `hr-employees-sapi-7303-suite` |

The file name is the [XML name + -suite](#tip "A suite is one file holding all tests for one Mule XML file. You can pick an existing suite from the drop-down.").

1. **Next** → **Set input and assert output**.
2. Select the **Flow Reference** to the implementation flow → mock it ([why](#tip "Jenkins has no database connection. Mocking the flow reference returns the recorded answer, so the test does not depend on the database.")).
3. Preview: test `get:employees(empid):hr-employees-sapi-7303-config-test`:

   ```text
   Behavior   : Mock when (flow reference) + Set Input (Set Event)
   Execution  : Flow Reference (the GET flow)
   Validation : Assert payload
   ```

4. **Finish**. A suite file appears in `src/test/munit`.

## 7. Look at what was generated

`pom.xml` (test scope):

| Added | Version in class |
|---|---|
| `munit-runner` | 2.3.9 |
| `munit-tools` | 2.3.9 |
| `munit-maven-plugin` | |

`src/test/resources/<test folder>/`:

| File | Holds |
|---|---|
| `set-event_payload.dwl` | empty string (GET has no body) |
| `set-event_attributes.dwl` | recorded headers, method `GET`, requestUri `/api/employees/1000`, URI params |
| `set-event_variable_N.dwl` | one per variable (`headers`, `queryParams`, `requestPayload`, `startTime`, `uriParams`…) |
| `mock_payload.dwl` | what the flow reference returned |

`mock_payload.dwl` in class:

```json
{
  "empId": 1000,
  "empName": "Suresh",
  "empSalary": 100000.0,
  "active": true,
  "empDesignation": "senior software engineer"
}
```

The **Assert expression** in Validation:

```dataweave
import getemployeeimplementationflowtest::assert_expression_payload
---
assert_expression_payload::main({payload: payload, attributes: attributes, vars: vars})
```

## 8. Debug it and fix the timeout

1. Right-click the test → **Debug** (no breakpoint needed, [it stops on its own](#tip "In class the debug run stopped automatically at the start of the test.")).
2. Step with **Next** → into the GET flow. The flow reference doesn't run; the mock's payload is used.
3. The MUnit tab turned red. **Window** → **Show View** → **Other** → **MUnit Errors**: timeout `120000` ms.
4. Click the test → **Test timeout** (ms): e.g. `240000` for [4 minutes](#tip "Debugging took longer than the default 2 minutes.").

## 9. Run the suite and see coverage

1. Right-click white space in the suite → **Run MUnit suite**.

Expected: `Tests run: 1, Failed: 0, Errors: 0`, green ticks on the processors that ran. The implementation flow has [no ticks](#tip "Its flow reference was mocked, so it never ran.").

2. **MUnit Coverage** → **Show coverage** / **Generate report**. Class: overall `9.52%`.

## 10. Test the implementation flow, both Choice routes

1. Right-click `get-employee-implementation-flow` → **MUnit** → **Record test for this flow** → send the employee 1000 request.
2. Wizard: select the **database call** → **Mock this processor** (default: payload and variables).
3. **Finish**. It goes in a [new suite file](#tip "The implementation flow is in a different XML file, so it gets its own suite.").
4. Record again for the Choice's **default** route (data not found) → put `default` in the test name. Use an employee ID that doesn't exist (your own choice; not recorded).
5. Run both suites.

Expected: all green, errors 0, failures 0. GET implementation flow: from about `83.3%` to `100%`. Overall: `14.2%`.

Next session: PATCH, POST and error tests.
