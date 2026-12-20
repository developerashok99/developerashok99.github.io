# Day 15 Super steps: custom error responses with On Error Propagate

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

## 1. See Mule's default error first

1. On the canvas, click the **Request** component (the OpenWeatherMap call).
2. Bottom panel → **Mule Properties** → tabs down the left edge → **Response**.
3. Find the [Response validator](#tip "Set up on Day 13. While 404 is listed as a success code, a wrong city does not fail here, so you never get HTTP:NOT_FOUND.") dropdown. It already shows **Success status code validator**, with a **Values** box under it.
4. In **Values**, delete `404` so only `200..299` is left. **Ctrl+S** to save.
5. Run the app: in **Project Explorer** (left), right-click your project → **Run As** → **Mule Application**. Wait for the **Console** tab (bottom panel) to print `DEPLOYED`.
6. Postman: method dropdown (left of the address bar) → **GET**. Address bar: `http://localhost:8081/weather/city`. Under the address bar → **Body** tab → **raw** → **JSON** (dropdown at the right end of that row). Type:

   ```json
   { "city": "Mumbaii" }
   ```

7. Click **Send** (blue button, right of the address bar). The response appears in the lower half of Postman. You get the [default error](#tip "No handler is set up yet, so Mule's default error handler answers: status 500 and the error description as plain text."):

   ```text
   HTTP/1.1 500 Server Error
   HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).
   ```

   The status `500 Server Error` shows at the top right of the response area.

## 2. Add On Error Propagate for HTTP:NOT_FOUND

1. **Mule Palette** (right) → left column → click **Core**. The right column lists Core's items under grey headings (Components, Endpoints, **Error Handling**, Flow Control, Scopes…).
2. Under the **Error Handling** heading, find **On Error Propagate** (red icon).
3. Drag it onto the canvas, into the **Error handling** area at the bottom of your flow box (click the small ▸ arrow beside "Error handling" first if it is folded). When you drop it, an orange bar appears there: **On Error Propagate**.
4. Click that orange bar. Bottom panel → **Mule Properties** → **General**:
   - **Type**: click the **search icon** at the right end of the field. A small window lists the error types of the modules in your project, grouped as HTTP, MULE, …. Pick [`HTTP:NOT_FOUND`](#tip "Pick it from the list instead of typing, so the full namespace:identifier is used. HTTP is the namespace, NOT_FOUND the identifier.") → **OK**. The orange bar now reads `type: HTTP:NOT_FOUND`.
   - Leave [When](#tip "An optional condition. Not used in this class.") empty.
5. **Mule Palette** → **Core** → **Logger** (under Components). Drag it **into the orange handler**, onto the empty space under the bar.
6. Click the Logger → **Mule Properties** → **General** → **Message** → click **fx** → type:

   ```dataweave
   error.description
   ```

   The field shows `#[error.description]`.

7. **Mule Palette** → **Core** → **Transform Message**. Drag it into the same handler, to the right of the Logger (an arrow joins them).
8. Click the Transform Message. The bottom panel shows three columns: **Input** (left), the mapping lines (middle) and the **Output** script (right). Above the script you see **Output Payload** with small icons beside it. Replace the script with:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   {
     errorStatusCode: 400,
     message: error.description
   }
   ```

9. Above the script, click the **Add new target** icon (the **+**, next to **Output Payload**). A small window opens:
   - **Output**: choose **Variable**.
   - **Variable name**: [`statusCode`](#tip "Copy the variable names into Notepad and paste them in the Listener later, so a spelling mistake does not break the mapping.").
   - **OK**. The dropdown above the script now shows **Variable - statusCode**, and the script area is empty. Type:

   ```dataweave
   400
   ```

10. **+** again → **Variable** → name `reasonPhrase` → **OK** → type:

    ```dataweave
    "Bad Request"
    ```

    Use the dropdown above the script to switch between **Payload**, **statusCode** and **reasonPhrase** and check each one.

11. Give clear names: right-click the Logger on the canvas → **Rename** (or change **Display Name** at the top of its **General** tab): `Error Logger`. Do the same for the Transform Message: `Set Error Response, status code and reason phrase`.
12. **Ctrl+S**.

Why [400, not 404](#tip "The consumer sent a wrong city, which is a client-side data problem, so the class chose 400 Bad Request. Keep the payload's errorStatusCode and vars.statusCode the same; in class 404 vs 400 gave '404 Bad Request'.")

## 3. Map the Listener's Error Response

1. On the canvas, click the **Listener** (first component, top left of the flow).
2. Bottom panel → **Mule Properties** → tabs down the left edge → **Responses**.
3. The Responses tab has two boxes, one under the other: **Response** on top, **Error Response** below it. Scroll down to **Error Response** (not the [Response](#tip "The Response section is used only when the flow finishes without an error.") box).
4. In the **Error Response** box, fill each field with **fx** turned on:

| Field | Value |
|---|---|
| Body | `#[payload]` |
| Status code | `#[vars.statusCode]` |
| Reason phrase | `#[vars.reasonPhrase]` |

5. **Ctrl+S**. Studio redeploys the app by itself; wait for `DEPLOYED` in the **Console**.

## 4. Test it

Same Postman request (`"city": "Mumbaii"`) → **Send**. Expected:

```text
HTTP/1.1 400 Bad Request
{ "errorStatusCode": 400, "message": "HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404)." }
```

- Postman, top right of the response: **400 Bad Request**. Body: the JSON above.
- Studio **Console**: a line from **Error Logger** with the same description.

## 5. Add a second handler for MULE:EXPRESSION

How the class hit it: [wrong encrypted API key](#tip "A wrong encrypted API key in the property file. Decrypting p('secure::...') failed before the request was sent, so the type was MULE:EXPRESSION, not HTTP:UNAUTHORIZED. With no handler for it, the response body was the untouched request payload, { city: Mumbai }.")

1. **Mule Palette** → **Core** → **Error Handling** → drag a second **On Error Propagate** into the **Error handling** area, **under** the first orange bar.
2. In the first handler, click the Logger, **Shift+click** the Transform Message, **Ctrl+C**. Click inside the new handler, **Ctrl+V**. Rename both ([remove "Copy of"](#tip "Pasting adds 'Copy of' to the display name.")).
3. Click the new orange bar → **General** → **Type** → search icon → pick `MULE:EXPRESSION` (not just [`EXPRESSION`](#tip "Pick the full type from the list. Typing only the identifier caused confusion in class.")) → **OK**.
4. Click its Transform Message. Use the dropdown above the script:
   - **Payload**: change `400` to `500`.
   - **statusCode**: `500`.
   - **reasonPhrase**: `"Internal Server Error"` ([why 500](#tip "A mapping or decryption failure is our own fault, a server-side problem, so 5xx.")).
5. **Ctrl+S** → test → Postman shows **500 Internal Server Error** with the JSON body.

## 6. Catch everything else with ANY, last

1. Drag a third **On Error Propagate** to the bottom of **Error handling** → **General** → **Type**: `ANY` → copy in the same Logger and Transform Message, with `500` / `"Internal Server Error"`.
2. Keep it [at the bottom](#tip "Handlers are checked top to bottom and the first match wins. ANY matches every error, so any handler below it never runs."). The canvas should show three orange bars, in this order:

```text
▾ Error handling
  ┌ On Error Propagate   type: HTTP:NOT_FOUND    Error Logger → Set Error Response (400)
  ├ On Error Propagate   type: MULE:EXPRESSION   Error Logger → Set Error Response (500)
  └ On Error Propagate   type: ANY               Error Logger → Set Error Response (500)   ← always last
```

The class drew this order; building the ANY handler in Studio came in the next session.

## 7. Error object: what you can write

Type these in any **fx** field or Transform Message inside a handler:

| Expression | Gives |
|---|---|
| `error.description` | Short message (used most) |
| `error.detailedDescription` | Longer message, often the same |
| `error.errorType` | `HTTP:NOT_FOUND`, `MULE:EXPRESSION` |
| `error.errorType.namespace` | `HTTP`, `MULE` |
| `error.errorType.identifier` | `NOT_FOUND`, `EXPRESSION` |

Note: [only exists after an error](#tip "The error object exists only after an error is raised. In the Debugger it is missing during a successful run.")

## 8. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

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
