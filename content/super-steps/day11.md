# Day 11 Super steps: calling OpenWeatherMap with the HTTP Request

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

In Postman: the method dropdown sits left of the address bar, **Send** (blue) right of it; **Params**, **Headers** and **Body** tabs are under the address bar; the response fills the lower half, with the status at its top right.

## 1. Get an OpenWeatherMap API key

1. In the browser, go to **openweathermap.org** → **Create account** (username, email, password) → sign in.
2. Open the API list and find the **Current Weather** API documentation. It shows the host, path, parameters and where the key goes.
3. Click your name (top right of the site) → **My API keys** → a page lists your key. Copy it (or generate one there).

## 2. Try the API in Postman first

1. Postman → method dropdown → **GET**. Paste the URL from the documentation into the address bar:

   ```text
   https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={API key}
   ```

   The **Params** tab under the address bar fills with rows for `lat`, `lon` and `appid`.

2. Click **Send** after each change. The class fixed it one step at a time:

| Try | Result |
|---|---|
| `appid={API key}` left as typed | Invalid API key |
| `appid=<your-api-key>`, `lat`/`lon` still placeholders | Bad request: wrong latitude |
| `lat=44.34`, `lon=10.99` (the documentation's example) | Success |
| `q=Hyderabad` instead of `lat`/`lon` | Success |

3. Look at the JSON in the lower half: `main.temp` was about `278`, which is [Kelvin](#tip "OpenWeatherMap returns Kelvin by default. The conversion to Celsius is done on Day 12."), not Celsius.
4. Under the address bar → **Headers** tab → **hide auto-generated headers** shows or hides the [headers Postman adds](#tip "Postman adds default headers to every request. You will see them later in attributes.").

## 3. Fill in the call sheet

Collect these before opening Studio (as drawn in class):

| Item | Weather API |
|---|---|
| Method | GET |
| Protocol | HTTP |
| Host | `api.openweathermap.org` |
| Port | 80 |
| Base path | none |
| Path | `/data/2.5/weather` |
| Body | none |
| Query params | `q`, `appid` |
| URI params | none |
| Headers | none |

## 4. Build the flow in Studio

1. Menu bar → **File** → **New** → **Mule Project** → Project Name `consume-rest-service-7303` (the class name; use your own) → **Finish**. The project appears in **Project Explorer** (left) and its empty XML opens on the canvas.
2. Build this flow (`consume-rest-service-7303Flow`, the name shows in the flow's blue title bar):

```text
Source:   Listener
Process:  Logger → Request → Logger
```

3. **Mule Palette** (right) → left column → **HTTP** → right column → **Listener**. Drag it onto the empty canvas: a flow box appears with the Listener at its left.
4. Click the Listener → bottom panel → **Mule Properties**. **Connector configuration** → click the green **+** to its right → a window opens → host `0.0.0.0`, port `8081` → **OK** ([global element](#tip "Created with + it is stored as a global element, so other XML files in the project can use it.")). The dropdown now shows `HTTP_Listener_config`. **Path**: `/weather`.
5. **Mule Palette** → **Core** → under **Components** → **Logger**. Drag it to the right of the Listener. Click it → **Mule Properties** → **Message** → **fx** on → `payload.city`. The field shows `#[payload.city]`.
6. **Mule Palette** → **HTTP** → **Request**. Drag it into **Process**, to the right of the Logger ([not into Source](#tip "Request is an outbound endpoint and only fits in Process. Listener only fits in Source. Studio will not let you swap them.")).

## 5. HTTP Request configuration (global element)

Click the Request → **Mule Properties** → **Connector configuration** → green **+** → a window opens:

| Field | Value |
|---|---|
| Name | `HTTP_Request_configuration_openweather` |
| Protocol | HTTP |
| Host | `api.openweathermap.org` |
| Port | `80` |
| Base path | empty |
| Connection idle timeout | `30000` (left as is) |

**OK** → the window closes and the dropdown shows the new name. It is also listed under the canvas → **Global Elements** tab.

## 6. HTTP Request operation

Still in the Request's **Mule Properties**, below the configuration:

| Field | Value |
|---|---|
| Method | GET |
| Path | `/data/2.5/weather` |
| URI parameters | none |

1. **Query Parameters** (next to Body and Headers in the Request settings) → add a row (**+**) → name `q` → value `payload.city`.
2. Add another row → name `appid` → value: your API key.
3. A red mark appeared on the Request icon on the canvas. The values were in [fx mode](#tip "In fx mode the field is DataWeave. A bare key is read as a name and cannot be found. A fixed text must be in double quotes."), so put the key in double quotes. In fx mode the query parameters are one DataWeave box:

```dataweave
%dw 2.0
output application/java
---
{
  q : payload.city,
  appid : "<your-api-key>"
}
```

4. **Ctrl+S** → the red mark is gone. Check the full URL shown under **Configuration** (near the top of the Request settings): `http://api.openweathermap.org/data/2.5/weather`.
5. **Mule Palette** → **Core** → **Logger**. Drag a second Logger to the right of the Request (its message wasn't recorded; `payload` for practice).

[Why HTTP, port 80](#tip "The documentation shows HTTPS, but the class app used HTTP on port 80 and it worked. OpenWeatherMap accepts both.")

## 7. Run and debug

1. On the canvas, right-click the first Logger → **Add breakpoint** (a red dot shows on the icon). **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console** tab (bottom panel).
2. Postman: **GET** `http://localhost:8081/weather`, **Body** tab → **raw** → **JSON**:

   ```json
   { "city": "Mumbai" }
   ```

   → **Send**. Postman keeps waiting; in Studio the flow stops at the first Logger (it is highlighted) and the **Mule Debugger** tab opens at the bottom.

3. In the **Mule Debugger** → **Variables and watches**, expand each entry and check:

| | Value |
|---|---|
| payload | `{"city": "Mumbai"}` |
| attributes | request path `/weather`, method GET, query and URI params empty, Postman's default headers |
| vars | size 0 |

4. Click **Next processor** (in the Mule Debugger's toolbar) to step to the **Request** (before it runs) → the debugger shows method GET, path `/data/2.5/weather`, query params `q=Mumbai`, `appid=…`, and Body = the current payload ([not really sent](#tip "The Body field defaults to the payload. With the default Send body mode AUTO, a GET is sent without a body. For POST or PUT the payload is sent.")).
5. **Next processor** again, past the Request. Expected in **Variables and watches**:

```text
payload     = OpenWeatherMap's response (the city payload is gone)
attributes  = the response's: headers, statusCode 200, reasonPhrase OK
```

6. **Resume** → the flow finishes. The **Console** showed `Mumbai` from the first Logger. The Listener returns the payload as the response body: Postman shows OpenWeatherMap's JSON.
7. Click the Listener → **Mule Properties** → **Responses** tab (left as default): **Response** box body `payload`; **Error Response** box body `output text/plain --- error.description`.

## 8. Keep the city before the call

The Request [overwrites payload and attributes](#tip "Every connector operation does this, unless its Target Variable is set (Day 12). Variables are not touched."): you saw it in step 5 above.

Explained, built on Day 12:

```text
Set Variable  originalPayload = payload     (before the HTTP Request)
HTTP Request
Later:        vars.originalPayload.city     → "Mumbai"
```

## 9. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="0.0.0.0" port="8081"/>
</http:listener-config>

<http:request-config name="HTTP_Request_configuration_openweather">
  <http:request-connection host="api.openweathermap.org" port="80"/>
</http:request-config>

<flow name="consume-rest-service-7303Flow">
  <http:listener config-ref="HTTP_Listener_config" path="/weather"/>
  <logger level="INFO" message="#[payload.city]"/>
  <http:request method="GET" config-ref="HTTP_Request_configuration_openweather" path="/data/2.5/weather">
    <http:query-params><![CDATA[#[{
      q : payload.city,
      appid : "<your-api-key>"
    }]]]></http:query-params>
  </http:request>
  <logger level="INFO" message="#[payload]"/>
</flow>
```
