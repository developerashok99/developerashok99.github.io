# Day 40 Steps: MUnit for PATCH and POST, error-handler tests and full coverage

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Project: `hr-employees-sapi-7303`, with the Day 39 MUnit run configuration (`mule.env`, `secure.key`) and API Autodiscovery commented out.

## 1. Record the PATCH tests

1. Postman → the PATCH request → **Save As** → folder `local` → change the URL to `http://localhost:8081/api/…`.
2. Main XML → right-click the **PATCH flow** → **MUnit** → **Record test for this flow** → send the request.
3. Wizard: same suite as the main XML, names as proposed → mock the **Flow Reference** → **Finish**.
4. Right-click `patch-employee-implementation-flow` → **Record test for this flow** → send the same request.
5. Wizard: mock **Update Employee Details in HR DB** → **Finish** (it goes in the implementation XML's own suite).

Expected (PATCH test): Mock when (Update) + Set Input → Flow-ref → Assert payload.

## 2. Record the POST tests (a new ID each time)

| Recording | Employee ID in the body | Mock |
|---|---|---|
| Main POST flow | `1050` | Flow reference |
| `post-employee-implementation-flow` | `1051` | Create Employee Record in HR DB |

Use a [new ID for each recording](#tip "Recording runs the flow for real, so the insert happens. The same ID twice fails on the database, and a failed run cannot be recorded.").

Check the new rows: MySQL Workbench → `EMPLOYEES_INFO` (or a GET request).

The database mock loads its answer from `src/test/resources/post-employees-implementation-flow-test/mock_payload.dwl`, so the test [never calls the database](#tip "Mock when in the Behavior section says: do not call it, use this payload.").

## 3. Create a blank error test

1. Main XML → right-click the main flow → **MUnit** → **Create blank test for this flow**.
2. Rename the test: `apikit-bad-request-test`.
3. Rename the suite: `hr-employees-sapi-7303-error-test-suite`.

Expected: empty Behavior and Validation; Execution has a **Flow Reference** to `hr-employees-sapi-7303-main`. It starts at the [APIkit Router](#tip "A flow reference to a flow with a source starts at the first processor after the source, so no HTTP request is needed.").

## 4. Make the APIkit Router raise an error

1. MUnit Tools palette → drag **Mock when** into **Behavior**.
2. **Pick target processor** → collapse the flows → main flow → **APIkit Router** → **OK**.
3. Attribute: **config-ref** ([doc ID also works](#tip "The attribute says which processor to mock when there are several of the same kind.")).
4. Mock when → **Error** section → Error type ID: `APIKIT:BAD_REQUEST` (copied from the common error handler's On Error Propagate).
5. **Save** ([before running](#tip "In class the picked processor was lost once because the file was not saved.")).

## 5. Set the expected error type

Click the test → **Expected error type**: `APIKIT:BAD_REQUEST`.

Run it (right-click → **Run MUnit suite**). Expected: green; in a debug run the router raises the error, the matching handler runs, and the error handler gets ticks.

The test in XML:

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

1. **Configuration XML** tab → copy the whole `<munit:test>` … `</munit:test>` block (lines 11–25 in class).
2. Paste it **nine** times → accept new doc IDs. Errors show: duplicate test names.
3. For each copy, in the [UI, not the XML](#tip "Class suggestion: copy in XML, edit in the property panels, so you do not break a bracket or a double quote."): change the **test name**, the Mock when **error type** and the **Expected error type**.

Types used in class include `APIKIT:NOT_FOUND`, the unsupported media type error, `APIKIT:NOT_IMPLEMENTED`, the DB errors and `ANY`; use the types in your own common error handler.

Run the suite. Expected: `10` tests, errors 0, failures 0. Error handler coverage `100%`, overall `38%`.

| Right-click a test | Effect |
|---|---|
| **Ignore test** | That test doesn't run |
| **Enable test** | Runs again |
| **Ignore other tests** | Only this one runs |

## 7. Set Event: copy one, don't write it

The error test ran [without a Set Event](#tip "The router was mocked, so nothing read the input. A missing value just gives null.").

If a test does need input:

1. Record any test for that flow (class: POST with ID `1052`).
2. Copy its **Set Event** (MUnit palette, not MUnit Tools) into your test.
3. Check you opened the [right recorded files](#tip "The 7303 main test's set-event_payload and set-event_attributes, not the GET test's.").

## 8. Check message and status with Assert equals

Validation → **Assert equals** (actual vs expected):

```text
Assert equals  actual: #[payload.message]   expected: <the handler's error message>
Assert equals  actual: #[vars.httpStatus]   expected: 500
```

For `DB:CONNECTIVITY` the common error handler returns `500`.

Result in class: this test kept failing with `InterceptionException` (errorType `DB:CONNECTIVITY`, empty description). The class fixed an expression to `vars.httpStatus`, then commented the test out (Ctrl+Shift+/) and deleted it.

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

1. **Run** → **Run Configurations** → **MUnit** → the app (7303) is preselected.
2. Arguments: `-M-Dmule.env=dev -M-Dsecure.key=<your-secure-key>`.
3. On the right, the error test suite is listed from the last run → **Remove** it. [Empty means all](#tip "An empty list runs every suite and every test in the project.").
4. **Apply** → **Run**.

Expected: `18` tests, all green (ignore the warnings).

5. **MUnit Coverage** → **Generate report**. Class: `100%`.

| Report column | Meaning |
|---|---|
| Containers | Flows |
| Weight | This XML's share of the project's components |
| Coverage | Percent of this XML's components covered |

The Choice itself isn't counted as a component. Most companies ask for at least 80%.

## 10. A student's recording error (not solved in class)

`Cannot load class 'javax.activation.MimeTypeParseException'` on Mule 4.8.0. Checked: the test recording run configuration, Autodiscovery commented out, and `pom.xml` `app.runtime` 4.8.0 vs the Studio runtime (a mismatch). Left for the next session.
