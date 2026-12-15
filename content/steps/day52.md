# Day 52 Steps: Object Store theory (access tokens, watermarks, transient vs persistent)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

This was a theory-only session: nothing was built in Studio. The hands-on watermark demo is on Day 53. Below is a compact reference to practise from.

## 1. Which store for which use case

| Use case | Object store type | Setting |
|---|---|---|
| Access token | **Transient** (memory) | **Persistent** unchecked |
| Watermark | **Persistent** (disk; Object Store v2 on CloudHub) | **Persistent** checked |

Token: [transient](#tip "Faster reads from memory. After a restart the token is gone, which costs only one extra token call."). Watermark: [persistent](#tip "After a restart a lost watermark falls back to the default and the job sends everything again, causing duplicates.").

## 2. Plan for the access-token flow (drawn, not built)

```text
Flow
  Object Store Retrieve   key: token
  (nothing stored?) → Flow Reference → token sub-flow
  HTTP Request            token in a header → call the protected API
  Transform               build the response

Token sub-flow
  HTTP Request            call the token server
  Object Store Store      key: token, value: the new token
```

When the token expires ([why not a variable](#tip "A variable lives only for one request. The next request can't see it, so it would fetch a new token every time.")):

```text
Try
  HTTP Request  (call the API)
  On Error Continue   ('invalid token')
    Flow Reference → token sub-flow
    HTTP Request  (call the API again)
```

Result: [1 token call per hour](#tip "With 25 requests in the hour the token server is hit once instead of 25 times.") instead of one per request.

## 3. Plan for the watermark flow (drawn; built on Day 53)

```text
Scheduler               daily, 8 am
Object Store Retrieve   key: employee ID watermark, default 99
Database Select         select * from employees where employee ID > <watermark>
Salesforce Create       Employee object
Object Store Store      same key, value: max of the employee IDs
```

## 4. The class's worked example

| Day | New rows in DB | Watermark before | Query | Watermark after |
|---|---|---|---|---|
| 25 Jan | 100–104 | none → default 99 | `> 99` | 104 |
| 26 Jan | 105–108 | 104 | `> 104` | 108 |
| 27 Jan | 109–111 | 108 | `> 108` | 111 |

On the first run Retrieve returns the [default 99](#tip "Nothing is stored yet, so Retrieve returns the default. Pick one below your first real ID.").

The class watermarked on the [last employee ID](#tip "A student suggested a date; the class used the ID. Either works if it only grows."), not a date.
