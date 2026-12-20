# Day 51 Super steps: JMS with ActiveMQ (publish, On New Message, acknowledgement modes)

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

Today you also use two other windows:

- **The ActiveMQ console window**: a black command window that opens when you start the broker. It keeps printing log lines; leave it open.
- **The ActiveMQ web console** in your browser (`http://localhost:8161`): a page with a row of links along the top, including **Queues** and **Topics**. Each of those pages has a box to type a name and a **Create** button, and below it a table with one row per queue or topic.

## 1. Download ActiveMQ Classic

1. In your browser, open activemq.apache.org → click **Download** → choose **ActiveMQ Classic** (not Artemis). A page with the Classic releases opens.
2. Pick the version that [matches your Java](#tip "Each ActiveMQ line needs a minimum Java. The class's 5.18 line is now end-of-life; the Deep dive tab names a supported one."):

| ActiveMQ | Java |
|---|---|
| 5.16.0 (old, discontinued) | 1.8 |
| **5.18.6** (class) | 11 |
| 6.1.5 | 17 |

3. On that version's page, click the Windows zip: `apache-activemq-5.18.6-bin.zip`. When it has downloaded, right-click it in your Downloads folder → extract. You get a folder `apache-activemq-5.18.6`.

## 2. Start the broker

1. Open the extracted folder → open `bin` → open **`win64`** (64-bit Windows).
2. Double-click **`activemq.bat`**. A black console window opens and starts printing lines.
3. Wait until the printing slows down, then look for these lines:

```text
Apache ActiveMQ 5.18.6 ... started
transport connector openwire  ... :61616
Web console available at http://127.0.0.1:8161/
```

Keep this window open while you practise (closing it stops the broker). Note the [openwire port 61616](#tip "This is the port Mule connects to. 8161 is only the web console in the browser.").

## 3. Open the web console and create a queue and a topic

1. Browser → address bar: `http://localhost:8161`. A welcome page opens → click **Manage ActiveMQ broker**.
2. The browser asks for a username and password. Sign in with ActiveMQ's default console login (`admin` / `admin` unless your install changed it). The broker's home page opens (broker name **localhost**, version 5.18.6, uptime).
3. Click **Queues** in the links along the top. In the name box type `q.test` → click **Create**. A row `q.test` appears in the table below, with all its numbers at 0.
4. Click **Topics** along the top → type `t.test` → **Create**. A row `t.test` appears. You also see rows named **ActiveMQ.Advisory…**: leave the [ActiveMQ.Advisory topics](#tip "The broker creates these itself. Don't delete them.") alone.

Queue columns to watch (the column headings of the Queues table):

| Column | Meaning |
|---|---|
| Number of Pending Messages | Waiting to be consumed |
| Number of Consumers | Connected consumers |
| Messages Enqueued | Came in |
| Messages Dequeued | Processed and removed |

## 4. Send a test message from the console

1. **Queues** page → the `q.test` row → at the right end of the row, click **Send To**. A **Send a JMS Message** form opens (destination, Queue or Topic, correlation ID, persistent delivery, message body).
2. In the message body box type `testMessage` → click **Send**. You land back on the Queues page.
3. Expected in the `q.test` row: pending **1**, enqueued **1**, dequeued **0** (no consumer yet).

Other actions at the right end of the same row: **Delete** (the queue), **Purge** (its messages), **Pause**.

## 5. Add the JMS connector and its config in Studio

1. **Mule Palette** (right) → left column → **Add Modules**. Find **JMS** in the right column → drag it into your project (onto the canvas). A new **JMS** group appears in the palette's left column; click it to see its operations (Publish, Consume, On New Message, Publish Consume, Ack…).
2. Under the canvas, click the **Global Elements** tab → **Create**. A window lists element types; type `JMS` in its filter box → pick **JMS Config** → **OK**. The JMS Config window opens. Fill it in:

| Field | Value |
|---|---|
| Connection | **ActiveMQ Connection** |
| ActiveMQ client library | **Configure…** → **Add recommended libraries** (turns green) |
| Broker / KahaDB libraries | Optional, left out |
| Username / Password | Your broker's login (`<your-broker-user>` / `<your-broker-password>`) |
| Factory configuration → Broker URL | `tcp://localhost:61616` |

3. Click **Test Connection** (bottom of the window). A small window says the connection succeeded → **OK** → **OK** to close the config. `JMS_Config` now shows in the Global Elements list.

The [client library](#tip "Like a JDBC driver for a database: the ActiveMQ-specific code behind the generic JMS connector. It is added to pom.xml.") is mandatory. Always fill in the [Broker URL](#tip "Left empty, the connector starts its own in-memory broker inside the app, so your messages never reach the ActiveMQ you started.").

## 6. Flow 1: publish to the queue

1. Click the **Message Flow** tab (under the canvas) to go back to the canvas. **Mule Palette** → **HTTP** → drag **Listener** onto the empty canvas. A new flow box appears with the Listener in its **Source** area. Click it → **Mule Properties** → **General** → path `/publish`, port `8081` (in the connector configuration).
2. **Mule Palette** → **Core** → **Transform Message** → drag it to the right of the Listener. Click it and, in the script on the right of the bottom panel, put a small JSON message (the class's text wasn't recorded; this one is for practice):

```dataweave
%dw 2.0
output application/json
---
{ message: "hello from Mule" }
```

3. **Mule Palette** → **JMS** → drag **Publish** to the right of the Transform Message. Click it → **Mule Properties**:

| Field | Value |
|---|---|
| Connector configuration | `JMS_Config` |
| Destination | `q.test` |
| Destination type | **QUEUE** |
| Message → Body | `#[payload]` |
| User Properties | Optional, left empty |

4. **Ctrl+S**. Run the app: **Project Explorer** (left) → right-click the project → **Run As** → **Mule Application**. Wait for `DEPLOYED` in the **Console** tab. Postman: method **GET**, address bar `http://localhost:8081/publish` → **Send**.
5. Expected: refresh the web console's **Queues** page. The `q.test` row shows **1 pending message**.

[Exact names matter](#tip "ActiveMQ creates any queue you publish to, so a typo silently makes a new queue. Anypoint MQ answers 'destination not found' instead."). In class `q.test` had gone after a restart and the publish created it again (a new `q.test` row appeared on the Queues page).

The payload after Publish [stays the same](#tip "Publish does not overwrite the payload.").

## 7. Flow 2: consume with On New Message

1. **Mule Palette** → **JMS** → drag **On New Message** onto an empty part of the canvas, below Flow 1. A second flow box appears with it in the **Source** area ([named Listener](#tip "Some Studio versions call it Listener. Same source. Publish and Consume can't go in the source area; they are processors.") in some versions). Click it → **Mule Properties**:

| Field | Value |
|---|---|
| Connector configuration | `JMS_Config` |
| Destination | `q.test` |
| Consumer type | **Queue consumer** |
| Reconnection | **Forever** |

2. **Mule Palette** → **Core** → **Logger** → drag it to the right of On New Message. **Message**: **fx** on → `payload`, so the field shows `#[payload]`.
3. **Ctrl+S** and wait for `DEPLOYED`. Send a message (Postman `/publish` or the web console's **Send To**). Expected: the **Console** tab in Studio prints the message at once; on the Queues page, enqueued and dequeued both go up, and **Number of Consumers** for `q.test` shows 1.

Class gotcha: the consumer flow listened on `q.consumer` while the publish went to `q.test`, so nothing was consumed. Check both names match.

## 8. Watch the acknowledgement with a breakpoint

1. On the canvas, right-click the Logger in Flow 2 → **Add breakpoint**. A red dot appears on the Logger. **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Studio may ask to switch to its debug layout; accept. Wait for `DEPLOYED`.
2. Send a message. Studio stops at the Logger (it is highlighted) and the **Mule Debugger** tab shows the payload. While stopped, refresh the Queues page: the counters [don't change](#tip "The message was delivered but not acknowledged yet. With AUTO the ack comes when the whole flow succeeds.").
3. Click **Resume** (**F8**). Refresh the Queues page: enqueued and dequeued both go up.

## 9. Acknowledgement modes

Click **On New Message** → **Mule Properties** → **Acknowledgement mode** dropdown. It lists four modes:

| Mode | Message is acknowledged (dequeued) |
|---|---|
| **AUTO** (default) | When the whole flow succeeds |
| **IMMEDIATE** | As soon as it's received |
| **DUPS_OK** | Like AUTO, duplicates possible |
| **MANUAL** | When the **Ack** operation runs |

## 10. Manual acknowledgement with Ack

1. Click **On New Message** → **Acknowledgement mode**: **MANUAL**.
2. **Mule Palette** → **JMS** → drag **Ack** near the end of the flow (after the Logger). Click it → **Ack id**: **fx** on →

```dataweave
#[attributes.ackId]
```

3. **Ctrl+S**, debug and send a message. While Studio is stopped before the Ack, the Queues page shows the message still **pending**. Resume past the Ack, refresh: it is dequeued.

## 11. The consumed message is a String: `read` and `write`

1. In the consumer flow, click the Logger → **Message**: **fx** on → check the type (or look at the payload in the **Mule Debugger** tab):

```dataweave
#[typeOf(payload)]
```

In class the Console printed **String**, holding JSON.

2. Turn it into JSON in a **Transform Message** (**Mule Palette** → **Core** → drag it after the Logger) → script on the right:

```dataweave
%dw 2.0
output application/json
---
read(payload, "application/json")
```

If `typeOf` already gives **Object**, you don't need `read`.

3. Try both in the **DataWeave Playground** in your browser (script on the left, output on the right; the class's exact script wasn't recorded; this one is for practice):

```dataweave
%dw 2.0
output application/json
var s = write({message: "hello"}, "application/json")   // object → String
---
read(s, "application/json").message                     // String → Object → field
```

The output side shows `"hello"`. `s.message` does [not work](#tip "After write, s is plain text. read turns it back into an Object so .message works.") on the string.

## 12. Consume, Publish Consume and topics

**Consume** (a processor, so it goes after a source, not in the Source area):

1. A new flow: **HTTP** → **Listener** in the Source area → **Mule Palette** → **JMS** → drag **Consume** after it → **Mule Properties** → destination `q.test`.
2. Publish a JSON message (employee ID, name, designation in class). On the Queues page it stays **pending** until the flow with Consume is triggered.
3. Trigger it (call its Listener path from Postman). Refresh the Queues page: in class the message was [dequeued at once](#tip "Consume only offers IMMEDIATE and MANUAL. Use MANUAL and Ack later if it must survive a failure.").

**Publish Consume**: Listener path `/publishConsume` → **JMS → Publish Consume** with a destination. Postman's response area showed `{"message": "message published successfully"}` after it [waited for the reply](#tip "Publish Consume is synchronous: it publishes and waits. Publish is asynchronous."). Left as homework: try it yourself.

**Topics**: same steps with `t.test` (watch its row on the web console's **Topics** page):

1. Click Publish → **Mule Properties** → Destination `t.test`, Destination type **TOPIC**.
2. Click On New Message → Consumer type **Topic consumer**, destination `t.test`.

## 13. VM connector (same operations, one app only)

**Mule Palette** → **Add Modules** → **VM**. Its group lists Publish, Consume, Publish Consume, **Listener** (same as On New Message). Use it only between flows of the [same application](#tip "VM queues live inside one app. Between apps, use a broker like ActiveMQ or Anypoint MQ."). Shown, not built.

## 14. The finished XML (key parts)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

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
