# Day 15 Steps: custom error responses with On Error Propagate

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. See Mule's default error first

1. HTTP Request (OpenWeatherMap call) → **Response** → [Response validator](#tip "Set up on Day 13. While 404 is listed as a success code, a wrong city does not fail here, so you never get HTTP:NOT_FOUND.") → **Success status code validator** → Values: remove `404`, keep `200..299`.
2. Run the app. Postman: **GET** `http://localhost:8081/weather/city`, body:

   ```json
   { "city": "Mumbaii" }
   ```

3. You get the [default error](#tip "No handler is set up yet, so Mule's default error handler answers: status 500 and the error description as plain text."):

   ```text
   HTTP/1.1 500 Server Error
   HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).
   ```

## 2. Add On Error Propagate for HTTP:NOT_FOUND

1. Mule Palette → **Core** → **Error Handling** → drag **On Error Propagate** into the flow's **Error handling** area (bottom of the flow).
2. **Type** → click the search icon → pick [`HTTP:NOT_FOUND`](#tip "Pick it from the list instead of typing, so the full namespace:identifier is used. HTTP is the namespace, NOT_FOUND the identifier.") from the list. Leave [When](#tip "An optional condition. Not used in this class.") empty.
3. Inside it, a **Logger** → Message:

   ```dataweave
   #[error.description]
   ```

4. Inside it, after the Logger, a **Transform Message**. Payload:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     errorStatusCode: 400,
     message: error.description
   }
   ```

5. Same Transform Message → **Add new target** → Output: **Variable** → name [`statusCode`](#tip "Copy the variable names into Notepad and paste them in the Listener later, so a spelling mistake does not break the mapping.") → value:

   ```dataweave
   400
   ```

6. **Add new target** → **Variable** → name `reasonPhrase` → value:

   ```dataweave
   "Bad Request"
   ```

7. Right-click each component → **Rename**: `Error Logger`, `Set Error Response, status code and reason phrase`.

Why [400, not 404](#tip "The consumer sent a wrong city, which is a client-side data problem, so the class chose 400 Bad Request. Keep the payload's errorStatusCode and vars.statusCode the same; in class 404 vs 400 gave '404 Bad Request'.")

## 3. Map the Listener's Error Response

HTTP Listener → **Responses** tab → **Error Response** section (not the [Response](#tip "The Response section is used only when the flow finishes without an error.") section):

| Field | Value |
|---|---|
| Body | `#[payload]` |
| Status code | `#[vars.statusCode]` |
| Reason phrase | `#[vars.reasonPhrase]` |

## 4. Test it

Same Postman request (`"city": "Mumbaii"`). Expected:

```text
HTTP/1.1 400 Bad Request
{ "errorStatusCode": 400, "message": "HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404)." }
```

The console shows the Error Logger line with the same description.

## 5. Add a second handler for MULE:EXPRESSION

How the class hit it: [wrong encrypted API key](#tip "A wrong encrypted API key in the property file. Decrypting p('secure::...') failed before the request was sent, so the type was MULE:EXPRESSION, not HTTP:UNAUTHORIZED. With no handler for it, the response body was the untouched request payload, { city: Mumbai }.")

1. Drag a second **On Error Propagate** into **Error handling**, under the first one.
2. Copy the Logger and Transform Message from the first handler (Ctrl+C / Ctrl+V) into it → rename them ([remove "Copy of"](#tip "Pasting adds 'Copy of' to the display name.")).
3. **Type** → search icon → pick `MULE:EXPRESSION` (not just [`EXPRESSION`](#tip "Pick the full type from the list. Typing only the identifier caused confusion in class.")).
4. Transform Message → payload `errorStatusCode: 500`, variable `statusCode` → `500`, variable `reasonPhrase` → `"Internal Server Error"` ([why 500](#tip "A mapping or decryption failure is our own fault, a server-side problem, so 5xx.")).
5. Test → `500 Internal Server Error` with the JSON body.

## 6. Catch everything else with ANY, last

1. Drag a third **On Error Propagate** → **Type**: `ANY` → same Logger + Transform Message, `500` / `"Internal Server Error"`.
2. Keep it [at the bottom](#tip "Handlers are checked top to bottom and the first match wins. ANY matches every error, so any handler below it never runs."):

```text
Error handling
  1. On Error Propagate  HTTP:NOT_FOUND   → 400 Bad Request
  2. On Error Propagate  MULE:EXPRESSION  → 500 Internal Server Error
  3. On Error Propagate  ANY              → 500 Internal Server Error   (always last)
```

The class drew this order; building the ANY handler in Studio came in the next session.

## 7. Error object: what you can write

| Expression | Gives |
|---|---|
| `error.description` | Short message (used most) |
| `error.detailedDescription` | Longer message, often the same |
| `error.errorType` | `HTTP:NOT_FOUND`, `MULE:EXPRESSION` |
| `error.errorType.namespace` | `HTTP`, `MULE` |
| `error.errorType.identifier` | `NOT_FOUND`, `EXPRESSION` |

Note: [only exists after an error](#tip "The error object exists only after an error is raised. In the Debugger it is missing during a successful run.")

## 8. The finished XML (Configuration XML tab)

```xml
<http:listener config-ref="HTTP_Listener_config" path="/weather/city">
  <http:error-response statusCode="#[vars.statusCode]" reasonPhrase="#[vars.reasonPhrase]">
    <http:body><![CDATA[#[payload]]]></http:body>
  </http:error-response>
</http:listener>

<!-- … the flow's components … -->

<error-handler>
  <on-error-propagate type="HTTP:NOT_FOUND">
    <logger doc:name="Error Logger" level="INFO" message="#[error.description]"/>
    <ee:transform doc:name="Set Error Response, status code and reason phrase">
      <ee:message>
        <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
{ errorStatusCode: 400, message: error.description }]]></ee:set-payload>
      </ee:message>
      <ee:variables>
        <ee:set-variable variableName="statusCode"><![CDATA[400]]></ee:set-variable>
        <ee:set-variable variableName="reasonPhrase"><![CDATA["Bad Request"]]></ee:set-variable>
      </ee:variables>
    </ee:transform>
  </on-error-propagate>
  <on-error-propagate type="MULE:EXPRESSION"> <!-- same, with 500 / "Internal Server Error" --> </on-error-propagate>
  <on-error-propagate type="ANY"> <!-- same, with 500 / "Internal Server Error" --> </on-error-propagate>
</error-handler>
```
