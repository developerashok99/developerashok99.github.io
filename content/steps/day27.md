# Day 27 Steps: project structure, global config, shared error handler, Database operations, MySQL install

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. What each operation will do

| Method | Database operation |
|---|---|
| POST | **Insert** the employee |
| PATCH | **Update** the employee |
| GET | **Select** the employee by ID |

Build POST [first](#tip "Update and fetch have nothing to work on until a record is inserted.").

## 2. Create the folders

Project `hr-employees-sapi-7303` → right-click `src/main/mule` → **New** → **Folder**:

```text
src/main/mule/
├── hr-employees-sapi-7303.xml        main flow + scaffolded resource flows
├── common/
│   ├── global-config.xml
│   └── common-error-handler.xml
└── implementation/
    ├── post-employee-implementation.xml
    ├── patch-employee-implementation.xml
    └── get-employee-implementation.xml
```

The class typed `globall-config.xml` by mistake; use `global-config.xml`.

## 3. Move all global elements into global-config

1. Right-click `common` → **New** → **Mule Configuration File** → name `global-config`. If it lands in `src/main/mule`, drag it into `common`.
2. Open `hr-employees-sapi-7303.xml` → right-click the canvas → **Go to XML**.
3. Select the **HTTP Listener config** (lines 3–5) and the **APIkit Router config** (line 6) → **Ctrl+X**.
4. Open `global-config.xml` → **Configuration XML** → cursor inside `<mule> … </mule>`, before `</mule>` → **Ctrl+V**.
5. **Save all**.
6. Expected: `global-config.xml` → **Global Elements** lists `hr-employees-sapi-7303-httpListenerConfig` and `hr-employees-sapi-7303-config`. The Listener [still finds its config](#tip "Global elements are visible to the whole project, whichever XML file they are in.").

If Studio shows "name must be unique" after the move: [close and reopen the project](#tip "Saving and refreshing did not clear it in class. Studio was still holding the old copy in memory.").
Use **Package Explorer**; Project Explorer did not show the files properly in class.

From now on, create every new global element in `global-config`.

## 4. Reuse an error handler from an older project

1. Package Explorer → the old project's error handler XML → **Ctrl+C**.
2. Collapse all projects → expand `hr-employees-sapi-7303` → select `common` → **Ctrl+V** → name `common-error-handler.xml`.
3. Open it and check the handlers:

```text
On Error Propagate  APIKIT:BAD_REQUEST
On Error Propagate  APIKIT:NOT_FOUND
On Error Propagate  APIKIT:METHOD_NOT_ALLOWED
On Error Propagate  DB:CONNECTIVITY
On Error Propagate  DB:BAD_SQL_SYNTAX
On Error Propagate  DATABASE:NO_DATA_FOUND   (custom type)
On Error Propagate  ANY                      (last)
```

4. Each one has an **Error Logger** (`#[error.description]`) and a **Transform Message** setting the payload and the status (and reason phrase if needed). Change the [payload structure](#tip "A file copied from another project brings that project's error shape. Make it match this API's spec.") to this project's spec.
5. Main XML → **Go to XML** → click line 17, Shift+click line 96 → **Delete** (the generated `<error-handler>` block). Then reference the common handler, per flow or as the default error handler (Day 16).

Keep in mind: the custom [`DATABASE:NO_DATA_FOUND`](#tip "A custom type that nothing raises yet. On Day 29 it stopped the app from deploying; Day 30 fixes it.") handler.

## 5. Delete the APIkit console flow

1. Main XML → select the console flow → **Delete**.
2. Testing is done from Postman, so it's [not needed](#tip "The router finds flows by name, not by file. Resource flows can even move to another XML file and still work.").

## 6. Build the POST implementation flow

1. Right-click `implementation` → **New** → **Mule Configuration File** → `post-employee-implementation`.
2. Drag a **Flow** in → name: `post-employee-implementation-flow` ([kebab-case](#tip "Lowercase words joined by dashes. Every flow name must be unique in the project.")).
3. Main XML → the `post:\employees:application\json:hr-employees-sapi-7303-config` flow → drag a **Flow Reference** in → **Flow name**: `post-employee-implementation-flow` → rename it `Flow reference to post employee` ([why rename](#tip "Otherwise you cannot tell where it goes without clicking it.")).
4. Move the scaffolded **Transform Message** (the example response) into the implementation flow → rename it `Create employee final response`.
5. Mule Palette → **Add Modules** → drag **Database** into the project.
6. Build the flow:

```text
post-employee-implementation-flow
  Logger                         before the DB call
  Database → Insert
  Logger                         after the DB call
  Transform Message              Create employee final response
```

Put a Logger [before and after](#tip "A database call leaves the Mule app. Loggers on both sides show in the logs exactly where processing stopped.") every external call. Display names were filled in on Day 28.

## 7. PATCH and GET by copy-paste

1. Copy `post-employee-implementation.xml` → paste in `implementation` → rename to `patch-employee-implementation.xml`.
2. In it: rename the flow to `patch-employee-implementation-flow`, change **Insert** to **Update**, rename the Transform Message to `Update employee final response`.
3. Main XML → PATCH flow → delete the old components → add a **Flow Reference** to `patch-employee-implementation-flow` → rename `Flow reference to patch`.
4. Same for GET: `get-employee-implementation.xml`, operation **Select**. In the main GET flow the Transform Message that stores the URI parameter stays.

Errors you will see:

| Error | Fix |
|---|---|
| "Flow name should be unique" | Rename the copied flow |
| "Required element SQL query text is missing" | Expected for now; the SQL is written later |

## 8. Create the Database config

1. In the Insert operation → **Connector configuration** → **+** → Connection: **MySQL Connection**. It is created in `global-config.xml`.
2. Name: `MySQL_HR_Database_Config` ([why](#tip "Default names like Database_Config and Database_Config_1 confuse people about which database is used. The class used MySQL80_Database_Config.")).
3. Connection fields:

| Field | Value |
|---|---|
| Host | `${database.host}` |
| Port | `${database.port}` |
| User | `${secure::database.username}` |
| Password | `${secure::database.password}` |
| Database | `${database.db}` |

4. **MySQL JDBC Driver** → "Please add the required driver" → **Configure…** → **Add recommended libraries**. (The other options: **Use local file**, **Maven dependency**.)
5. Red marks stay until every field is filled. Another import error appeared in class: close and reopen the project.

## 9. Property file

`src/main/resources/config/qa.yaml`:

```yaml
#### HTTP Listener Config Details #####
http:
  listener:
    host: "0.0.0.0"
    port: "8081"
    path: "api/*"

#### MySQL Database Config Details #####
database:
  host: "localhost"
  port: "3306"
  db: "mule8"
  username: "![<encrypted-username>]"
  password: "![<encrypted-password>]"
```

- The class typed `port: "330"`. MySQL's default port is [`3306`](#tip "Use the port your MySQL server actually listens on. 3306 is the default.").
- `db` became `mule12` on Day 29.
- The instructor suggested encrypting host and port too. [Encrypt only secrets](#tip "Host and port are not secrets. Encrypt passwords, secrets and keys.").

Secure Properties config (from **Add Modules**): Algorithm **AES**, Mode **CBC**. Don't [scroll over the drop-downs](#tip "In class the mouse wheel changed the value. It must match what was used to encrypt, or decryption fails.").

## 10. Install MySQL and MySQL Workbench

In real projects the database team sends host, port, database, username and password. In class you install it yourself (installer `mysql-installer-community-8.0.19.0`):

1. Run the installer → **Choosing a Setup Type**: **Developer Default** → **Next**.
2. **Execute** → accept the terms → **Install** (Visual Studio and Excel plugins not needed).
3. **Authentication Method**: **Use Strong Password Encryption for Authentication (RECOMMENDED)**.
4. Root password: your own.
5. **Windows Service**: tick **Configure MySQL Server as a Windows Service**, service name `MySQL80`, tick **Start the MySQL Server at System Startup**, **Standard System Account**.
6. **Finish**. Expected: Workbench opens with **Local instance MySQL80**.

## 11. Check the MySQL service

1. Windows → Run → `services.msc` → find the MySQL service (`MySQL80`).
2. You can **Start**, **Stop**, **Pause**, **Restart**, and set **Startup type** (Automatic or Manual).

[Reconnection test idea](#tip "Set Standard reconnection, e.g. 3 attempts, on the DB config, stop the service, then start it again in between. Mentioned, not demonstrated.").

Next session: create the database and table in Workbench and write the SQL.
