# Day 1 Deep dive: what integration really is, understood

> **How this page differs from the other notes.** The super-detailed notes record the first class: the analogies, the order example, the short demo and the career questions. This page explains the ideas underneath them: what actually differs between two systems, why a central platform beats direct links once you count them, and what transformation, enrichment and orchestration look like inside a real Mule flow. For what was said and shown in class, follow the links to the [super-detailed notes](../super-detailed-notes/day01.md).

## 1. The problem in one minute

A shop sells phones online. Its stock lives in SAP, its customers in Salesforce, payments go through a payment gateway, and a courier company delivers. Every one of these systems has an API. In that sense they can all "talk".

Now a customer presses **Place order**. Someone has to:

- ask SAP whether the phone is in stock, in the shape SAP expects, with SAP's login;
- fetch the customer from Salesforce, where the name is split into `FirstName` and `LastName`;
- charge the card, but **only** if the phone is in stock;
- tell the courier, whose system wants one `fullName` field and a date in its own format;
- send one clear answer back to the app within a second or two.

None of the systems knows about the others. The app shouldn't have to know about any of them. That glue (the calls, the order of the calls, the reshaping of data in between, and what to do when one call fails) is **integration**. MuleSoft is a platform for building that glue quickly and running it reliably.

## 2. The idea that makes everything else make sense

The class said the systems "can't talk to each other". More precisely: **they can talk, but they don't agree.** Two systems that both speak HTTP can still disagree on almost everything else. Integration work is about bridging these disagreements:

- **Protocol (how bytes travel):** HTTP, SFTP, a JMS queue, a JDBC database connection, a SOAP call.
- **Format (how data is written):** JSON, XML, CSV, fixed-width text, Java objects.
- **Structure and meaning (what the fields are):** `FirstName` + `LastName` vs `fullName`; `"IN"` vs `"India"`; amounts in rupees vs paise; dates as `2024-10-28` vs `28/10/2024`.
- **Security (who may call):** a username and password, an OAuth token, a client ID, a certificate.
- **Timing (when):** the caller waits for an answer now, or a message is left to be picked up later.

Together these make up a system's **contract**: what it accepts, what it returns, and how you must call it. An integration takes data that fits one contract and turns it into data that fits another, in the right order, with the right credentials.

Here is the class's order example as an integration developer sees it:

```mermaid
flowchart TD
  In[Order request arrives] --> Stock[Ask SAP for stock]
  Stock --> Dec{In stock?}
  Dec -->|no| No[Reply: out of stock]
  Dec -->|yes| Cust[Get customer from Salesforce]
  Cust --> Pay[Charge the payment]
  Pay --> Ship[Bill and book delivery]
  Ship --> Out[Reply: order placed]
```

What follows from it:

- **Order is a design decision, not a detail.** Stock comes before payment because a refund costs money and annoys customers. Deciding that order, and what happens at each "no", is **orchestration**.
- **Every arrow hides a transformation.** The data that comes out of SAP is not the data Salesforce wants. Between almost every pair of boxes there is a reshaping step, written in DataWeave.
- **Every box can fail.** SAP can be slow, the payment can be declined, the courier can be down. A real integration says what happens then (retry, undo the payment, reply with a clear error). The class didn't cover this on Day 1; error handling comes later in the course, and it is where much of the real work is.
- **The caller sees one simple API.** The mobile app sends one request and gets one answer. All the complexity stays in the middle, where one team owns it.

## 3. Why a central platform: count the connections

The conference analogy in class (a translator for every pair of languages vs one central translator) is a counting argument. Here are the numbers.

If **n** systems each need to talk to every other one with direct, point-to-point links, the number of links is:

```text
n × (n − 1) / 2
```

- 4 systems: 6 links
- 10 systems: 45 links
- 50 systems: 1,225 links

With a **hub** in the middle, each system connects once: n connections. Ten systems need 10 connections instead of 45. The eleventh system adds 1 connection, not 10.

The count is only half the story. The bigger cost is **change**. If SAP changes a field and 8 direct integrations read that field, 8 pieces of code, often owned by 8 different teams, must change and be retested. With a hub, the change is absorbed in one place.

Two honest caveats, because interviewers like them:

