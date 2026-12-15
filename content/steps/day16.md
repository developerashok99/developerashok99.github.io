# Day 16 Steps: ANY order, On Error Continue, error mapping, global handler, Try, Raise Error and Choice

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Add the ANY handler by copying through the XML

Start from Day 15's flow with two On Error Propagate handlers: `HTTP:NOT_FOUND` and `MULE:EXPRESSION`.

1. Drag a third **On Error Propagate** into the flow's **Error handling** area, under the other two. **Type**: `ANY` ([or leave it empty](#tip "An empty Type also matches every error. Writing ANY reads clearer in the XML.")).
2. In the first handler, right-click the **Logger** → **Go to XML**. The editor jumps to its line.
3. Find the range of the Logger and the Transform Message (in class, lines 82 to 97; use the collapse icon on the Transform's first line to see where it ends). Select those lines → **Ctrl+C**.
4. Drag a [dummy Logger](#tip "An empty handler is one self-closing tag, so there is nowhere to paste. A component inside gives it an opening and a closing tag.") into the new ANY handler.
5. Go to the new handler's XML, put the cursor between its opening and closing tags → **Ctrl+V**.
6. Studio asks about duplicate doc IDs → click **Yes** ([regenerate](#tip "Every component has a unique doc:id. Pasted copies would share the old IDs.")).
7. Delete the dummy Logger.
8. In the pasted Transform Message, keep `errorStatusCode: 500`, `statusCode` → `500`, `reasonPhrase` → `"Internal Server Error"`.

```xml
<on-error-propagate type="ANY">
  <logger doc:name="Error Logger" level="INFO" message="#[error.description]"/>
  <ee:transform doc:name="Set Error Response, status code and reason phrase">
    <!-- same as the other handlers, with 500 / "Internal Server Error" -->
  </ee:transform>
</on-error-propagate>
```

## 2. Try ANY at the top, then put it back

1. Configuration XML → select the whole ANY handler (lines 99 to 116 in class) → **Ctrl+X**.
2. Paste it right after `<error-handler>` (line 63 in class), so it is first.
3. Run. Cause a `MULE:EXPRESSION` error (as on Day 15) and send the Postman request.
4. Result: the error goes to [ANY, not MULE:EXPRESSION](#tip "Handlers are checked top to bottom and the first match wins. ANY matches every error.").
5. Cut ANY again and paste it just before `</error-handler>`, so it is last.
6. Test again:

```text
MULE:EXPRESSION error         → its own handler (500 Internal Server Error)
Wrong weather host in config  → HTTP:CONNECTIVITY → no own handler → ANY
```

## 3. Change ANY to On Error Continue

1. Replace the ANY handler's **On Error Propagate** with an **On Error Continue** (same Logger and Transform Message inside).
2. Use a wrong weather host again → `HTTP:CONNECTIVITY`.
3. Send the Postman request. Expected:

```text
HTTP/1.1 200 OK
```

You get [200, not 500](#tip "On Error Continue ends as a success, so the Listener uses its Response section. That section does not read vars.statusCode, so the 500 set in the transform is ignored."), even though `statusCode` was set to `500`.

Parent and child flows (Flow Reference) were only drawn and explained, not built.

## 4. Error mapping on the HTTP Request

1. Weather **HTTP Request** → **Error Mapping** tab → add a mapping:

| Source error type | Target error type |
|---|---|
| `HTTP:CONNECTIVITY` | `WEATHER:CONNECTIVITY` |

2. Keep the wrong host. Run and send the request.
3. The error object shows `WEATHER:CONNECTIVITY`, and the error goes to **ANY** ([not an HTTP:CONNECTIVITY handler](#tip "After mapping, the error really is the new type. A handler must name WEATHER:CONNECTIVITY to catch it.")).

```xml
<http:request config-ref="Weather_Request_config" method="GET" path="${weather.path}">
  <error-mapping sourceType="HTTP:CONNECTIVITY" targetType="WEATHER:CONNECTIVITY"/>
</http:request>
```

## 5. Global error handler in its own file

1. `src/main/mule` → right-click → **New** → **Mule Configuration File** → name `common-error-handler`.
2. Mule Palette → **Core** → drag an **Error Handler** onto the canvas ([not On Error Propagate](#tip "On Error Propagate cannot be dropped at the top level. It has to sit inside an Error Handler.")).
3. Drag a dummy component into the Error Handler so it gets opening and closing tags.
4. Main flow → Configuration XML → cut everything between `<error-handler>` and `</error-handler>`.
5. `common-error-handler.xml` → Configuration XML → paste between the Error Handler's tags → delete the dummy.
6. Main flow: delete the now-empty `<error-handler>` tag.
7. Make it the app default: **Global Elements** → **Create** → **Global Configurations** → **Configuration** → **Default Error Handler**: `common-error-handlerError_Handler`.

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

Test with the wrong host: `WEATHER:CONNECTIVITY` is handled by the global handler, though the flow has [no handler of its own](#tip "The default error handler applies to every flow in the app that has no error handling of its own.").

## 6. Try scope around a group of components

1. Click the **HTTP Request** (weather), **Shift+click** the **Transform Message** → right-click → **Wrap in** → **Try**. (Or drag **Try** from **Core** → **Scopes** and move the components in.)
2. In the Try's **Error handling**, drag an **On Error Continue**.
3. Inside it, a **Logger** → Message:

```dataweave
#[error.description]
```

```text
Flow
 ├── Logger
 ├── Try
 │    ├── HTTP Request (weather)
 │    ├── Transform Message
 │    └── Error handling: On Error Continue → Logger (error.description)
 └── Logger            ← still runs
```

4. Test with the wrong host, then with a mapping that fails. Each time the Try handles it and the flow [goes on](#tip "On Error Continue inside Try ends the error there, so the rest of the flow runs and the response is a success.") to a success response.

On Error Continue in a Try can even be [empty](#tip "It still is not silent: Log Exception is on by default, so the error is logged at ERROR level.").

## 7. Raise Error demo app

1. New Mule project `raise-error-demo`. Flow `raise-error-demoFlow`.
2. **HTTP Listener** → Path `/raiseerror`.
3. **Logger**.
4. Mule Palette → **Core** → **Choice**. **When** route:

```dataweave
#[payload.age > 17 and payload.age < 66]
```

5. Inside that route: **Set Payload** → `Loan application is successful`.
6. **Default** route: **Raise Error**:

| Field | Value |
|---|---|
| Type | `BUSINESS:AGE_NOT_IN_BRACKET` (your own name) |
| Description | `age is not in the specified limits` |

Type is [namespace:identifier](#tip "Namespace is the main category, here BUSINESS. The identifier names the error. The class one was not readable on screen (it was about age not in bracket), so pick your own name. Do not use a connector namespace like HTTP.").

7. Stop any other running app first ([port clash](#tip "Another app from Studio was still running, so the new one could not start. The class also noted Debug mode uses port 6666.")), then run.

## 8. Test Raise Error

Postman: **GET** `http://localhost:8081/raiseerror`

Body:

```json
{ "name": "Ramesh", "age": 45 }
```

Expected: the success text `Loan application is successful`.

Body:

```json
{ "name": "Ramesh", "age": 68 }
```

Expected:

```text
HTTP/1.1 500 Server Error
age is not in the specified limits
```

The error object has errorType `BUSINESS:…` and that description. It is [500 here](#tip "No error handler in this app, so Mule's default handler answered. A business rule really should map to a 4xx in a handler.").

## 9. Choice with three age ranges

1. Drag a component onto the Choice; a black line shows where a new route will be made. Add routes until there are three **When** routes and **Default**.

| Route | When | Set Payload |
|---|---|---|
| 1 | `#[payload.age > 17 and payload.age < 30]` | Loan processing, 18 to 29 |
| 2 | `#[payload.age >= 30 and payload.age < 41]` | Loan processing, 30 to 40 |
| 3 | `#[payload.age >= 41 and payload.age < 66]` | Loan processing different for 41 to 65 |
| Default | none | Raise Error |

2. Postman body `{ "name": "Ramesh", "age": 35 }`. Expected:

```text
HTTP/1.1 200 OK
loan process is successful but different for for 30 to 65 people
```

Route 1 does not match, route 2 does, so its text comes back ([first match wins](#tip "Routes are checked in order. Later routes are skipped once one matches.")). The reply is the text typed in class, which does not match the table labels; the labels and exact boundaries were approximate.

## 10. The finished XML (Configuration XML tab)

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
