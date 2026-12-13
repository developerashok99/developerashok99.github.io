# Day 5 Deep dive: your first API, from Listener to database and back, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every screen, value and demo error. This page explains what is going on underneath. For each step it says **why** it is needed, **what you see when it works**, and **what breaks if you skip it**. It also covers what the class only touched: what the Listener's host really means, which port to use on CloudHub, why input parameters stop SQL injection, and why a Select always gives you a list. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day05.md).

## 1. The problem in one minute

A mobile app needs an employee's details. The details sit in a MySQL table. The mobile app cannot talk to MySQL: it speaks HTTP and JSON, while the database speaks its own protocol and is reached through a Java driver (JDBC). Opening the database to the internet so the app could log in directly would be a security disaster, and every app would have to know table names, passwords and SQL.

So you put a small Mule application in between. It does four jobs:

1. **Waits for HTTP requests** at an address (host, port, path).
2. **Turns the request into a query**, using the ID the caller sent.
3. **Runs the query** with credentials only the Mule app knows.
4. **Turns the rows into JSON** and sends them back.

That is the whole of Day 5. Each of the four jobs has one component, and each component has one way it typically breaks. If you know which job a component does, you can usually guess from the symptom which one failed.

## 2. The idea that makes everything else make sense

A request goes **in through one door and out through the same door**. The HTTP Listener is both the entrance and the exit of the flow. Everything in between only changes the data that the Listener will eventually send back.

```mermaid
flowchart TD
  PM[Postman sends request] --> L["Listener at :8081/empdetails"]
  L --> Ev[Body becomes payload]
  Ev --> Q["Select with :emp_id"]
  Q --> Rows[List of rows in Java]
  Rows --> T[Transform to JSON]
  T --> Back[Listener sends response]
```

What follows from it:

- **The response is whatever the payload is at the end.** You never "send" a response yourself. The Listener takes the final payload and writes it as the HTTP body. If the final payload is something HTTP can't carry (a Java list), the response fails, which is exactly what happened when the Transform Message was deleted in class ([super-detailed §13.3](../super-detailed-notes/day05.md#133-experiment--remove-transform-message)).
- **An error anywhere skips the rest.** If the Select fails, the Transform and the last Logger never run. The flow jumps to error handling, and the Listener sends an error response instead (a 500 by default). That is why the loggers worked as a progress bar in class: the last one that printed tells you how far the request got.
- **Each component replaces the payload with its own result.** After the Select, the request body is gone; the payload is now the rows. Day 7 is built on this, so notice it now.

## 3. Build it, with a check after each step

