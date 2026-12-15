# Day 37 Steps: IP lists, threat protection, rate limiting, SLA tiers and spike control

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

All policies go on `policies-demo-api` from Day 36: API Manager → the API → **Policies** → **Add policy**. Basic Authentication is disabled; Client ID Enforcement is still on, so every Postman request sends the `client_id` and `client_secret` headers.

## 1. Look at the API's statistics

API Manager → **API Administration** → `policies-demo-api` (**Active**). The class saw 27 total requests, 2 client applications and a [48% error rate](#tip "Most of Day 36's calls were deliberate 401s, and they count as errors.").

## 2. IP Allowlist

1. **Add policy** → search `ip` → **IP Allowlist**.
2. Values:

   | Field | Value |
   |---|---|
   | IP expression | `#[attributes.headers['x-forwarded-for']]` |
   | IPs | `10.1.25.45` (any address that is not yours) |

3. **Apply**. Logs show the policy applied (`ip-allowlist`).
4. Postman → send the request.

Expected:

```text
403 Forbidden
The IP Address is invalid: <your-public-ip>
```

5. **Edit configuration** → add a row with `<your-public-ip>` [from the error](#tip "ipconfig shows your private address inside your network. The API sees your network's public address, so read it from the error message.") → **Apply** → send again.

Expected: `200` `policy tested successfully`.

For many addresses: add more rows, or a [range with a slash](#tip "CIDR notation, for example 10.1.25.0/24, allows the whole range in one row.").

## 3. IP Blocklist

1. IP Allowlist → three dots → **Remove policy**. Expected: `the policy was removed successfully`.
2. **Add policy** → **IP Blocklist** → same IP expression → IPs: `<your-public-ip>` → **Apply**.
3. Send the request.

Expected: `403` `The IP Address is invalid: <your-public-ip>`.

4. Remove or disable the blocklist before trying the next policies.

## 4. JSON Threat Protection

1. **Add policy** → **JSON Threat Protection**. Every field defaults to [-1](#tip "Any negative number means no limit, so applying the defaults is the same as not applying the policy.").
2. Class values:

   | Field | Value |
   |---|---|
   | Maximum container depth | `1` |
   | Maximum string value length | `25` |
   | Maximum object entry name length | `20` |
   | Maximum object entry count | `6` |
   | Maximum array element count | `0` |

3. **Apply** (it took a while in the [shared space](#tip "A private space applies policies faster.")).
4. Postman → body with a nested array (the class's fields weren't recorded; this one is for practice):

   ```json
   {
     "name": "Suresh",
     "designation": "developer",
     "addresses": [ { "city": "Hyderabad" } ]
   }
   ```

Expected:

```text
400 Bad Request
Container depth has been exceeded. Maximum allowed is: 1
```

5. Runtime Manager → **Logs** → filter by error level: the JSON threat protection errors show there.
6. Remove `addresses` (and any extra bracket) → send. Expected: `200`.
7. To allow an object with an array inside, set container depth to [2](#tip "The class counted the object as level 1 and the array as level 2. Set the depth from your real request's structure, not a big number.").

## 5. XML Threat Protection

**Add policy** → **XML Threat Protection**: shown, not tested (XML comes at the end of the course).

| XML field | Like the JSON field |
|---|---|
| Max node depth | Container depth |
| Max attribute count | Number of properties |
| Max child count | Children inside a node |
| Max text length | String value length |
| Max attribute length | Key length |
| Max comment length | Comment length |

## 6. Rate Limiting

1. **Add policy** → **Rate Limiting**.
2. Values:

   | Field | Value |
   |---|---|
   | Identifier | empty |
   | Limits: requests | `3` |
   | Time period | `1` |
   | Time unit | Minute |

3. Identifier [left empty](#tip "Empty means one quota shared by every caller.").
4. **Apply** → send the request 4 times within a minute.

| Request | Expected |
|---|---|
| 1st–3rd | `200` |
| 4th | `429 Too Many Requests` `Quota has been exceeded` |
| After one minute | `200` again |

## 7. Rate Limiting SLA

### 7.1 Create the SLA tiers

API Manager → the API → **SLA Tiers** → **Add SLA Tier**:

| Tier name | Limit | Approval |
|---|---|---|
| `silver` | 2 requests / 30 seconds | Manual (later automatic) |
| `gold` | 3 requests / 30 seconds | Automatic |
| `diamond` | 5 requests / 30 seconds | Automatic |

Expected: all three **Active**.

### 7.2 Give each consumer a contract with a tier

1. API Manager → **Contracts** → consumer-1 → **Revoke** → **Delete** ([a tier is picked only at request time](#tip "An existing contract has no tier, so the consumer must request access again.")).
2. **Exchange** → `policies-demo-api` → **Request access** → API instance `v1:<your-api-instance-id>` → application `consumer-1` → SLA tier **silver (2 requests / 30 s)**.
3. Silver is manual: API Manager → **Contracts** → **Approve**.
4. Same for `consumer-2` → **gold**, and a new application `consumer-3` → **diamond**.

Expected: Contracts lists consumer-1 silver, consumer-2 gold, consumer-3 diamond, all **Approved**.

### 7.3 Apply the policy

1. Remove **Client ID Enforcement** first ([they conflict](#tip "Rate Limiting SLA already checks the client ID and secret, and API Manager flags the two together.")).
2. **Add policy** → **Rate Limiting SLA** → same client ID and secret expressions as before:

   ```dataweave
   #[attributes.headers['client_id']]
   #[attributes.headers['client_secret']]
   ```

3. **Apply**. Postman sends `client_id` / `client_secret` exactly as before.

| Consumer | Allowed in 30 s | Then |
|---|---|---|
| consumer-1 (silver) | 2 | 3rd → `429` `Quota has been exceeded` |
| consumer-2 (gold) | 3 | 4th fails |
| consumer-3 (diamond) | 5 | 6th, 7th, 8th fail; after 30 s, 5 again |

The limit is [per consumer](#tip "Each contract carries its own tier, so one consumer using its quota does not affect another.").

## 8. Order of policies

API Manager → **Policies** → move a policy with the **up/down arrows** ([top runs first](#tip "Policies run in the listed order.")).

Class order: rate limiting → JSON threat protection → basic auth.

## 9. Spike Control

1. **Add policy** → **Spike Control**.
2. Values:

   | Field | Default | Class value |
   |---|---|---|
   | Number of requests | 1 | `5` |
   | Time period (ms) | 1000 | `10000` |
   | Delay time (ms) | 1000 | `1000` |
   | Delay attempts | | `2` |
   | Queuing limit | | left as it was (not recorded) |

3. Delay time: [keep it small](#tip "The caller is waiting for a response. Never minutes.").
4. **Apply** → send more than 5 requests within 10 seconds.

Expected: the extra requests [wait and still get](#tip "They queue, wait the delay time, and retry up to the delay attempts. Only a full queue or used-up attempts give Too Many Requests.") `200` `policy tested successfully`, only slower.

To compare: try Rate Limiting and Spike Control with the same short window. Rate Limiting answers the extras with `429` at once.

## 10. End of class

- Basic Authentication and JSON Threat Protection: disabled.
- HTTP Caching: next session.
