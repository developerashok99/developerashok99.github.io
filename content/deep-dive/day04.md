# Day 4 Deep dive: the API lifecycle, ESB, microservices and API-led, understood

> **How this page differs from the other notes.** The super-detailed notes record the fourth class: the lifecycle slide and the house analogy, point-to-point vs ESB, monolith vs microservices, and the three API-led layers with the Flipkart examples. This page explains the reasoning behind each idea, the trade-offs the slides skip, what the layers cost on CloudHub 2.0, when to break the three-layer rule, and the mistakes teams make with it. For what was said and drawn in class, follow the links to the [super-detailed notes](../super-detailed-notes/day04.md).

## 1. The problem in one minute

A bank has built APIs for ten years. There are hundreds. The mobile team wants "show my last 20 transactions with the merchant's name". Somewhere there's an API for transactions, another for merchants, and three for customers, all written at different times by different teams, each talking to the core banking system its own way.

Nobody knows which one to reuse. So the mobile team asks for a new API that calls the core system again, and the count grows by one. When the core system changes its login method next year, forty APIs break, and nobody has a list of them.

Day 4's four topics are four answers to this mess:

- the **lifecycle** makes every API go through the same steps, so it's designed, published, secured and watched;
- **point-to-point vs ESB** is about not wiring every system to every other one;
- **microservices** is about splitting work into pieces you can change and scale on their own;
- **API-led connectivity** is MuleSoft's recipe for splitting APIs so the pieces get **reused** instead of rebuilt.

## 2. The lifecycle as it really runs

The class listed six steps: Design, Implementation, Deploy, Test, Secure, Monitor. MuleSoft's own material splits them more finely, especially design (design, simulate with a mock, gather feedback, validate) and adds what happens at the end of an API's life. Here is the lifecycle as a working project runs it, with the Anypoint tool for each part:

