# Day 27 Deep dive: structuring a real API project and wiring the database, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every folder, copy-paste and Studio glitch. This page explains the topic. It says **why** a project is split the way it is, **what the Database connector needs before it can work**, and **what breaks** at each step. It also covers what the class didn't: setting up MySQL on Linux, the failures you'll meet, and how teams really receive database access. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day27.md).

## 1. The problem in one minute

After Day 26 the app answers every request with an example from the RAML. Now it has to do real work: POST inserts an employee, PATCH updates one, GET reads one.

The easy way is to drop a Database operation into each scaffolded flow and carry on. It works for three resources. Real system APIs have ten or twenty, each with logging, mapping and error handling. Put all of that in the generated file and you get one XML of two thousand lines, where the Listener config, three database configs called `Database_Config`, `Database_Config_1` and `Database_Config_2`, and every resource's logic sit side by side. Nobody can find anything, and two developers editing it at once collide on every commit.

Today's work is mostly about **where things go**, so that the project stays readable as it grows. Then it wires in the first real external system, a MySQL database.

## 2. The idea that makes everything else make sense

**Mule doesn't care which file anything is in.** When the app starts, Mule loads every XML file under `src/main/mule` into one application. A flow, a global element or an error handler defined in one file is visible from every other file, by name.

So files and folders are only for people. You choose them to answer "where would a new teammate look for this?"

```mermaid
flowchart TD
  Router[APIkit Router] --> Res["Resource flow (generated)"]
  Res --> Ref[Flow Reference]
  Ref --> Impl["Implementation flow (yours)"]
  Impl --> Op[Database Insert]
  Op --> Cfg["DB config in global-config.xml"]
  Cfg --> Props["Values from config/*.yaml"]
```

What follows from it:

- **Generated flows stay thin.** Each resource flow only holds a Flow Reference to an implementation flow in `implementation/`. Regenerating or reading the routing file never means wading through business logic.
- **Global elements go in one file.** The Listener config, router config, database config and property configs live in `common/global-config.xml`. Moving them there changes nothing at runtime; it just ends the hunt.
- **A shared error handler is reused by name.** `common/common-error-handler.xml` defines it once; flows reference it, or it's set as the app's default error handler (Day 16).
- **Names must be unique across the whole app.** Since all files become one app, two flows called `post-employee-implementation-flow` in two files are a clash. That is the "Flow name should be unique" error from copying a file.

## 3. Build it, with a check after each step