The class built the flow in six steps ([super-detailed §4–10](../super-detailed-notes/day05.md#4-step-1--create-the-project)). Here they are again, each with why and what you should see.

### Step 1: the Listener, and what "host" really means

The Listener configuration asks for a **host** and a **port**. The port is easy: it is the number your app answers on. The host is more subtle, and the class explanation ("the host is where the app is deployed") needs one correction.

**The Listener's host is not the server's address. It is which network interfaces on this machine the app listens on.** A machine has several: the loopback interface (`127.0.0.1`, also called `localhost`), which only the machine itself can reach, and one or more real network cards with addresses such as `192.168.1.20` or `10.1.25.50`.

- **`0.0.0.0` (All Interfaces, the default)** means "listen on every interface". Postman on your laptop reaches it through `localhost`, and a colleague on the same network can reach it through your laptop's real IP, if no firewall blocks them.
- **`localhost` / `127.0.0.1`** means "listen on loopback only". Only programs on your own machine can call it. MuleSoft's HTTP Listener documentation recommends this for local testing because nothing outside your machine can reach the app.
- **A specific IP** like `10.1.25.50` means "listen only on that network card". This is rare; only use it when a server has several networks and the app must be reachable on just one.

So when the app moves to a real server you usually **keep `0.0.0.0`**; you do not type the server's IP into the Listener. Callers use the server's IP or DNS name in their URL; the Listener just accepts what arrives.

**On CloudHub this is not optional.** MuleSoft's CloudHub networking guides say apps must listen on host `0.0.0.0`. An app bound to `localhost` there deploys but can't be reached through the load balancer.

**You should see:** after deploy, the console shows the app as `DEPLOYED`, and the URL `http://localhost:8081/empdetails` answers.

### Step 2: the port, and why 8081 is not just a habit

A port can be held by **one listening program at a time** per interface. MySQL already holds its port (3306 by default; 330 on the instructor's machine), so the Listener picks another. The class used 8081, which is the Studio default.

The number matters more once you deploy:

- **CloudHub 1.0** gives your app two reserved properties: `${http.port}` is set to `8081` and `${https.port}` to `8082`. The shared load balancer forwards the public ports 80 and 443 to them. Apps behind a **dedicated load balancer** use `${http.private.port}` and `${https.private.port}`, which are 8091 and 8092 and can't be changed ([Day 17 §9.5](../super-detailed-notes/day17.md#95-ports-cloudhub-10)).
- **CloudHub 2.0** tells your app to listen on `${http.port}`, and MuleSoft allocates the value. Callers come in through the platform's ingress on the standard HTTPS port 443 (and, in private spaces, optionally port 80). You never put 443 in your Listener.
- **Your own server** can use any free port the network team agrees to open.

That's why real projects write the port as a property, not a number: `port="${http.port}"`. Locally the property file says `8081`; on CloudHub the platform fills it in. Day 14 shows how.

### Step 3: the path

The path `/empdetails` is the third part of the address. Host and port bring the request to your app; the path picks **which Listener inside the app** gets it. One app can have many flows, each with a Listener on the same port and a different path.

**You should see:** a request to the wrong path gets `404 Not Found` with the body `No listener for endpoint: /empdetails1` (as seen in class on Day 6). That 404 comes from the Mule runtime itself, which proves the host and port were right and only the path was wrong. A useful clue when you debug.

### Step 4: the Logger, used as a progress bar

The class placed three Loggers: "flow started", "query executed", "process completed". In Studio you could also use the debugger, but on a server you only have the log file. Three lines tell you, for any request, whether it arrived, whether the database answered, and whether the response was built.

Two habits make loggers useful later:

- **Say what happened, not just where.** "Query executed, 1 row" is better than "step 2". In a few days you'll be able to write `#["Query returned $(sizeOf(payload)) rows"]`.
- **Never log passwords, card numbers or whole personal records.** Log files are read by more people than the database is.

### Step 5: the Database configuration

The Database module is not in a new project; you add it from the palette (Add Modules). Then you fill in a connection. Each field has a reason:

- **Connection type (MySQL Connection):** picks how the JDBC URL is built. Behind it, Mule produces a URL like the one you saw in the class error: `jdbc:mysql://localhost:330/mule11`.
- **JDBC driver:** the Java library that actually speaks MySQL's protocol. "Add recommended libraries" downloads it and adds it to your project's `pom.xml`, so it travels with the app when you deploy. Without a driver, nothing can connect.
- **Host and port:** where MySQL is listening. On your laptop that's `localhost`; in a company the database team gives you a host name or IP and a port.
- **User and password:** a database user. In class this was `root`. In real projects never use `root`; ask for a user that can only do what the app needs (Section 7).
- **Database:** which database (schema) on that server to use.

**You should see:** Test Connection says "Test connection successful". This proves host, port, user, password and database name are right, from Studio's point of view. It does **not** prove the table exists or that your query is correct; those are only checked when a request runs.

### Step 6: the Select, with an input parameter

The query uses a **named parameter**:

```sql
select * from EMPLOYEES_INFO where emp_id = :emp_id
```

and fills it from the Input Parameters field:

```dataweave
{ "emp_id": payload.empid }
```

The class called this "best practice" and left the reasons for later. Here they are now, because this is one of the most asked database questions in interviews.

**What really happens with `:emp_id`.** Mule sends the SQL text to MySQL **with a placeholder still in it**, and then sends the value separately. MySQL compiles the query first and only then plugs the value in, **as data**. The value can never change the shape of the query, whatever characters it contains.

**What happens if you build the SQL as text instead.** Suppose you wrote the value straight into the query, so the SQL text is built from the request:

```dataweave
#["select * from EMPLOYEES_INFO where emp_id = $(payload.empid)"]
```

A caller who sends `{"empid": "0 OR 1=1"}` turns your query into `... where emp_id = 0 OR 1=1`, and gets every employee back. With worse input they could add other commands. That is **SQL injection**. MuleSoft's *Select* page for the Database Connector says input parameters make the query immune to it, and tells you not to write expressions like `#[payload]` directly into the SQL text.

Two more reasons input parameters win:

- **Types are handled for you.** A number stays a number, a string is quoted correctly, a name like `O'Brien` doesn't break the SQL.
- **The database can reuse the compiled query**, because the text is the same for every ID.

One limit to know: MuleSoft's docs say input parameters can only be used for values in a `WHERE` clause. You can't use `:table` for a table name. If a table or column name must change at run time, you build that part as text, and then you must check it against a fixed list of allowed names yourself.

**You should see:** with body `{"empid": 120}`, one row for Ravi. With `{"empid": 999}`, `200 OK` and `[]`. An empty result is not an error (Section 4.3).

### Step 7: Transform Message, Java to JSON

The Select's result is a **Java list of maps**: one map per row, column name to value. The Transform script `output application/json` with body `payload` converts it to JSON text. Nothing is renamed; the keys stay the column names (`emp_id`, `emp_salary` and so on). Renaming them to `empId` is a design decision you will make later with DataWeave.

**You should see:** in the debugger, after the Transform runs, the payload's media type changes to `application/json` ([super-detailed §13.2](../super-detailed-notes/day05.md#132-how)). In Postman, a JSON array with one object.

Look closely at the JSON in class ([super-detailed: successful response](../super-detailed-notes/day05.md#successful-response)):

- `"emp_status": "true"`: a **string**, not a boolean, because the column is `varchar(20)`. The database type decides the JSON type. (Day 6 explains why `"true"` and `true` are different.)
- `"emp_salary": 80000.0`: the column is `double`, so the number has a decimal part even though you inserted `80000`.
- For Hari (`101`), whose salary is `null` in the table, the JSON has `"emp_salary": null`. Nulls pass through as JSON `null`.

## 4. The doubts you will have

### 4.1 Why does a Select return a list when I asked for one ID?

Because the database doesn't know your query can only match one row. A `SELECT` returns **a result set**: zero, one or many rows. The Database connector hands you that as a list every time, so your flow always has the same shape to deal with. Even though `emp_id` is the primary key, the connector won't guess.

If the consumer wants a single object instead of an array, you pick the first item in DataWeave: `payload[0]`. Then decide what to do when there is no row (Day 30 does exactly this: [Day 30 §7–8](../super-detailed-notes/day30.md#7-get--select-query)).

### 4.2 Does the Select load the whole table into memory?

No. MuleSoft's docs say streaming is **always enabled** for Select: rows are fetched from the database in chunks as the flow reads them, not all at once. The result is also **repeatable**, so a Logger and a Transform can both read it without the second one finding it empty.

For a one-row lookup this doesn't matter. For a query that can return 500,000 rows it matters a lot. Two settings in the Select's Advanced tab help: **Max rows** caps how many rows come back at all, and **Fetch size** sets how many rows come per round trip to the database (the docs note that drivers handle fetch size differently). The real fix for huge results is still to not ask for them: filter and paginate (Day 10).

### 4.3 No employee with that ID. Why `200 OK` and `[]`, not `404`?

Because nothing failed. The query ran, and the correct answer was "no rows". Mule doesn't invent a 404 for you. Whether "no such employee" should be a 404 or a 200 with an empty list is a design decision (a single-resource URL like `/employees/999` usually returns 404; a search usually returns 200 and `[]`). The class makes that decision on [Day 30 §8](../super-detailed-notes/day30.md#8-employee-not-found--success-not-error).

### 4.4 Why must I add a JDBC driver? Isn't Mule already "connected to databases"?

The Database connector knows how to run queries **through JDBC**, Java's standard database interface. It doesn't know how to speak to any particular database. Each vendor ships its own driver (MySQL Connector/J, Oracle's driver, Microsoft's driver for SQL Server). The driver is what turns "run this query" into MySQL's network protocol. That's why the driver is a separate dependency you choose per project.

### 4.5 The class sent a body with GET, and it worked. So is it fine?

It worked because nothing in the Listener checks the method (no **allowed methods** set), and Mule reads whatever body arrives. But the HTTP standard (RFC 9110) says a body on a GET request **has no defined meaning**, can't change what the request means, and may make some servers or proxies reject the request outright. A client should not send one. In practice:

- Some proxies, gateways and load balancers drop the body of a GET, so the API works from Postman on your laptop and fails behind the company gateway.
- Many HTTP clients and libraries won't send a body with GET at all. Mule's own HTTP Request operation, by default, doesn't send one either (Day 11).
- Caches assume GET can be repeated and its answer reused, which assumes the URL alone describes the request.

So for "fetch employee 120", the standard shape is `GET /employees/120` (URI parameter) or `GET /employees?empid=120` (query parameter). Day 6 explains both, and Day 7 shows how to read them.

**Restricting the method** is one field on the Listener: set allowed methods to `GET`, and Mule rejects other methods with `405 Method Not Allowed`. In a full API, APIkit does this for you from the RAML.

### 4.6 Why did Studio say "Test connection successful" but the request still failed?

Test Connection only opens a connection. It doesn't run your SQL. A wrong table name, a wrong column, or a bad parameter only shows up when the query runs. The table-name typo the instructor made in Workbench (`EMPLOYEE_INFO`) would show up the same way inside Mule: connection fine, query fails.

### 4.7 Does `telnet` "blank screen" really mean the database is reachable?

It means **a TCP connection to that host and port succeeded**: the network path is open and something is listening. It doesn't prove the something is MySQL, or that your user and password work. It's the right first check because it separates network problems (the network team's job) from credential problems (the database team's job). If telnet connects but Test Connection fails with "Access denied", the network is fine and the problem is the login.

### 4.8 When the app moves to CloudHub, will it still find a database at `localhost`?

No. `localhost` always means "this machine". On CloudHub, "this machine" is a MuleSoft worker or replica in a cloud region, and there's no MySQL on it. You need the database's real host, and a network path from CloudHub to it (for a company database, usually a VPC or private space connected to the company network, and firewall rules on the database side). The class drawing with the Mumbai data centre is exactly this ([detailed notes §5](../detailed-notes/day05.md#5-local-dev-vs-real-deployment--why-localhost-isnt-always-the-answer)).

## 5. When it breaks

**`You called the function 'valueSelector' with these arguments` (no body sent)**
- *Why:* The flow reads `payload.empid`, but the payload isn't a JSON object, so there's nothing to select `empid` from. The same thing can happen if the body is sent but Postman's raw type is Text instead of JSON, because Mule then doesn't know to read it as JSON.
- *Fix:* Send the JSON body with Content-Type `application/json` (Postman's raw → JSON does this). Better design: take the ID from the URL instead (Day 7).

**Test Connection or the request fails with `Access denied for user 'root'@'localhost' (using password: YES)`; the console shows `DB:CONNECTIVITY`**
- *Why:* MySQL was reached, and it rejected the login. Wrong password (the class case), wrong user, or the user isn't allowed to connect from this host.
- *Fix:* Check user and password; log in with the same values in Workbench or the `mysql` client to prove them. `(using password: YES)` only means a password was sent, not that it was right.

**A "communications link failure" instead of access denied**
- *Why:* Nothing answered at that host and port: MySQL is stopped, the port is wrong, or a firewall drops the connection.
- *Fix:* Start the MySQL service, check the port it really uses, and test the path with `telnet` (or `nc` on Linux; see the bottom of this page).

**`Error Code: 1146. Table 'mule11.employee_info' doesn't exist`**
- *Why:* A typo in the table name, or the right name with the wrong case on a Linux MySQL server (see On Linux).
- *Fix:* Copy the table name exactly from `SHOW TABLES;`.

**The configuration names a database that doesn't exist (the class tried `mule3` and `mule4` first)**
- *Why:* The database (schema) name in the connection isn't on that server.
- *Fix:* `SHOW DATABASES;` and use the exact name, or create it.

**`java.lang.RuntimeException: Attempted to send invalid data through http response`, and Postman gets a 500**
- *Why:* The final payload is still the Java list from the Select. The Listener can only send text or bytes.
- *Fix:* Put a Transform Message with `output application/json` before the end of the flow.

**`404 Not Found` with `No listener for endpoint: /...`**
- *Why:* Host and port were right, but no Listener in the running app has that path. Often a typo, or a different app is the one running on that port (Day 7's Hello World mix-up).
- *Fix:* Compare the path in Postman with the Listener's path, character by character. Paths are case-sensitive.

**Postman: `connect ECONNREFUSED 127.0.0.1:8081`**
- *Why:* Nothing is listening on that port at all: the app isn't deployed yet, failed to deploy, or is restarting.
- *Fix:* Wait for `DEPLOYED` in the console, or read the console for the deploy error.

**The deploy fails saying the address is already in use**
- *Why:* Another program already holds the port: an older run of the same app, another app, or MySQL itself if you picked its port.
- *Fix:* Stop the other app, or pick a free port. On Linux, `ss -ltnp | grep 8081` shows who has it.

**`200 OK` and `[]`**
- *Why:* No row matched. Not an error.
- *Fix:* Check the ID exists; decide whether your API should answer 404 instead (Section 4.3).

## 6. Run, Debug, and what the debugger actually shows

**Run** deploys the app to the Mule runtime that ships inside Studio and lets requests flow through without stopping. **Debug** deploys it the same way, but Studio also attaches a debugger, so a breakpoint can pause a request in the middle of the flow.

What you can do while paused that you can't do from logs:

- **See the whole event**, not just what you chose to log: payload, attributes and variables ([super-detailed §13.2](../super-detailed-notes/day05.md#132-how)).
- **See types and media types**: whether the payload is a Java list or JSON text. This is how you confirm the Transform did its job.
- **Try expressions** against the live data (the evaluate-expression button), which is the fastest way to learn DataWeave selectors (Day 7 uses it heavily).

Two things to remember about breakpoints:

- **The caller is waiting while you're paused.** If you stay on a breakpoint too long, Postman (or any real client) may time out even though the flow later finishes. That is normal during debugging and says nothing about production speed.
- **Debug is a local tool.** You can't attach Studio's debugger to an app on CloudHub. In deployed environments, logs (and monitoring) are what you have. That's why the Logger habit from Step 4 matters.

## 7. How real projects do it

### Who gives you the database details

The database team creates a **dedicated user for the application**, with only the rights it needs. An app that only reads employees gets `SELECT` on that one schema, nothing else. If the app is ever tricked into running other SQL, the database itself refuses. A real request to the DB team names the schema, the tables, and the operations (read, insert, update) the app needs.

### Nothing environment-specific in the flow

Host, port, database name, user and password differ between dev, test and production. They go into property files, and the password is encrypted ([Day 14 Deep dive](../deep-dive/day14.md#1-the-problem-in-one-minute)). The class typed them straight into the configuration because it was the first app; nobody does that at work.

### The Listener: `0.0.0.0` and a port property

```xml
<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="0.0.0.0" port="${http.port}" />
</http:listener-config>
```

The same app then works on your laptop (property file says 8081), on CloudHub 1.0 (8081 set by the platform), and on CloudHub 2.0 (value allocated by the platform).

### Network access is a ticket, not a setting

On-premises, between two servers, or from CloudHub to a company data centre: someone has to open the firewall for that exact source, destination and port. Plan for it at the start of a project. The class estimate of one or two days is optimistic in large companies, where it needs an approval.

### Queries

- Always input parameters, never values joined into the SQL text.
- Select only the columns you need (`select emp_id, emp_name ...`) instead of `select *`, so a new column added to the table later (say, a bank account number) doesn't leak into your API's response by accident.
- Put a **Max rows** limit on any query whose result size you don't control.

### The response shape is designed first

The class said it while recovering from the "invalid data" error: the request format, the response format and the error format are agreed **before** coding. In a real API they're in the RAML specification, and the Transform builds exactly that shape: field names in the agreed style (`empId`, not `emp_id`), types as agreed (`"status": true` as a boolean, not the string the table holds).

## 8. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **What's the difference between Listener host `0.0.0.0` and `localhost`?** `0.0.0.0` listens on every network interface of the machine; `localhost` listens only on loopback, so only local programs can call it. CloudHub requires `0.0.0.0`.
2. **Which port does a Mule app listen on in CloudHub?** CloudHub 1.0: `${http.port}` (8081) and `${https.port}` (8082); 8091/8092 behind a dedicated load balancer. CloudHub 2.0: `${http.port}`, allocated by the platform. External callers use 80/443.
3. **How does Mule protect you from SQL injection?** Named input parameters (`:emp_id`): the value is sent separately and bound as data, so it can't change the query. Writing `#[...]` into the SQL text throws that protection away.
4. **Can you use an input parameter for a table name?** No. Parameters only work for values in the `WHERE` clause. Dynamic table or column names must be built into the text, and you must validate them yourself.
5. **What does a Database Select return, and is it loaded all at once?** A list of rows (each a map of column to value), even for one match. It is streamed in chunks and repeatable; Max rows and Fetch size control size and chunking.
6. **Your Select finds nothing. What does the client get by default?** `200 OK` with an empty array. A 404 only happens if you code it.
7. **Is it wrong to send a body with GET?** By RFC 9110 the body has no defined meaning and some servers or proxies may reject it. Use URI or query parameters.
8. **Test Connection succeeds but requests fail. Where do you look?** At what Test Connection doesn't check: table and column names, SQL syntax, parameter types, and the user's permissions on the table.

## 9. Try it yourself

1. **Prove the host setting.** Set the Listener host to `localhost`, deploy, and call it from another device on your network using your laptop's IP. Then set it to `0.0.0.0` and try again. *Expected:* the first call can't connect; the second reaches the app (if your laptop's firewall allows port 8081).
2. **Try an injection, then block it.** Change the query to build the SQL as text, as in Step 6, and send `{"empid": "0 OR 1=1"}`. *Expected:* all three employees come back. Put the `:emp_id` input parameter back and send the same body. *Expected:* no rows, or a type error from the database, but never all employees.
3. **Read the progress bar.** Stop MySQL and send a request. *Expected:* only "DB select flow started" appears in the console, a communications-link-failure error follows, and Postman shows a 500. Start MySQL again and resend. *Expected:* all three log lines and `200 OK`.

## 10. Where to read more

- The exact screens, values and errors from class: [super-detailed notes for Day 5](../super-detailed-notes/day05.md), especially [the errors](../super-detailed-notes/day05.md#12-errors-encountered-during-the-demo) and [the questions](../super-detailed-notes/day05.md#14-questions-discussed).
- Query and URI parameters, the right way to send the ID: [Day 6 §5.4](../super-detailed-notes/day06.md#54-parameters--query-and-uri).
- Why the payload changes at each step, and variables: [Day 7 §5](../super-detailed-notes/day07.md#5-the-overwrite-problem-and-why-variables-exist).
- CloudHub ports and load balancers: [Day 17 §9.5](../super-detailed-notes/day17.md#95-ports-cloudhub-10).
- Input parameters on an insert, and an empty Select treated as success: [Day 30 §3](../super-detailed-notes/day30.md#3-insert-query--hard-coded-values-vs-input-parameters) and [Day 30 §8](../super-detailed-notes/day30.md#8-employee-not-found--success-not-error).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Installing MySQL:** on Ubuntu or Debian, `sudo apt install mysql-server`. It runs as a systemd service: `systemctl status mysql` instead of `services.msc`, and `sudo systemctl start mysql` to start it.
- **The `root` login:** on Ubuntu, MySQL's `root` user logs in through the operating system (`sudo mysql`), not with a password, so a password login from Mule as `root` fails with "Access denied". Create an app user instead: `CREATE USER 'mule'@'localhost' IDENTIFIED BY '...'; GRANT SELECT ON mule11.* TO 'mule'@'localhost';` and use it in the Database configuration.
- **Table names are case-sensitive:** on Linux, MySQL keeps table names case-sensitive by default (`lower_case_table_names=0`), so `EMPLOYEES_INFO` and `employees_info` are different tables. On Windows they aren't, which is why the class error showed the name in lower case. Write table names exactly as created.
- **Checking a port is open:** `telnet` is often not installed; use `nc -zv 10.1.2.5 3306`, which reports whether the connection succeeded or was refused.
- **Who holds a port:** `ss -ltnp | grep 8081` (add `sudo` to see the program name of other users' processes).
- **Ports below 1024:** a normal user can't listen on them, so a Listener on port 80 fails to start. Stay with 8081 or another high port.
- **Running Studio:** start it with `./AnypointStudio` from the extracted folder (Day 7 covers the install).
