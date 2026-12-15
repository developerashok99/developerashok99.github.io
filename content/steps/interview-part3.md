# Interview Part 3 Steps: DataWeave functions, a domain project, clusters and HTTPS

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. What the class did

This session was interview questions and answers. The DataWeave lines were checked in the Playground and Studio; everything after that (API-led, Runtime Manager, clusters, TLS) was talked through or drawn, not built. Below are the parts you can practise.

## 2. DataWeave: default and a custom function

```dataweave
%dw 2.0
output application/json
---
{ fullName: payload.name default "XYZ Bank" }
```

Expected when `name` is missing: `{ "fullName": "XYZ Bank" }`. [Why bother](#tip "A missing field that you concatenate or use in an expression breaks the script. default keeps it safe.").

```dataweave
%dw 2.0
output application/json
fun myfunction(p1) = upper(p1)
---
myfunction("Hello")
```

Expected: `"HELLO"`. The [`fun`](#tip "Custom functions go in the header, above the three dashes. Call them in the body by name.") line goes in the header.

## 3. DataWeave: selectors (reference)

| Selector | Write | Gives |
|---|---|---|
| Single value | `payload.keyName` | The first matching value |
| Multi value | `payload.*keyName` | All values at that level, not deeper |
| Descendants | `payload..keyName` | All matching values at any depth |
| Index | `payload[0]`, `payload[-1]` | First, last |
| Range | `payload[0 to 2]` | Positions 0 to 2 |
| XML attribute | `payload.order.@id` | One attribute |
| All attributes | `payload.order.@` | All attributes as key-value pairs |

`order` and `id` are example names, for practice.

## 4. DataWeave: dates

The prep file's lines. Try each in the Playground:

| Expression | Gives |
|---|---|
| `now()` | Date and time now |
| `now() >> "Asia/Kolkata"` | The same moment in India's time zone |
| `now() as Date` | Only the date |
| `now() + \|PT15M\|` | 15 minutes later |
| `now() + \|P10D\|` | 10 days later |
| `now().year`, `now().month`, `now().day` | Parts of the date |

- The class typed [`"IST"`](#tip "IST is also Irish and Israel time. The region name Asia/Kolkata is the safe choice.") as the zone; use `"Asia/Kolkata"`.
- [`PT` and `P`](#tip "P starts the period: years, months, days. T starts the time part: hours, minutes, seconds. Capitals, between pipes. Use minus to go back.") go between pipes.
- If you copy from a document, retype the [double quotes](#tip "Curly quotes from a text file break the script.").

A date from JSON is a string. [Parse it first, then format it](#tip "The class said it in words. as Date on its own does not change a string's format."):

```dataweave
"14/12/2021" as Date {format: "dd/MM/yyyy"} as String {format: "yyyy-MMM-dd"}
```

Expected: `"2021-Dec-14"`. [`MMM`](#tip "Capital M is month. MMM gives Dec, MM gives 12. Small m is minutes.") is the short month name.

## 5. DataWeave: skip nulls (Playground demo)

Input:

```json
{ "message": "Hello world!" }
```

Script:

```dataweave
%dw 2.0
output application/json skipNullOn = "everywhere"
---
{
    message: payload.message,
    name: payload.name
}
```

Expected: `{ "message": "Hello world!" }`. Remove `skipNullOn` and `"name": null` comes back.

[`skipNullOn` values](#tip "The class listed attributes and elements. Those are XML's values. For JSON use arrays, objects or everywhere.") go on the `output` line.

## 6. DataWeave: log, joinBy, mask, readUrl, properties

**log** (a function, not the Logger component)

```dataweave
%dw 2.0
output application/json
---
log("WARNING", "Houston, we have a problem")
```

The console shows the prefix and the message.

**joinBy**

```dataweave
%dw 2.0
output application/json
---
{ "hyphenate" : ["a","b","c"] joinBy "-" }
```

Expected: `{ "hyphenate": "a-b-c" }`. `splitBy` does the reverse.

**mask**

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json
---
payload mask field("age") with "***"
```

The class wrote only the last line. [Add the import](#tip "mask lives in the dw::util::Values module. Without the import the line fails.").

**readUrl** (as the MUnit Test Recorder writes it)

```dataweave
readUrl("classpath://file.json", "application/json")
```

`file.json` is under `src/main/resources` (or `src/test/resources` for MUnit files).

**Properties**

```dataweave
p('propertyname')
p('secure::propertyname')
```

**App name**: `app.name`. Flow name: [`flow.name`](#tip "Works only in the Logger and is deprecated. app.name works in any expression.").

**Screen-share tip from class:** paste the given request as the input, and keep the expected response in the header so you can compare:

```dataweave
%dw 2.0
output application/json
var o = { "paste": "the expected response here" }
---
payload
```

## 7. A domain project in Studio (steps as described)

On-premise runtimes only, not CloudHub or RTF.

1. **File** → **New** → **Mule Domain Project** → give it a name (your own).
2. Put the shared connector configurations and property files in it.
3. In the app: right-click the project → **Properties** → **Mule Project** → pick the [domain](#tip "It shows in the list only when the app and the domain are in the same workspace.") → **Apply**.

## 8. Clusters and server groups (steps as described)

Hybrid model. Not done in class.

1. Install the Mule runtime on each server.
2. Register each server in **Runtime Manager** → **Servers**.
3. **Runtime Manager** → **Servers** → **Create Cluster** (or **Create Group**) → select the servers → give a name.
4. Deploy the app and pick the cluster (or group) as the target.

- All servers must run the [same Mule runtime version](#tip "Required for both a cluster and a server group.").
- The [unicast / multicast](#tip "A cluster setting. The class said it isn't needed at this level.") choice appears when you create a cluster.
- On CloudHub you only choose 2 or more workers; the load balancer and clustering are automatic.

Numbers to remember:

| Question | Answer |
|---|---|
| Apps per CloudHub worker | 1 |
| Worker size | 0.1 to 16 vCores |
| Workers for one app | Up to 8 |
| SLB ports | HTTP 8081, HTTPS 8082 |
| DLB ports | HTTP 8091, HTTPS 8092 |

## 9. HTTPS (steps as described)

**Expose an API over HTTPS:**

1. Make a keystore with Java's `keytool` (`-genkey`).
2. HTTP Listener config → protocol **HTTPS**.
3. Same config → **TLS** section → set the **keystore**.

**Call an HTTPS service:**

1. HTTP Request config → protocol **HTTPS**.
2. **TLS** section → set the **truststore**. Keep the file in `src/main/resources`.

The class named the keytool steps (genkey, export, import) but did not type the commands. The Deep dive tab has them.

## 10. Ways to deploy (reference)

1. Studio → export the JAR → **Runtime Manager** → upload → set the properties → **Deploy**.
2. Studio with your Anypoint Platform credentials → right-click the project → deploy.
3. Code in GitHub or Bitbucket → **Jenkins** CI/CD pipeline (covered later in the course).
4. Copy the JAR into an on-premise runtime's `apps` folder. Expected: [`<app-name>-anchor.txt`](#tip "Created when the app deploys. Deleting it undeploys the app.") appears.
