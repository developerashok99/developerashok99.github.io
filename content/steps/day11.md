# Day 11 Steps: calling OpenWeatherMap with the HTTP Request

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Get an OpenWeatherMap API key

1. Go to **openweathermap.org** → **Create account** (username, email, password) → sign in.
2. Open the **Current Weather** API documentation (host, path, parameters, key).
3. Click your name → **My API keys** → copy the key (or generate one).

## 2. Try the API in Postman first

1. **GET**, the URL from the documentation:

   ```text
   https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={API key}
   ```

2. The class fixed it one step at a time:

| Try | Result |
|---|---|
| `appid={API key}` left as typed | Invalid API key |
| `appid=<your-api-key>`, `lat`/`lon` still placeholders | Bad request: wrong latitude |
| `lat=44.34`, `lon=10.99` (the documentation's example) | Success |
| `q=Hyderabad` instead of `lat`/`lon` | Success |

3. Look at the response: `main.temp` was about `278`, which is [Kelvin](#tip "OpenWeatherMap returns Kelvin by default. The conversion to Celsius is done on Day 12."), not Celsius.
4. Request tab → **hide auto-generated headers** shows or hides the [headers Postman adds](#tip "Postman adds default headers to every request. You will see them later in attributes.").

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

1. New Mule project: `consume-rest-service-7303` (the class name; use your own).
2. Flow `consume-rest-service-7303Flow`:

```text
Source:   Listener
Process:  Logger → Request → Logger
```

3. **Listener** → Connector configuration **+** → host `0.0.0.0`, port `8081` → **OK** ([global element](#tip "Created with + it is stored as a global element, so other XML files in the project can use it.")). Path: `/weather`.
4. **Logger** → Message: `payload.city` (fx on).
5. Drag **Request** (HTTP module) into **Process** after the Logger ([not into Source](#tip "Request is an outbound endpoint and only fits in Process. Listener only fits in Source. Studio will not let you swap them.")).

## 5. HTTP Request configuration (global element)

Request → Connector configuration **+**:

| Field | Value |
|---|---|
| Name | `HTTP_Request_configuration_openweather` |
| Protocol | HTTP |
| Host | `api.openweathermap.org` |
| Port | `80` |
| Base path | empty |
| Connection idle timeout | `30000` (left as is) |

## 6. HTTP Request operation

| Field | Value |
|---|---|
| Method | GET |
| Path | `/data/2.5/weather` |
| URI parameters | none |

1. **Query parameters** → add `q` → value `payload.city`.
2. Add `appid` → value: your API key.
3. A red mark appeared. The values were in [fx mode](#tip "In fx mode the field is DataWeave. A bare key is read as a name and cannot be found. A fixed text must be in double quotes."), so put the key in double quotes:

```dataweave
%dw 2.0
output application/java
---
{
  q : payload.city,
  appid : "<your-api-key>"
}
```

4. Red mark gone. Check the full URL under **Configuration**: `http://api.openweathermap.org/data/2.5/weather`.
5. Add a second **Logger** after the Request (its message wasn't recorded; `payload` for practice).

[Why HTTP, port 80](#tip "The documentation shows HTTPS, but the class app used HTTP on port 80 and it worked. OpenWeatherMap accepts both.")

## 7. Run and debug

1. Put a breakpoint on the first Logger → right-click the project → **Debug**.
2. Postman: **GET** `http://localhost:8081/weather`, body:

   ```json
   { "city": "Mumbai" }
   ```

3. At the first Logger, check:

| | Value |
|---|---|
| payload | `{"city": "Mumbai"}` |
| attributes | request path `/weather`, method GET, query and URI params empty, Postman's default headers |
| vars | size 0 |

4. Step to the **Request** (before it runs) → the debugger shows method GET, path `/data/2.5/weather`, query params `q=Mumbai`, `appid=…`, and Body = the current payload ([not really sent](#tip "The Body field defaults to the payload. With the default Send body mode AUTO, a GET is sent without a body. For POST or PUT the payload is sent.")).
5. Step past the Request. Expected:

```text
payload     = OpenWeatherMap's response (the city payload is gone)
attributes  = the response's: headers, statusCode 200, reasonPhrase OK
```

6. The console showed `Mumbai` from the first Logger. The Listener returns the payload as the response body.
7. Listener → **Responses** tab (left as default): Response body `payload`; Error Response body `output text/plain --- error.description`.

## 8. Keep the city before the call

The Request [overwrites payload and attributes](#tip "Every connector operation does this, unless its Target Variable is set (Day 12). Variables are not touched.").

Explained, built on Day 12:

```text
Set Variable  originalPayload = payload     (before the HTTP Request)
HTTP Request
Later:        vars.originalPayload.city     → "Mumbai"
```

## 9. The finished XML (Configuration XML tab)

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
