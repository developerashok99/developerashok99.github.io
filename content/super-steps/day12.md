# Day 12 Super steps: shaping the weather response, Target Variable and response timeout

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

Where things are in the DataWeave Playground (a web page, used in section 2):

- Three panes side by side: the input **payload** on the left, your **script** in the middle, the **output** on the right.
- The output updates by itself as you type. Warnings show below the panes.

## 1. Save the request before the HTTP Request

Start from Day 11's flow (Listener → Logger → Request → Logger) open on the canvas.

1. **Mule Palette** (right) → left column → **Core** → right column → **Set Variable** (type `set variable` in **Search in palette** if you can't see it). Drag it onto the arrow between the first Logger and the Request. It drops in between and the arrows join up again.
2. Click it → bottom panel → **Mule Properties**: Name: `request` → Value: **fx** on → `payload` (the field shows `#[payload]`) ([why](#tip "The HTTP Request replaces the payload with the weather response, so the city from our request would be gone.")).

After section 3 the canvas reads, left to right:

```text
Listener → Logger → Set Variable (request) → Request → Transform Message → Logger
```

## 2. Work out the mapping in the DataWeave Playground

1. In the browser, search "DataWeave Playground" and open it.
2. In Postman, send the weather call and copy the JSON from the response (lower half). Paste it into the input **payload** pane (left).
3. In the script pane (middle), type each expression below the `---` line and watch the output pane (right):

| Expression | Result |
|---|---|
| `payload` | The whole payload |
| `payload.main` | The `main` object |
| `payload.main.temp` | Temperature, e.g. `300` |
| `payload.main.temp_min` | e.g. `288.38` (Hyderabad) |
| `payload.main.temp_max` | e.g. `289.88` (Hyderabad) |

4. Check types and convert:

```dataweave
typeOf(payload.main.temp)
typeOf("300")
"300" as Number
("300" as Number) - 273.15
```

5. Try `"110" - 24` → the output shows `86`, and under the panes the [Auto-Coercing warning](#tip "DataWeave turned the text into a number by itself and warned. Use 'as Number' to convert on purpose.") `[dw] Auto-Coercing type from: "110" to: Number`.

Formula (from Google): Celsius = Kelvin − 273.15 (300 K = 26.85 °C).

## 3. Transform the response

1. **Mule Palette** → **Core** → under **Components** → **Transform Message**. Drag it to the right of the Request (before the last Logger).
2. Click it. The bottom panel shows **Input** (left), the mapping lines (middle) and the **Output** script (right). Paste the agreed response shape into the script and map each field. A [red mark](#tip "The red mark from the pasted double quotes was only formatting, not a real error.") may show. Output must be [`application/json`](#tip "Our consumer expects JSON. The Listener sends this payload as the response body."):

```dataweave
%dw 2.0
output application/json
---
{
  "city": vars.request.city,
  "minTemp": payload.main.temp_min - 273.15,
  "maxTemp": payload.main.temp_max - 273.15,
  "tempUnit": "celcius"
}
```

`celcius` is the class's spelling; keep it to match the class contract.

[One Transform, many targets?](#tip "A Transform Message can also set variables (Add new target), but not two where the second reads the first. Their order can vary, so put dependent values in separate components one after another.")

## 4. Debug: what the Request overwrote

1. Right-click the first Logger on the canvas → **Add breakpoint**. **Project Explorer** (left) → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
2. Postman → **Send** the weather request. Studio stops at the Logger; the **Mule Debugger** tab opens at the bottom.
3. Click **Next processor** (Mule Debugger toolbar) until you are past the Request. In **Variables and watches**:

| | After the Request |
|---|---|
| payload | Weather response |
| attributes | Response attributes |
| vars | `request` still there |

## 5. Add a Target Variable

1. Click the Request on the canvas → **Mule Properties** → **Advanced** tab (with the other tabs down the left edge) → **Target Variable**: `weatherResponse`. **Ctrl+S**.
2. Debug again and step past the Request. In **Variables and watches**:

| | With target variable |
|---|---|
| payload | Unchanged: `{ "city": "Hyderabad" }` |
| attributes | Unchanged: the original request attributes |
| vars | New: `weatherResponse` = the weather response |

3. **Resume** to let it finish. Expected: [the mapping breaks](#tip "The transform still reads payload.main, which is now null, and null minus 273.15 is not possible."): the debugger shows error type `MULE:EXPRESSION`, and Postman shows `500 Server Error` at the top right of the response with:

```text
You called the function '-' with these arguments:
  1: Null (null)
  2: Number (273.15)
```

4. Click the Transform Message → in the script (right side of the bottom panel), change `payload.main` to `vars.weatherResponse.main`:

```dataweave
%dw 2.0
output application/json
---
{
  "city": vars.request.city,
  "minTemp": vars.weatherResponse.main.temp_min - 273.15,
  "maxTemp": vars.weatherResponse.main.temp_max - 273.15,
  "tempUnit": "celcius"
}
```

5. **Ctrl+S** ([Build Automatically](#tip "Studio redeploys the running app by itself after you save a code change.") redeploys; wait for `DEPLOYED` in the **Console**). Postman: **GET** `http://localhost:8081/weather`, **Body** → **raw** → **JSON**:

   ```json
   { "city": "Mumbai" }
   ```

   **Send**. Expected at the top right of the response: `200 OK`, and the body:

   ```json
   { "city": "Mumbai", "minTemp": 22.94, "maxTemp": 24.99, "tempUnit": "celcius" }
   ```

Name target variables clearly: [no Set Variable shows them](#tip "A target variable is created inside the connector. Someone reading the flow will look in the connector's Advanced tab to find it.") on the canvas.

## 6. Response timeout

Default: [10000 ms](#tip "If no answer comes in 10 seconds, the Request raises HTTP:TIMEOUT. Values are in milliseconds.") when nothing is set.

1. Operation level: click the Request → **Mule Properties** → **Response** tab (down the left edge) → **Response timeout**: `5000`. **Response validator** in the same tab stays at **None**.
2. Connector level: in the Request's **Mule Properties**, click the edit button next to **Connector configuration** (or under the canvas → **Global Elements** → the Request configuration → **Edit**) → the configuration window opens → **Settings** tab → response timeout ([applies to all](#tip "Every operation that uses this configuration gets it. A value on one operation overrides it for that operation only.")).

```text
HTTP Request config (host/port)   timeout 11000 → used by both
   ├── GET  /orders   operation timeout 5000   (overrides)
   └── POST /orders   operation timeout 10000  (overrides)
```

## 7. Testing a timeout with two apps

Explained in class, not run (OpenWeatherMap answers too fast to time out). The code is the notes' illustration; the port and path are for practice:

1. App 2 (slow): a new project. **Listener** on `8082` (its own **+** configuration), path `/slow` → **Transform Message** with:

```dataweave
%dw 2.0
import * from dw::Runtime
output application/json
---
{ message: "done" } wait 10000
```

2. App 1 (caller): **Listener** → **HTTP Request** to `http://localhost:8082/slow`, **Response** tab → **Response timeout** `5000`.
3. Run both. Postman → App 1 → **Send**. Expected: App 1 fails with `HTTP:TIMEOUT` after 5 s.
4. Set App 1's timeout to `12000`–`15000` → **Ctrl+S** → send again → it succeeds.

## 8. The finished flow

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<flow name="consume-rest-service-7303Flow">
  <http:listener config-ref="HTTP_Listener_config" path="/weather"/>
  <logger level="INFO" message="#[payload.city]"/>
  <set-variable variableName="request" value="#[payload]"/>
  <http:request method="GET" config-ref="HTTP_Request_configuration_openweather"
                path="/data/2.5/weather" target="weatherResponse" responseTimeout="5000">
    <http:query-params><![CDATA[#[{
      q : payload.city,
      appid : "<your-api-key>"
    }]]]></http:query-params>
  </http:request>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
{
  "city": vars.request.city,
  "minTemp": vars.weatherResponse.main.temp_min - 273.15,
  "maxTemp": vars.weatherResponse.main.temp_max - 273.15,
  "tempUnit": "celcius"
}]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <logger level="INFO" message="#[payload]"/>
</flow>
```
