# Day 13 Steps: reconnection strategy and response validator

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Reconnection strategy on the weather Request configuration

1. Global element `HTTP_Request_configuration_openweather` → **Edit** → **Connection** tab → **Reconnection**.
2. Choose the strategy:

| Strategy | Settings |
|---|---|
| None | No retry (same as not setting it) |
| Standard | **Frequency (ms)** and **Reconnection attempts**. Studio default: `2000` ms, `2` attempts |
| Forever | **Frequency (ms)**, retries until connected |

3. Class choice: **Standard** → Frequency `2000` → Reconnection attempts [`3`](#tip "The instructor's suggestion. Agree the final values with your team.").

[Count the tries](#tip "The first, normal attempt is not counted. 3 attempts means 1 normal try plus 3 retries, 2 seconds apart.")

- Use **Standard** in a request-response flow, [never Forever](#tip "A consumer is waiting. Forever keeps it waiting as long as the network is down.") there.
- **Forever** only on source connectors, e.g. Salesforce **On New Object** ([nobody waits](#tip "A source polls for new records on its own. No consumer is waiting for a response, so retrying until connected harms no one.")).
- Operation level: HTTP Request → **Advanced** → **Reconnection strategy** (for one operation only).

Note: [the HTTP Request does not retry with it](#tip "MuleSoft's HTTP Request reference says the operation does not use the reconnection strategy for retries. To repeat a failed HTTP call, wrap the Request in Until Successful (small count, short gap).") (correction to what the class said).

## 2. See the default validator

1. Debug the app. Postman: **GET** `http://localhost:8081/weather`, body `{ "city": "Mumbai" }`.
2. After the Request, attributes → `statusCode` = `200`.
3. Send a wrong city → OpenWeatherMap returns `404` → the Request raises an error ([default rule](#tip "With no validator set, any status code of 400 or more is an error. Below 400 (2xx and 3xx) is success. The class said only the 200 series.")).

## 3. Success status code validator: 200,400

1. HTTP Request → **Response** section → **Response validator** → **Success status code validator**.
2. Values:

   ```text
   200,400
   ```

3. Postman body `{ "city": "M" }`. Expected: still `HTTP:NOT_FOUND` ([why](#tip "Only the listed codes are success. 400 does not cover 404; codes are exact."))

   ```text
   HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).
   ```

## 4. Widen it to the 4xx range

1. Values (the audio says "400 to 499"):

   ```text
   200,400..499
   ```

2. Send the wrong city again. Expected: the 404 counts as success, the flow goes on, and the Transform Message fails ([no main in the body](#tip "A 404 body from OpenWeatherMap has no main object, so temp_min is null. A separate, expected problem.")):

   ```text
   You called the function '-' with these arguments: Null, Number (273.15)
   ```

On Day 14 the list still [included 404](#tip "Leave it for now. On Day 15 you remove 404 again so that a wrong city raises HTTP:NOT_FOUND.").

## 5. Validator values: reference

| Values | Meaning |
|---|---|
| `200,404` | 200 and 404 are success |
| `200..299,404` | A range uses two dots |
| `400..499` | The whole 4xx range |

| Validator | Listed codes | Other codes |
|---|---|---|
| Success status code validator | Success | Error |
| Failure status code validator | Error | Success |

Also settable on the Request configuration. Practise with both validators and different codes.

HTTP vs HTTPS between layers was explained only.

## 6. The finished XML (Configuration XML tab)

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
