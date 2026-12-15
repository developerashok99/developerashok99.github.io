# Day 5 Steps: first Mule app, HTTP Listener → Database Select → JSON

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

What you build: send `{ "empid": 120 }` to `http://localhost:8081/empdetails` and get that employee's row back as JSON.

## 1. Create the database and table (MySQL Workbench)

1. Check the MySQL service is running: Windows → `services.msc` → MySQL → **Running** ([Workbench is not the database](#tip "Workbench is only the screen you type SQL in. The database is a Windows service, and it must be running.")).
2. MySQL Workbench → open your connection → run:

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

The class typed `EMPLOYEE_INFO` once (no S) and got `Error Code: 1146. Table 'mule11.employee_info' doesn't exist`. The [name must match exactly](#tip "Copy the table name from SHOW TABLES; instead of typing it.").

## 2. Create the project

1. Anypoint Studio → **File** → **New** → **Mule Project**.
2. Name: `db-select-demo` → **Finish**.

The flow is created as `db-select-demoFlow`.

## 3. HTTP Listener

1. Mule Palette → **HTTP** → drag **Listener** onto the canvas.
2. **Connector configuration** → **+**:

| Field | Value |
|---|---|
| Protocol | HTTP |
| Host | All Interfaces [0.0.0.0] (default) |
| Port | `8081` |

3. Keep the [default host](#tip "0.0.0.0 listens on every network interface of the machine. localhost also works on your laptop, but only local programs can reach it. CloudHub needs 0.0.0.0."). Click **OK**.
4. Listener **General** → Path: `/empdetails`.

Full address: `http://localhost:8081/empdetails` (protocol, host, port, path).

## 4. First Logger

1. Mule Palette → search **Logger** → drag it after the Listener.
2. Message: `DB select flow started` ([why](#tip "On a real server you cannot attach a debugger. Which Logger lines printed tells you how far a request got.")).

## 5. Database module and configuration

1. Mule Palette → **Add Modules** → drag **Database** into the module list ([not there by default](#tip "A new project has only HTTP and Sockets. Database must be added.")).
2. From **Database**, drag **Select** after the Logger.
3. Select → **Connector configuration** → **+**:

| Field | Value |
|---|---|
| Connection | MySQL Connection |
| JDBC Driver | **Configure** → **Add recommended libraries** |
| Host | `localhost` |
| Port | your MySQL port (default `3306`; the instructor's install used `330`) |
| User | `root` |
| Password | `<your-mysql-password>` |
| Database | `mule11` |

4. A [red mark](#tip "Red next to a field means it is mandatory and still empty or invalid. It turns green when filled.") on a field means it still needs a value.
5. Click **Test Connection** → `Test connection successful` → **OK**.

The class first tried databases `mule3` and `mule4`, then created `mule11` (section 1) and used that.

## 6. The Select query

1. Select → **General** → SQL Query Text:

```sql
select * from EMPLOYEES_INFO where emp_id = :emp_id;
```

2. **Input Parameters** → click **fx** →

```dataweave
{
  "emp_id": payload.empid
}
```

The [`:emp_id`](#tip "A named parameter. Its value comes from the emp_id key in Input Parameters. This is safer than joining payload.empid into the SQL text.") in the query is filled from the `emp_id` key.

3. Drag a **Logger** after the Select. Message: `DB select query executed successfully`.

## 7. Transform Message (Java → JSON)

1. Drag **Transform Message** after the second Logger.
2. Script:

```dataweave
%dw 2.0
output application/json
---
payload
```

3. Drag a **Logger** after it. Message: `DB select process completed successfully`.
4. **Ctrl+S** (Studio builds the project when you save).

Finished flow:

```text
Listener → Logger → Select → Logger → Transform Message → Logger
```

## 8. Run and test in Postman

1. Right-click the project → **Run As** → **Mule Application**. Wait for `DEPLOYED` in the Console.
2. Postman → **+** (new request):

| Field | Value |
|---|---|
| Method | GET |
| URL | `http://localhost:8081/empdetails` |
| Body | raw → JSON |

```json
{ "empid": 120 }
```

3. Click **Send**. Expected `200 OK`:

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

Console, one line per Logger:

```text
INFO  ... DB select flow started
INFO  ... DB select query executed successfully
INFO  ... DB select process completed successfully
```

The result is an [array](#tip "A Select always returns a list of rows, even when only one row matches.") with one object.

The class sent a body with [GET](#tip "It worked because no allowed methods were set on the Listener. A body on GET has no defined meaning in HTTP, so later days send the ID in the URL instead."). POST and DELETE also worked for the same reason.

## 9. Errors the class hit

| What you see | Cause | Fix |
|---|---|---|
| `You called the function 'valueSelector' with these arguments ...` | Request sent with no body | Send `{ "empid": 120 }` as raw JSON |
| `Access denied for user 'root'@'localhost' (using password: YES)` in Test Connection; at runtime `500 Server Error`, Console `DB:CONNECTIVITY`, only the first Logger printed | Wrong password (one digit) | Correct the password → Test Connection |
| Communications link failure | MySQL service stopped | `services.msc` → start MySQL |
| `java.lang.RuntimeException: Attempted to send invalid data through http response`, Postman `500 Server Error` | Transform Message deleted | Put the Transform Message back |

When the connection fails, check in this order: host → port → user → password → database name → [service running](#tip "A wrong password gives access denied. A stopped service gives a different error, because nothing answers at all.").

## 10. Debug step by step

1. Stop the running app (red **Stop** in the Console).
2. Right-click a component (e.g. the Select) → **Add breakpoint**.
3. Right-click the project → **Debug As** → **Mule Application**.
4. Send the Postman request. The flow [stops at the breakpoint](#tip "While paused, Postman is still waiting. Stay too long and it may time out.").
5. **Mule Debugger** tab → **Next processor** to run one component at a time.
6. Watch the **Variables and watches** panel: `attributes` (`HttpRequestAttributes`), `correlationId`, `payload`, `rootId`, `vars` (`size = 0`).

Expected:

- A component not yet run has a dotted line around it.
- After the Select: `payload` is a Java list; expand index `0` to see the row.
- After the Transform Message: the payload's media type is `application/json`.

Right-click the component → **Remove breakpoint** to run straight through again.

## 11. Check network access (shown, not done)

From the machine the app runs on (Windows command prompt):

```bat
telnet <server-ip> <port>
```

Blank screen = connected. "Could not open connection" = ask the network team to open it. [Telnet was not enabled](#tip "The Windows telnet client is off by default. Turn it on in Windows Features first.") on the instructor's machine, so it was not run.

## 12. The finished XML (Configuration XML tab)

Not shown in class; this is what Studio writes for the flow above (your port and password).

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
