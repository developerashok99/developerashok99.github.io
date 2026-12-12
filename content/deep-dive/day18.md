# Day 18 Deep dive: CloudHub sizes, scaling and your first real deployment, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the slides, every field of the Deploy Application form, and the error that appeared at the end. This page explains the topic. It shows what a worker or replica really is, what the size numbers mean (including what changed in CloudHub 2.0), how to tell which kind of scaling a problem needs, and how to debug the class's failed deployment step by step. For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day18.md).

## 1. The problem in one minute

You have a JAR that works in Studio. Runtime Manager's Deploy Application form then asks for six things: a name, a target, a runtime version, a size, a count and some properties. Each one has a consequence you only discover later:

- A name that's one character too long works in the form today, then breaks the pipeline next month.
- A size picked "because 0.1 is the default" runs out of memory the day a big customer sends a large file.
- A count of one means the app is down every time its single worker restarts.
- A runtime version newer than the one you tested on can change behaviour, and in class the app that worked locally failed on its first request in CloudHub.

This page is about making those six choices on purpose, and about what to do when the deployed app doesn't behave like the local one.

## 2. The idea: copies, size and count

A deployed CloudHub app is **one or more identical copies** of your JAR. Each copy runs in its own JVM, on its own slice of CPU and memory. CloudHub 1.0 calls a copy a **worker** (a small virtual machine); CloudHub 2.0 calls it a **replica** (a container). Two numbers describe the whole deployment:

- **Size**: how big each copy is, in vCores. Every copy gets the same size.
- **Count**: how many copies run behind the load balancer.

Almost every problem after go-live is one of a few kinds, and each kind points at a different number:

```mermaid
flowchart TD
  S{"What goes wrong?"} -->|"Out of memory on big messages"| U["Raise the size"]
  S -->|"Slow or failing at peak load"| O["Raise the count"]
  S -->|"Down while one copy restarts"| H["Run at least two"]
  S -->|"Fails right after deploying"| C["Fix config or versions"]
```

What follows from it:

- **One copy runs one app.** A worker or replica belongs to exactly one application. That isolation is the point: one app's memory leak can't take down another app.
- **All copies are the same size.** The load balancer sends requests in turn without knowing which copy is "the big one". If one copy were bigger, only the requests that happened to land on it would survive a large payload. That's why the form has a single size field.
- **Bigger is not faster for every problem.** More copies help with many requests; a bigger copy helps with heavy requests. Picking the wrong one costs vCores and fixes nothing.
- **A failure right after deployment is almost never a size problem.** If the very first request fails, look at configuration, headers and versions before you touch the sliders (§5).

## 3. What the size numbers really mean

### CloudHub 1.0 worker sizes

MuleSoft's current *CloudHub Architecture* page lists, for each size, the worker's total memory and the **heap** (the part your app's data lives in):

- 0.1 vCore: 1 GB total, **500 MB heap**, 8 GB disk
- 0.2 vCore: 2 GB total, **1 GB heap**, 8 GB disk
- 1 vCore: 4 GB total, **2 GB heap**, 12 GB disk
- 2, 4, 8 and 16 vCores: 4, 8, 16 and 32 GB heap

So the class's "0.1 = 500 MB, 0.2 = 1 GB" figures are the **heap** sizes. (The slide's "1 vCore = 1.5 GB" comes from older material; the current page says 2 GB heap.)

One more line on that page matters for testing: **0.1 and 0.2 vCore workers have limited CPU and can only burst briefly**; from 1 vCore up the CPU is steady. A short load test on 0.1 vCore can look fine because it ran on burst CPU, then slow down under a long real peak. Run performance tests long enough to see the steady state.

### CloudHub 2.0 replica sizes

The sizes changed, and so did the ceiling:

- 0.1 vCore: 1.4 GB total, **480 MB heap**
- 0.2 vCore: 2 GB total, **1 GB heap**
- 0.5, 1, 1.5 … up to **4 vCores** (15 GB total, 7.5 GB heap) per replica. There is no 8 or 16 vCore replica; a very large CloudHub 1.0 worker becomes several replicas.

