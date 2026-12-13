# Day 2 Deep dive: APIs, integrations, triggers and the Object Store, understood

> **How this page differs from the other notes.** The super-detailed notes record the second class: the two examples, the software list, the syllabus walkthrough and how a project team works. This page explains the ideas the class only named: what really separates an API from other integrations, how the Listener and the Scheduler behave in production, what the Object Store is (and isn't), and what queues and topics are for. For what was said in class, follow the links to the [super-detailed notes](../super-detailed-notes/day02.md).

## 1. The problem in one minute

Two requests reach your team on the same day:

- "When a customer taps **Check balance**, show the balance."
- "Every night, copy the day's new Salesforce accounts into the reporting database."

Both connect two systems and move data, so both are integrations. But they are built differently from the very first component. The first must answer **within a second**, while a person stares at a spinner. The second has **nobody waiting**; it must run at the right time, finish, and tell someone if it failed.

Pick the wrong shape and you get the classic mistakes: a "balance API" that is really a nightly copy (so the balance is a day old), or a nightly job exposed as an API that someone calls 500 times by accident.

## 2. The idea: what starts the flow decides what it is

Every Mule flow can have **one source** at the top: the thing that starts it. The source decides who is waiting, where errors go, and how the flow is tested.

```mermaid
flowchart TD
  Q{What starts the flow?}
  Q -->|a caller's request| L[HTTP Listener]
  Q -->|the clock| S[Scheduler]
  Q -->|a message or file| M[Queue or file listener]
  L --> LR[Caller waits for the reply]
  S --> SR[Nobody waits, so log and alert]
  M --> MR[Sender has moved on]
```

What follows from it:

- **An API is an integration with a caller.** Its source is a listener (HTTP for REST), and its contract is the request and response the caller sees. That is the precise version of the class's "API vs integration": an API is the integration you **expose** for someone to call.
- **Errors go to different places.** In an API flow, an error becomes an HTTP status code the caller sees (400, 500…). In a scheduled flow, an error goes nowhere unless you log it and raise an alert. Silent nightly failures are a real and common production problem.
- **Speed matters differently.** The API's time budget is the caller's patience (and its HTTP timeout). The scheduled job's budget is the gap before the next run.
- **Testing differs.** You test an API with Postman. You test a scheduled flow by making it run once (locally, give it a short frequency for the test; on CloudHub, the app's **Schedules** tab in Runtime Manager has a **Run now** button) and checking the target system.
- **Message-driven flows are the third shape.** A JMS or Anypoint MQ listener starts the flow when a message arrives. The sender has already moved on, so this is how you decouple systems (§6).

A flow can't have two sources. If the same logic must run both on a schedule and on request, put the logic in its own flow (a sub-flow or flow without a source) and call it with **Flow Reference** from two small flows: one with a Scheduler, one with a Listener.

## 3. The Scheduler in production: five things the class didn't say

The nightly Salesforce-to-database job starts with a **Scheduler**. These five facts come from MuleSoft's *Scheduler* documentation, and each one has caused real incidents.

1. **The default is every second.** A Scheduler with **Fixed Frequency** and nothing changed runs every 1000 milliseconds. Drop one into a flow that calls Salesforce, forget to set it, and you make 86,400 calls a day.
2. **Cron is Quartz cron, with seconds first.** "Every night at 10 PM" is `0 0 22 * * ?` (seconds, minutes, hours, day of month, month, day of week). Linux crontab has no seconds field, so don't copy a crontab line.
3. **The time zone is the machine's, and CloudHub's is UTC.** On your laptop, 22:00 is your local time. On CloudHub the same Scheduler runs at 22:00 **UTC**, which is 3:30 AM in India. Set the zone explicitly:

```xml
<flow name="nightly-accounts-to-db">
  <scheduler disallowConcurrentExecution="true">
    <scheduling-strategy>
      <cron expression="0 0 22 * * ?" timeZone="Asia/Kolkata"/>
    </scheduling-strategy>
  </scheduler>
  <!-- query Salesforce, transform, insert into the database -->
</flow>
```

4. **A slow run doesn't stop the next one.** By default the Scheduler starts the next run even if the previous one is still busy, so two runs can work on the same data. `disallowConcurrentExecution="true"` (above) skips a trigger while the last run is still going.
5. **With several copies of the app, it runs on one.** In a Mule cluster or a multi-worker CloudHub deployment, the Scheduler fires only on the **primary node**. That's what you want (one nightly copy, not three), but it surprises people who expect every copy to run it.

The class meets the Scheduler hands-on much later: [Day 47 §12](../super-detailed-notes/day47.md#12-fixed-frequency-start-delay-and-cron) and [Day 47 Deep dive §4.6](../deep-dive/day47.md#46-fixed-frequency-or-cron).

## 4. Why an API between the app and the database: the full reasons

The class gave two reasons: different technologies, and security. Here is the full list, because interviewers push past the first two.

- **The database password stays on the server.** If the mobile app talked to the database, the app would have to carry database credentials. Anyone can unpack an app and read them.
- **The API decides what can be asked.** It accepts "balance for account 1234 of the customer who is logged in". It never accepts arbitrary SQL. That closes off reading other customers' data and SQL injection.
- **The database can change without breaking the app.** The bank can rename a column or move to a new database; the API keeps returning the same JSON. Apps on millions of phones can't all be updated at once.
- **One API serves every front end.** Android, iOS, the website and a partner all use the same contract (Day 3 develops this).
- **Load is controlled.** The API can limit how many requests each client sends, cache answers, and keep a small pool of database connections instead of one connection per phone.
- **Everything is logged in one place.** Who asked for which balance, and when, is recorded by the API.

## 5. The Object Store, properly

The class put it in one line: database = permanent storage, Object Store = temporary storage. More precisely: **the Object Store is a key-value store built into Mule, for small pieces of state your app needs between events.** Think of it as a labelled shelf: you put a value under a key (`lastRunTime`, `accessToken`), and later you fetch it by that key.

### What it is for

- **Watermarks:** the nightly job stores "the last record I copied was changed at 2024-10-28T22:00:05Z". Tomorrow it asks Salesforce only for records changed after that. Without it, the job either copies everything every night or misses records.
- **Access tokens:** the app gets an OAuth token that is valid for an hour and keeps it, instead of asking for a new one on every request.
- **Caching:** the result of a slow lookup that rarely changes (Day 3 explains when caching is safe).
- **Remembering what was already processed**, so a message that arrives twice isn't handled twice.

### What it is not for

- Business records (orders, customers). Those belong in a database, with backups, queries and reports.
- Large data. On CloudHub's Object Store v2, one value can be at most **10 MB** (measured after Base64 encoding).
- Data you can't afford to lose or that must last for months. On Object Store v2, entries expire after **30 days** by default (on newer Mule versions, reading an entry late in that window extends it).

### In-memory or persistent

When you define an object store you choose:

- **Transient (in-memory), `persistent="false"`:** fast, but gone when the app restarts. Good for an access token: after a restart, the app just asks for a new one.
- **Persistent, `persistent="true"`:** survives a restart. Needed for a watermark: losing it means the next run doesn't know where it stopped.

You can also set how long entries live and how many there may be:

```xml
<os:object-store name="tokenStore"
                 persistent="false"
                 entryTtl="55" entryTtlUnit="MINUTES"
                 maxEntries="10"/>
```

The 55 minutes is deliberate: if the token is valid for 60 minutes, expire your copy a little earlier so you never send one that dies mid-request.

### Where "persistent" really lives

What *persistent* means depends on where the app runs:

- **Studio or your own server:** written to the local disk; survives a restart of that machine's runtime.
- **CloudHub 1.0:** with **Object Store v2** switched on for the app (the "Use Object Store v2" option when deploying), persistent stores are kept by MuleSoft's cloud service, outside the worker, so they survive restarts and are shared by all workers of the app.
- **CloudHub 2.0:** a replica's local disk is wiped when the app restarts, so a disk-based persistent store does **not** survive. MuleSoft's *CloudHub 2.0* restart page says to use Object Store v2 for state that must last.

Two limits of Object Store v2 worth knowing early: the free level allows about **10 requests per second per app** (a premium add-on raises it), and it has **no locking across copies**, so two replicas updating the same key at the same moment can overwrite each other.

The full hands-on comes in Day 52: [Day 52 Deep dive](../deep-dive/day52.md#4-transient-and-persistent-on-each-platform).

## 6. Queue vs topic: the preview, explained

The JMS drawings in class were shown while the audio was lost. Here is the idea behind them.

**Why a broker at all?** If system A calls system B over HTTP and B is down, A's call fails. If A instead **leaves a message** with a broker (ActiveMQ, IBM MQ, Anypoint MQ), A is finished. B picks the message up when it's ready. A and B no longer need to be up at the same time or run at the same speed. That's what *decoupled* and *asynchronous* mean.

- **Queue: each message is handled once.** Several consumers can listen to one queue, but each message goes to only **one** of them. That spreads the work: three copies of an app share the load. Use it for jobs: "create this order in SAP".
- **Topic: each message goes to every subscriber.** "A new employee joined" is published once, and payroll, HR and IT each get their own copy. Use it for announcements that several systems care about.

One detail interviewers like: a normal topic subscriber that is offline **misses** the messages sent while it was away. A **durable subscription** asks the broker to keep them until it comes back. A queue keeps messages anyway.

The acknowledgement modes the class listed (AUTO, MANUAL, IMMEDIATE, DUPS_OK) decide **when the broker may forget a message**: as soon as it's delivered, or only after your flow says it finished. That is the difference between "a crash loses the message" and "a crash means it's delivered again". The JMS sessions cover them.

Anypoint MQ (MuleSoft's cloud broker) has **queues** and **message exchanges**; an exchange sends one message to several queues, which gives you the topic behaviour.

## 7. The doubts you will have

### 7.1 Is every API a REST API?

No. SOAP services are APIs, and so are GraphQL and gRPC services. In MuleSoft projects, though, almost every API you build is REST over HTTP with JSON, which is why the course focuses on it.

### 7.2 Can an API answer "later"?

Yes. An API can accept a request, reply `202 Accepted` at once, and do the work in the background (often by putting a message on a queue). The caller then checks back or is notified. This is how long jobs such as "generate my annual statement" are exposed as APIs.

### 7.3 Is the Object Store a cache?

It is where caches keep their data. Mule's **Cache** scope and API Manager's caching policy both store entries in an object store. But the Object Store is also used for things that aren't caches (watermarks, tokens, "already processed" markers).

### 7.4 Will my free trial run out?

The Anypoint Platform trial lasts about a month, which is why the class delayed creating the account. Anypoint Studio itself keeps working after the trial; you only lose the cloud parts (Design Center, Exchange, Runtime Manager, CloudHub). Practise local work any time; create the trial account when the course reaches the platform.

### 7.5 Studio or Anypoint Code Builder?

Studio is the Eclipse-based desktop IDE most existing projects use. **Anypoint Code Builder** is MuleSoft's newer IDE, built on Visual Studio Code, in the browser or on the desktop. The projects are the same kind of Mule projects, so skills move across. Learn Studio first, as the class advised, and expect to meet Code Builder in newer teams.

### 7.6 Why is unit testing the developer's job?

Because only the developer knows each branch of the flow. MUnit tests run inside the build, replace the real systems with mocks, and prove that "if Salesforce returns nothing, we reply 404" still works after the next change. Testers check the whole system; unit tests catch the break before it leaves your laptop.

### 7.7 What do I actually take from the HLD and LLD?

For each API you're given, write down: the endpoint and methods, the request and response (with an example), each error and its status code, which systems are called and in what order, the expected volume and response time, and the security on it. Anything you can't fill in is a question for the lead or BA **before** you build.

## 8. When it breaks

**The nightly job ran at 3:30 AM instead of 10 PM**
- *Why:* The app is on CloudHub, which runs Schedulers in UTC
- *Fix:* Set `timeZone` on the cron (for example `Asia/Kolkata`), or write the cron in UTC on purpose

**The target system got the same records twice**
- *Why:* A run took longer than the interval and the next run started on the same data, or there's no watermark
- *Fix:* `disallowConcurrentExecution="true"`, and a persistent watermark so each run starts where the last one stopped

**The job seems to run on only one of the two workers**
- *Why:* In a cluster or multi-worker app, the Scheduler runs only on the primary node, by design
- *Fix:* Nothing to fix. If the work is too big for one copy, have the Scheduler put work items on a queue that all copies consume

**After a redeploy, the watermark is gone and the job copied everything again**
- *Why:* The store was transient, or it was a disk-based persistent store on CloudHub 2.0, whose local disk is wiped on restart
- *Fix:* Persistent store backed by Object Store v2 on CloudHub; keep a sensible default for the very first run

**Object Store calls start failing under load on CloudHub**
- *Why:* The app went over Object Store v2's request rate (about 10 per second on the free level)
- *Fix:* Read the value once per run instead of per record; keep a short-lived copy in a transient store; or buy the higher limit

**A nightly job has been failing for a week and nobody noticed**
- *Why:* No caller sees the error of a scheduled flow
- *Fix:* An error handler that logs clearly and raises an alert (an email, or an alert in Anypoint Monitoring)

## 9. How real projects do it

- **APIs and jobs are separate applications.** A nightly batch shouldn't share CPU and memory with a customer-facing API, and it shouldn't be redeployed every time the API changes.
- **Every scheduled job has a watermark, an error handler and an alert.** "It ran" is not the same as "it did its work".
- **Schedules are in property files.** The cron expression and time zone go in the per-environment properties, so the test environment can run every 5 minutes while production runs nightly.
- **Shared state goes in Object Store v2 or an external store**, never in variables or Java static fields, which disappear on restart and aren't shared between copies.
- **Messaging is chosen for resilience.** When a target is often slow or down, a queue in front of it turns outages into delays.
- **Developers own MUnit coverage.** Pipelines usually fail the build below an agreed coverage level.

## 10. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **Can one flow be both an API and a scheduled job?** No; a flow has one source. Put the logic in a separate flow and call it from a Listener flow and a Scheduler flow.
2. **Your Scheduler runs at the wrong hour on CloudHub. Why?** CloudHub runs Schedulers in UTC. Set `timeZone` on the cron.
3. **What happens if a scheduled run takes longer than the interval?** By default the next run starts anyway. Use `disallowConcurrentExecution` to skip overlapping runs.
4. **Transient or persistent Object Store for an OAuth token? For a watermark?** Token: transient is fine (get a new one after a restart). Watermark: persistent, or the next run doesn't know where to start.
5. **What are Object Store v2's main limits?** Values up to 10 MB (Base64-encoded), entries expire after 30 days by default, a request-rate limit per app (10 per second on the free level), no distributed locking.
6. **Queue or topic for "new employee joined"?** Topic, so payroll, HR and IT each get a copy. For "create this employee in SAP", a queue, so it's done once.
7. **What is a durable subscriber?** A topic subscriber whose messages the broker keeps while it's offline.
8. **Why not let the mobile app query the database?** Credentials would ship in the app, any query could be sent, the schema couldn't change, and there'd be no control over load or logging.

## 11. Try it yourself

1. **Write the cron.** Run a job at 6:30 AM India time on weekdays only. *Expected:* `0 30 6 ? * MON-FRI` with `timeZone="Asia/Kolkata"` (Quartz needs `?` in one of the two day fields when the other is set).
2. **Classify the flows.** For each, say whether it is an API and what its source is: (a) a partner sends us an order over HTTPS; (b) a CSV appears on an SFTP server every hour; (c) every 15 minutes we pull new Jira tickets; (d) SAP posts a message on a queue. *Expected:* (a) API, HTTP Listener; (b) integration, SFTP "On New or Updated File" source; (c) integration, Scheduler; (d) integration, a queue listener. Only (a) has a caller waiting.
3. **Choose the store.** For a nightly job that copies changed records, decide where to keep "last processed time" on Studio, CloudHub 1.0 and CloudHub 2.0. *Expected:* a persistent object store in all three; on CloudHub it must be backed by Object Store v2 so it survives restarts (on CloudHub 2.0, local disk does not).

## 12. Where to read more

- What was said in class: [super-detailed notes for Day 2](../super-detailed-notes/day02.md).
- The two examples: [§3 the balance API](../super-detailed-notes/day02.md#3-example-a--api-bank-balance-check) and [§4 the nightly job](../super-detailed-notes/day02.md#4-example-b--integration-nightly-salesforce--database-job).
- The JMS preview drawings: [super-detailed §7.5](../super-detailed-notes/day02.md#75-jms-java-message-service).
- How a project team hands work to you: [super-detailed §12](../super-detailed-notes/day02.md#12-how-a-real-project-team-works).
- The Object Store hands-on: [Day 52 super-detailed](../super-detailed-notes/day52.md#5-transient-vs-persistent) and [Day 52 Deep dive](../deep-dive/day52.md).
- The Scheduler hands-on: [Day 47 Deep dive](../deep-dive/day47.md#47-which-time-zone-does-the-schedule-use).
- What integration is, and why a central layer: [Day 1 Deep dive](../deep-dive/day01.md#2-the-idea-that-makes-everything-else-make-sense).

## On Linux

The class was taught on Windows (the slide even listed Windows 10 as a requirement). On Linux, these are the only things that change for the practice software:

- **Anypoint Studio** has a Linux download; extract it and run `./AnypointStudio`. Check the release's system requirements for supported distributions; 8 GB of RAM is the practical minimum, as the slide said.
- **Notepad++** is Windows-only. Use any editor: gedit, Kate, VS Code, or vim. Make sure it saves with spaces, not tabs, for YAML files later.
- **MySQL:** `sudo apt install mysql-server`; MySQL Workbench has Linux packages too, or use the `mysql` command line.
- **ActiveMQ** (for the JMS sessions): download the Linux archive, then `bin/activemq start` and `bin/activemq stop` instead of the `.bat` file.
- **FTP and SFTP servers:** Linux already has an SFTP server if `openssh-server` is installed (`sudo apt install openssh-server`); for plain FTP, `vsftpd` is the usual choice.
- **Postman** has a Linux version; `curl -i` works for quick checks.
