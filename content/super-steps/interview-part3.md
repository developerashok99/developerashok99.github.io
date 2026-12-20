# Interview Part 3 Super steps: DataWeave functions, a domain project, clusters and HTTPS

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

Other screens in this session:

- **DataWeave Playground** (browser): three panes side by side: the **input** (`payload`) on the left, the **script** in the middle, the **output** on the right. Errors show where the output would be.
- **Runtime Manager** (Anypoint Platform, browser): its menu is on the left; **Servers** is one of its pages.

## 1. What the class did

This session was interview questions and answers. The DataWeave lines were checked in the Playground and Studio; everything after that (API-led, Runtime Manager, clusters, TLS) was talked through or drawn, not built. Below are the parts you can practise.

## 2. DataWeave: default and a custom function

Playground, middle pane (script). Leave the input pane without a `name` field:

```dataweave
%dw 2.0
output application/json
---
{ fullName: payload.name default "XYZ Bank" }
```

Right pane (output) when `name` is missing: `{ "fullName": "XYZ Bank" }`. [Why bother](#tip "A missing field that you concatenate or use in an expression breaks the script. default keeps it safe.").

Replace the script with:

```dataweave
%dw 2.0
output application/json
fun myfunction(p1) = upper(p1)
---
myfunction("Hello")
```

Right pane: `"HELLO"`. The [`fun`](#tip "Custom functions go in the header, above the three dashes. Call them in the body by name.") line goes in the header.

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

`order` and `id` are example names, for practice. Type each after `---` in the script pane, with matching data in the input pane, and read the result in the output pane.

## 4. DataWeave: dates

The prep file's lines. Try each in the Playground, one at a time after `---` in the script pane (the input pane is not used):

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

Output pane: `"2021-Dec-14"`. [`MMM`](#tip "Capital M is month. MMM gives Dec, MM gives 12. Small m is minutes.") is the short month name.

## 5. DataWeave: skip nulls (Playground demo)

Left pane (input):

```json
{ "message": "Hello world!" }
```

Middle pane (script):

```dataweave
%dw 2.0
output application/json skipNullOn = "everywhere"
---
{
    message: payload.message,
    name: payload.name
}
```

Right pane (output): `{ "message": "Hello world!" }`. Remove `skipNullOn` and the output pane shows `"name": null` again.

[`skipNullOn` values](#tip "The class listed attributes and elements. Those are XML's values. For JSON use arrays, objects or everywhere.") go on the `output` line.

## 6. DataWeave: log, joinBy, mask, readUrl, properties

**log** (a function, not the Logger component)

```dataweave
%dw 2.0
output application/json
---
log("WARNING", "Houston, we have a problem")
```

The console shows the prefix and the message (in Studio: the **Console** tab of the bottom panel).

**joinBy**

```dataweave
%dw 2.0
output application/json
---
{ "hyphenate" : ["a","b","c"] joinBy "-" }
```

Output pane: `{ "hyphenate": "a-b-c" }`. `splitBy` does the reverse.

**mask**

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json
---
payload mask field("age") with "***"
```

The class wrote only the last line. [Add the import](#tip "mask lives in the dw::util::Values module. Without the import the line fails."). Put an object with an `age` field in the input pane; in the output its value reads `"***"`.

**readUrl** (as the MUnit Test Recorder writes it)

```dataweave
readUrl("classpath://file.json", "application/json")
```

`file.json` is under `src/main/resources` (or `src/test/resources` for MUnit files): in **Project Explorer** (left), expand your project to see those folders.

**Properties**

```dataweave
p('propertyname')
p('secure::propertyname')
```

**App name**: `app.name`. Flow name: [`flow.name`](#tip "Works only in the Logger and is deprecated. app.name works in any expression.").

**Screen-share tip from class:** paste the given request in the input pane (left), and keep the expected response in the header of the script pane (middle) so you can compare without switching screens:

```dataweave
%dw 2.0
output application/json
var o = { "paste": "the expected response here" }
---
payload
```

## 7. A domain project in Studio (steps as described)

On-premise runtimes only, not CloudHub or RTF.

1. Menu bar → **File** → **New** → **Mule Domain Project** → give it a name (your own) → finish. The domain project appears in **Project Explorer** (left), next to your apps.
2. Put the shared connector configurations and property files in it.
3. In the app: in **Project Explorer**, right-click the app's project → **Properties** (at the bottom of the menu). A properties window opens with a list on its left → **Mule Project** → pick the [domain](#tip "It shows in the list only when the app and the domain are in the same workspace.") → **Apply**.

## 8. Clusters and server groups (steps as described)

Hybrid model. Not done in class.

1. Install the Mule runtime on each server.
2. Register each server in **Runtime Manager** → **Servers** (left menu). Each one then shows in the Servers list.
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

1. Make a keystore with Java's `keytool` (`-genkey`), in a terminal (Command Prompt on Windows).
2. On the canvas, click the **Listener** → **Mule Properties** (bottom panel) → open its **Connector configuration** (the HTTP Listener config; it is also listed under the **Global Elements** tab). In the config window, protocol **HTTPS**.
3. Same config window → **TLS** section → set the **keystore**.

**Call an HTTPS service:**

1. Click the **Request** → **Mule Properties** → its connector configuration (the HTTP Request config) → protocol **HTTPS**.
2. **TLS** section → set the **truststore**. Keep the file in `src/main/resources` (in **Project Explorer**, left).

The class named the keytool steps (genkey, export, import) but did not type the commands. The Deep dive tab has them.

## 10. Ways to deploy (reference)

1. Studio → export the JAR → **Runtime Manager** → upload → set the properties → **Deploy**.
2. Studio with your Anypoint Platform credentials → in **Project Explorer**, right-click the project → deploy.
3. Code in GitHub or Bitbucket → **Jenkins** CI/CD pipeline (covered later in the course).
4. Copy the JAR into an on-premise runtime's `apps` folder. Expected: [`<app-name>-anchor.txt`](#tip "Created when the app deploys. Deleting it undeploys the app.") appears in that folder.
