# Day 51 Steps: JMS with ActiveMQ (publish, On New Message, acknowledgement modes)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Download ActiveMQ Classic

1. activemq.apache.org → **Download** → **ActiveMQ Classic** (not Artemis).
2. Pick the version that [matches your Java](#tip "Each ActiveMQ line needs a minimum Java. The class's 5.18 line is now end-of-life; the Deep dive tab names a supported one."):

| ActiveMQ | Java |
|---|---|
| 5.16.0 (old, discontinued) | 1.8 |
| **5.18.6** (class) | 11 |
| 6.1.5 | 17 |

3. Windows zip: `apache-activemq-5.18.6-bin.zip` → download → extract.

## 2. Start the broker

1. Extracted folder → `bin` → **`win64`** (64-bit Windows).
2. Double-click **`activemq.bat`**. A console window opens.
3. In the console, look for these lines:

```text
Apache ActiveMQ 5.18.6 ... started
transport connector openwire  ... :61616
Web console available at http://127.0.0.1:8161/
```

Keep the window open while you practise. Note the [openwire port 61616](#tip "This is the port Mule connects to. 8161 is only the web console in the browser.").

## 3. Open the web console and create a queue and a topic

1. Browser → `http://localhost:8161` → **Manage ActiveMQ broker**.
2. Sign in with ActiveMQ's default console login (`admin` / `admin` unless your install changed it).
3. **Queues** → type `q.test` → **Create**.
4. **Topics** → type `t.test` → **Create**. Leave the [ActiveMQ.Advisory topics](#tip "The broker creates these itself. Don't delete them.") alone.

Queue columns to watch:

| Column | Meaning |
|---|---|
| Number of Pending Messages | Waiting to be consumed |
| Number of Consumers | Connected consumers |
| Messages Enqueued | Came in |
| Messages Dequeued | Processed and removed |

## 4. Send a test message from the console

1. `q.test` row → **Send To**.
2. Message body: `testMessage` → **Send**.
3. Expected: pending **1**, enqueued **1**, dequeued **0** (no consumer yet).

Other actions on the row: **Delete** (the queue), **Purge** (its messages), **Pause**.

## 5. Add the JMS connector and its config in Studio

1. Mule Palette → **Add Modules** → **JMS** → drag it into the project.
2. Global Elements → **Create** → **JMS Config**:

| Field | Value |
|---|---|
| Connection | **ActiveMQ Connection** |
| ActiveMQ client library | **Configure…** → **Add recommended libraries** (turns green) |
| Broker / KahaDB libraries | Optional, left out |
| Username / Password | Your broker's login (`<your-broker-user>` / `<your-broker-password>`) |
| Factory configuration → Broker URL | `tcp://localhost:61616` |

3. **Test Connection**.

The [client library](#tip "Like a JDBC driver for a database: the ActiveMQ-specific code behind the generic JMS connector. It is added to pom.xml.") is mandatory. Always fill in the [Broker URL](#tip "Left empty, the connector starts its own in-memory broker inside the app, so your messages never reach the ActiveMQ you started.").

## 6. Flow 1: publish to the queue

1. **HTTP Listener** → path `/publish`, port `8081`.
2. A **Transform Message** with a small JSON message (the class's text wasn't recorded; this one is for practice):

```dataweave
%dw 2.0
output application/json
---
{ message: "hello from Mule" }
```

3. Drag **JMS → Publish** after it:

| Field | Value |
|---|---|
| Connector configuration | `JMS_Config` |
| Destination | `q.test` |
| Destination type | **QUEUE** |
| Message → Body | `#[payload]` |
| User Properties | Optional, left empty |

4. Run the app. Postman: **GET** `http://localhost:8081/publish`.
5. Expected: the console shows `q.test` with **1 pending message**.

[Exact names matter](#tip "ActiveMQ creates any queue you publish to, so a typo silently makes a new queue. Anypoint MQ answers 'destination not found' instead."). In class `q.test` had gone after a restart and the publish created it again.

The payload after Publish [stays the same](#tip "Publish does not overwrite the payload.").

## 7. Flow 2: consume with On New Message

1. New flow → drag **JMS → On New Message** into the **Source** area ([named Listener](#tip "Some Studio versions call it Listener. Same source. Publish and Consume can't go in the source area; they are processors.") in some versions).

| Field | Value |
|---|---|
| Connector configuration | `JMS_Config` |
| Destination | `q.test` |
| Consumer type | **Queue consumer** |
| Reconnection | **Forever** |

2. Add a **Logger** → `#[payload]`.
3. Send a message (Postman `/publish` or the console's **Send To**). Expected: logged at once; enqueued and dequeued both go up.

Class gotcha: the consumer flow listened on `q.consumer` while the publish went to `q.test`, so nothing was consumed. Check both names match.

## 8. Watch the acknowledgement with a breakpoint

1. Put a breakpoint on the Logger in Flow 2 → **Debug** the project.
2. Send a message. While stopped, the console counters [don't change](#tip "The message was delivered but not acknowledged yet. With AUTO the ack comes when the whole flow succeeds.").
3. Resume. Enqueued and dequeued both go up.

## 9. Acknowledgement modes

On New Message → **Acknowledgement mode** dropdown:

| Mode | Message is acknowledged (dequeued) |
|---|---|
| **AUTO** (default) | When the whole flow succeeds |
| **IMMEDIATE** | As soon as it's received |
| **DUPS_OK** | Like AUTO, duplicates possible |
| **MANUAL** | When the **Ack** operation runs |

## 10. Manual acknowledgement with Ack

1. On New Message → Acknowledgement mode: **MANUAL**.
2. Drag **JMS → Ack** near the end of the flow → Ack id:

```dataweave
#[attributes.ackId]
```

3. Debug and send a message. Expected: the message stays **pending** until Ack runs.

## 11. The consumed message is a String: `read` and `write`

1. In the consumer flow, check the type in a Logger or the debugger:

```dataweave
#[typeOf(payload)]
```

In class it was **String**, holding JSON.

2. Turn it into JSON in a **Transform Message**:

```dataweave
%dw 2.0
output application/json
---
read(payload, "application/json")
```

If `typeOf` already gives **Object**, you don't need `read`.

3. Try both in the **DataWeave Playground** (the class's exact script wasn't recorded; this one is for practice):

```dataweave
%dw 2.0
output application/json
var s = write({message: "hello"}, "application/json")   // object → String
---
read(s, "application/json").message                     // String → Object → field
```

`s.message` does [not work](#tip "After write, s is plain text. read turns it back into an Object so .message works.") on the string.

## 12. Consume, Publish Consume and topics

**Consume** (a processor):

1. A flow with an HTTP Listener → **JMS → Consume** → destination `q.test`.
2. Publish a JSON message (employee ID, name, designation in class). It stays **pending** until the flow with Consume is triggered.
3. Trigger it. In class the message was [dequeued at once](#tip "Consume only offers IMMEDIATE and MANUAL. Use MANUAL and Ack later if it must survive a failure.").

**Publish Consume**: Listener path `/publishConsume` → **JMS → Publish Consume** with a destination. Postman showed `{"message": "message published successfully"}` after it [waited for the reply](#tip "Publish Consume is synchronous: it publishes and waits. Publish is asynchronous."). Left as homework: try it yourself.

**Topics**: same steps with `t.test`:

1. Publish → Destination `t.test`, Destination type **TOPIC**.
2. On New Message → Consumer type **Topic consumer**, destination `t.test`.

## 13. VM connector (same operations, one app only)

**Add Modules** → **VM**: Publish, Consume, Publish Consume, **Listener** (same as On New Message). Use it only between flows of the [same application](#tip "VM queues live inside one app. Between apps, use a broker like ActiveMQ or Anypoint MQ."). Shown, not built.

## 14. The finished XML (key parts)

```xml
<jms:config name="JMS_Config">
  <jms:active-mq-connection username="${jms.user}" password="${jms.password}">
    <jms:factory-configuration brokerUrl="tcp://localhost:61616"/>
  </jms:active-mq-connection>
</jms:config>

<flow name="publish-flow">
  <http:listener config-ref="HTTP_Listener_config" path="/publish"/>
  <jms:publish config-ref="JMS_Config" destination="q.test" destinationType="QUEUE">
    <jms:message>
      <jms:body>#[payload]</jms:body>
    </jms:message>
  </jms:publish>
</flow>

<flow name="consume-flow">
  <jms:listener config-ref="JMS_Config" destination="q.test" ackMode="MANUAL">
    <jms:consumer-type>
      <jms:queue-consumer/>
    </jms:consumer-type>
  </jms:listener>
  <logger level="INFO" message="#[payload]"/>
  <jms:ack ackId="#[attributes.ackId]"/>
</flow>
```
