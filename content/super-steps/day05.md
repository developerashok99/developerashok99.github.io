# Day 5 Super steps: first Mule app, HTTP Listener → Database Select → JSON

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

What you build: send `{ "empid": 120 }` to `http://localhost:8081/empdetails` and get that employee's row back as JSON.

## 1. Create the database and table (MySQL Workbench)

1. Check the MySQL service is running: press **Windows+R**, type `services.msc`, **Enter**. The **Services** window lists every Windows service by name. Find the MySQL one (its name may carry the version number) and look at its **Status** column: it should say **Running**. If it is empty, right-click the row → **Start** ([Workbench is not the database](#tip "Workbench is only the screen you type SQL in. The database is a Windows service, and it must be running.")).
2. Open **MySQL Workbench**. Its home screen shows your saved connections as tiles; click yours and enter the password if asked. A query tab opens: type in the large editor area, then run with the lightning-bolt button in the editor's own toolbar. Results show in a grid under the editor; messages and errors in the output list at the bottom.

```sql
CREATE DATABASE `mule11`;
USE `mule11`;

CREATE TABLE `EMPLOYEES_INFO` (
  `emp_id`          int          NOT NULL,
  `emp_name`        varchar(255) DEFAULT NULL,
  `emp_status`      varchar(20)  NOT NULL,
  `emp_salary`      double       DEFAULT NULL,
  `emp_designation` varchar(50)  DEFAULT NULL,
  PRIMARY KEY (`emp_id`)
);

INSERT INTO EMPLOYEES_INFO VALUES (120, 'ravi',   'true', 80000,  'software engineer');
INSERT INTO EMPLOYEES_INFO VALUES (104, 'Dinesh', 'true', 100000, 'Seniorsoftware engineer');
INSERT INTO EMPLOYEES_INFO VALUES (101, 'Hari',   'true', null,   'software engineer');

SELECT * FROM EMPLOYEES_INFO;
```

What you see: the last `SELECT` fills the result grid with three rows (120 ravi, 104 Dinesh, 101 Hari), one column per table column.

The class typed `EMPLOYEE_INFO` once (no S) and got `Error Code: 1146. Table 'mule11.employee_info' doesn't exist`. The [name must match exactly](#tip "Copy the table name from SHOW TABLES; instead of typing it.").

## 2. Create the project

1. Anypoint Studio → menu bar → **File** → **New** → **Mule Project** (or **Shift+Alt+N**). A window opens.
2. Name: `db-select-demo` → **Finish**.

What you see: `db-select-demo` appears in **Project Explorer** (left), and its empty canvas opens in the middle with a tab named after the project's XML file along the top. The flow is created as `db-select-demoFlow` when you drop the first component.

## 3. HTTP Listener

1. **Mule Palette** (right) → left column → click **HTTP**. The right column shows **Listener** and **Request**. Drag **Listener** onto the empty canvas. A flow box appears with a blue title bar `db-select-demoFlow`; the Listener sits at its top left, and a folded **Error handling** section is at the bottom of the box.
2. Click the Listener. Bottom panel → **Mule Properties** → **General** → **Connector configuration** → click the **+** beside it. A window opens with a **General** tab:

| Field | Value |
|---|---|
| Protocol | HTTP |
| Host | All Interfaces [0.0.0.0] (default) |
| Port | `8081` |

3. Keep the [default host](#tip "0.0.0.0 listens on every network interface of the machine. localhost also works on your laptop, but only local programs can reach it. CloudHub needs 0.0.0.0."). Click **OK**. The window closes and **Connector configuration** now shows `HTTP_Listener_config`.
4. Same **General** tab of the Listener → **Path**: `/empdetails`.

Full address: `http://localhost:8081/empdetails` (protocol, host, port, path).

## 4. First Logger

1. **Mule Palette** → **Search in palette** box (top) → type `Logger`. Drag **Logger** onto the canvas, right of the Listener. An arrow joins them.
2. Click the Logger → **Mule Properties** → **General** → **Message**: `DB select flow started` ([why](#tip "On a real server you cannot attach a debugger. Which Logger lines printed tells you how far a request got.")).

## 5. Database module and configuration

1. **Mule Palette** → left column → **Add Modules**. The right column lists the modules you can add. Drag **Database** into the left column ([not there by default](#tip "A new project has only HTTP and Sockets. Database must be added.")). **Database** now shows in the left column as its own group.
2. Left column → click **Database**. The right column lists its operations. Drag **Select** onto the canvas, right of the Logger.
3. Click the Select → **Mule Properties** → **General** → **Connector configuration** → **+**. A window opens:

| Field | Value |
|---|---|
| Connection | MySQL Connection |
| JDBC Driver | **Configure** → **Add recommended libraries** |
| Host | `localhost` |
| Port | your MySQL port (default `3306`; the instructor's install used `330`) |
| User | `root` |
| Password | `<your-mysql-password>` |
| Database | `mule11` |

4. A [red mark](#tip "Red next to a field means it is mandatory and still empty or invalid. It turns green when filled.") on a field means it still needs a value. Fill them until none is red.
5. Click **Test Connection** (in the same window). A message box says `Test connection successful` → **OK**, then **OK** to close the window. **Connector configuration** now shows `Database_Config`.

The class first tried databases `mule3` and `mule4`, then created `mule11` (section 1) and used that.

## 6. The Select query

1. With the Select clicked → **Mule Properties** → **General** → **SQL Query Text** box:

```sql
select * from EMPLOYEES_INFO where emp_id = :emp_id;
```

2. Lower in the same tab → **Input Parameters** → click **fx** so it turns on → type:

```dataweave
{
  "emp_id": payload.empid
}
```

The [`:emp_id`](#tip "A named parameter. Its value comes from the emp_id key in Input Parameters. This is safer than joining payload.empid into the SQL text.") in the query is filled from the `emp_id` key.

3. **Mule Palette** → **Core** → **Logger** (under Components). Drag it right of the Select. **Message**: `DB select query executed successfully`.

## 7. Transform Message (Java → JSON)

1. **Mule Palette** → **Core** → under **Components** → drag **Transform Message** right of the second Logger.
2. Click it. The bottom panel shows three columns: **Input** (left), the mapping lines (middle) and the **Output** script (right). Replace the script with:

```dataweave
%dw 2.0
output application/json
---
payload
```

3. **Mule Palette** → **Core** → **Logger**. Drag it right of the Transform Message. **Message**: `DB select process completed successfully`.
4. **Ctrl+S** (Studio builds the project when you save).

Finished flow, as the canvas shows it left to right:

```text
Listener → Logger → Select → Logger → Transform Message → Logger
```

## 8. Run and test in Postman

1. **Project Explorer** (left) → right-click `db-select-demo` → **Run As** → **Mule Application**. The **Console** tab (bottom panel) fills with lines; wait for `DEPLOYED`.
2. Postman → **+** at the end of the row of request tabs (top) for a new request:

| Field | Value |
|---|---|
| Method | GET |
| URL | `http://localhost:8081/empdetails` |
| Body | raw → JSON |

   Method: dropdown left of the address bar. URL: the address bar. Body: under the address bar → **Body** tab → **raw** → **JSON** (dropdown at the right end of that row). Type:

```json
{ "empid": 120 }
```

3. Click **Send** (blue button, right of the address bar). The response appears in the lower half of Postman, with `200 OK` at its top right:

```json
[
  {
    "emp_salary": 80000.0,
    "emp_status": "true",
    "emp_name": "ravi",
    "emp_designation": "software engineer",
    "emp_id": 120
  }
]
```

Studio **Console**, one line per Logger:

```text
INFO  ... DB select flow started
INFO  ... DB select query executed successfully
INFO  ... DB select process completed successfully
```

The result is an [array](#tip "A Select always returns a list of rows, even when only one row matches.") with one object.

The class sent a body with [GET](#tip "It worked because no allowed methods were set on the Listener. A body on GET has no defined meaning in HTTP, so later days send the ID in the URL instead."). POST and DELETE also worked for the same reason.

## 9. Errors the class hit

Where each shows: Postman's response area, Studio's **Console**, or the message box after **Test Connection**.

| What you see | Cause | Fix |
|---|---|---|
| `You called the function 'valueSelector' with these arguments ...` | Request sent with no body | Send `{ "empid": 120 }` as raw JSON |
| `Access denied for user 'root'@'localhost' (using password: YES)` in Test Connection; at runtime `500 Server Error`, Console `DB:CONNECTIVITY`, only the first Logger printed | Wrong password (one digit) | Correct the password → Test Connection |
| Communications link failure | MySQL service stopped | `services.msc` → start MySQL |
| `java.lang.RuntimeException: Attempted to send invalid data through http response`, Postman `500 Server Error` | Transform Message deleted | Put the Transform Message back |

When the connection fails, check in this order: host → port → user → password → database name → [service running](#tip "A wrong password gives access denied. A stopped service gives a different error, because nothing answers at all."). To change a value: under the canvas → **Global Elements** tab → `Database_Config` → **Edit**.

## 10. Debug step by step

1. Stop the running app: red **Stop** in the **Console** tab (bottom panel).
2. On the canvas, right-click a component (e.g. the Select) → **Add breakpoint**.
3. **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the Console.
4. Send the Postman request. The flow [stops at the breakpoint](#tip "While paused, Postman is still waiting. Stay too long and it may time out."): Postman keeps waiting for the response.
5. Bottom panel → **Mule Debugger** tab → **Next processor** to run one component at a time.
6. Watch the **Variables and watches** area of the Mule Debugger tab: `attributes` (`HttpRequestAttributes`), `correlationId`, `payload`, `rootId`, `vars` (`size = 0`). Click the arrow beside an entry to expand it.

Expected:

- A component not yet run has a dotted line around it on the canvas.
- After the Select: `payload` is a Java list; expand index `0` to see the row.
- After the Transform Message: the payload's media type is `application/json`.
- Each Logger's line appears in the **Console** as it runs.

Right-click the component → **Remove breakpoint** to run straight through again.

## 11. Check network access (shown, not done)

From the machine the app runs on (Windows command prompt: **Windows+R** → `cmd` → **Enter**):

```bat
telnet <server-ip> <port>
```

Blank screen = connected. "Could not open connection" = ask the network team to open it. [Telnet was not enabled](#tip "The Windows telnet client is off by default. Turn it on in Windows Features first.") on the instructor's machine, so it was not run.

## 12. The finished XML (Configuration XML tab)

Not shown in class; this is what Studio writes for the flow above (your port and password). To see yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="0.0.0.0" port="8081"/>
</http:listener-config>

<db:config name="Database_Config">
  <db:my-sql-connection host="localhost" port="3306" user="root" password="your-mysql-password" database="mule11"/>
</db:config>

<flow name="db-select-demoFlow">
  <http:listener config-ref="HTTP_Listener_config" path="/empdetails"/>
  <logger level="INFO" message="DB select flow started"/>
  <db:select config-ref="Database_Config">
    <db:sql><![CDATA[select * from EMPLOYEES_INFO where emp_id = :emp_id;]]></db:sql>
    <db:input-parameters><![CDATA[#[{
  "emp_id": payload.empid
}]]]></db:input-parameters>
  </db:select>
  <logger level="INFO" message="DB select query executed successfully"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/json
---
payload]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <logger level="INFO" message="DB select process completed successfully"/>
</flow>
```
