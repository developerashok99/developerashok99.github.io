# Day 54 Super steps: FTP with FileZilla Server (CSV to database, database to a file)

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

Today you also use the **FileZilla Server** admin window (version 0.9.x):

- A menu bar at the top with **Edit** (where **Users** is).
- A large log area that prints every command the FTP server receives (you use it in section 7).
- **Edit → Users** opens a Users window: a list of pages on its left (including **General** and **Shared folders**) and the user list with **Add** on its right.

## 1. Install FileZilla Server (old 0.9.x on purpose)

1. If an older FileZilla Server is installed: Windows **Control Panel** → **Programs** → pick FileZilla Server in the list → uninstall it.
2. Double-click the FileZilla Server **0.9.x** installer ([old version](#tip "The newer versions have different settings screens. The instructor shared the 0.9.x installer in the chat.")) → Windows asks for permission: **Yes** → licence page: **I Agree** → keep the default settings on each page → **Install**.
3. Note the admin port **14147** shown during setup.
4. The admin UI opens when the install finishes, with a small connect window in front.

## 2. Connect to the admin interface

In the connect window:

| Field | Value |
|---|---|
| Host | `localhost` |
| Port | `14147` |
| Password | The admin password you set (`<your-admin-password>`) |

→ **Connect**. The log area prints that you are logged on. Port 14147 is the [admin UI only](#tip "FileZilla's admin interface. Mule connects to the FTP server itself on port 21, like Workbench vs MySQL's 3306.").

## 3. Create an FTP user and shared folders

1. On the Desktop create two folders: `FTP` and `emp` (right-click the Desktop → **New** → **Folder**).
2. FileZilla Server → menu bar → **Edit → Users**. The Users window opens on the **General** page. On its right, under the user list, click **Add** → type a user name (your own, for practice: `ftpuser`) → **OK**. The name appears in the user list, selected.
3. Still on **General**: tick **Password** → type `<your-ftp-password>` in the box next to it.
4. In the page list on the left, click **Shared folders**. Under the folder list, click **Add** → browse to the Desktop `FTP` folder → **OK** → with it selected, click **Set as home dir**. It is now the user's home folder.
5. **Add** again → the Desktop `emp` folder → set its alias to [`/emp`](#tip "An alias makes the folder appear on the server under that short path. Use the alias, not the disk path, from Mule.").
6. Click each folder in turn and tick all the permission boxes beside the list (Read, Write, Delete, Append, Create, List…) → **OK** at the bottom of the window.

Only **Read** ticked means the user can only read files. In companies the FTP team creates the user and folders for you.

## 4. The CSV file

Put `employees.csv` in the Desktop `emp` folder (create it in Notepad and save it as `.csv`). The class file had the header `empid, empname, empstatus, empsalary`. A designation column is added here for practice, because the insert has five values:

```text
empid,empname,empstatus,empsalary,empdesignation
100,Praveen,A,75000,Developer
1001,Ram,Active,80000,Tester
```

First row = [header](#tip "Field names. Without them there is no way to tell what each value is. Present 99% of the time.").

## 5. Add the FTP connector and its config

1. **Mule Palette** (right) → left column → **Add Modules** → find **FTP** in the right column → drag it into the project (onto the canvas). A new **FTP** group appears in the palette's left column (the class project had FTP `1.5.5`).
2. Under the canvas, click the **Global Elements** tab → **Create** → in the window that opens, type `FTP` in the filter → **FTP Config** → **OK**. Fill in the FTP Config window:

| Field | Value |
|---|---|
| Name | `FTP_Config` |
| Working Directory | `/emp` (see section 7) |
| Transfer mode | **BINARY** (default) |
| Passive | **True** (default) |
| Enable Remote Verification | True (default) |
| Host | `localhost` |
| Port | `21` |
| Username / Password | Your FileZilla user (`<your-ftp-user>` / `<your-ftp-password>`) |

3. **Test Connection** (bottom of the window) → a small window says the connection was established successfully → **OK** → **OK**. `FTP_Config` now shows in the Global Elements list.

## 6. Flow 1: read the CSV and insert each row

`ftp-db-insert`. When done, the flow box on the canvas holds, left to right:

```text
Scheduler (fixed frequency)
  Start Logger
  FTP Read  (employees.csv)
  Transform  CSV → Java
  For Each
    Before DB Logger
    Database Insert
    After DB Logger
  End Logger
```

1. Click the **Message Flow** tab (under the canvas). **Mule Palette** → **Core** → under **Endpoints**, drag **Scheduler** onto the empty canvas: a new flow box appears with it in the Source area. Click the flow's blue title bar → **Mule Properties** → **Name** `ftp-db-insert`. Click the Scheduler → **Scheduling strategy** **Fixed Frequency** → **Frequency** `2` → **Time unit** **MINUTES**.
2. **Core** → **Logger** → drag it after the Scheduler and name it `Start Logger` (**Display Name** at the top of its **General** tab).
3. **Mule Palette** → **FTP** → drag **Read** after the Start Logger. Click it → **Mule Properties**:

| Field | Value |
|---|---|
| Connector configuration | `FTP_Config` |
| File path | `employees.csv` |
| MIME type | `application/csv` |

The file path is [joined to the working directory](#tip "Working directory + file path. Or leave the working directory empty and give the full path here.").

4. **Core** → **Transform Message** → drag it after Read. Script on the right of the bottom panel: output Java ([For Each needs it](#tip "For Each can't iterate CSV text. A Java list of objects can be iterated.")). The class used `payload map`; the field list wasn't recorded, so this one is for practice:

```dataweave
%dw 2.0
output application/java
---
payload map ((item, index) -> {
  emp_id: item.empid as Number,
  emp_name: item.empname,
  emp_status: item.empstatus,
  emp_salary: item.empsalary as Number,
  emp_designation: item.empdesignation
})
```

5. **Core** → under **Scopes**, drag **For Each** after the Transform Message. It shows on the canvas as a box with an empty space inside. Click its title → **Collection** `#[payload]`.
6. Drag into the For Each box, left to right: a **Logger** (`Before DB Logger`), **Mule Palette** → **Database** → **Insert**, and another **Logger** (`After DB Logger`). Click the Insert → **Connector configuration**: your MySQL config → **SQL Query Text**:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

**Input parameters** box under it ([left = DB column, right = file field](#tip "Map them carefully. A wrong name gives null in that column.")):

```dataweave
#[{
  emp_id: payload.emp_id,
  emp_name: payload.emp_name,
  emp_status: payload.emp_status,
  emp_salary: payload.emp_salary,
  emp_designation: payload.emp_designation
}]
```

7. After the For Each box (outside it), drag a last **Logger** (`End Logger`). **Ctrl+S**.
8. **MySQL Workbench** before the run: in a query tab run `select * from EMPLOYEES_INFO;` and look at the result grid (class: records up to 211).

## 7. The path error in class, and the fix

1. Put a breakpoint on **Read** (right-click it → **Add breakpoint**) → **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. When the Scheduler fires, step past Read.

With Working Directory `EMP` the debugger showed:

```text
Path '/EMP/employees.csv' doesn't exist
```

Why: the user's [home folder was FTP](#tip "The FTP user sees its home folder as /. The emp folder was only reachable through its alias /emp."), and the file was in `emp`.

2. Fix: **Global Elements** tab → double-click `FTP_Config` → give the path as the FTP user sees it, through the alias: Working Directory `/emp` + file path `employees.csv` (or no working directory and the full path `/emp/employees.csv` in the Read's **File path**). The exact final value typed in class wasn't clear in the recording.
3. Switch to the FileZilla Server window and check its log area. When Mule connects you see:

```text
USER ...
PASS ...
230 Logged on
RETR employees.csv
```

Expected: in the **Mule Debugger** tab the payload arrives as CSV, then the rows appear in `EMPLOYEES_INFO` (run the `select` again in MySQL Workbench).

[Servers differ](#tip "Some servers want a leading slash, some don't, and Linux servers care about upper and lower case. Test the connection and path locally first.") on slashes and case.

## 8. Flow 2: Bulk insert

1. Copy Flow 1: under the canvas, click the **Configuration XML** tab, copy its whole `<flow name="ftp-db-insert">` … `</flow>` block, paste it below, and change the `name` to a new one. Back on **Message Flow**, the copy shows as a second flow box.
2. In the copy, right-click the **For Each** → **Delete**. **Mule Palette** → **Database** → drag **Bulk insert** where it was. Click it → **SQL Query Text**:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

It takes the whole list from the payload; each item's keys must match the `:names`. Use it when the file is [known to be small](#tip "Class drawing: For Each for 5 records about 500 ms, Bulk insert about 120 ms.").

## 9. FTP operations (shown in the palette)

**Mule Palette** → click the **FTP** group in the left column. The right column lists:

| Operation | Use |
|---|---|
| Copy, Delete, Rename | As named |
| Create directory | Needs **Create** permission |
| List | Files in a folder |
| Move | Move the file away after processing |
| Read / Write | Read a file / write content to a new or existing file |
| On New or Updated File | Source: polls a directory; **Auto delete** default `false` |

[List changed in 2.x](#tip "In FTP/SFTP 1.x List returns names and contents. In 2.x only names and attributes, so use List then Read for each file.").

## 10. Flow 3: database rows to a file on FTP

`ftp-db-demo`. When done, the flow box holds, left to right:

```text
Scheduler
  Logger
  Database Select
  Logger
  Transform  (DB rows → CSV)
  Logger
  FTP Write
  Logger
```

1. **Core** → **Scheduler** onto an empty part of the canvas (a new flow box) → **Fixed Frequency** → `1` → **MINUTES** ([not seconds](#tip "In class it was firing every 2 seconds by mistake, writing over and over. Changed to 1 minute.")). Check the **Time unit** dropdown, not just the number. Add a **Logger** after it.
2. **Mule Palette** → **Database** → drag **Select** after the Logger → **SQL Query Text**:

```sql
select * from EMPLOYEES_INFO
```

Add a Logger after it.

3. **Core** → **Transform Message** → script on the right (use CSV; the class's [Excel output broke](#tip "Excel said it repaired the xlsx file. The instructor's advice: if Excel doesn't work, use CSV.")):

```dataweave
%dw 2.0
output application/csv
---
payload map ((item, index) -> {
  empId: item.emp_id as String,
  empName: item.emp_name,
  empSalary: item.emp_salary,
  empStatus: item.emp_status
})
```

Add a Logger after it.

4. **Mule Palette** → **FTP** → drag **Write** after that Logger. Click it → **Mule Properties**:

| Field | Value |
|---|---|
| Connector configuration | `FTP_Config` |
| Path | for practice: `employees-out.csv` |
| Content | `#[payload]` |
| Write mode | **OVERWRITE**, **APPEND** or **CREATE_NEW** |

Add a last Logger.

5. **Ctrl+S**, run. Expected: the file appears in the FTP folder on your Desktop (the folder behind the working directory); open it in Notepad or Excel to see the exported rows.

Write modes:

| Mode | Each run |
|---|---|
| Overwrite | Replaces the file content |
| Append | Adds to the end |
| Create new | Creates a new file |

With `select *` + **Append**, the class got [every row again](#tip "Append doesn't skip duplicates. Fetch only the new rows (delta), for example with a Day 53 watermark.") each run (100 … 217, then 100 … 217).

## 11. File and SFTP connectors (shown, not built)

Both come from **Mule Palette** → **Add Modules**, like FTP; their config windows open from **Global Elements** → **Create**.

| Where the file is | Connector | Config needs |
|---|---|---|
| Same server as the Mule runtime | **File** | Working directory only, no login |
| An FTP server | **FTP** | Host, port 21, user, password |
| An SFTP server | **SFTP** | Host, port (usually 22), user, password or key, known hosts file |

Same operations in all three. [SFTP is its own protocol](#tip "SFTP runs over SSH, not FTP plus security. FTP over TLS is FTPS, which has a separate connector."). Class project modules: Database `1.12.1`, File `1.3.4`, FTP `1.5.5`, SFTP `1.4.1`.

## 12. The finished XML (key parts)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<ftp:config name="FTP_Config">
  <ftp:connection host="localhost" port="21" username="${ftp.user}" password="${ftp.password}"
      workingDir="/emp" transferMode="BINARY" passive="true"/>
</ftp:config>

<flow name="ftp-db-insert">
  <scheduler>
    <scheduling-strategy>
      <fixed-frequency frequency="2" timeUnit="MINUTES"/>
    </scheduling-strategy>
  </scheduler>
  <ftp:read config-ref="FTP_Config" path="employees.csv" outputMimeType="application/csv"/>
  <ee:transform>
    <ee:message>
      <ee:set-payload><![CDATA[%dw 2.0
output application/java
---
payload map ((item, index) -> {
  emp_id: item.empid as Number,
  emp_name: item.empname,
  emp_status: item.empstatus,
  emp_salary: item.empsalary as Number,
  emp_designation: item.empdesignation
})]]></ee:set-payload>
    </ee:message>
  </ee:transform>
  <foreach>
    <db:insert config-ref="Database_Config">
      <db:sql>insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)</db:sql>
      <db:input-parameters>#[payload]</db:input-parameters>
    </db:insert>
  </foreach>
</flow>

<!-- Flow 3's write -->
<ftp:write config-ref="FTP_Config" path="employees-out.csv" mode="APPEND"/>
```
