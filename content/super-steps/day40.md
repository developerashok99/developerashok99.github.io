# Day 40 Super steps: MUnit for PATCH and POST, error-handler tests and full coverage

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

MUnit adds a few more places (as on Day 39):

- **Test suite files** open as canvas tabs. A test is a box with three sections, top to bottom: **Behavior**, **Execution**, **Validation**.
- While a suite tab is open, the **Mule Palette** (right) has two more groups: **MUnit** (Set Event, Test…) and **MUnit Tools** (Mock when, Assert equals…).
- **MUnit Coverage** panel: on the left, below Project Explorer. The **MUnit** tab shows the run results.

Project: `hr-employees-sapi-7303`, with the Day 39 MUnit run configuration (`mule.env`, `secure.key`) and API Autodiscovery commented out.

## 1. Record the PATCH tests

1. Postman → open the PATCH request → **Save As** → folder `local` → in the copy, change the address bar to `http://localhost:8081/api/…`.
2. Studio → the main XML on the canvas → find the **PATCH flow** box → right-click its blue title bar → **MUnit** → **Record test for this flow**. When the pop-up waits for input → Postman → **Send**.
3. The **New Recorded Test** wizard: same suite as the main XML, names as proposed → **Next** → select the **Flow Reference** → mock it → **Finish**.
4. Open the implementation XML → right-click the `patch-employee-implementation-flow` title bar → **MUnit** → **Record test for this flow** → Postman → **Send** the same request.
5. Wizard: select **Update Employee Details in HR DB** → mock it → **Finish**. It goes in the implementation XML's own suite, which opens as its own tab.

