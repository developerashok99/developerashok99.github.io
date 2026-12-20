# Day 37 Super steps: IP lists, threat protection, rate limiting, SLA tiers and spike control

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in API Manager and Postman

Today is all in the browser, no Studio.

- **Anypoint Platform**: the platform menu lists **API Manager**, **Runtime Manager** and **Exchange**; open each from there.
- **API Manager** → **API Administration**: the list of your APIs, each with its status (**Active**). Click an API's name to open its page.
- **The API's page**: a menu down the **left side** with **Policies**, **Contracts** and **SLA Tiers** (and a few more). Click one and its page fills the rest of the screen.
- **Policies page**: the **Add policy** button, and under it the list of applied policies, top to bottom in the order they run. Each row has a **three dots** menu (**Edit configuration**, **Remove policy**, enable/disable).
- **Add policy**: a list of all policies with a **search** box above it. Click a policy to open its configure screen; the **Apply** button is at the bottom of that screen.
- **Runtime Manager** → your application → **Logs** (left menu): the app's log lines, newest at the bottom, with a filter for the log level.
- **Postman**: method dropdown left of the address bar, blue **Send** button at its right end, the **Headers** and **Body** tabs under the address bar, and the response in the lower half (status code at its top right).

All policies go on `policies-demo-api` from Day 36: API Manager → the API → **Policies** (left menu) → **Add policy**. Basic Authentication is disabled; Client ID Enforcement is still on, so every Postman request sends the `client_id` and `client_secret` headers (Postman → **Headers** tab → one row each, Key on the left, Value on the right).

## 1. Look at the API's statistics

1. API Manager → **API Administration**. The list shows `policies-demo-api` with status **Active**.
2. Click it. Its page shows basic statistics from Day 36's tests. The class saw 27 total requests, 2 client applications and a [48% error rate](#tip "Most of Day 36's calls were deliberate 401s, and they count as errors.").

## 2. IP Allowlist

1. **Policies** (left menu) → **Add policy**. In the search box above the list, type `ip`. Two policies are left: **IP Allowlist** and **IP Blocklist**. Click **IP Allowlist**.
2. The **Configure IP Allowlist** screen opens. Fill in:

   | Field | Value |
   |---|---|
   | IP expression | `#[attributes.headers['x-forwarded-for']]` |
   | IPs | `10.1.25.45` (any address that is not yours) |

3. **Apply** (bottom of the screen). You are back on the Policies page and IP Allowlist is in the list. Runtime Manager → the app → **Logs**: a line shows the policy applied (`ip-allowlist`).
4. Postman → the same request as Day 36 (with the `client_id` / `client_secret` headers) → **Send**.

Expected, in the response area (status at the top right, message in the body):

```text
403 Forbidden
The IP Address is invalid: <your-public-ip>
```

