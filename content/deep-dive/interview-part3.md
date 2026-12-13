# Interview Part 3 Deep dive: DataWeave, API-led, deployment and TLS answers, understood

> **How this page differs from the other notes.** The super-detailed notes record the session: every question in the instructor's prep files and the answer read out in class. This page gives you **answers that survive the follow-up**: what to say, why it is true, the example that proves you have done it, and the next question the interviewer is likely to ask. It also fixes the few class answers that are out of date or not quite right. For the exact questions and slides, follow the links to the [super-detailed notes](../super-detailed-notes/interview-part3.md).

## 1. How these questions are really asked

The session covered five areas: DataWeave, API-led connectivity, Runtime Manager and deployment models, networking (clusters, load balancers, VPCs), and HTTPS/TLS. An interviewer rarely asks them as a list. They pick one, listen to your answer, and **ask about the words you used**. Say "Runtime Fabric" and the next question is about Runtime Fabric. Say "mutual TLS" and they ask what goes into the truststore on each side.

So every answer on this page has the same shape, and yours should too:

1. **One sentence that defines it.** "A truststore holds the certificates I'm willing to trust."
2. **Why it exists.** "Without it, my app would have no way to tell the real partner server from an impostor."
3. **A concrete example from your work.** "Our process API calls the partner over HTTPS; their CA certificate is in a PKCS12 truststore in `src/main/resources`, and the password is a secure property."
4. **The trade-off or the limit.** "If they renew with a different CA, the call fails with a PKIX error until we update the truststore."

Four sentences, and you've answered the next two questions before they're asked. The class gave the senior-candidate version of this lesson: people with ten years' experience failed because they knew things "at a high level". Point 2 and point 4 are what high-level answers leave out.

**The honesty rule:** when you haven't done something (a cluster, a DLB, RTF), say so, then explain how it works. "I haven't set up a cluster myself; in our project the platform team owned that. As I understand it…" is a strong answer. Inventing experience is the fastest way to fail a senior interviewer's second question.

## 2. DataWeave: the answers, and the follow-ups they lead to

The DataWeave half of the session was a run of short definitions. Below, each topic gets the answer, the reason, and the follow-up. The course lessons that teach these in depth are Days 43–45 and 58 (links in §9).

### 2.1 Selectors

Take this XML, because XML is where selectors get interesting:

```xml
<order id="A-17" channel="web">
  <item sku="P1"><price>10</price></item>
  <item sku="P2"><price>25</price></item>
  <customer><address><city>Pune</city></address></customer>
</order>
```

```dataweave
%dw 2.0
output application/json
---
{
  first:    payload.order.item.price,      // "10": the first match only
  all:      payload.order.*item.price,     // ["10", "25"]: every item at that level
  cities:   payload..city,                 // ["Pune"]: at any depth
  orderId:  payload.order.@id,             // "A-17": one attribute
  attrs:    payload.order.@,               // {"id": "A-17", "channel": "web"}
  lastSku:  payload.order.*item[-1].@sku,  // "P2"
  hasNote:  payload.order.note?            // false: the key-present selector
}
```

**Why `.*` exists at all:** JSON can't repeat a key inside one object, but XML repeats elements all the time. `.item` gives the first `item`; `.*item` gives all of them as an array. In JSON you meet `.*` less often, mostly when an object really does have duplicate keys after a transformation.

**Why `..` is risky:** it searches every level, so a `city` inside a billing address and one inside a shipping address both come back, and you can't tell which is which. Use it for exploring; use full paths in production mappings.

**The fact that earns marks:** selectors never fail on a missing key; they return `null`. That's why a typo in a path produces empty output and no error, and why `default` and `?` matter.

*Follow-ups that come next:* "How do you get the last element?" (`[-1]`). "What does `payload.order.item.price` return when there are two items?" (only the first). "How do you read an XML attribute?" (`.@name`). "How do you reverse an array with a selector?" (`[-1 to 0]`).

### 2.2 Missing values: `default`, `isEmpty`, `skipNullOn`

These three answer three different questions:

- **`default`** replaces a value that is `null` (missing keys are `null` too): `payload.name default "Unknown"`. It doesn't fire for an empty string `""`.
- **`isEmpty(x)`** asks "is there anything here?" It is true for `null`, `""`, `[]` and `{}`. A string of spaces is not empty; for that, `isBlank` from `dw::core::Strings` is the check.
- **`skipNullOn`** is a **writer** property on the `output` line. It drops `null` values from the output instead of writing `"name": null`.

**A correction to the class notes:** the values listed in class (`attributes`, `elements`, `everywhere`) are the **XML** writer's values. For **JSON** they are `arrays`, `objects` and `everywhere`. In both cases only `null` is skipped; empty strings stay. ([Day 43 Deep dive §7.5](../deep-dive/day43.md#75-does-skipnullon-remove-empty-strings) has the detail.)

