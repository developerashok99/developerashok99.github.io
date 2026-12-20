# Day 39 Super steps: MUnit, recording a test for the GET flow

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

MUnit adds a few more places today:

- **Test suite files** open as canvas tabs, like flows. A test is a box with three sections, top to bottom: **Behavior**, **Execution**, **Validation**.
- **MUnit Coverage** panel: on the left, below Project Explorer.
- The **MUnit** tab shows the test run results (green when all pass, red when something fails).

Project: `hr-employees-sapi-7303` (main flow, and implementation flows for post, patch and get). In **Project Explorer**, expand it with the **>** arrow.

## 1. Check the pom before MUnit

1. **Project Explorer** → your project → double-click `pom.xml` (near the bottom of the project's list). It opens as a new tab in the middle of the window.
2. Click inside it → **Ctrl+F** → a Find box opens → type `munit` → find. The box reports `String not found`.

Nothing is added yet; the first test [adds it for you](#tip "Choosing Record test or Create blank test adds the MUnit dependencies and plugin to the pom.").

## 2. Make the request work locally first

1. Postman → left sidebar → your collection → right-click it (or its three dots) → add a folder → name it `local`.
2. Open the GET request → **Save As** (the arrow beside **Save**, top right) → pick the folder `local` → save. In the copy, change the address bar from the CloudHub URL to [localhost](#tip "The recorder on your laptop only sees requests to your local app. A CloudHub URL never reaches it."):

   ```text
   GET http://localhost:8081/api/employees/1000
   ```

3. Studio: run the app normally (**Project Explorer** → right-click the project → **Run As** → **Mule Application**; wait for `DEPLOYED` in the **Console**). Postman → **Send**. Expected: `200` with employee 1000 in the response body.

If you get `No listener for endpoint`, the path is wrong: [fix it before recording](#tip "In class the API path had been cleared. The recorder needs a request that succeeds.").

## 3. Prepare the MUnit run configuration

1. Menu bar → **Run** → **Run Configurations**. A dialog opens: a list of run types on its left, the chosen entry's settings on its right.
2. In the left list, expand **MUnit** → click the test recording configuration for the project.
3. On the right → **Arguments** tab → type:

   ```text
   -M-Dmule.env=dev -M-Dsecure.key=<your-secure-key>
   ```

4. **Apply** (bottom right of the dialog) → close the dialog.

[Why](#tip "MUnit starts the app in its own run. It still needs the env and key to read config/dev.yaml and the encrypted values.") it's needed: `config/dev.yaml` holds the listener `0.0.0.0:8081`, `api/*`, the localhost database and encrypted credentials.

## 4. Comment out API Autodiscovery

1. **Project Explorer** → `src/main/mule` → double-click `globall-config.xml`. It opens on the canvas.
2. Under the canvas → **Configuration XML** tab. Find the **API Autodiscovery** element (`<api-gateway:autodiscovery … />`).
3. Select the whole element → **Ctrl+Shift+/**. It is wrapped in `<!-- … -->` and turns comment-coloured. This lets the app [run locally](#tip "Autodiscovery needs a connection to Anypoint Platform. Locally the class turned it off. In some companies it stays off locally and runs in the pipeline."). **Ctrl+S**.

Make sure the local database is running.

## 5. Record the test

1. Have the Postman request ready (the `local` one from section 2, open in its tab).
2. Studio → the main XML on the canvas → find the **GET flow** box (`get:\employees\(empid):hr-employees-sapi-7303-config`) → right-click its blue title bar → **MUnit** → **Record test for this flow**.
3. The app deploys (watch the **Console**). A pop-up appears and waits for input.
4. Within [1–2 minutes](#tip "If no request arrives in time, start again.") switch to Postman → **Send**. The pop-up reports the input was recorded, and the **New Recorded Test** wizard opens.

Recording works [only if the request succeeds](#tip "If the database fails mid-way, recording fails too.").

## 6. The New Recorded Test wizard

First page: two names, already proposed.

| Field | Value |
|---|---|
| Test name | the flow name + `-test` (proposed) |
| File name | `hr-employees-sapi-7303-suite` |

The file name is the [XML name + -suite](#tip "A suite is one file holding all tests for one Mule XML file. You can pick an existing suite from the drop-down.").

1. **Next**. The page **Set input and assert output** opens: it shows the flow's processors.
2. Select the **Flow Reference** to the implementation flow → mock it ([why](#tip "Jenkins has no database connection. Mocking the flow reference returns the recorded answer, so the test does not depend on the database.")).
3. The wizard then shows a preview of the test `get:employees(empid):hr-employees-sapi-7303-config-test`:

   ```text
   Behavior   : Mock when (flow reference) + Set Input (Set Event)
   Execution  : Flow Reference (the GET flow)
   Validation : Assert payload
   ```

4. **Finish**. The suite file opens as a new tab on the canvas, showing the test box with its three sections filled. In **Project Explorer** it is under `src/test/munit`. While a suite tab is open, the **Mule Palette** also has **MUnit** and **MUnit Tools** groups.

## 7. Look at what was generated

1. Open `pom.xml` again → **Ctrl+F** → `munit`. Now it is found (test scope):

| Added | Version in class |
|---|---|
| `munit-runner` | 2.3.9 |
| `munit-tools` | 2.3.9 |
| `munit-maven-plugin` | |

2. **Project Explorer** → `src/test/resources/<test folder>/` (expand with **>**). Double-click a file to open it:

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

3. Back in the suite tab → **Validation** section → click the assert → **Mule Properties**. Its **Assert expression**:

```dataweave
import getemployeeimplementationflowtest::assert_expression_payload
---
assert_expression_payload::main({payload: payload, attributes: attributes, vars: vars})
```

## 8. Debug it and fix the timeout

1. In the suite tab, right-click the test box → **Debug** (no breakpoint needed, [it stops on its own](#tip "In class the debug run stopped automatically at the start of the test.")). The **Mule Debugger** tab shows the current values.
2. Step with **Next** → into the GET flow. The flow reference doesn't run; the mock's payload is used.
3. The **MUnit** tab turned red. Menu bar → **Window** → **Show View** → **Other** → type or find **MUnit Errors** → open. It shows the error: timeout `120000` ms.
4. Click the test box (its title) → **Mule Properties** → **Test timeout** (ms): e.g. `240000` for [4 minutes](#tip "Debugging took longer than the default 2 minutes."). **Ctrl+S**.

## 9. Run the suite and see coverage

1. In the suite tab, right-click white space on the canvas (outside the test box) → **Run MUnit suite**.

Expected: the **MUnit** tab shows `Tests run: 1, Failed: 0, Errors: 0` (green). Switch to the main XML tab: the processors that ran have green ticks. The implementation flow has [no ticks](#tip "Its flow reference was mocked, so it never ran.").

2. **MUnit Coverage** panel (left, under Project Explorer) → **Show coverage** / **Generate report**. The report shows the overall figure and a per-flow breakdown. Class: overall `9.52%`.

## 10. Test the implementation flow, both Choice routes

1. Open the XML with `get-employee-implementation-flow` → right-click its blue title bar → **MUnit** → **Record test for this flow** → when the pop-up appears, Postman → **Send** the employee 1000 request.
2. Wizard: select the **database call** → **Mock this processor** (default: payload and variables).
3. **Finish**. It goes in a [new suite file](#tip "The implementation flow is in a different XML file, so it gets its own suite."), which opens as its own tab; a new folder appears in `src/test/resources`.
4. Record again for the Choice's **default** route (data not found) → put `default` in the test name. Use an employee ID that doesn't exist (your own choice; not recorded).
5. Run both suites (right-click white space in each suite tab → **Run MUnit suite**).

Expected: all green, errors 0, failures 0. **MUnit Coverage** → **Generate report**: GET implementation flow from about `83.3%` to `100%`. Overall: `14.2%`.

Next session: PATCH, POST and error tests.