- **A hub doesn't make the mapping work disappear.** If every system has its own format, the hub still has to translate each one. Teams reduce this with a shared, agreed data shape for common things like "customer" or "order", so each system is mapped once to that shape instead of to every other system.
- **A hub is a single place that can fail or slow everyone down.** That's why production Mule apps run as more than one copy, and why MuleSoft's later advice (API-led connectivity, Day 4) splits the hub into many small, independent APIs instead of one giant central program. Day 4 returns to point-to-point vs ESB in detail: [Day 4 Deep dive §3](../deep-dive/day04.md#3-point-to-point-esb-and-api-led-three-answers-to-the-same-count).

## 4. Transformation, enrichment and orchestration inside a Mule flow

These three words come back all through the course. Here is what each one is in an actual Mule application, so they stop being vocabulary.

### Transformation: reshaping data

A **Transform Message** component runs a **DataWeave** script. The script reads the current data (the `payload`) and writes new data in the format and shape the next system needs.

```dataweave
%dw 2.0
output application/json
---
{
  orderId: payload.id,
  quantity: payload.qty as Number,
  country: if (payload.countryCode == "IN") "India" else payload.countryCode
}
```

The `output` line chooses the format (JSON here; XML, CSV or Java for others). The body after `---` describes the shape. Changing `output application/json` to `output application/xml` writes the same data as XML (XML also needs a single root element, so the body would be wrapped in one).

### Enrichment: adding data you didn't have

Enrichment means **adding to the message** from another source, or **deriving** new fields from existing ones. The class's example, joining first and last name, is the simple kind:

```dataweave
%dw 2.0
output application/json
---
payload ++ { fullName: payload.firstName ++ " " ++ payload.lastName }
```

The other kind is "look something up and attach it". In Mule 4 you do that with the **Target Variable** field that most operations have: call Salesforce for the customer, store the result in a variable called `customer`, and the payload you were working on stays untouched. A later Transform Message combines the two. (Mule 3 had a separate "Message Enricher" component for this; Mule 4 replaced it with target variables.)

### Orchestration: deciding the order

Orchestration is everything that controls **which call happens when**:

- the order of components in the flow (stock check before payment);
- a **Choice** router for "if out of stock, reply now";
- **Flow Reference** to reuse a group of steps;
- **Scatter-Gather** to call several systems at the same time when their order doesn't matter (for example, fetch the customer and the delivery slots together);
- **error handling** that decides what to do when a step fails.

The class's slide drew this as Source → connector → connector → Transformation → Enrichment → connectors. That picture is a flow: one source at the top, steps in order underneath ([super-detailed §5.3](../super-detailed-notes/day01.md#53-the-flow)).

## 5. The five-minute demo, understood

The demo (HTTP Listener → Logger → Select → Logger → Transform Message) looked like magic. Here is what each piece did and why it was needed. The exact screens are in [super-detailed §8](../super-detailed-notes/day01.md#8-live-demo--database-to-json-in-a-few-minutes); you build it properly on Day 5.

**The HTTP Listener** made the app wait for requests on port 8081, path `/db`. It is the flow's **source**: nothing runs until a request arrives. Its configuration (host and port) is shared, so many flows can listen on the same port with different paths.

**You should see:** when the app starts, the console ends with the app marked **DEPLOYED**. Until then, a request to `localhost:8081/db` gets "connection refused", because nothing is listening yet.

**The Database configuration** needed a **JDBC driver**: a Java library that knows how to talk to MySQL. "Add recommended libraries" added it to the project's `pom.xml` as a Maven dependency. That matters later: because the driver is listed in `pom.xml`, the same project builds on another laptop or on a build server without anyone copying files around.

**The Select operation** sent a SQL query and got back the rows. The result is **not JSON**. It is a list of Java maps (one map per row, column name to value). That's why the next step was needed.

**The Transform Message** with `output application/json` and body `payload` turned that Java list into a JSON array. Nothing was renamed or reshaped; only the format changed.

**The Loggers** wrote the payload into the console. In class they were there for debugging. In real projects you log a short line at the start and end of each flow (with an ID to trace the request), not whole payloads, because payloads can contain personal data and fill the logs.

**You should see:** in Postman (or `curl`), `GET http://localhost:8081/db` returns `200 OK` and a JSON array with one object per table row.

### When the demo breaks

**Test Connection fails in the Database configuration**
- *Why:* MySQL isn't running, the port is wrong (MySQL's default is 3306), or the user or password is wrong
- *Fix:* Start MySQL, check the port, and log in with the same user in MySQL Workbench or the `mysql` command first

**The app fails to deploy and the console mentions port 8081**
- *Why:* Another program, often an earlier run of the same app, already uses that port
- *Fix:* Stop the other app (the red Stop button in Studio's console), or change the listener port

**The request returns an error that the table doesn't exist**
- *Why:* A different database was chosen in the configuration, or the table name's case differs (this matters on Linux, see the bottom of this page)
- *Fix:* Run the same query in MySQL Workbench against the same database first

**The response is not JSON, or the request hangs**
- *Why:* No Transform Message, so the raw Java result can't be written as a proper response, or the query returns a huge table
- *Fix:* Add the transform with `output application/json`; for big tables, select only the columns and rows you need

## 6. The doubts you will have

### 6.1 Are MuleSoft, Mule and Anypoint the same thing?

No. **Mule** (the Mule runtime) is the engine that runs your applications. **Anypoint Studio** is the desktop tool you build them in. **Anypoint Platform** is the web platform for designing, deploying, securing and monitoring them. **MuleSoft** is the company (owned by Salesforce since 2018) and the everyday name for all of it.

### 6.2 What is a connector, really?

A connector is a **library** you add to your project (it appears in `pom.xml`) that contains a configuration (how to connect: host, credentials) and operations (what to do: select, insert, create, query). It has its own version, separate from the Mule runtime's version. When you upgrade the runtime, you check that each connector version supports it.

### 6.3 If it's drag-and-drop, where is the code?

Every component you drop becomes **XML** in a file under `src/main/mule/`. Studio's canvas is a picture of that XML. Open the **Configuration XML** tab under the canvas and you'll see it. This is what goes into Git, what reviewers read, and what you compare when something changes. Learn to read it early.

### 6.4 Do I need Java?

Not to start. But Mule runs on the **Java Virtual Machine**, so Java shows up anyway: error messages often include Java class names, the runtime needs a Java installation, and the project is built with **Maven**, a Java build tool. Being able to read a Java stack trace and a `pom.xml` is enough for most developer roles.

### 6.5 Is integration always "request in, answer out"?

No. The order example is **synchronous**: the app waits for the answer. The student's Salesforce-to-SAP example is better done **asynchronously**: Salesforce announces "order activated", and Mule picks it up and sends it to SAP in its own time. Nobody waits, and if SAP is down for ten minutes the message waits in a queue instead of being lost. Choosing between the two is one of the first questions in any design. Day 2 shows how the **trigger** of a flow decides this: [Day 2 Deep dive §2](../deep-dive/day02.md#2-the-idea-what-starts-the-flow-decides-what-it-is).

### 6.6 How do I learn a connector I've never used?

The class's advice (docs, then a POC) is right. To make the POC useful:

1. Write down the **one operation** the project needs and the **one question** you must answer (for example "can I fetch 10,000 records in one call?").
2. Read the connector's documentation page for that operation: required fields, limits, which errors it can raise.
3. Build the smallest flow that calls it, and try one success and one failure on purpose (wrong password, missing record).
4. Note the answers and the errors you saw. That note is what you share with the team.

### 6.7 Which certifications exist today?

The class listed MCD Level 1, MCD Level 2, MCIA and MCPA. Since 2024–25 the MuleSoft certifications are run through **Salesforce's Trailhead**, under Salesforce names: **MuleSoft Developer** (the old MCD Level 1), **MuleSoft Developer II** (old Level 2), **MuleSoft Platform Integration Architect** (old MCIA), **MuleSoft Platform Architect** (old MCPA), and a newer **MuleSoft Hyperautomation Developer**. Names, prices and exam content change, so check the Trailhead credential page before you book. For a developer starting out, the first one is the target, as the class said.

## 7. How real projects do it

- **One Mule application per integration or API**, not one big app for everything. Each can then be deployed, scaled and fixed on its own (Day 4 explains why).
- **Design first.** For an API, the request and response are agreed in a specification before anyone builds the flow (Days 3, 4 and 21).
- **Everything in Git.** The XML, the DataWeave files and the property files are committed; builds run from Git through a pipeline, not from someone's laptop.
- **Environment values outside the code.** Hosts, ports and passwords differ between dev, test and prod, so they live in property files per environment (Day 14).
- **A trace ID on every log line.** Mule gives each event a correlation ID. Logging it at each step lets support follow one order through every system.
- **Plan for failure in each call.** Timeouts, retries for temporary faults, and a clear error reply for the caller are part of the design, not an afterthought.

## 8. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **"Systems can call each other over HTTP. Why do we need an integration layer at all?"** Because they disagree on contracts: format, structure, meaning, security and timing. The layer bridges those in one place, controls the order of calls, and handles failures, so each system doesn't have to know every other one.
2. **How many links do 10 systems need point-to-point, and with a hub?** Up to 45 point-to-point (n(n−1)/2), 10 with a hub. The bigger saving is in change: one system's change is absorbed once.
3. **Transformation vs enrichment?** Transformation reshapes data you already have (format, field names, structure). Enrichment adds data: derived fields or data looked up from another system.
4. **How do you enrich in Mule 4?** Call the other system with the operation's Target Variable set, so the result goes into a variable and the payload is untouched, then combine them in DataWeave. (Mule 3's Message Enricher no longer exists.)
5. **Synchronous or asynchronous for "send Salesforce orders to SAP"?** Usually asynchronous: triggered by the order event, buffered in a queue, so a slow or down SAP doesn't block or lose anything.
6. **What does a Database Select return in Mule?** A list of rows as Java maps, not JSON. You choose the output format in DataWeave.
7. **What is in a Mule project besides the flows?** The `pom.xml` (dependencies such as connectors and drivers), `mule-artifact.json`, property files, DataWeave files and tests.

## 9. Try it yourself

1. **Count the links.** A company has CRM, ERP, payments, billing, delivery and a data warehouse, and every system needs data from every other. *Expected:* 15 links point-to-point (6 × 5 / 2), 6 connections through a hub; adding a seventh system adds 6 links point-to-point but only 1 through the hub.
2. **Write the enrichment.** Given `{"firstName": "Asha", "lastName": "Rao", "dob": "1995-03-10"}`, write a DataWeave script that outputs the same object plus `fullName`. *Expected:* `{"firstName": "Asha", "lastName": "Rao", "dob": "1995-03-10", "fullName": "Asha Rao"}`. (Working out `age` from `dob` needs date functions; come back to it after the DataWeave sessions.)
3. **Orchestrate a refund.** On paper, draw the order of calls for "customer cancels an order": check the order status, stop the delivery, refund the payment, update the bill. *Expected:* delivery is stopped **before** the refund, so a parcel isn't sent after the money is returned; and there is a "no" branch when the parcel has already shipped.

## 10. Where to read more

- What was said and shown in class: [super-detailed notes for Day 1](../super-detailed-notes/day01.md).
- The order example step by step: [super-detailed §5](../super-detailed-notes/day01.md#5-technical-example--placing-an-order-in-an-e-commerce-app).
- The demo screens: [super-detailed §8.3](../super-detailed-notes/day01.md#83-steps-shown).
- The 80/20 list of common requirements: [super-detailed §9](../super-detailed-notes/day01.md#9-common-integration-project-requirements--the-8020-principle).
- APIs vs integrations, and what starts a flow: [Day 2 Deep dive](../deep-dive/day02.md).
- Point-to-point, ESB and API-led in depth: [Day 4 Deep dive](../deep-dive/day04.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** extract the Linux download and run `./AnypointStudio` from that folder. The canvas, menus and the Configuration XML tab are the same.
- **MySQL:** on Ubuntu or Debian, `sudo apt install mysql-server`, then `sudo systemctl status mysql` to check it's running. Log in with `sudo mysql` to create a user and database for practice.
- **Table names are case-sensitive on Linux.** MySQL on Linux treats `EMPLOYEES_INFO` and `employees_info` as different tables; on Windows they are the same. Write the name in your query exactly as it was created.
- **Testing without Postman:** `curl -i http://localhost:8081/db` shows the status line, headers and JSON. Postman also runs on Linux if you prefer it.
- **Is port 8081 free?** `ss -ltnp | grep 8081` shows which program holds it.