*Follow-ups:* "Why is the field still in my output as an empty string?" (`skipNullOn` skips `null`, not `""`). "What happens if you `++` a null?" (the script fails, which is the class's reason for `default`).

### 2.3 Variables: Mule's and DataWeave's

Interviewers mix these up on purpose to see if you do.

- **Mule variables** (`vars.x`) live on the **Mule event**. Set Variable, a Transform Message whose target is a variable, and the **Target Variable** field on connectors and Flow Reference all create them. They travel with the event through the rest of the flow, including into flows called with Flow Reference.
- **DataWeave `var` in the header** lives only inside **that one script**. The next Transform Message can't see it.
- **Local variables** live inside a `do` block (or a function body) and nowhere else.

```dataweave
%dw 2.0
output application/json
fun total(items) = do {
    var prices = items.price
    ---
    sum(prices)
}
---
{ orderTotal: total(payload.items) }
```

**Correction to the slide:** it showed `using` for local variables. That is DataWeave 1 style, kept for compatibility. In DataWeave 2 write a `do` block, as above.

**Why DataWeave variables can't be changed:** a `var` is a name for a value, not a box you update. DataWeave is functional; you build new values instead of changing old ones. That's also why there's no `for` loop: `map`, `filter` and `reduce` do the iterating.

*Follow-ups:* "How do you pass a value from one Transform Message to the next?" (write it to a Mule variable). "Can one Transform Message write to a payload and two variables at once?" (yes, it can have several targets, but each target's script can't see the others').

### 2.4 Functions, lambdas and `$`, `$$`, `$$$`

The answer that shows real understanding is about **shapes**: what goes in and what comes out.

- `map`: array in, array out, same length. Lambda `(item, index)`.
- `filter`: array in, shorter array out. Lambda `(item, index)`.
- `mapObject`: object in, object out. Lambda `(value, key, index)`; the lambda must return an object, usually `{(key): value}`.
- `filterObject`: object in, smaller object out. Lambda `(value, key, index)`.
- `pluck`: object in, **array** out. Lambda `(value, key, index)`.
- `reduce`: array in, **anything** out. Lambda `(item, accumulator)`.
- `joinBy`: array of strings in, one string out. `splitBy` is the reverse.

`$`, `$$` and `$$$` are **positional**: the first, second and third lambda parameter. So `$$` means *index* in `map`, *key* in `mapObject`, and *accumulator* in `reduce`. If you remember "position, not meaning", you never mix them up.

```dataweave
%dw 2.0
output application/json
var prices = { apple: 30, mango: 60 }
---
{
  asList:   prices pluck { fruit: $$, price: $ },            // [{fruit:"apple",price:30}, ...]
  doubled:  prices mapObject { ($$): $ * 2 },                 // {apple: 60, mango: 120}
  total:    (prices pluck $) reduce ($ + $$),                 // 90
  csvLine:  keysOf(prices) joinBy ","                         // "apple,mango"
}
```

A custom function is declared in the header with `fun`. It is worth adding: named functions can call themselves, and a function used in many scripts goes into a `.dwl` module under `src/main/resources` and is imported with `import`. That's the real-project answer to "how do you reuse DataWeave code?" ([Day 58 Deep dive §8](../deep-dive/day58.md#8-your-own-functions)).

*Follow-ups:* "Object to array?" (`pluck`). "Array to object?" (`reduce`, or `{( array map { (key): value } )}`). "What does `reduce` use as the accumulator if you don't give one?" (the first item). "`map` on an object?" (it fails: `map` takes an array; use `mapObject` or `pluck`).

### 2.5 Dates and time zones

The one fact that separates people who have done this from those who haven't: **dates arrive as strings.** JSON has no date type, so `"14/12/2021"` is text. Changing its format is two steps:

```dataweave
"14/12/2021" as Date {format: "dd/MM/yyyy"}      // 1. parse: describe the text you HAVE
  as String {format: "yyyy-MMM-dd"}              // 2. format: describe the text you WANT
// "2021-Dec-14"
```

Writing only step 2 on a string does nothing, because a string is already a string. ([Day 45 Deep dive §5](../deep-dive/day45.md#5-dates-parse-first-then-format) explains this with the pattern-letter traps: `MM` month vs `mm` minutes, never `YYYY`.)

Time zones:

- `now()` returns a DateTime in the zone of the JVM it runs on. Don't depend on the server's zone; convert explicitly.
- `>>` moves a DateTime to another zone, same instant: `now() >> "Asia/Kolkata"`. The class used `"IST"`. Prefer the region name: three-letter codes are ambiguous (IST is also Irish and Israel time).
- Periods: `|P10D|` is 10 days, `|PT15M|` is 15 minutes; `P` starts the period and `T` starts the time part. `now() - |P1D|` is yesterday.
- `now().year`, `.month`, `.day`, `.hour` read parts of the value.

*Follow-ups:* "A partner sends `2024-03-05T10:00:00` with no zone. What type is that?" (a LocalDateTime; you have to decide which zone it means). "Why did your date come out as `10-30-2025`?" (`mm` is minutes).

### 2.6 The small functions, answered properly

- **`p('key')` and `p('secure::key')`** read configuration properties at the time the script runs. A wrong key returns `null` without failing, unlike `${}` in XML, which stops the app at deploy ([Day 14 Deep dive §2](../deep-dive/day14.md#2-the-idea-that-makes-everything-else-make-sense)).
- **`log(prefix, value)`** prints `prefix - value` and **returns the value unchanged**. That's its real use: wrap any part of an expression to see it mid-calculation, without changing the result: `log("items", payload.items) map ...`.
- **`lookup("flowName", payload)`** runs a flow and returns that flow's payload. It can't call a sub-flow, as the class said. Add two things: it passes **only the payload** (no attributes, no variables), and MuleSoft now marks it **deprecated**, warning that DataWeave may run such calls in parallel or skip them. The recommended way is a Flow Reference with a target variable, then use the variable in DataWeave.
- **`mask`** comes from the `dw::util::Values` module, which must be imported. The class wrote the line without the import; on its own it fails.

```dataweave
%dw 2.0
import * from dw::util::Values
output application/json
---
payload mask field("password") with "*****"
```

- **`app.name`** works in any expression. **`flow.name`** works only in the Logger and is deprecated.
- **`readUrl("classpath://file.json", "application/json")`** reads a file from the app's classpath and parses it. The MUnit recorder writes its captured payloads into `src/test/resources` and reads them back with exactly this, which is why you have seen it.
- **`if … else if … else`** for a few conditions; **`match`** when you test one value against many cases or patterns. `if` without `else` is a syntax error in DataWeave, because every expression must produce a value.
- **Concatenation:** `++` joins strings, arrays and objects. For building a string from values, interpolation reads better: `"Order $(payload.id) for $(payload.name)"`.

### 2.7 "Which DataWeave version do you use?"

The header `%dw 2.0` names the **language level**, not the exact release. The release comes with the runtime: Mule 4.9 bundles DataWeave 2.9, Mule 4.10 bundles 2.10, and so on. The class's "2.6 is the latest" was true in April 2024 and isn't now. A good answer: "We write `%dw 2.0`; the engine is whatever our runtime ships, 4.x with DataWeave 2.x. I check the DataWeave release notes when we upgrade the runtime." ([Day 43 Deep dive §7.2](../deep-dive/day43.md#72-does-dw-20-pick-the-version)).

The real question behind it is "do you keep up?" Name something concrete you read in release notes, for example that CloudHub 2.0 replaces workers with replicas (§4.1). Note that the class dated CloudHub 2.0 to late 2023; it became generally available in 2022.

## 3. API-led connectivity: the answer with its trade-offs

### 3.1 The three layers, by who owns the change

The class answer (system fetches, process applies logic, experience serves the consumer) is right. The stronger answer explains it by **what change each layer absorbs**:

- **System APIs** hide a system's quirks: its protocol, its credentials, its field names. When the CRM is upgraded, only the CRM system API changes.
- **Process APIs** hold business rules that combine systems: "a loyalty-eligible transaction is one over ₹1,000 from a customer older than 90 days". When the rule changes, only the process API changes.
- **Experience APIs** shape data and security for one kind of consumer: the mobile app wants 6 fields and OAuth; a partner wants 20 fields and Client ID enforcement. When the mobile app redesigns its screen, only its experience API changes.

So the value is **change isolation**: each kind of change has one place to happen. Reuse follows from it, because a system API that isn't tied to any consumer can serve the next project too.

**On "all policies go in the experience layer":** the most security goes there, because it faces the outside. Inner layers still need protection: at least Client ID enforcement so only known apps call them, and HTTPS where traffic crosses networks ([Day 31 Deep dive §6](../deep-dive/day31.md#6-which-protection-at-which-layer), [Day 13 on HTTPS between layers](../super-detailed-notes/day13.md#5-http-or-https-between-layers)).

### 3.2 Trade-offs you should volunteer

- **More moving parts.** One business call becomes two or three network hops. Each hop adds latency (usually milliseconds inside one region) and a place to fail, so timeouts, retries and correlation IDs matter more.
- **More deployments.** Each API is an app with at least one worker or replica. On vCore-based licences, six small APIs at 0.1 vCore cost 0.6 vCore before any HA copies.
- **Slower first project, faster later ones.** The class said it well: you pay for reuse up front, and collect when the second project reuses the system APIs.
- **When to collapse layers:** a thin pass-through process API that only forwards to one system API adds cost and nothing else. Calling the system API from the experience API is acceptable, and the class showed it ([Day 4 §7.7](../super-detailed-notes/day04.md#77-example--shipment-status-skipping-the-process-layer)). Say *why* you collapsed it: no orchestration, no reusable rule.

**Anti-patterns interviewers like to hear you name:** business logic in a system API (it can't be reused by the next consumer); an experience API that talks to databases directly (it bypasses the system layer's single point of change); one experience API per screen instead of per kind of consumer (dozens of near-copies).

### 3.3 Counting APIs

The class scenario: three systems, two consumers. Count by rule, not by habit ([Day 22 Deep dive §2](../deep-dive/day22.md#2-counting-apis-the-rule-behind-the-five)):

- one system API per system: 3;
- process APIs per business capability (not per system): 1 here;
- experience APIs per **distinct need** (different data shape or different policy): 1 or 2.

So 5 or 6, and the interviewer wants the "if": "6 if mobile and the partner need different fields or policies, 5 if one experience API can serve both."

### 3.4 How layers talk to each other

Almost always the **HTTP Request** connector, calling the next layer's URL from a property file. The alternative from class, publishing a REST API to Exchange and adding it to Studio as a connector, gives typed operations generated from the RAML instead of hand-built requests. Either way the call crosses the network; layers are separate apps, not flows in one project.

A follow-up that catches people: "Can the experience and process API be in the same Mule app?" Technically yes, as two flows. But then they deploy, scale and fail together, which throws away the isolation that was the point.

### 3.5 The API lifecycle

The class's five stages (design, implement, test, deploy, monitor) are fine. Add the step people forget: **feedback on the design before writing code**. The spec is published to Exchange, the mocking service lets consumers try it, and changes at that point cost minutes instead of a rebuild. Also note that "deploy" means *through environments*: Dev, then SIT/QA, then UAT, then production, usually by a pipeline ([Day 55 Deep dive](../deep-dive/day55.md#step-6-the-first-pipeline)).

## 4. Runtime Manager, deployment models and networking

### 4.1 CloudHub 1.0 and 2.0: the vocabulary map

Most class answers are CloudHub 1.0 answers. Interviewers now ask for 2.0 as well. Learn the pairs:

- **Worker** (a VM) → **replica** (a container on Kubernetes that MuleSoft runs).
- **Worker sizes** 0.1, 0.2, 1, 2, 4, 8, 16 vCores → **replica sizes** 0.1 up to 4 vCores; bigger loads become more replicas.
- **Up to 8 workers** per app → up to 8 replicas (16 on some higher packages).
- **Region** (shared CloudHub) → **shared space**.
- **Anypoint VPC** → **private space** (your own network, ingress, custom domains, VPN or transit gateway).
- **Shared and dedicated load balancers** → the space's **ingress**. There is no SLB/DLB choice on 2.0.
- **Ports:** 8081/8082 behind the SLB, 8091/8092 behind a DLB → on 2.0 the app listens on `${http.port}` and the ingress takes HTTPS on 443.

Day 17 and Day 18's Deep dives verified these numbers against MuleSoft's pages ([Day 18 sizes](../deep-dive/day18.md#cloudhub-20-replica-sizes), [Day 17 ports](../deep-dive/day17.md#load-balancers-and-ports-a-cloudhub-10-rule)).

**"10 apps per vCore", said precisely:** a worker runs **one** app. A vCore is an amount of capacity you license, and the smallest worker uses 0.1 of it, so one licensed vCore can be spent as ten 0.1-vCore workers, each with one app. Nothing runs "ten apps in one vCore" side by side. On your own servers vCores don't apply at all: one runtime can host as many apps as its memory and CPU allow, which is what the class meant by "40–50 small apps on one server".

### 4.2 Deployment models, by who runs what

Every model is an answer to two questions: who runs the **control plane** (Runtime Manager, API Manager, Exchange, Design Center) and who runs the **runtime plane** (the Mule runtimes that execute your apps).

- **CloudHub (1.0 or 2.0):** MuleSoft runs both. You upload a JAR.
- **Hybrid:** MuleSoft runs the control plane; your servers run the runtimes, connected through the Runtime Manager agent. The agent opens the connection outward, so no inbound firewall hole is needed ([Day 20 Deep dive §2](../deep-dive/day20.md#2-the-idea-the-agent-calls-out-never-in)).
- **Runtime Fabric:** MuleSoft runs the control plane and supplies the runtime images; you run the **Kubernetes cluster** they run on (EKS, AKS, GKE, OpenShift and similar). You get CloudHub-like containers in your own network, but the cluster is yours to operate ([Day 17 Deep dive](../deep-dive/day17.md#runtime-fabric-control-plane-mulesoft-runtimes-you-in-containers)).
- **Pure on-premises:** you run both, with no Anypoint connection. Rare today, but some regulated companies still do it.

**What decides the model:** where the data may live (regulation), where the systems are (a cloud app calling twenty on-premises databases needs a private link for each), and who will operate it. Say these three and you've answered "how do you choose?"

**Autoscaling:** on CloudHub 1.0 it is policy-based (CPU or memory thresholds change the worker count or size) and needs the right subscription; on CloudHub 2.0 it is CPU-based horizontal scaling between a minimum and maximum replica count on MuleSoft's newer packages ([Day 17 Deep dive §6](../deep-dive/day17.md#6-scaling-and-why-requests-per-day-misleads)). Horizontal vs vertical scaling is covered fully in [Day 18](../super-detailed-notes/day18.md#6-horizontal-scaling).

### 4.3 Clusters and server groups

Both turn several registered servers into **one deployment target**: you deploy once and every server gets the app. The difference is what the runtimes do after that.

- **Server group:** each server runs its copy in isolation. Good for deployment convenience; with a load balancer in front you also get HA for stateless HTTP APIs.
- **Cluster:** the runtimes share an in-memory data grid and coordinate. That gives three things a server group can't:
  - **One primary node.** Schedulers and other sources marked "primary node only" run on one node, not on all of them. Without this, a scheduler that polls a database every minute would run on all four servers and pick up the same rows four times. **This is the best single reason to use a cluster**, and the answer most candidates miss.
  - **Shared state.** Object stores and VM queues are shared across nodes, so work queued on a node that dies can be taken by another.
  - **Failover of that work.** The class's "picks up where it stopped" applies to queued work and shared state, not to an HTTP request half-way through on a crashed node. That request fails, and the client retries.

**What a cluster does not give you: load balancing.** MuleSoft's HA documentation says you supply a third-party load balancer (or client-side failover) for HTTP traffic. The class drawing showed a load balancer in front, which is right; just don't say the cluster provides it. On CloudHub, the platform's load balancer and multiple workers give you the HA part without any cluster setup.

Other facts worth having: every node must run the **same Mule runtime version** (MuleSoft also lists the same Java and agent versions); MuleSoft recommends **no more than eight** runtimes in a cluster; nodes find each other by **unicast** (you list the node addresses) or **multicast** (they announce themselves on the network, which many company networks block).

### 4.4 URLs, load balancers, VPC and VPN

**Three URLs** people mix up:

- **Implementation URL:** where the app itself answers. On CloudHub 1.0, `http(s)://<app>.<region>.cloudhub.io`; on your own servers, `http://server:8081/path`, one per server.
- **Load balancer URL:** one address in front of several copies. Consumers always get this one, never a server's own address, so servers can be added or replaced without telling anyone.
- **Proxy URL:** a separate gateway app (Mule or Flex Gateway) in front of the implementation, where API Manager's policies run. Used when you can't or don't want to put the policies in the app itself through Autodiscovery ([Day 31 Deep dive §4.2](../deep-dive/day31.md#42-basic-endpoint-or-proxy)).

**Shared vs dedicated load balancer (CloudHub 1.0):**

- The **SLB** exists in every region by default, routes to workers on 8081 (HTTP) and 8082 (HTTPS), and serves the `cloudhub.io` name with MuleSoft's certificate. You can't add your own certificate or domain, and it has **per-region rate limits**. **When an app goes over that limit, current MuleSoft docs say the SLB answers `429`.** The class said 503; older material said that too, so answer "429 in current docs" and you're right either way.
- A **DLB** lives in your VPC. It routes to 8091/8092, carries **your certificates and domain** (`api.mybank.com`), can require **client certificates** (mutual TLS), has **mapping rules** that turn one domain into many apps (`/orders/*` → the orders app), and has higher limits.

**Anypoint VPC** is your own network range inside CloudHub 1.0, isolated from other customers. Your workers get private addresses in it, and it's the thing VPNs, peering and DLBs attach to. On CloudHub 2.0 the same role is played by a **private space**.

**Anypoint VPN** is an encrypted site-to-site tunnel (IPsec) between that VPC or private space and your company's network. Its point isn't "more secure for developers in India"; it's that **the cloud app can reach private systems**: a database at `10.1.2.5` with no public address. Without a VPN (or a transit gateway or peering), a CloudHub app can only call systems exposed to the internet.

### 4.5 Domain projects

A domain holds shared configurations (connector configs, a shared HTTP listener, properties) for several apps on **one runtime**. It works only on runtimes you run yourself; not on CloudHub 1.0, 2.0 or Runtime Fabric, where each app is alone in its worker or container. Its best-known use: several apps share one listener config, so they all use port 8081 with different paths.

Volunteer the price, because it shows judgement: every app linked to the domain is coupled to it, so a domain change has to be tested with all of them, and those apps can't move to CloudHub without being unlinked first. Many teams moving to the cloud avoid domains for that reason ([Day 19 Deep dive §5](../deep-dive/day19.md#5-domain-projects-shared-configuration-and-its-price)).

### 4.6 Ways to deploy

The class listed four. Here they are with when each is used, plus the one real projects rely on:

1. **Upload the JAR in Runtime Manager.** Fine for a first deployment or a trial. Manual, so not repeatable.
2. **Deploy from Studio** (right-click → Anypoint Platform → Deploy). Convenient for a sandbox; never for production, because what's deployed is whatever is in your workspace, not what's in Git.
3. **A CI/CD pipeline** (Jenkins, GitHub Actions, Azure DevOps…) running the **Mule Maven plugin**, `mvn clean deploy -DmuleDeploy`, with the target and properties in the `pom.xml` and secrets from the pipeline's store. This is the production answer: every deployment is built from a commit, tested (MUnit), and repeatable ([Day 55](../super-detailed-notes/day55.md#45-cloudhub-deployment--before-and-with-a-pipeline)).
4. **Copy the JAR into `apps/`** of a standalone runtime. The runtime unpacks it and writes `<app-name>-anchor.txt` on success (the class called it "an anchor file"); deleting that file undeploys the app ([Day 19 Deep dive](../deep-dive/day19.md#step-6-test-redeploy-undeploy)).

### 4.7 Logs: retention and forwarding

CloudHub keeps up to **100 MB or 30 days** of application logs, whichever comes first. A busy app at INFO can fill 100 MB in days, so "30 days" is often not what you get. For audits and long investigations, logs go to a central tool such as Splunk or ELK.

On **CloudHub 1.0**, the switch is **Disable CloudHub logs** in the app's settings. MuleSoft makes that option available only on request. Once it's on, CloudHub uses **your** `log4j2.xml`: you add an appender for your log system (an HTTP appender to Splunk's collector, for example), and MuleSoft's docs tell you to keep the CloudHub appender in that file too, so support can still see logs. Runtime Manager keeps showing the **system logs** (deploying, started, failed) either way. On **CloudHub 2.0**, log forwarding to your own system is again configured through your log4j setup; check your subscription's options in Anypoint Monitoring ([Day 18 Deep dive](../deep-dive/day18.md#logs-beyond-30-days), [Day 58 Deep dive §6.4](../deep-dive/day58.md#64-does-cloudhub-use-my-log4j2xml)).

*Follow-ups:* "What's the risk of a custom appender?" (a slow or unreachable log server can slow the app or fill the disk; use asynchronous logging and a bounded buffer). "Where are logs on a standalone runtime?" (`logs/` under the Mule home, one file per app plus `mule_ee.log`).

## 5. TLS done right

### 5.1 The one idea: "who I am" and "whom I trust"

Every TLS question reduces to two files:

- A **keystore** answers *who am I?* It holds **my private key** and **my certificate** (my public key, signed by someone).
- A **truststore** answers *whom do I trust?* It holds **other parties' certificates**, usually the certificates of the authorities (CAs) that signed them. It has no private keys.

Both are often the same file format (JKS or PKCS12); the difference is what's inside and how it's used.

```mermaid
flowchart TD
  SK["Server keystore"] -->|"server certificate"| CT["Client truststore"]
  CT --> V1["Client trusts server"]
  CK["Client keystore (mTLS)"] -->|"client certificate"| ST["Server truststore (mTLS)"]
  ST --> V2["Server trusts client"]
  V1 --> K["Encrypted session"]
  V2 --> K
```

What follows from it:

- **One-way TLS** uses the top half only: the server needs a keystore, the client needs a truststore. That is ordinary HTTPS; your browser does it on every site.
- **Mutual TLS (two-way)** adds the bottom half: the client also needs a keystore, and the server a truststore. Now the server can refuse any client whose certificate it doesn't trust, which is why banks and partners use it between companies.
- **Exposing HTTPS in Mule** = a keystore on the HTTP Listener. **Consuming HTTPS** = a truststore on the HTTP Request config (or none, if the partner has a public CA certificate, because then Java's default truststore already trusts it).
- **The private key never leaves its keystore.** You give the other side your certificate, never your key. If someone asks for "the keystore" to call your API, they've misunderstood: they need your certificate (or your CA's) for their truststore.

### 5.2 The handshake, as it really runs

The class read out an older description: the client makes a session key, encrypts it with the server's public key, and sends it. That was RSA key exchange, used by older TLS versions. **Modern TLS (1.2 with ECDHE, and all of TLS 1.3) works differently:** both sides send a key share, each side computes the same secret from them, and **the session key itself is never sent**. The server's certificate is used to **prove identity**: the server signs the handshake with its private key, and the client checks that signature with the public key in the certificate. TLS 1.3 removed RSA key exchange altogether.

Here is TLS 1.3 with the mutual-TLS steps marked:

```mermaid
sequenceDiagram
  participant C as Client (HTTP Request)
  participant S as Server (HTTP Listener)
  C->>S: Hello, versions, ciphers, key share
  S->>C: Hello and its key share
  S-->>C: Certificate request (mTLS only)
  S->>C: Certificate and signature
  S->>C: Finished
  C-->>S: Certificate and signature (mTLS only)
  C->>S: Finished
  C->>S: HTTP request, encrypted
```

What to say about it in an interview:

- **The client checks four things** about the server's certificate: it chains up to something in the truststore; it hasn't expired; the **host name you called is in the certificate** (in its Subject Alternative Names); and the server's signature proves it holds the private key. Any one failing stops the handshake.
- **The server asks for the client certificate in its first reply**, not after the keys are agreed. The client proves it owns that certificate by signing the handshake with its own private key.
- **Asymmetric keys for identity and agreement, symmetric keys for the data.** Public-key operations are slow, so they're used only during the handshake. Everything after it is encrypted with fast symmetric ciphers such as AES.
- **All of this happens before a single HTTP byte.** That's why a TLS failure never reaches your flow: there is no request yet.

### 5.3 Configuring it in Mule

**Exposing HTTPS (one-way):**

```xml
<http:listener-config name="HTTPS_Listener_config">
  <http:listener-connection host="0.0.0.0" port="8082" protocol="HTTPS">
    <tls:context>
      <tls:key-store type="pkcs12" path="tls/server.p12" alias="server"
                     password="${secure::tls.keystore.password}"
                     keyPassword="${secure::tls.keystore.password}"/>
    </tls:context>
  </http:listener-connection>
</http:listener-config>
```

The path is read from the app's classpath, so the file goes in `src/main/resources/tls/`. The password is a secure property ([Day 14 Deep dive §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)). The `tls:context` can also be a global element shared by several configs.

**Mutual TLS on the listener:** add a `<tls:trust-store>` holding the clients' certificates (or their CA) to the same `tls:context`. MuleSoft's TLS page describes exactly this: a key store plus a trust store on the server side gives two-way TLS.

**Consuming HTTPS:**

```xml
<http:request-config name="Partner_HTTPS_config">
  <http:request-connection host="partner.example.com" port="443" protocol="HTTPS">
    <tls:context>
      <tls:trust-store type="pkcs12" path="tls/partner-trust.p12"
                       password="${secure::tls.truststore.password}"/>
    </tls:context>
  </http:request-connection>
</http:request-config>
```

For mutual TLS as a client, add your `<tls:key-store>` to this context too.

Three settings to know about:

- **`insecure="true"`** on a trust store turns validation off. MuleSoft's docs say it's for prototyping only. Leaving it in production code means anyone in the middle can pretend to be the partner. Reviewers look for it.
- **`enabledProtocols`** on `tls:context` (for example `TLSv1.2,TLSv1.3`) restricts the versions. The runtime's global TLS settings must allow them too.
- **`type`:** Mule's default store type is JKS; say `pkcs12` when your file is PKCS12. Modern Java's `keytool` creates PKCS12 by default, so a missing `type` is a common reason a fresh keystore "can't be read".

**Where TLS ends in each deployment:** on CloudHub 1.0 behind the SLB, an HTTPS app listens on 8082 with its own keystore (Day 17). Behind a DLB, the DLB carries your public certificate and usually talks to workers over plain HTTP on 8091 unless you set the upstream to HTTPS. On CloudHub 2.0 the ingress terminates TLS on 443 and forwards plain HTTP to `${http.port}` unless you switch on last-mile security. On your own servers, it's wherever you put it: often the external load balancer terminates TLS and re-encrypts to the runtimes.

### 5.4 Making keys and certificates

The class answer "I used keytool genkey, export and import" is right. Here are the actual commands, so you can say what each does (`keytool` comes with the JDK; `-genkey` is the old name of `-genkeypair`).

```bash
# 1. Server keystore: a new key pair and a self-signed certificate valid for localhost
keytool -genkeypair -alias server -keyalg RSA -keysize 2048 -validity 365 \
  -keystore server.p12 -storetype PKCS12 \
  -dname "CN=localhost" -ext "SAN=dns:localhost,ip:127.0.0.1"

# 2. Export the server's certificate (public part only), PEM format
keytool -exportcert -alias server -keystore server.p12 -rfc -file server.crt

# 3. Client truststore: import that certificate
keytool -importcert -alias server -file server.crt \
  -keystore client-trust.p12 -storetype PKCS12 -noprompt

# Inspect any store
keytool -list -v -keystore server.p12
```

The same with OpenSSL, which partners often send you instead:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout server.key -out server.crt \
  -days 365 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost"
openssl pkcs12 -export -in server.crt -inkey server.key -name server -out server.p12
```

In real projects the self-signed step is replaced by a **certificate signing request** (`keytool -certreq` or `openssl req -new`) sent to the company's CA or a public CA, which returns a signed certificate that you import back into the keystore. Self-signed certificates are fine for local testing and for private links where both sides agree to trust each other; public endpoints need a CA-signed certificate.

### 5.5 Misconceptions in the usual answers

- **"Asymmetric is more secure than symmetric."** They do different jobs. Asymmetric keys let two strangers agree on a secret and prove identity; symmetric keys encrypt the data, much faster. TLS uses both. A symmetric key of proper length isn't weaker; it just has to be shared safely, which is the problem asymmetric keys solve.
- **"The private key encrypts my outgoing messages."** In TLS the private key **signs** the handshake (and in old RSA key exchange, decrypted the session secret). The messages themselves are encrypted with the symmetric session keys.
- **"TLS requires mutual authentication."** No. Ordinary TLS authenticates only the server. Mutual TLS is the optional extra.
- **"SSL is still used."** The SSL versions are all deprecated and turned off in modern Java. People still say "SSL certificate"; the protocol is TLS. A certificate works with any TLS version.
- **"The truststore validates the server."** The truststore holds what you trust; the **TLS client** does the validating, using it.

## 6. When TLS breaks

**`PKIX path building failed: unable to find valid certification path to requested target`**
- *Why:* The server's certificate (or the CA that signed it) isn't in the client's truststore. Typical with self-signed or company-CA certificates, or when no truststore is configured and the CA isn't in Java's default one.
- *Fix:* Import the CA (or the server certificate) into the truststore used by the HTTP Request config. See the chain the server sends with `openssl s_client -connect host:443 -showcerts`.

**The handshake fails because the host name doesn't match the certificate**
- *Why:* You called `10.1.2.5` or `partner-uat.example.com`, but the certificate lists only `partner.example.com`. Modern clients check Subject Alternative Names, not just the CN.
- *Fix:* Call the name in the certificate, or get a certificate that includes the name you use. Don't switch validation off.

**The keystore can't be opened: wrong password or wrong format**
- *Why:* Wrong password, or `type` says JKS when the file is PKCS12 (or the other way round).
- *Fix:* `keytool -list -keystore file.p12` with the same password. If that works, set `type` to match the file.

**The listener starts, but clients get a certificate for the wrong name, or the wrong key**
- *Why:* The keystore holds several entries and Mule picked one you didn't intend.
- *Fix:* Set `alias` on the key store to the entry you want; check aliases with `keytool -list`.

**It worked for a year, then failed overnight**
- *Why:* A certificate expired: yours, the partner's, or an intermediate CA's.
- *Fix:* Check dates with `keytool -list -v` or `openssl x509 -in cert.crt -noout -dates`. Put every certificate's expiry in a calendar with a month's warning ([Day 20 Deep dive](../deep-dive/day20.md#certificates-on-a-calendar)).

**Mutual TLS: the server closes the connection during the handshake**
- *Why:* The client sent a certificate the server's truststore doesn't trust, or sent none (no keystore on the requester) to a server that requires one.
- *Fix:* Add the client keystore to the requester's `tls:context`; give the partner your certificate (or CA) for their truststore. `curl -v --cert client.crt --key client.key https://…` shows whether a client certificate was requested and sent.

**The handshake fails on protocol or cipher**
- *Why:* One side allows only old versions (TLS 1.0/1.1) that the other has disabled, or there's no cipher both accept.
- *Fix:* Agree on TLS 1.2 or 1.3. `openssl s_client -connect host:443 -tls1_2` tests one version at a time.

## 7. Interview corner: the next questions

These go beyond the checklist in the super-detailed notes:

1. **In a cluster, what stops a Scheduler from running on every node?** The primary node: schedulers run only there. In a server group, they run on every server, so you'd get duplicates.
2. **Does a Mule cluster balance HTTP load?** No. You put a load balancer in front; the cluster shares state and coordinates sources.
3. **Your app on CloudHub must read a database in the company's data centre. What do you need?** A private network path: a VPC (CloudHub 1.0) or private space (2.0) with a VPN, transit gateway or similar to the company network, plus firewall rules on their side for your private range.
4. **What does the SLB return when an app exceeds its rate limit?** 429 in current MuleSoft docs. The fix for sustained high traffic is a DLB (1.0) or a private space (2.0), and rate-limiting policies of your own.
5. **In mutual TLS, what do you give the partner and what do they give you?** You give your certificate (or your CA's); they put it in their truststore. They give theirs; you put it in yours. Private keys never move.
6. **How is the session key exchanged in TLS 1.3?** It isn't sent. Both sides exchange key shares and compute the same secret; the certificate's key only signs the handshake.
7. **Why is `lookup` discouraged now?** It's deprecated: it passes only the payload, and DataWeave may run or skip calls in ways you don't control. Use a Flow Reference with a target variable.
8. **Your JSON output still shows empty strings with `skipNullOn="everywhere"`. Why?** It skips only `null`. Clean empty strings with a mapping, for example `filterObject (value) -> value != ""`.

## 8. Try it yourself

1. **Selectors on XML.** Paste the order XML from §2.1 into the DataWeave Playground (practice data only) and run the script. Then add a second `<customer>` with another city. *Expected:* `payload..city` returns both cities; `payload.order.customer.address.city` still returns only the first.
2. **Expose HTTPS and call it.** Create `server.p12` with the keytool commands in §5.4, copy it to `src/main/resources/tls/`, configure the listener in §5.3 on port 8082 with a `/hello` flow, and run. *Expected:* `curl https://localhost:8082/hello` fails with a certificate error; `curl --cacert server.crt https://localhost:8082/hello` succeeds. That difference is exactly what a truststore does.
3. **Turn on mutual TLS.** Make a client certificate (`openssl req -x509 -newkey rsa:2048 -nodes -keyout client.key -out client.crt -days 30 -subj "/CN=client"`), import `client.crt` into a new `server-trust.p12` with `keytool -importcert`, and add it as the listener's trust store. Then make a second certificate the same way, named `other`, and don't import it. *Expected:* `curl -v --cacert server.crt --cert client.crt --key client.key https://localhost:8082/hello` succeeds, and the `-v` output shows the server asking for a client certificate; the same call with `other.crt` and `other.key` is refused during the handshake, before your flow runs.

## 9. Where to read more

- The questions and slide answers from this session: [super-detailed notes](../super-detailed-notes/interview-part3.md), especially [the DataWeave Q&A](../super-detailed-notes/interview-part3.md#2-dataweave-qa-continued), [clusters](../super-detailed-notes/interview-part3.md#9-cluster-and-server-group), [load balancers](../super-detailed-notes/interview-part3.md#105-shared-vs-dedicated-load-balancer) and [the TLS handshakes](../super-detailed-notes/interview-part3.md#136-one-way-vs-two-way-tls-and-the-handshakes).
- DataWeave from the course: [selectors (Day 43)](../deep-dive/day43.md#6-selectors-how-to-read-the-input), [default, variables, if and match (Day 44)](../deep-dive/day44.md#2-the-idea-that-makes-everything-else-make-sense), [map, pluck, reduce and dates (Day 45)](../deep-dive/day45.md#4-function-by-function), [custom functions, XML and CSV (Day 58)](../deep-dive/day58.md#8-your-own-functions), [`lookup` and `reduce` in Interview Part 2](../super-detailed-notes/interview-part2.md#97-explain-the-lookup-function-or-how-do-you-call-a-flow-from-dataweave).
- API-led: [the three layers (Day 4)](../super-detailed-notes/day04.md#73-the-three-layers), [counting APIs (Day 22)](../deep-dive/day22.md#2-counting-apis-the-rule-behind-the-five), [security per layer (Day 31)](../deep-dive/day31.md#6-which-protection-at-which-layer).
- Deployment: [models and HA (Day 17)](../deep-dive/day17.md#5-high-availability-and-capacity-are-different-jobs), [workers, replicas and logs (Day 18)](../deep-dive/day18.md#cloudhub-10-worker-sizes), [standalone runtime and domains (Day 19)](../deep-dive/day19.md#5-domain-projects-shared-configuration-and-its-price), [hybrid, server groups and clusters (Day 20)](../deep-dive/day20.md#53-what-are-server-groups-and-clusters), [the pipeline (Day 55)](../deep-dive/day55.md#step-6-the-first-pipeline).
- HTTPS basics: [Day 6](../super-detailed-notes/day06.md#23-https--encrypted-in-transit) and [HTTPS between layers (Day 13)](../super-detailed-notes/day13.md#5-http-or-https-between-layers).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Getting `keytool`:** it comes with the JDK. If `keytool -help` isn't found, install one: `sudo apt install openjdk-17-jdk-headless` (Ubuntu/Debian). `openssl` is usually installed already.
- **Protect key files:** `chmod 600 server.p12 server.key` so only your user can read them, and keep them out of Git unless the passwords are secure properties and your team allows it.
- **Quoting in commands:** wrap `-dname "CN=localhost"` and `-ext "SAN=…"` in quotes as shown; for passwords with `$` or `!`, use single quotes so bash doesn't change them.
- **Testing HTTPS from the terminal:** `curl -v --cacert server.crt https://localhost:8082/hello` for one-way, add `--cert client.crt --key client.key` for mutual TLS, and `openssl s_client -connect localhost:8082 -showcerts` to see the certificate the listener sends.
- **Is the listener up?** `ss -ltnp | grep 8082`.
- **Standalone runtime logs:** `tail -f $MULE_HOME/logs/mule_ee.log` while you deploy, and look for `<app-name>-anchor.txt` in `$MULE_HOME/apps/`.
