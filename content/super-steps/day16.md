# Day 16 Super steps: ANY order, On Error Continue, error mapping, global handler, Try, Raise Error and Choice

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

## 1. Add the ANY handler by copying through the XML

Start from Day 15's flow. At the bottom of the flow box, the **Error handling** area shows two orange bars: **On Error Propagate** `type: HTTP:NOT_FOUND` and **On Error Propagate** `type: MULE:EXPRESSION`.

1. **Mule Palette** (right) → left column → **Core** → right column, under the **Error Handling** heading → drag **On Error Propagate** into the **Error handling** area, **under** the other two. A third orange bar appears, empty inside.
2. Click the new orange bar → bottom panel → **Mule Properties** → **General** → **Type**: `ANY` ([or leave it empty](#tip "An empty Type also matches every error. Writing ANY reads clearer in the XML.")). The bar now reads `type: ANY`.
3. In the **first** handler (the `HTTP:NOT_FOUND` bar), right-click the **Logger** → **Go to XML**. The canvas switches to the **Configuration XML** tab (under the canvas) and the cursor jumps to the Logger's line.
4. Find the range of the Logger and the Transform Message: the Logger line, then the `<ee:transform` lines under it (in class, lines 82 to 97). The Transform's first line has a small collapse icon in the left margin, beside the line number; click it to see where the Transform ends, then click it again to open it.
5. Select those lines (click at the start of the Logger line, **Shift+click** at the end of `</ee:transform>`) → **Ctrl+C**.
6. Click the **Message Flow** tab (under the canvas) to go back to the drawing. Drag a [dummy Logger](#tip "An empty handler is one self-closing tag, so there is nowhere to paste. A component inside gives it an opening and a closing tag.") (**Core** → **Logger**) into the new ANY handler, under its orange bar.
7. Right-click that dummy Logger → **Go to XML**. You land inside `<on-error-propagate type="ANY">`, which now has an opening tag and a closing `</on-error-propagate>` tag. Put the cursor between them → **Ctrl+V**.
8. Studio shows a pop-up about duplicate doc IDs → click **Yes** ([regenerate](#tip "Every component has a unique doc:id. Pasted copies would share the old IDs.")).
9. Back in **Message Flow**: the ANY handler now shows the dummy Logger plus **Error Logger** → **Set Error Response…**. Click the dummy Logger → **Delete** key.
10. Click the pasted Transform Message in the ANY handler. In the bottom panel, use the dropdown above the script (Payload / statusCode / reasonPhrase) and check:
    - **Payload**: `errorStatusCode: 500`.
    - **statusCode**: `500`.
    - **reasonPhrase**: `"Internal Server Error"`.
11. **Ctrl+S**.

```xml
<on-error-propagate type="ANY">
  <logger doc:name="Error Logger" level="INFO" message="#[error.description]"/>
  <ee:transform doc:name="Set Error Response, status code and reason phrase">
    <!-- same as the other handlers, with 500 / "Internal Server Error" -->
  </ee:transform>
</on-error-propagate>
```

## 2. Try ANY at the top, then put it back

1. Under the canvas → **Configuration XML** tab. Select the whole ANY handler, from `<on-error-propagate type="ANY">` to its `</on-error-propagate>` (lines 99 to 116 in class) → **Ctrl+X**.
2. Find the `<error-handler>` line (line 63 in class). Click at the end of it, press **Enter**, **Ctrl+V**. ANY is now the first handler.
3. **Message Flow** tab: the **Error handling** area now shows the `type: ANY` bar on top. **Ctrl+S**.
4. Run the app: **Project Explorer** (left) → right-click your project → **Run As** → **Mule Application**. Wait for `DEPLOYED` in the **Console** tab (bottom panel).
5. Cause a `MULE:EXPRESSION` error (as on Day 15) and send the Postman request (**Send**, the blue button right of the address bar).
6. Result: the **Console** shows the error went to [ANY, not MULE:EXPRESSION](#tip "Handlers are checked top to bottom and the first match wins. ANY matches every error.").
7. **Configuration XML** again: cut the ANY handler (**Ctrl+X**) and paste it on a new line just before `</error-handler>`, so it is last. **Message Flow**: the ANY bar is at the bottom again. **Ctrl+S**.
8. Test again:

```text
MULE:EXPRESSION error         → its own handler (500 Internal Server Error)
Wrong weather host in config  → HTTP:CONNECTIVITY → no own handler → ANY
```

## 3. Change ANY to On Error Continue

1. Replace the ANY handler's **On Error Propagate** with an **On Error Continue** (same Logger and Transform Message inside). **On Error Continue** is in **Mule Palette** → **Core** → **Error Handling**, just above On Error Propagate. In **Configuration XML** the handler's tags read `<on-error-continue type="ANY">` … `</on-error-continue>`.
2. Use a wrong weather host again → `HTTP:CONNECTIVITY`. **Ctrl+S**, wait for `DEPLOYED`.
3. Postman → **Send**. Expected, at the top right of the response area:

```text
HTTP/1.1 200 OK
```

You get [200, not 500](#tip "On Error Continue ends as a success, so the Listener uses its Response section. That section does not read vars.statusCode, so the 500 set in the transform is ignored."), even though `statusCode` was set to `500`.

Parent and child flows (Flow Reference) were only drawn and explained, not built.

## 4. Error mapping on the HTTP Request

1. On the canvas, click the weather **HTTP Request** → bottom panel → **Mule Properties** → tabs down the left edge → **Error Mapping**.
2. Add a mapping (the add button of that tab's table). A new row has two columns:

| Source error type | Target error type |
|---|---|
| `HTTP:CONNECTIVITY` | `WEATHER:CONNECTIVITY` |

3. **Ctrl+S**. Keep the wrong host. Run and send the request.
4. The error object shows `WEATHER:CONNECTIVITY`, and the **Console** shows the error went to **ANY** ([not an HTTP:CONNECTIVITY handler](#tip "After mapping, the error really is the new type. A handler must name WEATHER:CONNECTIVITY to catch it.")).

To check it: **Configuration XML** tab, find the `<http:request`:

```xml
<http:request config-ref="Weather_Request_config" method="GET" path="${weather.path}">
  <error-mapping sourceType="HTTP:CONNECTIVITY" targetType="WEATHER:CONNECTIVITY"/>
</http:request>
```

## 5. Global error handler in its own file

1. **Project Explorer** (left) → expand your project → right-click `src/main/mule` → **New** → **Mule Configuration File**. A dialog asks for a name: `common-error-handler` → **Finish**. A new tab `common-error-handler` opens on top of the canvas, with an empty canvas.
2. **Mule Palette** → **Core** → **Error Handling** heading → drag an **Error Handler** onto the empty canvas ([not On Error Propagate](#tip "On Error Propagate cannot be dropped at the top level. It has to sit inside an Error Handler.")). An empty Error Handler box appears.
3. Drag a dummy component (a **Logger**) into the Error Handler box, so it gets opening and closing tags.
4. Click the main flow's tab (top of the canvas) → **Configuration XML**. Select everything **between** `<error-handler>` and `</error-handler>` (the three handlers) → **Ctrl+X**.
5. Click the `common-error-handler` tab → **Configuration XML**. Put the cursor between the Error Handler's opening and closing tags → **Ctrl+V** → click **Yes** if Studio asks about duplicate doc IDs. Delete the dummy Logger's line.
6. Back in the main flow's **Configuration XML**: delete the now-empty `<error-handler>` and `</error-handler>` lines. In **Message Flow**, the flow's **Error handling** area is empty.
7. Make it the app default: under the canvas → **Global Elements** tab → **Create** button → in the dialog, open **Global Configurations** → **Configuration** → **OK**. In the window that opens, **Default Error Handler** dropdown: `common-error-handlerError_Handler` → **OK**. The list in Global Elements now has a **Configuration** row.
8. **Ctrl+S** on both tabs.

Or, for one flow only, reference the named handler from that flow's error handling.

```xml
<!-- common-error-handler.xml -->
<error-handler name="common-error-handlerError_Handler">
  <on-error-propagate type="HTTP:NOT_FOUND"> ... </on-error-propagate>
  <on-error-propagate type="MULE:EXPRESSION"> ... </on-error-propagate>
  <on-error-propagate type="ANY"> ... </on-error-propagate>
</error-handler>

<!-- global configuration -->
<configuration defaultErrorHandler-ref="common-error-handlerError_Handler"/>
```

Test with the wrong host: `WEATHER:CONNECTIVITY` is handled by the global handler (its **Error Logger** line shows in the **Console**), though the flow has [no handler of its own](#tip "The default error handler applies to every flow in the app that has no error handling of its own.").

## 6. Try scope around a group of components

1. On the canvas, click the weather **HTTP Request**, then **Shift+click** the **Transform Message** after it. Both are selected. Right-click one of them → **Wrap in** → **Try**. A **Try** box appears around the two, with its own folding **Error handling** section at its bottom. (Or drag **Try** from **Core** → **Scopes** and move the components in.)
2. **Mule Palette** → **Core** → **Error Handling** → drag **On Error Continue** into the **Try's** Error handling (inside the Try box, not the flow's).
3. **Core** → **Logger** → drag it into that On Error Continue. Click it → **Mule Properties** → **General** → **Message** → **fx** on →

```dataweave
#[error.description]
```

The canvas now looks like this:

```text
Flow
 ├── Logger
 ├── Try
 │    ├── HTTP Request (weather)
 │    ├── Transform Message
 │    └── Error handling: On Error Continue → Logger (error.description)
 └── Logger            ← still runs
```

4. **Ctrl+S**. Test with the wrong host, then with a mapping that fails. Each time the **Console** shows the Try's Logger line, and the flow [goes on](#tip "On Error Continue inside Try ends the error there, so the rest of the flow runs and the response is a success.") to a success response in Postman (**200 OK**).

On Error Continue in a Try can even be [empty](#tip "It still is not silent: Log Exception is on by default, so the error is logged at ERROR level.").

## 7. Raise Error demo app

1. **File** → **New** → **Mule Project**. Project name `raise-error-demo` → **Finish**. The new project shows in **Project Explorer**, and a canvas tab `raise-error-demo` opens, empty. The flow you build is named `raise-error-demoFlow` (blue title bar).
2. **Mule Palette** → **HTTP** → **Listener** → drag onto the canvas. Click it → **Mule Properties** → **General**: set up the connector config (as on earlier days) and **Path** `/raiseerror`.
3. **Core** → **Logger** → drag it after the Listener.
4. **Core** → **Flow Control** heading → **Choice** → drag it after the Logger. The Choice box shows a **When** route and a **Default** route. Click the **When** route → **Mule Properties** → **Expression** → **fx** on →

```dataweave
#[payload.age > 17 and payload.age < 66]
```

5. Drag a **Set Payload** (type `Set Payload` in **Search in palette**) into the **When** route → **Value**: `Loan application is successful`.
6. **Core** → **Error Handling** heading → **Raise error** → drag it into the **Default** route. Click it → **Mule Properties**:

| Field | Value |
|---|---|
| Type | `BUSINESS:AGE_NOT_IN_BRACKET` (your own name) |
| Description | `age is not in the specified limits` |

Type is [namespace:identifier](#tip "Namespace is the main category, here BUSINESS. The identifier names the error. The class one was not readable on screen (it was about age not in bracket), so pick your own name. Do not use a connector namespace like HTTP.").

7. **Ctrl+S**. Stop any other running app first ([port clash](#tip "Another app from Studio was still running, so the new one could not start. The class also noted Debug mode uses port 6666.")): stop it with the red stop button in the **Console** tab. Then **Project Explorer** → right-click `raise-error-demo` → **Run As** → **Mule Application** → wait for `DEPLOYED`.

## 8. Test Raise Error

Postman: method dropdown → **GET**, address bar `http://localhost:8081/raiseerror`, **Body** → **raw** → **JSON**:

```json
{ "name": "Ramesh", "age": 45 }
```

**Send**. Expected in the response area: the success text `Loan application is successful`.

Change the body:

```json
{ "name": "Ramesh", "age": 68 }
```

**Send**. Expected:

```text
HTTP/1.1 500 Server Error
age is not in the specified limits
```

`500 Server Error` shows at the top right of the response area, the text in the body. The error object has errorType `BUSINESS:…` and that description. It is [500 here](#tip "No error handler in this app, so Mule's default handler answered. A business rule really should map to a 4xx in a handler.").

## 9. Choice with three age ranges

1. Drag a component (a **Set Payload**) onto the Choice box. As you move it over the box, a black line shows where a new route will be made; drop it there. Repeat until there are three **When** routes and **Default**.
2. Click each **When** route → **Expression** (**fx** on), and each route's **Set Payload** → **Value**:

| Route | When | Set Payload |
|---|---|---|
| 1 | `#[payload.age > 17 and payload.age < 30]` | Loan processing, 18 to 29 |
| 2 | `#[payload.age >= 30 and payload.age < 41]` | Loan processing, 30 to 40 |
| 3 | `#[payload.age >= 41 and payload.age < 66]` | Loan processing different for 41 to 65 |
| Default | none | Raise Error |

3. **Ctrl+S**, wait for `DEPLOYED`. Postman body `{ "name": "Ramesh", "age": 35 }` → **Send**. Expected:

```text
HTTP/1.1 200 OK
loan process is successful but different for for 30 to 65 people
```

Route 1 does not match, route 2 does, so its text comes back ([first match wins](#tip "Routes are checked in order. Later routes are skipped once one matches.")). The reply is the text typed in class, which does not match the table labels; the labels and exact boundaries were approximate.

## 10. The finished XML (Configuration XML tab)

To compare with yours: under the canvas, click the **Configuration XML** tab.

Main flow error handling, before it moved to the global file:

```xml
<error-handler>
  <on-error-propagate type="HTTP:NOT_FOUND"> <!-- 400 / "Bad Request" --> </on-error-propagate>
  <on-error-propagate type="MULE:EXPRESSION"> <!-- 500 / "Internal Server Error" --> </on-error-propagate>
  <on-error-propagate type="ANY"> <!-- 500 / "Internal Server Error", always last --> </on-error-propagate>
</error-handler>
```

Raise Error demo:

```xml
<flow name="raise-error-demoFlow">
  <http:listener config-ref="HTTP_Listener_config" path="/raiseerror"/>
  <logger level="INFO"/>
  <choice>
    <when expression="#[payload.age > 17 and payload.age &lt; 66]">
      <set-payload value="Loan application is successful"/>
    </when>
    <otherwise>
      <raise-error type="BUSINESS:AGE_NOT_IN_BRACKET" description="age is not in the specified limits"/>
    </otherwise>
  </choice>
</flow>
```