The class noted that a 0.1 replica showed about 1.2 GB and wondered about a 0.05 size. Both are explained by the docs: the larger number is **total** memory, while the heap your app can use is about the same as CloudHub 1.0's 500 MB. And **0.05 vCore exists** as the `mule.nano` size in MuleSoft's newer usage-based packages (Integration Starter and Advanced), with 0.5 GB heap. Which sizes you see depends on your organisation's subscription.

### What fills the heap

Memory goes to the messages in flight at the same moment, the variables you keep, and DataWeave's working data. Mule 4 streams large payloads by default, so a 2 MB request is rarely the real danger. The danger is code that pulls **everything** into memory at once: reading a whole file into a variable, collecting a huge query result, building one giant output. Before you raise the size, ask whether the flow needs the whole thing in memory.

### vCores as money

Your organisation buys a number of vCores, and every running copy uses some of them. Ten apps at 0.1 vCore each use 1 vCore. Two copies of one app at 0.2 use 0.4. Production and non-production environments are usually licensed and counted separately. That's why architects push for the smallest size that passes the performance test, and for one copy in Dev but two or more in Prod.

## 4. Deploy it, with a check after each step

The class deployed the weather app to CloudHub 2.0 ([super-detailed §8.4](../super-detailed-notes/day18.md#84-deploy-application-form)). Here are the same steps with the reason for each and what you should see.

### Step 1: make the app cloud-ready before you build it

- **Listener:** host `0.0.0.0`, port from a property. On CloudHub 2.0 use `${http.port}`; MuleSoft sets its value (8081), and the ingress forwards traffic to it. On CloudHub 1.0 behind the shared load balancer, 8081 (or 8082 for HTTPS); behind a dedicated load balancer, 8091 or 8092 ([Day 17 Deep dive §5](../deep-dive/day17.md#5-high-availability-and-capacity-are-different-jobs)).
- **Run it locally on the target runtime version.** If the cloud will run 4.8, change `app.runtime` in `pom.xml` and run it in Studio on 4.8 first. The class built on 4.4 and deployed to 4.8 without that step, and the difference was only found in the cloud.
- **Restart after changing a property file.** Studio redeploys automatically when you change flows, but not when you change a property file. Stop and run again, or you test old values.

**You should see:** the app starts in Studio with `mule.env` set, and a request to `localhost:8081` works.

### Step 2: build the JAR

Studio's *Export → Mule Deployable Archive* and Maven do the same thing. Maven is what pipelines use:

```bash
mvn clean package
ls target/*-mule-application.jar
```

**You should see:** one file named like `weather-app-1.0.0-mule-application.jar`. The first part is the `artifactId` from `pom.xml`, which is why teams keep it equal to the project name.

### Step 3: name it

The name becomes part of the app's public address, so the rules are strict: 3 to 42 characters, letters, digits and dashes, starting with a letter and not ending with a dash. The form shows a green tick when the name is valid.

The difference between the generations:

- **CloudHub 1.0:** the name **is** the address (`weather-app.us-e2.cloudhub.io`), so it must be unique across the whole control plane, not just your company. Teams add the environment to the name (`weather-app-dev`).
- **CloudHub 2.0:** MuleSoft adds a six-character ID to the address, so the name only has to be unique where you deploy it (your business group and target).

A name can't be changed after deployment; you delete the app and deploy it again. Shorten words (`svc`, `sys`, `exp`) from the start, because pipelines often add prefixes or suffixes and push a 40-character name over 42.

### Step 4: choose the target, runtime version and Java

- **Target:** CloudHub 2.0 shared space (shared infrastructure, each app in its own container), a **private space** (your own isolated network area, needed for VPNs and private connections), or a hybrid server (Day 20). In class, CloudHub 1.0 wasn't offered at all on that account.
- **Runtime version and release channel:** **Edge** releases come up to three times a year with short support (months). **LTS** releases come every February with at least 18 months of standard support (4.6 LTS in 2024, 4.9 LTS in 2025). Production usually runs LTS.
- **Java:** Mule 4.6 to 4.8 support Java 8, 11 and 17. **From 4.9, Java 17 only.** Moving an old app to 4.9 can therefore also mean moving it to Java 17, and testing that first.
- **Compatibility:** an app built for a lower Mule 4 version generally deploys on a higher runtime, but not the other way round. "Generally" is the word to remember, as the class found.

### Step 5: size, count and deployment model

Pick the size from §3 and the count from your HA needs (two or more for anything important). CloudHub 2.0 allows up to **8 replicas** per app (16 with some higher packages); CloudHub 1.0 allowed up to 8 workers.

CloudHub 2.0 also asks for a **deployment model**:

- **Rolling update** replaces replicas a few at a time, so the old version keeps answering until the new one is up. This is the zero-downtime option.
- **Recreate** stops all old replicas first, then starts new ones. There is a gap, but two versions never run side by side, which matters when they mustn't (for example, two versions writing different formats to the same database).

### Step 6: properties

Add the same keys your Run Configuration had: `mule.env` = `dev` (or the environment you deploy to), `secure.key` = that environment's key. Names must match exactly, including case.

**Protect** the key. A protected value can't be seen or read back by anyone through Runtime Manager, and protection can't be undone. To change it later, you type a new value. That's exactly what you want for a key, and why it's worth knowing [where else the key may sit in plain text](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt).

### Step 7: deploy and watch

**You should see:** the status moves through deploying to a green **Running**, and the Logs tab shows the replica being created and then the app starting, much like the Studio console. The app's public endpoint appears in its details.

Call it on **HTTPS**. A CloudHub 2.0 shared space accepts public traffic only on 443; plain HTTP on port 80 is available only in private spaces.

## 5. When the cloud app fails and the local one didn't

This is what happened in class: the request reached the app, and the first DataWeave expression `payload.city` failed with an error saying the function was called with **Binary** data, when it expected an Object or Array. Upgrading the HTTP connector (Day 19) didn't change anything, and the class ended without a cause.

Read the error as a clue, not a mystery. **Binary** means Mule received the body but **didn't know its format**. DataWeave can only treat the body as JSON when it knows the body is JSON, usually from the request's `Content-Type: application/json` header. So the question becomes: *what reached the app in the cloud that didn't reach it locally?*

A checklist that finds this kind of fault quickly:

1. **Log what arrived.** Put a Logger first in the flow with `#[attributes.headers]` and `#[payload.^mimeType]`. If `content-type` is missing or different, you've found the gap.
2. **Compare the two requests.** Postman's local and cloud requests may not be the same tab, the same body type, or the same headers. Copy the cloud call as a `curl` command and send it to `localhost` too.
3. **Remove the version difference.** Run the app locally on the same runtime version as the cloud (Step 1). If it now fails locally too, the version is the cause and you can debug it in Studio with breakpoints.
4. **Make the app robust.** If clients may send JSON without the header, read the body as JSON on purpose, for example `read(payload, "application/json")` in the first Transform, instead of relying on every caller.

Whatever the real cause in class was, the habit is the lesson: **change one thing at a time, and compare what arrives, not what you think you sent.** (The detailed notes for this day say Day 19 fixed it with the connector upgrade; Day 19's own notes record that the upgrade didn't help.)

## 6. The doubts you will have

### 6.1 Why did the app deploy with a wrong host in the property file?

Deploying checks that every placeholder has a value and that the configuration is valid. It doesn't call the weather API. The wrong host only matters when a request makes the HTTP Request operation connect, so it fails at that moment, not at start-up.

### 6.2 Horizontal or vertical: how do I tell from the symptoms?

Look at what fails. Out-of-memory errors or crashes on **large** messages while small ones are fine: vertical. Slow responses or timeouts **only at busy times**, with memory looking healthy: horizontal. CPU pinned at 100% on a 0.1 vCore copy during long peaks: probably vertical to 1 vCore (steady CPU) or more copies.

### 6.3 Can I change size or count without downtime?

Yes, with two or more copies. CloudHub 2.0's rolling update replaces replicas gradually. CloudHub 1.0 keeps the old version running until the new one has fully started, then switches. With a single copy, expect a short gap.

### 6.4 How do I redeploy a new JAR?

Open the app in Runtime Manager, choose the new file in its settings, and apply the changes. Day 19 shows it ([super-detailed §2.2](../super-detailed-notes/day19.md#22-what-was-tried)). The name, size and properties stay as they were.

### 6.5 How long are logs kept?

CloudHub keeps up to **100 MB or 30 days** of logs, whichever comes first (CloudHub 1.0 counts per app per worker). A busy app at DEBUG level can fill 100 MB in hours, so "30 days" often isn't what you get. Teams that need more forward logs to their own system.

### 6.6 What is a correlation ID, and where does it come from?

Mule gives every incoming event a correlation ID. If the caller sends an `X-Correlation-ID` header, the HTTP Listener uses that value; otherwise Mule generates one. It's printed in the log lines for that event, and the HTTP Request operation can pass it on to the next system (its *Send correlation ID* setting, `sendCorrelationId`). So the consumer, your app and the backend can all search their logs for the same ID. Ask your consumers to send one.

### 6.7 Is 0.1 vCore really enough for most apps?

For simple APIs with small JSON payloads, often yes, and the instructor's experience was that most apps ran on it. But "most" isn't "yours": measure with a performance test, and remember the burst-CPU note in §3.

## 7. When it breaks

**The name gets no green tick**
- *Why:* A character outside letters, digits and dashes, a dash at the start or end, more than 42 characters, or the name is taken
- *Fix:* Shorten it; on CloudHub 1.0 add a team or environment word to make it unique

**The pipeline's deployment fails although the same name worked by hand**
- *Why:* The pipeline adds a prefix or suffix and the final name passes 42 characters (MuleSoft's docs mention an "unauthorized" failure for exactly this case)
- *Fix:* Count the **final** name, including what the pipeline adds

**`Could not find configuration property value for key mule.env`**
- *Why:* The key is missing from the deployment's Properties, or spelled differently from the app
- *Fix:* Add it with exactly the same name, then apply the change

**Status Running, but requests time out or get a gateway error**
- *Why:* The listener isn't on `0.0.0.0` and the expected port (`127.0.0.1`, `localhost`, or 8091 on CloudHub 2.0)
- *Fix:* Host `0.0.0.0`, port `${http.port}` on CloudHub 2.0

**`http://` gets no answer on CloudHub 2.0**
- *Why:* Shared spaces accept only HTTPS on 443
- *Fix:* Call `https://`, or use a private space if plain HTTP is truly needed

**The deployment fails with a message about the Mule version**
- *Why:* The app was built for a newer runtime than the one chosen in the form
- *Fix:* Pick the same or a newer runtime, or lower `app.runtime` and test again

**Out-of-memory errors under real traffic**
- *Why:* The heap is too small for the messages in flight
- *Fix:* First check for code that loads everything into memory, then raise the size

**DataWeave reports it was called with Binary data**
- *Why:* The body's format is unknown, usually a missing or different `Content-Type`
- *Fix:* Follow the checklist in §5

## 8. How real projects do it

### Deployment through a pipeline

Real teams deploy with the **Mule Maven plugin** from a CI/CD pipeline. The `pom.xml` holds the target, runtime version, size, count and properties; secrets come from the pipeline's own store. One command builds and deploys:

```bash
mvn clean deploy -DmuleDeploy
```

The course builds a pipeline on [Day 55](../super-detailed-notes/day55.md). Even then, knowing the form helps: every field in it is a parameter in the plugin's configuration.

### Sizing by environment

- *Dev and SIT:* 1 copy, smallest size
- *UAT / Pre-prod:* the same as Prod, so performance tests mean something
- *Prod:* at least 2 copies, size from the performance test

### Runtime upgrades as a project

Teams move a batch of apps to a new LTS version together: change `app.runtime`, update connectors to versions that support it, run the tests locally and in a lower environment, then promote.

### Logs beyond 30 days

Many teams send logs to a central tool (Splunk, ELK and similar) and use Anypoint Monitoring for metrics. On CloudHub 1.0 this was a per-app setting plus a log4j appender; on CloudHub 2.0 MuleSoft lists log forwarding as something you set up yourself.

## 9. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **What does "0.1 vCore = 500 MB" refer to?** The JVM heap on CloudHub 1.0. The worker has 1 GB in total. On CloudHub 2.0 a 0.1 replica has 1.4 GB total and about 480 MB heap.
2. **What's the largest replica on CloudHub 2.0?** 4 vCores. Workloads that used 8 or 16 vCore workers on 1.0 must be split across replicas.
3. **Rolling update vs recreate?** Rolling keeps the app up by replacing replicas gradually; recreate stops all old replicas first, so it has a gap but never runs two versions at once.
4. **Why must CloudHub 1.0 app names be globally unique?** The name is the public hostname (`<name>.<region>.cloudhub.io`). CloudHub 2.0 adds a unique ID, so names only need to be unique in your target.
5. **What changes for an app moving to Mule 4.9?** It's LTS and supports only Java 17, so the app and its connectors must work on Java 17.
6. **The app fails in CloudHub with "Binary" in a DataWeave error but works locally. First step?** Log the headers and the payload's MIME type in the cloud, and compare with the local request.
7. **How does a correlation ID help with CloudHub logs?** It's on the log lines for a request and can be passed to downstream systems; sending `X-Correlation-ID` from the client lets you trace one request end to end.
8. **Why might a 0.1 vCore load test mislead you?** Small workers have burstable CPU; a short test can run on burst and hide the steady-state speed.

## 10. Try it yourself

1. **Read the sizes off the form.** In your trial account, open Deploy Application and look at the replica size list. *Expected:* 0.1 vCore is the smallest you can pick on a trial; the list stops at 4 vCores or lower, never 8 or 16.
2. **Prove the MIME-type idea locally.** Send the weather app a JSON body from Postman once with `Content-Type: application/json` and once with the header removed (or set to `text/plain`). *Expected:* the first works; the second fails in `payload.city` or reads the body as plain text. Then add `read(payload, "application/json")` and the second works too.
3. **Count your vCores.** Suppose you own 1 vCore and need: six APIs at 0.1, one at 0.2 and one at 0.1 with two replicas. *Expected:* 0.6 + 0.2 + 0.2 = 1.0, which fits exactly, with nothing left for a Dev copy.

## 11. Where to read more

- The slide definitions and the worker size table from class: [super-detailed §3](../super-detailed-notes/day18.md#3-what-is-cloudhub) and [§5.1](../super-detailed-notes/day18.md#51-worker-size).
- Every field of the Deploy Application form as shown in class: [super-detailed §8.4](../super-detailed-notes/day18.md#84-deploy-application-form).
- Upgrading `app.runtime` and connectors: [super-detailed §9.3](../super-detailed-notes/day18.md#93-upgrading-44--48).
- The unresolved error as it appeared: [super-detailed §11](../super-detailed-notes/day18.md#11-the-problem-after-deployment-unresolved-here), and its follow-up on [Day 19 §2](../super-detailed-notes/day19.md#2-follow-up-the-cloudhub-20-binary-payload-problem).
- Models, HA and load balancer ports: [Day 17 Deep dive](../deep-dive/day17.md).
- How `mule.env` and the key reach each runtime: [Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it).
