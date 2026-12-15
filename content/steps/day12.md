# Day 12 Steps: shaping the weather response, Target Variable and response timeout

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Save the request before the HTTP Request

Start from Day 11's flow (Listener → Logger → Request → Logger).

1. Drag a **Set Variable** between the first Logger and the Request.
2. Name: `request` → Value: `payload` (fx on) ([why](#tip "The HTTP Request replaces the payload with the weather response, so the city from our request would be gone.")).

```text
Listener → Logger → Set Variable (request) → Request → Transform Message → Logger
```

## 2. Work out the mapping in the DataWeave Playground

1. Search "DataWeave Playground" and open it.
2. Paste the weather JSON (from a Postman call) into the input payload pane.
3. Try these and watch the output:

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

5. Try `"110" - 24` → `86`, with the [Auto-Coercing warning](#tip "DataWeave turned the text into a number by itself and warned. Use 'as Number' to convert on purpose.") `[dw] Auto-Coercing type from: "110" to: Number`.

Formula (from Google): Celsius = Kelvin − 273.15 (300 K = 26.85 °C).

## 3. Transform the response

1. Drag a **Transform Message** after the Request.
2. Paste the agreed response shape and map each field ([red mark](#tip "The red mark from the pasted double quotes was only formatting, not a real error.")). Output must be [`application/json`](#tip "Our consumer expects JSON. The Listener sends this payload as the response body."):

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

Debug and step past the Request:

| | After the Request |
|---|---|
| payload | Weather response |
| attributes | Response attributes |
| vars | `request` still there |

## 5. Add a Target Variable

1. HTTP Request → **Advanced** tab → **Target Variable**: `weatherResponse`.
2. Debug again. After the Request:

| | With target variable |
|---|---|
| payload | Unchanged: `{ "city": "Hyderabad" }` |
| attributes | Unchanged: the original request attributes |
| vars | New: `weatherResponse` = the weather response |

3. Send the request. Expected: [the mapping breaks](#tip "The transform still reads payload.main, which is now null, and null minus 273.15 is not possible."), error type `MULE:EXPRESSION`, Postman `500 Server Error`:

```text
You called the function '-' with these arguments:
  1: Null (null)
  2: Number (273.15)
```

4. Fix the transform to read the variable:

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

5. Save ([Build Automatically](#tip "Studio redeploys the running app by itself after you save a code change.") redeploys). Postman: **GET** `http://localhost:8081/weather`, body:

   ```json
   { "city": "Mumbai" }
   ```

   Expected: `200 OK`

   ```json
   { "city": "Mumbai", "minTemp": 22.94, "maxTemp": 24.99, "tempUnit": "celcius" }
   ```

Name target variables clearly: [no Set Variable shows them](#tip "A target variable is created inside the connector. Someone reading the flow will look in the connector's Advanced tab to find it.").

## 6. Response timeout

Default: [10000 ms](#tip "If no answer comes in 10 seconds, the Request raises HTTP:TIMEOUT. Values are in milliseconds.") when nothing is set.

1. Operation level: HTTP Request → **Response** section → **Response timeout**: `5000` (Response validator left at **None**).
2. Connector level: Request configuration → **Edit** → **Settings** → response timeout ([applies to all](#tip "Every operation that uses this configuration gets it. A value on one operation overrides it for that operation only.")).

```text
HTTP Request config (host/port)   timeout 11000 → used by both
   ├── GET  /orders   operation timeout 5000   (overrides)
   └── POST /orders   operation timeout 10000  (overrides)
```

## 7. Testing a timeout with two apps

Explained in class, not run (OpenWeatherMap answers too fast to time out). The code is the notes' illustration; the port and path are for practice:

1. App 2 (slow), Listener on `8082`, path `/slow` → Transform Message:

```dataweave
%dw 2.0
import * from dw::Runtime
output application/json
---
{ message: "done" } wait 10000
```

2. App 1 (caller): Listener → HTTP Request to `http://localhost:8082/slow`, **Response timeout** `5000`.
3. Expected: App 1 fails with `HTTP:TIMEOUT` after 5 s.
4. Set App 1's timeout to `12000`–`15000` → it succeeds.

## 8. The finished flow (Configuration XML tab)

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