5. Copy `<your-public-ip>` [from the error](#tip "ipconfig shows your private address inside your network. The API sees your network's public address, so read it from the error message."). API Manager → **Policies** → the IP Allowlist row → three dots → **Edit configuration**. Under **IPs**, add a row with your public IP → **Apply** → Postman → **Send** again.

Expected: `200` and the body `policy tested successfully`.

For many addresses: add more rows, or a [range with a slash](#tip "CIDR notation, for example 10.1.25.0/24, allows the whole range in one row.").

## 3. IP Blocklist

1. **Policies** → the IP Allowlist row → three dots → **Remove policy**. A message says `the policy was removed successfully`, and the row is gone.
2. **Add policy** → search `ip` → **IP Blocklist**. Same IP expression as above. **IPs**: `<your-public-ip>` → **Apply**.
3. Postman → **Send**.

Expected: `403` with the body `The IP Address is invalid: <your-public-ip>`.

4. Remove the blocklist (three dots → **Remove policy**), or disable it, before trying the next policies.

## 4. JSON Threat Protection

1. **Add policy** → search `json` → **JSON Threat Protection**. The configure screen lists five number fields. Every field shows [-1](#tip "Any negative number means no limit, so applying the defaults is the same as not applying the policy.").
2. Change them to the class values:

   | Field | Value |
   |---|---|
   | Maximum container depth | `1` |
   | Maximum string value length | `25` |
   | Maximum object entry name length | `20` |
   | Maximum object entry count | `6` |
   | Maximum array element count | `0` |

3. **Apply**. Wait before testing: it took a while in the [shared space](#tip "A private space applies policies faster.").
4. Postman → **Body** tab → **raw** → **JSON** (dropdown at the right end of that row). Type a body with a nested array (the class's fields weren't recorded; this one is for practice):

   ```json
   {
     "name": "Suresh",
     "designation": "developer",
     "addresses": [ { "city": "Hyderabad" } ]
   }
   ```

   **Send**.

Expected:

```text
400 Bad Request
Container depth has been exceeded. Maximum allowed is: 1
```

5. Runtime Manager → the app → **Logs** → filter by the error level. Only error lines are left, and the JSON threat protection errors (container depth, array element count) are among them.
6. Postman → delete `addresses` (and any extra bracket left behind) from the body → **Send**. Expected: `200`.
7. To allow an object with an array inside: **Policies** → JSON Threat Protection → three dots → **Edit configuration** → container depth [2](#tip "The class counted the object as level 1 and the array as level 2. Set the depth from your real request's structure, not a big number.") → **Apply**.

## 5. XML Threat Protection

**Add policy** → search `xml` → **XML Threat Protection** → look at the configure screen only: shown, not tested (XML comes at the end of the course). Its fields match the JSON ones:

| XML field | Like the JSON field |
|---|---|
| Max node depth | Container depth |
| Max attribute count | Number of properties |
| Max child count | Children inside a node |
| Max text length | String value length |
| Max attribute length | Key length |
| Max comment length | Comment length |

Leave without applying it.

## 6. Rate Limiting

1. **Add policy** → search `rate` → **Rate Limiting** (not Rate Limiting SLA; that comes in section 7).
2. The configure screen has an **Identifier** field (optional) and a **Limits** row: number of requests, time period, time unit. Fill in:

   | Field | Value |
   |---|---|
   | Identifier | empty |
   | Limits: requests | `3` |
   | Time period | `1` |
   | Time unit | Minute |

3. Identifier [left empty](#tip "Empty means one quota shared by every caller.").
4. **Apply** → Postman → click **Send** 4 times within a minute, watching the status at the top right of the response.

| Request | Expected |
|---|---|
| 1st–3rd | `200` |
| 4th | `429 Too Many Requests` `Quota has been exceeded` |
| After one minute | `200` again |

## 7. Rate Limiting SLA

### 7.1 Create the SLA tiers

1. API Manager → the API → **SLA Tiers** (left menu) → **Add SLA Tier**.
2. A form opens: the tier's name, its approval (Automatic or Manual) and its limit (requests per time period). Create three, one at a time:

| Tier name | Limit | Approval |
|---|---|---|
| `silver` | 2 requests / 30 seconds | Manual (later automatic) |
| `gold` | 3 requests / 30 seconds | Automatic |
| `diamond` | 5 requests / 30 seconds | Automatic |

Expected: the SLA Tiers page lists silver, gold and diamond, all **Active**.

### 7.2 Give each consumer a contract with a tier

1. API Manager → the API → **Contracts** (left menu). The list shows consumer-1 and consumer-2. On consumer-1's row → **Revoke**, then **Delete** ([a tier is picked only at request time](#tip "An existing contract has no tier, so the consumer must request access again.")).
2. **Exchange** → open `policies-demo-api` → **Request access** (sometimes under the three-dots menu). The dialog asks for:
   - **API instance**: `v1:<your-api-instance-id>`
   - **Application**: `consumer-1`
   - **SLA tier**: **silver (2 requests / 30 s)** (this dropdown is new, because the API now has tiers)

   Submit the request.
3. Silver is manual, so the contract waits: API Manager → **Contracts** → consumer-1's row → **Approve**.
4. Same for `consumer-2` → **gold**. For consumer-3, choose **Create new application** in the same dialog → name `consumer-3` → **diamond**. Gold and diamond are automatic, so no Approve is needed.

Expected: **Contracts** lists consumer-1 silver, consumer-2 gold, consumer-3 diamond, all **Approved**.

### 7.3 Apply the policy

1. **Policies** → the Client ID Enforcement row → three dots → **Remove policy** ([they conflict](#tip "Rate Limiting SLA already checks the client ID and secret, and API Manager flags the two together.")).
2. **Add policy** → search `rate` → **Rate Limiting SLA**. In its client ID and secret fields, the same expressions as before:

   ```dataweave
   #[attributes.headers['client_id']]
   #[attributes.headers['client_secret']]
   ```

3. **Apply**. Postman sends `client_id` / `client_secret` in **Headers** exactly as before. To test each consumer, put that consumer's ID and secret in the two header rows (Exchange → **My applications** → the application shows them), then click **Send** quickly several times.

| Consumer | Allowed in 30 s | Then |
|---|---|---|
| consumer-1 (silver) | 2 | 3rd → `429` `Quota has been exceeded` |
| consumer-2 (gold) | 3 | 4th fails |
| consumer-3 (diamond) | 5 | 6th, 7th, 8th fail; after 30 s, 5 again |

The limit is [per consumer](#tip "Each contract carries its own tier, so one consumer using its quota does not affect another.").

## 8. Order of policies

API Manager → **Policies**. The applied policies are listed top to bottom. Move a policy with the **up/down arrows** on its row ([top runs first](#tip "Policies run in the listed order.")); the list reorders at once.

Class order: rate limiting → JSON threat protection → basic auth.

## 9. Spike Control

1. **Add policy** → search `spike` → **Spike Control**.
2. Fill in:

   | Field | Default | Class value |
   |---|---|---|
   | Number of requests | 1 | `5` |
   | Time period (ms) | 1000 | `10000` |
   | Delay time (ms) | 1000 | `1000` |
   | Delay attempts | | `2` |
   | Queuing limit | | left as it was (not recorded) |

3. Delay time: [keep it small](#tip "The caller is waiting for a response. Never minutes.").
4. **Apply** → Postman → **Send** more than 5 times within 10 seconds.

Expected: the extra requests [wait and still get](#tip "They queue, wait the delay time, and retry up to the delay attempts. Only a full queue or used-up attempts give Too Many Requests.") `200` `policy tested successfully`, only slower: each extra response takes a little longer to appear in Postman.

To compare: try Rate Limiting and Spike Control with the same short window. Rate Limiting answers the extras with `429` at once.

## 10. End of class

- **Policies** → Basic Authentication and JSON Threat Protection: three dots → disabled. They stay in the list, but are not applied.
- HTTP Caching: next session.