1. **Design the contract** (Design Center, RAML or OAS). Resources, methods, request and response schemas and examples, error responses, **and the security scheme**.
2. **Mock and get feedback** (Design Center's mocking service). The consumer team calls the mock before any code exists, and the spec changes while change is cheap.
3. **Publish** (Exchange). The approved spec becomes a versioned asset others can find and reuse.
4. **Implement and unit test** (Anypoint Studio or Code Builder, APIkit, MUnit). The flows are generated from the spec, so the code starts out matching the contract.
5. **Deploy to a test environment** (Runtime Manager, usually through a CI/CD pipeline).
6. **Secure** (API Manager). Policies such as Client ID Enforcement or OAuth 2.0 are applied to the API instance in **each** environment, including test, so QA tests the API as it will really run.
7. **Test** (QA with Postman or automated suites, UAT by the business, performance tests with JMeter or LoadRunner).
8. **Deploy to production, then operate** (Runtime Manager, Anypoint Monitoring, alerts, logs).
9. **Version and retire.** A breaking change becomes a new major version (`v2`); the old one is marked deprecated in Exchange and switched off once its consumers have moved.

### Security belongs in the design, not after testing

The class put Secure after Test and said the steps overlap. They do, but one part of security is fixed at the very start:

- **The spec says how the API is protected.** RAML has `securitySchemes` and `securedBy`; the documentation and the mock then show consumers which headers or tokens to send. If the mobile team learns about OAuth only after they've built against an open mock, they rebuild their login.
- **What changes later is the enforcement.** API Manager applies the matching policy to the running API. It's the "lock on the door"; the spec was the decision that there will be a door with a lock.
- **Security testing comes after the policy is on.** That part of the class's order is right: the security team tests the deployed API with its policies.

Day 21 revisits the lifecycle in depth: [Day 21 Deep dive §2](../deep-dive/day21.md#2-the-idea-that-makes-everything-else-make-sense).

## 3. Point-to-point, ESB and API-led: three answers to the same count

With **n** systems all wired to each other, there can be n(n−1)/2 links: 6 for 4 systems, 45 for 10, 1,225 for 50 ([Day 1 Deep dive §3](../deep-dive/day01.md#3-why-a-central-platform-count-the-connections)). Each link is code someone must change when either end changes. The three architectures are three ways of dealing with that number.

### Point-to-point

Each pair has its own integration. Fine for two or three systems: nothing extra to run, and the fastest path for data. It breaks down because of **change**: one system's new field ripples into every link that touches it.

### ESB: one central hub

Every system connects once to a central bus, which does the orchestration, transformation and enrichment. The count drops from n(n−1)/2 to n. MuleSoft started life as an ESB, and job titles still say "Mule ESB developer".

What the slides didn't say: in many companies the classic ESB became a **new monolith**. All integrations lived in one big platform, owned by one central team. Every change queued behind that team; one bad deployment affected everything on the bus. The count problem was solved; the **change** problem moved to the middle.

### API-led: a network of small, reusable APIs

API-led connectivity keeps the hub's benefit (each back end is wrapped once) but splits the hub into many small APIs that different teams own and deploy on their own. Each back end gets **one System API**; everyone who needs that system reuses it. Business logic lives in Process APIs; each consumer gets an Experience API shaped for it. MuleSoft calls the result an **application network**.

So the honest timeline is: point-to-point → central ESB → decentralised, reusable APIs. Mule is used for both of the last two; API-led is how MuleSoft recommends using it today.

## 4. Monolith and microservices, beyond the slides

### What really defines a microservice

Not size. A microservice is a piece you can **change, deploy and scale on its own**, owned by one team, behind a contract. "Login" is a good candidate: many apps use it, it changes for its own reasons, and its load pattern is its own.

### The costs the slide only hinted at

The slide's disadvantages ("inter-service communication", "impact of change", "vCore cost") are the right list. In practice they mean:

- **Every in-memory call becomes a network call**, which can be slow, can time out, and can fail halfway. Each one needs a timeout, retries for temporary faults, and an error answer.
- **A change to a contract affects every consumer.** That's why contracts are versioned and published, and breaking changes get a new version instead of an edit.
- **Tracing one request across six services** needs a correlation ID passed along and logged everywhere.
- **Each service is something to deploy, monitor, secure and pay for.**

### Two kinds of scaling

The class's festive-season example is about scaling only the busy services. In Mule terms there are two levers (Day 18 shows them in Runtime Manager):

- **Vertical:** a bigger size for each copy (more vCores, more memory). Helps a single heavy request.
- **Horizontal:** more copies (CloudHub 1.0 workers, CloudHub 2.0 replicas) behind the load balancer. Helps many requests at once.

## 5. What a layer costs on CloudHub 2.0

Every API in an API-led design is its own Mule application, and every application is deployed with its own capacity. That's where the class's "more APIs → more vCores → more cost" comes from.

### Sizes and copies

On CloudHub 2.0, each copy of an app is a **replica**. MuleSoft's *CloudHub 2.0 Architecture* page lists replica sizes from **0.1 vCore** (1.4 GB total memory, 480 MB heap) through 0.2, 0.5, 1, 1.5, 2, 2.5, 3 and 3.5, up to **4 vCores** (15 GB total, 7.5 GB heap). Depending on the subscription, an app can run up to **8 replicas**. Replicas under 1 vCore get limited CPU that can only burst briefly; from 1 vCore up, the CPU is steady.

The class's "0.1 vCore = 500 MB" is CloudHub 1.0's figure (500 MB heap); on CloudHub 2.0 the heap of the smallest size is about the same (480 MB), while the total memory is larger. [Day 18 Deep dive §3](../deep-dive/day18.md#3-what-the-size-numbers-really-mean) compares the two.

A three-layer design with two replicas each in production, at the smallest size, uses at least 6 × 0.1 = **0.6 vCore**. A design that skips one layer uses 0.4.

### Autoscaling

The class called autoscaling a premium feature. On CloudHub 2.0 it exists as **CPU-based horizontal autoscaling**: you set a minimum and maximum replica count, and MuleSoft's policy adds replicas when CPU is high and removes them when it falls. MuleSoft's documentation says it is available to customers on the newer pricing and packaging, and that it suits apps whose load shows up as CPU. Without it, teams raise the replica count by hand before a known peak (a sale day) and lower it after.

### Two ways to pay

- **vCore-based subscriptions** (the classic model): the company buys a number of vCores, and every running replica uses some. Production and non-production are usually counted separately.
- **Usage-based packages** (newer, such as Integration Advanced): MuleSoft's *Usage and Pricing Metrics* pages describe metering by **Mule flows**, **Mule messages** and **data throughput**, rather than by vCores alone.

Which one applies is in your company's contract, and the details change, so check before you quote numbers. The design lesson is the same in both: **every extra application is something you run and pay for.**

## 6. How to choose the layers

API-led is a best practice, not a rule, as the class said. This is the decision most teams follow:

```mermaid
flowchart TD
  Need[New consumer need] --> Sys{System API for each back end?}
  Sys -->|no| BuildS[Build the missing System API]
  Sys -->|yes| Logic{Logic across systems?}
  BuildS --> Logic
  Logic -->|yes| Proc[Build or reuse a Process API]
  Logic -->|no| Skip[Experience calls System API]
  Proc --> Exp[Experience API for this consumer]
```

### When skipping the Process layer is sensible

- **One back end, no rules.** "Show the shipment status from the courier's system" with the System API's answer already in the right shape. A Process API here would only forward the call: one more hop, one more deployment, one more bill.
- **No second consumer in sight.** Reuse is the reason the layer exists. If nothing else will ever call that logic, it can live in the Experience API until something does.

### When it isn't

- **Two or more systems are combined** (customer from SAP and Salesforce, merged): that logic belongs in a Process API so the web and mobile Experience APIs don't each repeat it.
- **Business rules are involved** (eligibility, pricing, approval). Rules in an Experience API get copied into the next Experience API and drift apart.
- **The architect expects reuse soon** and the cost is acceptable. That's a judgement call, as the class said, not a rule.

### The System layer is rarely skipped

Calling a back end straight from an Experience API means its credentials, its quirks and its format leak into a consumer-specific API. When the back end changes, you hunt for every place that calls it. One System API per back end is the part of API-led that pays off most reliably.

## 7. API-led anti-patterns

These are the mistakes that make API-led expensive without making it useful:

- **Pass-through Process APIs.** Three layers where the middle one only forwards requests. Cost and latency with no reuse.
- **A System API per consumer.** "Salesforce System API for mobile" and "Salesforce System API for web". The System layer should be per **system**; consumer differences belong in Experience APIs.
- **System APIs that leak the back end.** Returning SAP's field names and codes unchanged forces every consumer to understand SAP. A System API should give a clean, stable shape of the data, so the back end can change behind it.
- **Business logic in Experience APIs.** Then the web and mobile APIs each hold a copy of the rules, and they drift apart.
- **Calls going upward or sideways at random.** A System API calling a Process API, or long chains of Process APIs calling each other, create hidden dependencies and add latency at every hop. A Process API calling another Process API is fine (the class's order history example), as long as the chain is short and goes one way.
- **Layers by habit, not by need.** Building all three for every requirement "because that's API-led", at three times the vCores.
- **Too many tiny APIs.** One API per database table. Each one is cheap to write and expensive to run, version and secure.
- **No versioning.** Changing a System API's response in place breaks every Process API that reads it (the class's change rule). Publish breaking changes as a new version.

## 8. The doubts you will have

### 8.1 Is API-led the same as microservices?

API-led is MuleSoft's way of applying microservices thinking to APIs and integrations: small, separately deployed applications, each with one job. The extra idea is the **three roles** (System, Process, Experience), which tell you how to split.

### 8.2 Are the layers about the network or the purpose?

The purpose. They are roles, not network zones. Usually Experience APIs are the ones reachable from outside and the others are internal, but that's a deployment choice. A partner might call a Process API through a gateway, for example.

### 8.3 Do internal APIs need security?

Yes, as the class said. Internal APIs usually get lighter policies (Client ID Enforcement, IP allowlists) than public ones (OAuth 2.0), but not none: an internal network can be reached by a compromised machine, and regulated industries must show who called what.

### 8.4 Is MuleSoft still "an ESB"?

It can be used that way, and many job ads say so. MuleSoft itself describes the product as an integration and API platform and recommends API-led rather than one central bus.

### 8.5 Who decides the layers: me or the architect?

The architect, in the design documents (Day 2). But you'll be asked why, in reviews and interviews. Being able to say "this Process API combines SAP and Salesforce customers for two consumers" is part of the developer's job.

### 8.6 If the lifecycle has a "monitor" step, what exactly is watched?

Requests per minute, response times, error rates and status codes per API, and the health of each replica (CPU, memory). Anypoint Monitoring shows them; alerts fire when a number crosses a limit you set. Logs, in Runtime Manager or an external tool, explain the why.

## 9. How real projects do it

- **A catalogue first.** Before building, search Exchange for an existing System or Process API. Reuse is only real if people can find things.
- **Naming shows the layer.** For example `sapi-salesforce-customers`, `papi-order-history`, `eapi-mobile-orders`, so the layer is obvious in Runtime Manager and in logs.
- **Contracts are versioned** (`v1`, `v2`) and published to Exchange; breaking changes never replace an existing version in place.
- **Smallest size that passes performance testing**, one replica in Dev, two or more in Prod for availability.
- **Policies per layer:** strong ones (OAuth 2.0, rate limiting) on Experience APIs; Client ID Enforcement at least on internal ones.
- **Spec rules checked automatically.** Anypoint API Governance can check specs against company rules (naming, security declared, error formats) before they are published.

## 10. Interview corner

These go beyond the thirteen questions in the super-detailed notes:

1. **What problem did the classic ESB create?** A central monolith: one team and one platform for every integration, so changes queued and one failure affected everything. API-led spreads the hub across many small APIs owned by different teams.
2. **When would you skip the Process layer?** When one back end supplies the data, there's no business logic, and no second consumer needs that logic. Keep the System API.
3. **Name three API-led anti-patterns.** Pass-through Process APIs; a System API per consumer instead of per system; business logic in Experience APIs. (Also: no versioning, too many tiny APIs.)
4. **Where is security decided in the lifecycle?** In the design: the spec declares the security scheme so consumers build for it. API Manager enforces it later with policies, in every environment.
5. **What does a three-layer design cost on CloudHub 2.0?** At least 0.1 vCore per replica per application; three apps with two replicas each is 0.6 vCore before any load. Usage-based packages meter flows, messages and throughput instead.
6. **Vertical or horizontal scaling for a festive-season spike?** Horizontal (more replicas) for more requests; vertical (bigger replicas) for heavier single requests. CloudHub 2.0 can add replicas automatically with CPU-based autoscaling where the subscription allows.
7. **What is an application network?** MuleSoft's term for the web of reusable APIs that API-led produces, where new projects plug into existing System and Process APIs instead of starting from the back ends again.
8. **How do you change a System API's response without breaking consumers?** Additive changes (a new optional field) are safe. Removing or renaming fields is a breaking change: publish `v2`, move consumers, then retire `v1`.

## 11. Try it yourself

1. **Design the layers.** A food delivery app needs "my last 10 orders, with each restaurant's rating". Orders are in a database; ratings are in a separate ratings service. Draw the APIs. *Expected:* System APIs for the orders database and the ratings service; a Process API that combines them; a mobile Experience API. If the web app later wants the same list, it gets its own Experience API and reuses the Process API.
2. **Find the anti-pattern.** A team has `sapi-salesforce-mobile`, `sapi-salesforce-web` and `papi-customer` that only forwards calls to `sapi-salesforce-web`. *Expected:* two System APIs for one system (merge into one), and a pass-through Process API (remove it, or give it real logic).
3. **Count the capacity.** Five applications, two replicas each, at 0.2 vCore, in production. *Expected:* 5 × 2 × 0.2 = 2 vCores. Then drop one pass-through layer of two apps. *Expected:* 3 × 2 × 0.2 = 1.2 vCores.

## 12. Where to read more

- What was said and drawn in class: [super-detailed notes for Day 4](../super-detailed-notes/day04.md).
- The lifecycle slide and the house analogy: [super-detailed §2](../super-detailed-notes/day04.md#2-the-api-lifecycle).
- Point-to-point and ESB in class: [super-detailed §3](../super-detailed-notes/day04.md#3-point-to-point-integration) and [§4](../super-detailed-notes/day04.md#4-esb--enterprise-service-bus).
- The API-led examples: [super-detailed §7.6](../super-detailed-notes/day04.md#76-example--flipkart-order-history) and [§7.7 skipping the Process layer](../super-detailed-notes/day04.md#77-example--shipment-status-skipping-the-process-layer).
- Worker and replica sizes, scaling in Runtime Manager: [Day 18 Deep dive](../deep-dive/day18.md#3-what-the-size-numbers-really-mean).
- The lifecycle and API-led applied to a real use case: [Day 21 Deep dive §6](../deep-dive/day21.md#6-how-many-layers-does-this-need).
