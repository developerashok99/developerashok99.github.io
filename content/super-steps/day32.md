# Day 32 Super steps: rate limiting, spike control and other policies (theory)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Theory only: nothing was built or clicked in class. The policies are applied hands-on on Days 36–38. Below is a compact reference to practise from.

Where you will meet these: **API Manager** → click your API in **API administration** → **Policies** (left side) → **Add policy**. The policies below are in that list, grouped by category (Rate limiting, Rate limiting – SLA based and Spike control under Quality of service; HTTP caching too; JSON/XML threat protection and IP allowlist / blocklist under Security), as browsed on Day 31. The status codes show in **Postman** at the top right of the response.

## 1. Status codes to expect

| Situation | Response |
|---|---|
| Wrong username/password, or wrong client ID/secret | `401 Unauthorized` |
| Credentials not sent at all | `401 Unauthorized` |
| Over the rate limit | `429 Too Many Requests` |
| Body rejected by JSON Threat Protection | `400 Bad Request` |

Missing credentials: [the class said 400](#tip "That is wrong for these policies: 401 means 'authenticate first', whether credentials are missing or wrong."); the notes are corrected to 401.

## 2. Rate Limiting: the fixed window

Class example: capacity 100 per minute, policy set to 95 per minute.

```text
App deployed at 10:00, no requests
First request at 10:10  →  window 1: 10:10–10:11  (95 allowed, the 96th → 429)
                           window 2: 10:11–10:12  (95 allowed again)
                           window 3: 10:12–10:13  ...
```

- The window starts at the [first request](#tip "Not at a clock boundary and not at deploy time. After a redeploy it starts again from the next first request.").
- The limit counts [all consumers together](#tip "The default. Newer policy versions can split the count by a key, such as a header, but the class used the default.").
- Set the limit from a load test, or below a third party's own limit (class example: an Okta API allowing 10,000 requests per hour).

## 3. Rate Limiting SLA: a limit per consumer tier

Class example (tiny numbers on purpose):

| Tier | Limit |
|---|---|
| Silver | 1 request/minute |
| Gold | 2 requests/minute |
| Diamond | 5 requests/minute |

A Gold consumer's 3rd request in a minute gets `429`; other consumers are not affected. Consumers are told apart by their [client ID](#tip "Rate Limiting SLA works like Client ID Enforcement plus a limit: each consumer has a client ID linked to a tier.").

## 4. Spike Control: queue, then retry

Class drawing: 5 requests per 5 seconds, 7 requests arrive → 2 wait and are retried; still over the limit → `429`.

Sliding window, class example (limit 5 per 5 minutes):

```text
Requests at 10:00:10, 10:00:40, 10:01:20, 10:02:00, 10:04:30   (5 used)
6th request at 10:05:20
  Sliding window: look back 10:00:20–10:05:20 → 4 requests in range
  (10:00:10 has dropped out) → allowed
```

Keep the window to [seconds](#tip "APIs are request and reply: the consumer waits. A queue that holds a request for minutes means a timeout and a bad experience.").

Settings you will meet in the policy: number of requests, time period, [delay between attempts](#tip "How long a queued request waits before it is tried again."), number of attempts, queue size.

## 5. HTTP Caching

| Setting | Class / default |
|---|---|
| Use for | the same request again, data that changes rarely (PAN check at ₹10 a call; last month's leavers) |
| Cache time the class suggested | 1–2 days, based on the data |
| Policy default time to live | 600 seconds |
| Default key | `#[attributes.requestPath]` |
| Cached methods by default | `GET`, `HEAD` |

The [600-second default](#tip "The policy's own default is 10 minutes. Choose the time from how old an answer may be.") is much shorter than the class suggestion.

## 6. JSON Threat Protection

Limits the policy checks at the gateway, [before the app](#tip "RAML validation in the APIkit Router runs inside the app, after the body is already in memory. The policy rejects a huge body before it gets in."):

| Limit | Example |
|---|---|
| Properties per object | stop a body with 100,000 properties instead of 5 |
| Array size | max entries in an array |
| String length | max characters in a string |
| Nesting depth | max levels of nested objects |

XML Threat Protection does the same for XML.

## 7. IP allowlist and blocklist

| Policy | Class drawing | Result |
|---|---|---|
| IP allowlist | `10.1.25.1`, `10.1.25.2`, `10.1.25.3` | A request from `10.1.25.25` is rejected |
| IP blocklist | `10.1.25.100`, `10.1.25.101`, `10.1.25.102` | Those three are rejected; every other address is accepted |

## 8. Homework

Deploy the application and keep it ready for the next practical session: **Runtime Manager** → your app should show **Running**.
