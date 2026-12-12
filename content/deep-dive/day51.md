# Day 51 Deep dive: JMS, ActiveMQ and acknowledgements, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the drawings, the ActiveMQ console, the Studio screens and the demo. This page explains the topic: **why** a broker changes how systems fail, **who gets a message** on a queue and on a topic, and **what each acknowledgement mode does when your flow fails**. It also covers what the class didn't: running ActiveMQ on Linux, redelivery and dead-letter queues, a list of failures with their fixes, and how real projects do it. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day51.md).

## 1. The problem in one minute

An order is created in Salesforce and must reach SAP. The simple design: your Mule app receives the order and calls SAP over HTTP straight away.

Now SAP goes down for a two-hour maintenance window on a Saturday night. Every order in those two hours fails. Your app returns errors to Salesforce, someone has to find the failed orders in the logs, and someone has to resend them by hand. If SAP is merely slow, Salesforce waits on your app, and your app waits on SAP.

Put a **broker** between them and the story changes. The receiving app writes the order to a queue and answers "accepted" in a few milliseconds. A second app reads from the queue and creates the order in SAP. When SAP is down, the orders **wait in the queue**. When SAP comes back, the consumer works through the backlog. Nobody resends anything.

That is all the two words from class mean:

- **Asynchronous:** the sender doesn't wait for the receiver to finish.
- **Decoupled:** the sender doesn't know who the receiver is, or whether it is up right now. Either side can be restarted, scaled or replaced without the other noticing.

The price you pay: the sender no longer knows when, or whether, the work succeeded. Everything else on this page (acknowledgements, redelivery, dead-letter queues) exists to get that certainty back.

## 2. The idea that makes everything else make sense

A broker keeps a message **until someone acknowledges it**. Receiving a message and acknowledging it are two separate events, and the time between them is where every reliability question lives.

```mermaid
flowchart TD
  Pub[Producer publishes] --> Q[Broker stores message]
  Q --> Del[Delivered to consumer]
  Del --> Flow[Your flow runs]
  Flow --> Ok{Flow succeeded?}
  Ok -->|yes| Ack[Ack: message removed]
  Ok -->|no| Re[Redelivered later]
  Re --> DLQ[Too many tries: DLQ]
```

What follows from it:

- **"Dequeued" in the console means acknowledged, not just read.** In class, with a breakpoint in the consumer flow, the counters didn't move until the flow finished. The message had been delivered, but the broker was still holding it in case the flow failed.
- **The acknowledgement mode decides where the "ack" box sits.** Early (IMMEDIATE), after the flow (AUTO), or wherever you put the Ack operation (MANUAL). §4 goes through them.
- **A message can arrive more than once.** If your flow creates the SAP order and then crashes before the ack, the broker delivers the message again and the order is created twice. Brokers give you "at least once", not "exactly once". Real consumers are written to be safe when they see the same message twice (§8).
- **Messages that keep failing must go somewhere.** Otherwise one bad message is retried forever and blocks or slows everything behind it. That somewhere is the **dead-letter queue (DLQ)**, the "failed messages" box on the class drawing.

## 3. Queue or topic: who gets the message

The class rule is right: a queue is one-to-one, a topic is one-to-many. Two details make it accurate enough for real work.

### 3.1 A queue with several consumers

"One-to-one" means **each message goes to exactly one consumer**, not that a queue can only have one consumer. If three apps (or three CloudHub workers of the same app) listen on `q.orders`, the broker hands each message to one of them. That is how you scale a consumer: add workers, and the queue spreads the load.

Mule's On New Message source does this inside one app too: it opens **4 consumers** by default (the *Number of consumers* setting). So even one app processes up to four messages at once, and **the order of processing isn't guaranteed**. If order matters (all updates to one customer in sequence), set the number of consumers to 1, or ask the broker team about message groups.

### 3.2 A topic only reaches the subscribers who are listening

A topic copies each message to **every subscriber connected at that moment**. A subscriber that is down when the message is published never sees it. That is the opposite of a queue, which keeps the message until someone takes it.

If a subscriber must not miss messages while it is down, it needs a **durable subscription**: the broker keeps a copy for that named subscriber until it comes back. In Mule's topic consumer settings that is **Durable** plus a **Subscription name**. Both are off by default.