Expected (PATCH test, on the suite's canvas): **Behavior** holds Mock when (Update) + Set Input; **Execution** a Flow-ref; **Validation** Assert payload.

## 2. Record the POST tests (a new ID each time)

Same clicks as for PATCH: save the POST request into `local` with a localhost URL, right-click the flow's title bar → **MUnit** → **Record test for this flow** → Postman → **Send**. Change the ID in Postman's **Body** before each recording:

| Recording | Employee ID in the body | Mock |
|---|---|---|
| Main POST flow | `1050` | Flow reference |
| `post-employee-implementation-flow` | `1051` | Create Employee Record in HR DB |

Use a [new ID for each recording](#tip "Recording runs the flow for real, so the insert happens. The same ID twice fails on the database, and a failed run cannot be recorded.").

Check the new rows: MySQL Workbench → the `EMPLOYEES_INFO` table → its rows show 1050 and 1051 (or send a GET request).

The database mock loads its answer from `src/test/resources/post-employees-implementation-flow-test/mock_payload.dwl` (in **Project Explorer**), so the test [never calls the database](#tip "Mock when in the Behavior section says: do not call it, use this payload.").

## 3. Create a blank error test

1. Main XML → right-click the **main flow**'s title bar → **MUnit** → **Create blank test for this flow**.
2. A new suite file opens on the canvas. Click the test box → **Mule Properties** → rename the test: `apikit-bad-request-test`.
3. **Project Explorer** → `src/test/munit` → right-click the new suite file → **Rename** → `hr-employees-sapi-7303-error-test-suite`.

Expected: **Behavior** and **Validation** are empty; **Execution** has a **Flow Reference** to `hr-employees-sapi-7303-main`. It starts at the [APIkit Router](#tip "A flow reference to a flow with a source starts at the first processor after the source, so no HTTP request is needed.").

## 4. Make the APIkit Router raise an error

1. **Mule Palette** → **MUnit Tools** → drag **Mock when** into the **Behavior** section of the test box.
2. Click it → **Mule Properties** → **Pick target processor** → a window lists your flows. Collapse the flows → expand the main flow → click **APIkit Router** → **OK**.
3. Attribute: **config-ref** ([doc ID also works](#tip "The attribute says which processor to mock when there are several of the same kind.")).
4. Further down the Mock when properties are **payload**, **attributes** and **Error** sections. In **Error** → Error type ID: `APIKIT:BAD_REQUEST` (copied from the common error handler's On Error Propagate: open that XML, click the handler's orange bar, copy its type).
5. **Ctrl+S** ([before running](#tip "In class the picked processor was lost once because the file was not saved.")).

## 5. Set the expected error type

Click the test box → **Mule Properties** → **Expected error type**: `APIKIT:BAD_REQUEST`. **Ctrl+S**.

Run it: right-click white space in the suite tab → **Run MUnit suite**. Expected: the **MUnit** tab goes green. In a debug run the router raises the error, the matching handler runs, and the error handler gets green ticks.

The test in XML (under the canvas → **Configuration XML**):

```xml
<munit:test name="apikit-bad-request-test" expectedErrorType="APIKIT:BAD_REQUEST">
  <munit:behavior>
    <munit-tools:mock-when processor="apikit:router">
      <munit-tools:with-attributes>
        <munit-tools:with-attribute attributeName="config-ref"
            whereValue="#['hr-employees-sapi-7303-config']"/>
      </munit-tools:with-attributes>
      <munit-tools:then-return>
        <munit-tools:error typeId="APIKIT:BAD_REQUEST"/>
      </munit-tools:then-return>
    </munit-tools:mock-when>
  </munit:behavior>
  <munit:execution>
    <flow-ref name="hr-employees-sapi-7303-main"/>
  </munit:execution>
</munit:test>
```

## 6. One test per error type

1. Under the canvas → **Configuration XML** tab → select the whole `<munit:test>` … `</munit:test>` block (lines 11–25 in class) → **Ctrl+C**.
2. Click after the block's end → **Ctrl+V** **nine** times → Studio asks about doc IDs: accept new ones. Errors show: duplicate test names.
3. Switch back to **Message Flow** (under the canvas). Now ten test boxes are stacked. For each copy, in the [UI, not the XML](#tip "Class suggestion: copy in XML, edit in the property panels, so you do not break a bracket or a double quote."): click the test box → change the **test name** and the **Expected error type**; click its Mock when → change the **error type**.

Types used in class include `APIKIT:NOT_FOUND`, the unsupported media type error, `APIKIT:NOT_IMPLEMENTED`, the DB errors and `ANY`; use the types in your own common error handler.

**Ctrl+S** → right-click white space → **Run MUnit suite**. Expected: **MUnit** tab: `10` tests, errors 0, failures 0. **MUnit Coverage** → **Generate report**: error handler coverage `100%`, overall `38%`.

| Right-click a test box | Effect |
|---|---|
| **Ignore test** | That test doesn't run |
| **Enable test** | Runs again |
| **Ignore other tests** | Only this one runs |

## 7. Set Event: copy one, don't write it

The error test ran [without a Set Event](#tip "The router was mocked, so nothing read the input. A missing value just gives null.").

If a test does need input:

1. Record any test for that flow (class: POST with ID `1052`).
2. In that recorded test's **Behavior** section, select its **Set Event** (from the **MUnit** palette group, not MUnit Tools) → **Ctrl+C** → click into your test's Behavior → **Ctrl+V**.
3. **Project Explorer** → `src/test/resources` → check you opened the [right recorded files](#tip "The 7303 main test's set-event_payload and set-event_attributes, not the GET test's.").

## 8. Check message and status with Assert equals

**Mule Palette** → **MUnit Tools** → drag **Assert equals** into the **Validation** section (twice). Click each → **Mule Properties** → **actual** and **expected**:

```text
Assert equals  actual: #[payload.message]   expected: <the handler's error message>
Assert equals  actual: #[vars.httpStatus]   expected: 500
```

For `DB:CONNECTIVITY` the common error handler returns `500`. A failing assert shows its message in the **MUnit** tab, with expected vs actual.

Result in class: this test kept failing with `InterceptionException` (errorType `DB:CONNECTIVITY`, empty description), seen in the **Mule Debugger**. The class fixed an expression to `vars.httpStatus`, then commented the test out (**Configuration XML**, select it, Ctrl+Shift+/) and deleted it.

Correction: [the asserts never ran](#tip "The handler uses On Error Propagate, so the error leaves the Flow Reference and MUnit skips Validation."). Either set the **Expected error type**, or wrap the Flow Reference in a **Try** with **On Error Continue** inside Execution so the asserts run:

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
</munit:validation>
```

Write `expected="#[500]"`, [not `"500"`](#tip "Without #[ ] the expected value is the text 500, which does not equal the number 500.").

## 9. Run all suites

1. Menu bar → **Run** → **Run Configurations** → left list → **MUnit** → the app (7303) is preselected.
2. **Arguments**: `-M-Dmule.env=dev -M-Dsecure.key=<your-secure-key>`.
3. On the right, the error test suite is listed from the last run → select it → **Remove**. [Empty means all](#tip "An empty list runs every suite and every test in the project.").
4. **Apply** → **Run** (bottom right of the dialog).

Expected: the **MUnit** tab shows `18` tests, all green (ignore the warnings; a red one would be a failure).

5. **MUnit Coverage** panel (left) → **Generate report**. Class: `100%`.

| Report column | Meaning |
|---|---|
| Containers | Flows |
| Weight | This XML's share of the project's components |
| Coverage | Percent of this XML's components covered |

The Choice itself isn't counted as a component. Most companies ask for at least 80%.

## 10. A student's recording error (not solved in class)

`Cannot load class 'javax.activation.MimeTypeParseException'` on Mule 4.8.0. Checked: **Run** → **Run Configurations** → the test recording entry, Autodiscovery commented out, and `pom.xml` `app.runtime` 4.8.0 vs the Studio runtime (a mismatch). Left for the next session.