The class did these steps on screen ([super-detailed §3–8](../super-detailed-notes/day27.md#3-folder-structure)). Here is the why and the check for each.

### Step 1: folders and the global config file

Create `src/main/mule/common/` and `src/main/mule/implementation/`. Create `global-config.xml` in `common`, then cut the Listener config and the APIkit router config out of the main XML (Configuration XML view) and paste them inside `<mule>` in the new file.

```text
src/main/mule/
├── hr-employees-sapi.xml             main flow + generated resource flows
├── common/
│   ├── global-config.xml             every global element
│   └── common-error-handler.xml      one shared error handler
└── implementation/
    ├── post-employee-implementation.xml
    ├── patch-employee-implementation.xml
    └── get-employee-implementation.xml
src/main/resources/config/            dev.yaml, qa.yaml, prod.yaml
```

**You should see:** the app still deploys and the Listener still answers on `/api/*`. If Studio shows "name must be unique" right after the move, it's Studio's editor still holding the old copy in memory; the class fixed it by closing and reopening the project. If it persists after that, search the XML for the config name: you pasted instead of cut.

### Step 2: one error handler, reused

Copy a tested error handler file into `common/`, delete the generated `<error-handler>` block from the main flow, and reference the shared one. A file copied from another project brings that project's assumptions with it, so read every On Error Propagate before trusting it:

- Does each `type` exist in this app? A handler for `DB:CONNECTIVITY` needs the Database connector in the project. A custom type like `DATABASE:NO_DATA_FOUND` needs something that raises it, or the app **won't deploy** (Day 29 hits exactly this, Day 30 fixes it).
- Does the response body match **this** API's RAML error shape?
- Is `ANY` last? Anything after it can never be reached (Day 16).

**You should see:** a bad request still returns 400 with a message, now produced by the shared handler.

### Step 3: implementation flows and Flow References

In `implementation/`, create one file per operation with one flow each (`post-employee-implementation-flow`, kebab-case). In each generated resource flow, replace the example Transform Message with a **Flow Reference** to it, and move the final-response Transform Message into the implementation flow.

Name the Flow Reference after its target ("Flow reference to post employee"). On the canvas, a component's display name is all you see; "Flow Reference" three times tells you nothing.

**You should see:** the same 201 as before, but in Debug mode the breakpoint now jumps from the resource flow into the implementation flow and back.

### Step 4: add the Database module and the operations

Mule Palette → **Add Modules** → **Database**. Then: POST → **Insert**, PATCH → **Update**, GET → **Select**. Put a Logger before and after each one (Day 28 turns these into structured logs).

**You should see:** two errors until you finish, and both are expected. "Required element SQL query text is missing" means the operation has no SQL yet; the connector config is missing because you haven't created one.

### Step 5: the connector configuration

From the Insert operation, click **+** next to Connector configuration and choose **MySQL Connection**. Make sure it's created in `global-config.xml`. Then:

1. **Name it for what it is:** `MySQL_HR_Database_Config`, not `Database_Config`. In a year there will be a second database, and the name is all anyone sees in a drop-down.
2. **Use property keys for every value:** `${database.host}`, `${database.port}`, `${database.db}`, and `${secure::database.username}` / `${secure::database.password}` for the credentials.
3. **Add the JDBC driver.** "Add recommended libraries" lets Studio add the MySQL driver to `pom.xml` for you. The driver is the Java library that actually speaks MySQL's network protocol; the connector can't connect without it.

```yaml
#### MySQL HR Database ####
database:
  host: "localhost"
  port: "3306"
  db: "mule12"
  username: "![...encrypted...]"
  password: "![...encrypted...]"
```

**You should see:** **Test Connection** succeed once the database exists (Day 29, and the Linux section below). Until then a failed test is expected.

The class's file had `port: "330"`. MySQL's default port is **3306**; use whatever your server actually listens on (check with `ss -ltnp | grep mysql` on Linux).

### Step 6: a database to talk to

In a company, the database team creates the schema, the tables and a user for your app, and sends you host, port, database name and credentials. On your laptop you play that team: install MySQL, create the database and table, and create a user (see [On Linux](#on-linux) below). Day 29 builds the table.

## 4. The doubts you will have

### 4.1 Must every implementation be in its own file?

No. Mule would run them from one file just as well. Separate files make diffs and code reviews smaller and let two developers work on POST and GET without editing the same file. For three tiny flows one file is fine; for real APIs, teams split.

### 4.2 The resource flow and the implementation flow: why two flows for one operation?

The resource flow belongs to APIkit: its name is fixed and it may be regenerated when the spec changes. The implementation flow belongs to you: you name it, test it, and can call it from somewhere else (a batch job, a scheduler) without going through HTTP. The Flow Reference costs nothing measurable.

### 4.3 Private flow or sub flow for the implementation?

The class used a **flow** without a source, which is a private flow. It can have its own error handler, so it can handle a database error locally (for example, with On Error Continue) without touching the main handler. A **sub flow** can't; its errors always go to the caller. Choose a private flow when the logic may need its own error handling, a sub flow for small reusable steps.

### 4.4 Should host and port be in secure properties too?

The class suggested it. Most teams don't: host and port aren't secrets, and anyone with network access can find them. Encrypting them makes the files harder to read and debug for no gain. Encrypt what would cause harm if leaked: passwords, client secrets, keys. The username is a judgement call.

### 4.5 Why mustn't the AES/CBC setting change?

Secure Properties decrypts with the algorithm and mode it's configured with. If the values were encrypted with AES/CBC and the config says AES/CFB (scrolling the mouse over the drop-down changes it, as happened in class), decryption fails and the app won't start. Day 14 explains the setup in full ([Day 14 Deep dive §5](../deep-dive/day14.md#5-when-it-breaks)).

### 4.6 Can another app reuse my global-config.xml?

Not at runtime on CloudHub or Runtime Fabric: each app runs in its own isolated container, so there's nothing shared to point at. On your own servers a **domain project** can hold shared configurations for several apps ([Day 19 §7](../super-detailed-notes/day19.md#7-domain-projects)). Across all platforms, teams share *code* instead: a common template project, or reusable pieces published to Exchange.

### 4.7 The class OAuth question: invalid token, 400. What's the usual cause?

The token is usually fine; the way it's sent is wrong. The OAuth bearer-token standard (RFC 6750) says the header is `Authorization: Bearer <token>`, one space, no quotes. Missing `Bearer`, a doubled `Bearer Bearer`, an expired token, or a token issued for a different scope or audience all get rejected. One correction: per that standard an invalid or expired token normally gets **401**, while **400** means the request itself is malformed. Which code a given provider returns is up to them, so read its documentation and its error body.

## 5. When it breaks

**`Flow name should be unique` after copying a file**
- *Why:* The copy kept the flow's name, and all files form one app
- *Fix:* Rename the flow in the copy, then update the Flow Reference that should point to it

**`Required element SQL query text is missing`**
- *Why:* The operation has no SQL yet
- *Fix:* Write the query (Day 29 and 30). It's a reminder, not a bug

**"name must be unique" on a global element you just moved**
- *Why:* Studio's view of the files is stale, or you pasted instead of cut, so the element exists twice
- *Fix:* Save all, close and reopen the project; if it stays, search the XML for the name

**The Database config says the driver is missing**
- *Why:* No JDBC driver in the project
- *Fix:* Configure → Add recommended libraries (or a Maven dependency the team agrees on)

**Test Connection fails with `Couldn't find configuration property value for key ${mule.env}`**
- *Why:* Test Connection runs in Studio's design-time tooling, which doesn't see your Run Configuration's arguments (this happened on Day 29)
- *Fix:* For local work, a `<global-property>` default for `mule.env` (Day 14); never a global property holding the real key

**Test Connection fails with an access-denied message**
- *Why:* Wrong user or password, or the user isn't allowed to connect from your host
- *Fix:* Decrypt your values locally to check them; ask the DB team (or check `mysql.user`) which hosts that user may connect from

**Test Connection fails because the connection is refused**
- *Why:* MySQL isn't running, listens on a different port, or only listens on another interface
- *Fix:* Check that the service runs and which port it listens on (see On Linux)

## 6. How real projects do it

### A template, not a blank project

Most teams keep a **project template** (often in Exchange or a Git repo) with the folder layout, `global-config.xml`, the shared error handler, `log4j2.xml` and the property files already in place. A new API starts from it, so every project looks the same and a developer moving between APIs knows where to look.

### Getting database access

- You raise a request; the DB team creates a **service account** for the app with only the rights it needs (Day 29), in each environment.
- Credentials arrive through a secure channel, go into the encrypted property file (or, more and more, a secrets manager the pipeline reads), and never into chat or email threads you'd forward.
- The network path is a separate request: the database must accept connections from wherever the app runs. On CloudHub that means a VPC or private space with connectivity to the company network, set up by the platform team.

### Naming

- Connector configs named for system and purpose: `HR_MySQL_Config`, `SFDC_Sales_Config`.
- Flows in kebab-case and named for what they do: `post-employee-implementation-flow`.
- Display names on every component that say what it does ("Insert employee into HR DB").

### Logging around every external call

A logger before and after each external call (database, HTTP, queue) is standard practice. When a request hangs, the last "before" line without its "after" tells you which system was slow, without a debugger. Day 28 makes these structured.

## 7. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Does it matter which XML file a flow or global element is in?** Not to Mule: all files under `src/main/mule` form one application and refer to each other by name. Files are organisation for people.
2. **Why keep the APIkit-generated flows thin?** Their names are fixed and they may be regenerated from the spec; logic in separate implementation flows survives that and can be reused.
3. **Private flow or sub flow for implementation logic?** A private flow if it may need its own error handling; a sub flow cannot have one.
4. **What is a JDBC driver and why does the Database connector need one?** The vendor's Java library that talks to that database; the connector uses it to open connections. Without it, no connection.
5. **What would you check if Test Connection fails?** Values actually resolved (properties and `mule.env`), the service running and its port, network reachability, the user's credentials and the hosts it may connect from.
6. **An OAuth API returns "invalid token". What do you check?** The `Authorization: Bearer <token>` format, expiry, scope or audience, and whether the token is single-use.

## 8. Try it yourself

1. **Prove files don't matter.** Move the GET resource flow (with its generated name) into `implementation/get-employee-implementation.xml` and call GET. *Expected:* the same response; the router finds it by name.
2. **Cause the clash.** Copy `post-employee-implementation.xml` to `post-copy.xml` without renaming the flow. *Expected:* Studio reports that the flow name must be unique. Delete the copy.
3. **Watch Test Connection fail and pass.** With MySQL stopped, press Test Connection. *Expected:* failure. Start MySQL and test again. *Expected:* success.

## 9. Where to read more

- The exact screens and steps from class: [super-detailed notes for Day 27](../super-detailed-notes/day27.md); the copy-paste errors in [§7.6](../super-detailed-notes/day27.md#76-errors-from-copy-pasting).
- Property files and secure properties in full: [Day 14 Deep dive](../deep-dive/day14.md).
- Error handlers, ANY last, the default error handler: [Day 16 super-detailed notes](../super-detailed-notes/day16.md#81-application-global-level--steps).
- Reconnection strategy, which you'll test against MySQL on Day 29: [Day 13 §2](../super-detailed-notes/day13.md#2-reconnection-strategy).
- The table, the insert and the first real tests: [Day 29 Deep dive](../deep-dive/day29.md).

## On Linux

The class was taught on Windows, with the MySQL installer and `services.msc`. On Linux, these are the only things that change for this lesson:

- **Install MySQL server and client** (Ubuntu/Debian): `sudo apt install mysql-server`. MySQL Workbench isn't needed; the `mysql` command-line client does everything in this course. If you want Workbench, get it from MySQL's downloads page.
- **The service instead of services.msc:**

```bash
sudo systemctl status mysql      # running or not
sudo systemctl stop mysql        # simulate "database down"
sudo systemctl start mysql
sudo systemctl disable mysql     # don't start at boot (Startup type: Manual)
ss -ltnp | grep 3306             # is it listening, and on which address
```

- **First login:** on Ubuntu the MySQL `root` user logs in through the operating system, so use `sudo mysql`, not `mysql -u root -p`.
- **Create the database and an app user** instead of using root (the class used root; see Day 29 for why you shouldn't):

```sql
CREATE DATABASE mule12;
CREATE USER 'hr_app'@'localhost' IDENTIFIED BY 'choose-a-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON mule12.* TO 'hr_app'@'localhost';
```

  Then encrypt `hr_app` and its password for the YAML with the Secure Properties tool ([Day 14 Deep dive §7](../deep-dive/day14.md#7-encrypting-on-linux)).
- **Docker instead of installing:** `docker run --name hr-mysql -e MYSQL_ROOT_PASSWORD=change-me -p 3306:3306 -d mysql:8` gives you a disposable MySQL on port 3306.
- **Copying files between projects:** Studio's copy-paste works the same; from a terminal, `cp ../old-project/src/main/mule/common/common-error-handler.xml src/main/mule/common/`, then refresh the project in Studio (F5).