So in the new-employee design from class ([super-detailed §6](../super-detailed-notes/day51.md#6-design-exercise--new-employee-to-three-departments)), each department's consumer must be durable. Otherwise a payroll API that is being redeployed at 10:02 silently misses the employee published at 10:02. An alternative many teams prefer: publish to the topic once, and have the broker forward a copy into **one queue per department**. Each department then reads an ordinary queue, with all the queue guarantees. (In ActiveMQ these are called *virtual topics*; ask your broker team what they use.)

### 3.3 A topic in a cluster

If your consumer app runs on two CloudHub workers or two cluster nodes, a non-durable topic subscriber on each node gets its **own copy**, so the message is processed twice. For topic listeners in a cluster, keep the listener's **Primary node only** setting on, so only one node subscribes. Queues don't have this problem: the broker gives each message to one consumer.

## 4. Acknowledgement modes, by what happens on failure

The class explained when each mode acknowledges. The more useful question is **what happens to the message when your flow fails**. MuleSoft's JMS connector documentation answers it like this:

### AUTO (the default)

- *When it acks:* after the flow completes successfully.
- *If the flow fails:* no ack, so the broker **redelivers** the message.
- *Use for:* almost everything. It is the safe default.

### IMMEDIATE

- *When it acks:* as soon as the message is received, before your flow does anything.
- *If the flow fails:* the message is **already gone**. It isn't redelivered. MuleSoft's docs say you need your own logic (for example, publishing to a DLQ yourself in the error handler) to avoid losing it.
- *Use for:* messages you can afford to lose, such as log lines or metrics, where speed matters more than every single message.

### DUPS_OK

- *When it acks:* like AUTO, only on success, but the acknowledgement may be sent lazily.
- *If the flow fails:* redelivered, like AUTO. The difference is that a message can be **redelivered even after it was processed**, if the ack hadn't reached the broker yet.
- *Use for:* consumers that already handle duplicates (§8), where a little extra throughput is worth it.

### MANUAL

- *When it acks:* only when your flow runs the **Ack** operation with `#[attributes.ackId]`.
- *If the flow fails:* the broker **doesn't redeliver on its own**. You run the **Recover session** operation in the error handler (with the same ack ID) to tell the broker "give me these messages again". This is the operation the class skipped as unknown; it is the other half of MANUAL.
- *Use for:* long flows where "success" isn't the end of the flow, for example acknowledging only after the SAP response is confirmed, then doing some logging that shouldn't decide the message's fate.

### The trap: On Error Continue in an AUTO listener

With AUTO, "the flow failed" means **the error left the flow**. If your error handler is **On Error Continue**, the flow counts as successful, the message is acknowledged, and it disappears, even though SAP was never called. With **On Error Propagate**, the error leaves the flow, there is no ack, and the message comes back. So, in a JMS listener flow:

- Use **On Error Propagate** for errors worth retrying (SAP down, timeout).
- Use **On Error Continue** only for errors where retrying is pointless (the message itself is invalid), and **publish the message to an error queue first**, so it isn't lost.

### The Consume operation is different

The **Consume** operation (a processor, not a source) only offers IMMEDIATE and MANUAL. There is no "after the flow" for it, because Consume isn't the start of a flow. That is why the class saw the message dequeued as soon as Consume ran. If you need the message to survive a failure later in the flow, use MANUAL and Ack at the end.

## 5. Redelivery and the dead-letter queue

When a message isn't acknowledged, the broker tries it again. How often, and how far apart, is the **redelivery policy**. After the last try, ActiveMQ moves the message to a dead-letter queue, by default one shared queue called **`ActiveMQ.DLQ`**.

Where you set it:

- In Mule, on the **ActiveMQ connection factory** in the JMS config: *Max redelivery*, *Initial redelivery delay* and *Redelivery delay* (milliseconds). MuleSoft's reference says the max-redelivery field on the general config and on the listener has no effect; use the connection factory's. Check its default for your connector version and **set it explicitly**, for example 5 tries, 10 seconds apart.
- On the broker, the broker team can give each queue its **own** DLQ (for example `DLQ.q.orders`) instead of the shared one. That makes it obvious which app's messages failed.

Two things to know about DLQs:

- **ActiveMQ doesn't dead-letter non-persistent messages by default.** A non-persistent message that runs out of tries is dropped. And MuleSoft's reference lists **Persistent delivery = false** as the JMS config's default, so a Mule Publish you didn't configure sends non-persistent messages. Turn *Persistent delivery* on (in the JMS config's producer settings, or on the Publish) for anything that matters (§7.3).
- **A DLQ is only useful if someone looks at it.** Real projects alert on "DLQ depth above zero" and have a way to move fixed messages back to the main queue. The ActiveMQ console can move or copy a message from one queue to another.

## 6. Build it, with a check after each step

The class steps are in [super-detailed §9–14](../super-detailed-notes/day51.md#9-installing-and-starting-activemq). Here they are with what you should see, assuming ActiveMQ already runs (see **On Linux** at the bottom).

### Step 1: the broker and a queue

Open `http://localhost:8161/admin/`, sign in, go to **Queues**, create `q.test`.

**You should see:** `q.test` with 0 pending, 0 consumers, 0 enqueued, 0 dequeued. Use **Send To** to send one test message. Pending and enqueued become 1. That proves the broker works before Mule is involved.

### Step 2: the JMS config in Studio

Add Modules → **JMS**. In the JMS config choose **ActiveMQ Connection**, add the **ActiveMQ client** library (Configure → Add recommended libraries), and set the broker URL to `tcp://localhost:61616`.

```xml
<jms:config name="JMS_Config">
  <jms:active-mq-connection username="admin" password="admin">
    <jms:factory-configuration brokerUrl="tcp://localhost:61616" />
  </jms:active-mq-connection>
</jms:config>
```

**Why the library?** The JMS connector speaks the generic JMS API. The ActiveMQ client JAR is the ActiveMQ-specific code that implements it, the way a JDBC driver does for a database. Without it, the config can't be created.

**You should see:** **Test Connection** succeeds. If it fails, check the broker first (`ss -ltn | grep 61616`), then the URL.

**Set the broker URL; it has a default.** If you leave the factory configuration empty, the connector uses `vm://localhost?broker.persistent=false&broker.useJmx=false`, which means an **embedded in-memory broker inside your app**, not the ActiveMQ you started. Depending on the libraries you added, the connection either fails or appears to work while your messages never reach the real broker and the console stays at zero. If the console shows no consumer while your app is running, check the URL first.

### Step 3: publish

A listener on `/publish` and a **Publish** to destination `q.test`, type Queue, with a small JSON body.

**You should see:** in the console, `q.test` pending goes up by one per request. The payload after Publish is unchanged: Publish doesn't replace it.

### Step 4: consume with On New Message

A second flow with **On New Message** on `q.test` (consumer type Queue) and a Logger.

**You should see:** *Number of consumers* for `q.test` becomes 4 (the default; see §3.1). Each new message is logged, and enqueued and dequeued rise together.

### Step 5: watch an ack happen

Put a breakpoint in the consumer flow and send a message.

**You should see:** the console doesn't change while you're stopped at the breakpoint. Resume, and dequeued goes up. That's AUTO: ack after success.

Now make the flow fail: add a **Raise Error** after the Logger and send one message.

**You should see:** the Logger prints the same message more than once (redelivery), then it stops. The message ends up in `ActiveMQ.DLQ` in the console, or is retried for as long as your redelivery policy allows. This one experiment teaches more about JMS than any table.

### Step 6: read the body

The class's consumed message arrived as a String holding JSON. `read(payload, "application/json")` turns it into an object. A more permanent fix is to say what the body is when you publish: the Publish operation's message has a **Content-Type** field, sent along as a message property, so a Mule consumer can see JSON without the `read`. If the consumer side is a non-Mule app that sends plain text, `read` remains the tool.

## 7. The doubts you will have

### 7.1 Why not just insert into a database table and poll it?

You can, and some projects do. But you then build what the broker gives you for free: marking rows as taken so two pollers don't grab the same one, retrying failures, moving bad rows aside, cleaning up old rows, and pushing new rows to consumers without a polling delay. A broker is a database specialised for exactly that.

### 7.2 How long does a message stay in a queue?

Until it is acknowledged, unless it has an **expiry**. A JMS message's time-to-live is 0 (never expires) unless the producer sets one, and the broker team can set limits. The "7–10 days" from class was that project's policy, not a JMS rule. Ask your broker team what retention applies.

### 7.3 Does a message survive an ActiveMQ restart?

A **persistent** message does: ActiveMQ writes it to its message store (KahaDB, in the `data/` folder) before confirming the publish. A **non-persistent** message lives in memory and is lost. Plain JMS makes messages persistent by default, but **Mule's JMS config does not**: MuleSoft's reference lists *Persistent delivery* as `false` by default. So for business messages, switch it on:

```xml
<jms:config name="JMS_Config">
  <jms:active-mq-connection> ... </jms:active-mq-connection>
  <jms:producer-config persistentDelivery="true" />
</jms:config>
```

The console's own **Send To** form has its own "persistent delivery" tick box, which is why a message sent from the console can behave differently from one Mule sent.

### 7.4 ActiveMQ created my queue automatically. Is that good?

It is convenient in development and dangerous in production. A typo like `q.oders` creates a new queue that nobody reads, and your messages pile up there while the real consumer sits idle. Production brokers often switch auto-creation off, or the broker team creates queues up front. Keep queue names in your property files, the same in producer and consumer.

### 7.5 Publish Consume makes JMS synchronous again. Why would I want that?

For request-reply over a broker: the caller is behind a firewall and can only reach the broker, or the replying system is a JMS service. Publish Consume publishes with a "reply to" address and waits (up to a timeout) for the answer on it. You lose the "sender doesn't wait" benefit, so use it only when the other side only speaks JMS.

### 7.6 Is Kafka a JMS broker?

No. Kafka is a distributed log with its own client API, not an implementation of JMS. Messages stay in Kafka for a retention period whether or not they were read, and each consumer group tracks its own position. MuleSoft has a separate Kafka connector for it. The concepts (producer, consumer, topic) overlap, the guarantees don't. RabbitMQ is reached from Mule through an AMQP connector, as the class's article showed.

### 7.7 VM or a broker?

VM queues live **inside one Mule application** (or one cluster). They're good for splitting one app's work into an asynchronous part. Across applications, use a broker. On CloudHub 2.0 and Runtime Fabric the VM connector still works, but **persistent VM queues aren't available** there; MuleSoft suggests Anypoint MQ where you relied on them. That is the precise version of the class's "they're discontinuing it in CloudHub 2.0".

### 7.8 Which ActiveMQ should I install?

ActiveMQ comes in two products: **Classic** (the one used in class, the most common) and **Artemis** (the newer engine). For Classic, pick a **supported** release line that matches your Java: the 5.19 line needs Java 11 or later, the 6.x lines need Java 17 or later. The class's 5.18 line is now end-of-life. For learning with Mule, 5.19 is the easy choice: it uses the same `javax.jms` API as the client library Studio adds. If your company runs 6.x, talk to the broker over the same `tcp://…:61616` OpenWire port, and check MuleSoft's connector compatibility notes for the client version.

## 8. Duplicates: making the consumer safe to repeat

Since every mode except IMMEDIATE can deliver a message twice, a real consumer is **idempotent**: processing the same message twice has the same effect as once. Three common ways:

1. **Upsert instead of insert.** Create-or-update the SAP order by its order number. The second delivery updates the order with the same values.
2. **Remember what you processed.** Mule's **Idempotent Message Validator** stores an ID (for example the order number, or `attributes.headers.messageId`) in an object store and raises `MULE:DUPLICATE_MESSAGE` the second time. Day 52 and 53 explain object stores.
3. **Check before acting.** Query the target first. Simple, but there is a race if two consumers get the same message at once.

## 9. When it breaks

**Test Connection fails, or the app logs that it can't connect to `tcp://localhost:61616`**
- *Why:* ActiveMQ isn't running, it's on another host, or a firewall blocks 61616
- *Fix:* `ss -ltn | grep 61616` on the broker machine; check `data/activemq.log`; check the host in the URL

**The app deploys, but the console never shows a consumer or any messages**
- *Why:* No broker URL, so the connector started its own embedded in-memory broker; or a different queue name (the class's `q.test` vs `q.consumer`)
- *Fix:* Set the broker URL explicitly; compare destination names character by character

**Messages pile up in a queue nobody reads**
- *Why:* A typo in the producer's queue name, which ActiveMQ created automatically
- *Fix:* Put queue names in property files; delete the stray queue after moving its messages

**The same message is processed again and again, then stops**
- *Why:* The flow fails, no ack, the broker redelivers until the redelivery limit, then dead-letters it
- *Fix:* Look in `ActiveMQ.DLQ`; fix the cause; make the consumer idempotent (§8)

**A message vanished after an error**
- *Why:* IMMEDIATE mode, or On Error Continue in an AUTO listener, acknowledged it
- *Fix:* Use AUTO with On Error Propagate for retryable errors; publish to an error queue before swallowing an error

**With MANUAL, messages stay "pending" and the consumer stops getting new ones**
- *Why:* The Ack operation never ran on some path (an early error, a Choice branch without Ack). Once enough messages are unacknowledged, the broker stops sending the consumer more (ActiveMQ's prefetch limit)
- *Fix:* Make sure every path ends in Ack or Recover session

**A topic subscriber missed messages**
- *Why:* It wasn't connected when they were published, and the subscription isn't durable
- *Fix:* Durable subscription with a fixed subscription name, or topic-to-queue forwarding (§3.2)

**Each topic message is processed twice on CloudHub**
- *Why:* Two workers, two subscribers
- *Fix:* Primary node only on the topic listener, or use a queue

**The payload is a String with JSON inside, and `payload.message` returns nothing useful**
- *Why:* The message had no JSON content type, so Mule sees text
- *Fix:* `read(payload, "application/json")`, or set the content type when publishing

**Old messages from yesterday's tests are consumed the moment the app starts**
- *Why:* Messages were still waiting in the broker (persistent ones even survive a broker restart)
- *Fix:* **Purge** the queue in the console before a clean test

## 10. How real projects do it

### What you get from the broker team

The class list was right: broker URL, username and password, queue and topic names. Add three more questions: the **redelivery policy and DLQ name** for your queues, whether **auto-creation** is allowed, and whether the connection uses **TLS** (a URL like `ssl://broker.company.com:61617` and a truststore). Put all of it in your property files, with the password encrypted (Day 14).

### Naming

Names that say what's inside and who owns it, for example `orders.sap.create.q` and `employee.created.t`, or the team's own pattern. Never the same name for a queue and a topic. Keep the names in properties, not typed into each operation.

### Failover

Production brokers run as a pair or a cluster. ActiveMQ's client accepts a failover URL, for example `failover:(tcp://mq1:61616,tcp://mq2:61616)`, and reconnects to the surviving broker by itself. For the listener, the class's **reconnect forever** setting is right: a source should keep trying until the broker is back.

### Choosing the ack mode

AUTO with On Error Propagate is the right starting point for business messages. MANUAL when you need to control exactly when the ack happens. IMMEDIATE only for messages you can lose. DUPS_OK rarely.

### CloudHub 1.0, CloudHub 2.0 and on-prem

- **ActiveMQ or another company broker:** works from any deployment target, as long as the app can reach the broker's host and port. From CloudHub this usually needs a VPN or private network to the company's data centre, and that is often the hardest part of the project.
- **Anypoint MQ:** MuleSoft's broker, which runs as a MuleSoft-hosted cloud service with its own licence. The class said on-premises apps can't use it. More precisely, the broker itself only exists in MuleSoft's cloud; whether an app on your own servers may connect to it is a question of licence and network access, so check with your MuleSoft account team before designing around it.
- **VM queues:** inside one app only; no persistent VM queues on CloudHub 2.0 and Runtime Fabric.

## 11. Interview corner

These go beyond the nine questions in the super-detailed notes:

1. **A queue has three consumers. How many get each message?** One. Queues load-balance; topics copy.
2. **What is a durable subscription?** A named topic subscription the broker keeps while the subscriber is offline, so it receives the messages it missed.
3. **What happens to a message if the flow fails in AUTO mode? In IMMEDIATE?** AUTO: not acknowledged, so redelivered. IMMEDIATE: already acknowledged, so it is lost unless your error handler saves it.
4. **What is a DLQ, and when does a message land there?** A dead-letter queue. A message goes there after the redelivery limit is used up. In ActiveMQ the default is the shared `ActiveMQ.DLQ`.
5. **How do you handle duplicate messages?** Make the consumer idempotent: upsert by a business key, or the Idempotent Message Validator with an object store.
6. **On Error Continue vs On Error Propagate in a JMS listener flow?** Continue ends the flow as successful, so the message is acknowledged and gone. Propagate fails the flow, so the message is redelivered.
7. **What does Recover session do?** In MANUAL mode, it asks the broker to redeliver the session's unacknowledged messages. Used in an error handler.
8. **Persistent vs non-persistent delivery?** Persistent messages are written to the broker's store and survive a broker restart; non-persistent ones live in memory. Plain JMS defaults to persistent, but Mule's JMS config defaults *Persistent delivery* to false, so set it.

## 12. Try it yourself

1. **Load-balancing on a queue.** Run two copies of a consumer: deploy your app, and a second small app listening on the same queue with a different Logger text. Send 10 messages from the console. *Expected:* each message is logged by exactly one app; together they log all 10.
2. **See redelivery and the DLQ.** In the AUTO listener, add Raise Error after the Logger. Set *Max redelivery* to 2 on the ActiveMQ connection factory. Send one message. *Expected:* the Logger prints it a few times (first delivery plus the redeliveries), then `ActiveMQ.DLQ` shows 1 message. Turn on *Persistent delivery* first (§7.3): a non-persistent message is dropped instead of dead-lettered. Change the error handler to On Error Continue and repeat. *Expected:* logged once, no DLQ message, the message is simply gone.
3. **Durable vs non-durable topic.** Subscribe to `t.test` with a non-durable topic consumer, stop the app, publish 3 messages from the console, start the app. *Expected:* nothing is logged. Repeat with Durable on and a subscription name (start the app once first so the subscription exists). *Expected:* the 3 messages are logged when the app comes back.

## 13. Where to read more

- The concepts and drawings from class: [super-detailed §2–8](../super-detailed-notes/day51.md#2-what-is-jms).
- The console, columns and actions: [super-detailed §9.1](../super-detailed-notes/day51.md#91-the-web-console).
- The JMS config screens: [super-detailed §10.1](../super-detailed-notes/day51.md#101-jms-config).
- The class's ack-mode demo: [super-detailed §13](../super-detailed-notes/day51.md#13-on-new-message-and-acknowledgement-modes).
- VM and Anypoint MQ: [super-detailed §15](../super-detailed-notes/day51.md#15-vm-connector-vs-anypoint-mq--activemq).
- Object stores, which the Idempotent Message Validator uses: [Day 52 Deep dive](../deep-dive/day52.md#2-the-idea-that-makes-everything-else-make-sense).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Java first:** `java -version` must show 11 or later for ActiveMQ 5.19, 17 or later for 6.x. If it is missing: `sudo apt install openjdk-17-jre-headless` (17 runs both). ActiveMQ's start script also uses `JAVA_HOME` if it is set, so make sure that points at the same Java.
- **Download and extract:** get the Unix archive, `apache-activemq-<version>-bin.tar.gz`, from the ActiveMQ Classic download page, then `tar xzf apache-activemq-<version>-bin.tar.gz` and `cd apache-activemq-<version>`. There is no `win64` folder to pick; the script is `bin/activemq`.
- **Start and stop:** `bin/activemq start` runs it in the background, with its log in `data/activemq.log` (`tail -f data/activemq.log` shows the same startup lines the class saw in the console window). `bin/activemq console` runs it in the foreground instead, and Ctrl+C stops it. `bin/activemq stop` stops the background one.
- **Check the ports:** `ss -ltnp | grep -E '61616|8161'` should show Java listening on **61616** (OpenWire, the broker URL Mule uses) and **8161** (the web console). "Address already in use" in the log means another broker or program already has the port; `ss -ltnp | grep 61616` shows which.
- **Web console:** `http://localhost:8161/admin/`, admin/admin by default. Recent versions bind the console to `127.0.0.1` only (the `host` in `conf/jetty.xml`), so it doesn't open from another machine until that is changed. Change the default password in `conf/jetty-realm.properties` before exposing it anywhere.
- **Broker settings:** queues to create at start-up, redelivery and DLQ policies and transport ports live in `conf/activemq.xml`. Messages are stored under `data/kahadb`; deleting that folder while the broker is stopped wipes every queue's messages.
- **Not as root:** run it as your own user from a folder you own (for example `~/apps/apache-activemq-<version>`), so the `data/` folder is writable without `sudo`.
