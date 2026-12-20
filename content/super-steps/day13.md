# Day 13 Super steps: reconnection strategy and response validator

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

## 1. Reconnection strategy on the weather Request configuration

1. Under the canvas → **Global Elements** tab (between Message Flow and Configuration XML). Click `HTTP_Request_configuration_openweather` in the list → **Edit** (button on the right of the list). The configuration window opens.
2. In that window → **Connection** tab → scroll down to **Reconnection**. Choose the strategy from its dropdown; the fields under it change with your choice:

| Strategy | Settings |
|---|---|
| None | No retry (same as not setting it) |
| Standard | **Frequency (ms)** and **Reconnection attempts**. Studio default: `2000` ms, `2` attempts |
| Forever | **Frequency (ms)**, retries until connected |

3. Class choice: **Standard** → Frequency `2000` → Reconnection attempts [`3`](#tip "The instructor's suggestion. Agree the final values with your team."). **OK** (bottom right) → **Ctrl+S**.

[Count the tries](#tip "The first, normal attempt is not counted. 3 attempts means 1 normal try plus 3 retries, 2 seconds apart.")

- Use **Standard** in a request-response flow, [never Forever](#tip "A consumer is waiting. Forever keeps it waiting as long as the network is down.") there.
- **Forever** only on source connectors, e.g. Salesforce **On New Object** ([nobody waits](#tip "A source polls for new records on its own. No consumer is waiting for a response, so retrying until connected harms no one.")).
- Operation level: click the Request on the canvas → bottom panel → **Mule Properties** → **Advanced** tab (down the left edge) → **Reconnection strategy** (for one operation only).

Note: [the HTTP Request does not retry with it](#tip "MuleSoft's HTTP Request reference says the operation does not use the reconnection strategy for retries. To repeat a failed HTTP call, wrap the Request in Until Successful (small count, short gap).") (correction to what the class said).

## 2. See the default validator

1. Right-click a component before the Request (e.g. the first Logger) → **Add breakpoint**. **Project Explorer** (left) → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
2. Postman: **GET** `http://localhost:8081/weather`, **Body** → **raw** → **JSON**: `{ "city": "Mumbai" }` → **Send**.
3. Studio stops at the breakpoint. Click **Next processor** (Mule Debugger toolbar) until you are past the Request. **Mule Debugger** → **Variables and watches** → expand **attributes** → `statusCode` = `200`.
4. Send a wrong city → OpenWeatherMap returns `404` → the Request raises an error ([default rule](#tip "With no validator set, any status code of 400 or more is an error. Below 400 (2xx and 3xx) is success. The class said only the 200 series.")).

## 3. Success status code validator: 200,400

1. Click the Request on the canvas → **Mule Properties** → **Response** tab (down the left edge) → **Response validator** dropdown → **Success status code validator**. A **Values** box appears under it.
2. Values:

   ```text
   200,400
   ```

   **Ctrl+S** (Studio redeploys; wait for `DEPLOYED`).

3. Postman body `{ "city": "M" }` → **Send**. Expected: still `HTTP:NOT_FOUND` ([why](#tip "Only the listed codes are success. 400 does not cover 404; codes are exact.")), with this description:

   ```text
   HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).
   ```

## 4. Widen it to the 4xx range

1. Same **Values** box (the audio says "400 to 499"):

   ```text
   200,400..499
   ```

   **Ctrl+S**.

2. Send the wrong city again. Expected: the 404 counts as success, the flow goes on past the Request, and the Transform Message fails ([no main in the body](#tip "A 404 body from OpenWeatherMap has no main object, so temp_min is null. A separate, expected problem.")):

   ```text
   You called the function '-' with these arguments: Null, Number (273.15)
   ```

On Day 14 the list still [included 404](#tip "Leave it for now. On Day 15 you remove 404 again so that a wrong city raises HTTP:NOT_FOUND.").

## 5. Validator values: reference

What you can type in the **Values** box:

| Values | Meaning |
|---|---|
| `200,404` | 200 and 404 are success |
| `200..299,404` | A range uses two dots |
| `400..499` | The whole 4xx range |

The **Response validator** dropdown has both kinds:

| Validator | Listed codes | Other codes |
|---|---|---|
| Success status code validator | Success | Error |
| Failure status code validator | Error | Success |

Also settable on the Request configuration (the window from section 1). Practise with both validators and different codes.

HTTP vs HTTPS between layers was explained only.

## 6. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<http:request-config name="HTTP_Request_configuration_openweather">
  <http:request-connection host="api.openweathermap.org" port="80">
    <reconnection>
      <reconnect frequency="2000" count="3"/>
    </reconnection>
  </http:request-connection>
</http:request-config>

<http:request method="GET" config-ref="HTTP_Request_configuration_openweather"
              path="/data/2.5/weather" target="weatherResponse">
  <http:query-params><![CDATA[#[{
    q : payload.city,
    appid : "<your-api-key>"
  }]]]></http:query-params>
  <http:response-validator>
    <http:success-status-code-validator values="200,400..499"/>
  </http:response-validator>
</http:request>
```
