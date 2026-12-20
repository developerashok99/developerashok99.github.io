# Day 27 Super steps: project structure, global config, shared error handler, Database operations, MySQL install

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

## 1. What each operation will do

Nothing to click yet; this is the plan.

| Method | Database operation |
|---|---|
| POST | **Insert** the employee |
| PATCH | **Update** the employee |
| GET | **Select** the employee by ID |

Build POST [first](#tip "Update and fetch have nothing to work on until a record is inserted.").

## 2. Create the folders

**Project Explorer** (left) → expand project `hr-employees-sapi-7303` → right-click `src/main/mule` → **New** → **Folder** → type `common` → **Finish**. Do it again for `implementation`. The files below are added in the next sections:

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

1. Left panel → right-click `common` → **New** → **Mule Configuration File** → name `global-config` → **Finish**. An empty canvas opens as a new tab. If the file lands in `src/main/mule` instead, drag it onto `common` in the left panel.
2. Left panel → double-click `hr-employees-sapi-7303.xml` → right-click an empty spot on its canvas → **Go to XML**. The XML text replaces the canvas (same as the **Configuration XML** tab under it).
3. Select the **HTTP Listener config** (lines 3–5) and the **APIkit Router config** (line 6) → **Ctrl+X**.
4. Canvas tabs (top) → click `global-config.xml` → under the canvas → **Configuration XML** tab → click inside `<mule> … </mule>`, just before `</mule>` → **Ctrl+V**.
5. **Save all** (File menu, or **Ctrl+Shift+S**).
6. Expected: `global-config.xml` → **Global Elements** tab (under the canvas) lists `hr-employees-sapi-7303-httpListenerConfig` and `hr-employees-sapi-7303-config`. The Listener [still finds its config](#tip "Global elements are visible to the whole project, whichever XML file they are in.").

If Studio shows "name must be unique" after the move: [close and reopen the project](#tip "Saving and refreshing did not clear it in class. Studio was still holding the old copy in memory."): right-click the project in the left panel → **Close Project**, then right-click → **Open Project**.
Use **Package Explorer** (a view that shows the same projects on the left); Project Explorer did not show the files properly in class.

From now on, create every new global element in `global-config`.

## 4. Reuse an error handler from an older project

1. Package Explorer (left) → expand the old project → click its error handler XML → **Ctrl+C**.
2. Collapse all projects (click their ▾ arrows) → expand `hr-employees-sapi-7303` → click `common` → **Ctrl+V** → name `common-error-handler.xml` → **OK**. The file appears under `common`.
3. Double-click it. The canvas shows an error handler box with orange **On Error Propagate** bars:

```text
On Error Propagate  APIKIT:BAD_REQUEST
On Error Propagate  APIKIT:NOT_FOUND
On Error Propagate  APIKIT:METHOD_NOT_ALLOWED
On Error Propagate  DB:CONNECTIVITY
On Error Propagate  DB:BAD_SQL_SYNTAX
On Error Propagate  DATABASE:NO_DATA_FOUND   (custom type)
On Error Propagate  ANY                      (last)
```

4. Each one has an **Error Logger** (`#[error.description]`) and a **Transform Message** setting the payload and the status (and reason phrase if needed). Click each Transform Message → in the bottom panel, change the [payload structure](#tip "A file copied from another project brings that project's error shape. Make it match this API's spec.") to this project's spec.
5. Main XML tab → right-click the canvas → **Go to XML** → click line 17, **Shift+click** line 96 → **Delete** (the generated `<error-handler>` block). The six APIkit handlers are gone from the main flow. Then reference the common handler, per flow or as the default error handler (Day 16).

Keep in mind: the custom [`DATABASE:NO_DATA_FOUND`](#tip "A custom type that nothing raises yet. On Day 29 it stopped the app from deploying; Day 30 fixes it.") handler.

## 5. Delete the APIkit console flow

1. Main XML → **Message Flow** tab → click the console flow's blue title bar → **Delete** key. The flow box disappears.
2. Testing is done from Postman, so it's [not needed](#tip "The router finds flows by name, not by file. Resource flows can even move to another XML file and still work.").

## 6. Build the POST implementation flow

1. Left panel → right-click `implementation` → **New** → **Mule Configuration File** → `post-employee-implementation` → **Finish**. An empty canvas opens.
2. **Mule Palette** (right) → **Core** → under **Scopes** → **Flow**. Drag it onto the empty canvas. A flow box with a blue title bar appears. Click the title bar → **Mule Properties** → **Name**: `post-employee-implementation-flow` ([kebab-case](#tip "Lowercase words joined by dashes. Every flow name must be unique in the project.")).
3. Canvas tabs → main XML → find the `post:\employees:application\json:hr-employees-sapi-7303-config` flow box. **Mule Palette** → **Core** → **Flow Reference** (under Components). Drag it into that flow. Click it → **Mule Properties** → **Flow name** dropdown → `post-employee-implementation-flow`. Rename it `Flow reference to post employee` ([why rename](#tip "Otherwise you cannot tell where it goes without clicking it.")): right-click → **Rename**.
4. In the same flow, click the scaffolded **Transform Message** (the example response) → **Ctrl+X** → implementation tab → click inside the implementation flow box → **Ctrl+V**. Rename it `Create employee final response`.
5. **Mule Palette** → left column → **Add Modules**. The right column lists modules. Drag **Database** into the palette's left column; that adds it to the project. **Database** now shows as a group in the left column, with its operations (Insert, Update, Select, …) in the right column.
6. Build the flow from left to right: **Core** → **Logger**, then **Database** → **Insert**, then another **Logger**, each dropped before the Transform Message:

```text
post-employee-implementation-flow
  Logger                         before the DB call
  Database → Insert
  Logger                         after the DB call
  Transform Message              Create employee final response
```

Put a Logger [before and after](#tip "A database call leaves the Mule app. Loggers on both sides show in the logs exactly where processing stopped.") every external call. Display names were filled in on Day 28. The Insert shows a red mark for now (no config, no SQL).

## 7. PATCH and GET by copy-paste

1. Left panel → click `post-employee-implementation.xml` → **Ctrl+C** → click `implementation` → **Ctrl+V** → name `patch-employee-implementation.xml` → **OK**.
2. Double-click it. Click the flow's blue title bar → **Name**: `patch-employee-implementation-flow`. Delete **Insert** (click → **Delete**) and drag **Database** → **Update** into its place. Rename the Transform Message to `Update employee final response`.
3. Main XML → PATCH flow box → click each old component → **Delete** → drag in a **Flow Reference** → **Flow name**: `patch-employee-implementation-flow` → rename `Flow reference to patch`.
4. Same for GET: `get-employee-implementation.xml`, operation **Select**. In the main GET flow the Transform Message that stores the URI parameter stays.

Errors you will see (red marks on the components; point at a mark to read its message):

| Error | Fix |
|---|---|
| "Flow name should be unique" | Rename the copied flow |
| "Required element SQL query text is missing" | Expected for now; the SQL is written later |

## 8. Create the Database config

1. Click the **Insert** → **Mule Properties** → **General** → **Connector configuration** → click the **+** beside it. A configuration window opens → **Connection** dropdown: **MySQL Connection**. It is created in `global-config.xml`.
2. **Name** (top of the window): `MySQL_HR_Database_Config` ([why](#tip "Default names like Database_Config and Database_Config_1 confuse people about which database is used. The class used MySQL80_Database_Config.")).
3. Connection fields:

| Field | Value |
|---|---|
| Host | `${database.host}` |
| Port | `${database.port}` |
| User | `${secure::database.username}` |
| Password | `${secure::database.password}` |
| Database | `${database.db}` |

4. In the same window: **MySQL JDBC Driver** shows "Please add the required driver" with a **Configure…** button → click it → **Add recommended libraries**. (The other options: **Use local file**, **Maven dependency**.) → **OK**.
5. Red marks stay until every field is filled. Another import error appeared in class: close and reopen the project.

## 9. Property file

**Project Explorer** → `src/main/resources` → `config` → double-click `qa.yaml` (it opens as a tab over the canvas). Add the database part:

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

Secure Properties config: **Mule Palette** → **Add Modules** → drag **Secure Properties** in; then **Global Elements** tab of `global-config.xml` → **Create** → the Secure Properties config: Algorithm **AES**, Mode **CBC**. Don't [scroll over the drop-downs](#tip "In class the mouse wheel changed the value. It must match what was used to encrypt, or decryption fails.").

## 10. Install MySQL and MySQL Workbench

In real projects the database team sends host, port, database, username and password. In class you install it yourself (installer `mysql-installer-community-8.0.19.0`). The installer is a window with its steps listed on the left and **Next** / **Execute** buttons at the bottom right.

1. Run the installer → page **Choosing a Setup Type**: pick **Developer Default** → **Next**.
2. **Execute** → accept the terms → **Install** (Visual Studio and Excel plugins not needed).
3. Page **Authentication Method**: **Use Strong Password Encryption for Authentication (RECOMMENDED)**.
4. Root password: your own (type it twice).
5. Page **Windows Service**: tick **Configure MySQL Server as a Windows Service**, service name `MySQL80`, tick **Start the MySQL Server at System Startup**, **Standard System Account**.
6. **Finish**. Expected: Workbench opens with a tile **Local instance MySQL80** on its home screen.

## 11. Check the MySQL service

1. Windows → **Run** (Windows key + R) → type `services.msc` → **OK**. The Services window lists every service by name; find `MySQL80`.
2. Right-click it: **Start**, **Stop**, **Pause**, **Restart**. Double-click it to set **Startup type** (Automatic or Manual).

[Reconnection test idea](#tip "Set Standard reconnection, e.g. 3 attempts, on the DB config, stop the service, then start it again in between. Mentioned, not demonstrated.").

Next session: create the database and table in Workbench and write the SQL.
