# Day 54 Steps: FTP with FileZilla Server (CSV to database, database to a file)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Install FileZilla Server (old 0.9.x on purpose)

1. If an older FileZilla Server is installed: Control Panel → **Programs** → uninstall it.
2. Run the FileZilla Server **0.9.x** installer ([old version](#tip "The newer versions have different settings screens. The instructor shared the 0.9.x installer in the chat.")) → **Yes** → **I Agree** → default settings → **Install**.
3. Note the admin port **14147** during setup.
4. The admin UI opens when the install finishes.

## 2. Connect to the admin interface

| Field | Value |
|---|---|
| Host | `localhost` |
| Port | `14147` |
| Password | The admin password you set (`<your-admin-password>`) |

→ **Connect**. Port 14147 is the [admin UI only](#tip "FileZilla's admin interface. Mule connects to the FTP server itself on port 21, like Workbench vs MySQL's 3306.").

## 3. Create an FTP user and shared folders

1. On the Desktop create two folders: `FTP` and `emp`.
2. FileZilla Server → **Edit → Users** → **Add** → user name (your own, for practice: `ftpuser`) → **OK**.
3. Tick **Password** → `<your-ftp-password>`.
4. **Shared folders** → **Add** → the Desktop `FTP` folder → **Set as home dir**.
5. **Add** → the Desktop `emp` folder → set its alias to [`/emp`](#tip "An alias makes the folder appear on the server under that short path. Use the alias, not the disk path, from Mule.").
6. Permissions on both: tick all (Read, Write, Delete, Append, Create, List…) → **OK**.

Only **Read** ticked means the user can only read files. In companies the FTP team creates the user and folders for you.

## 4. The CSV file

Put `employees.csv` in the `emp` folder. The class file had the header `empid, empname, empstatus, empsalary`. A designation column is added here for practice, because the insert has five values:

```text
empid,empname,empstatus,empsalary,empdesignation
100,Praveen,A,75000,Developer
1001,Ram,Active,80000,Tester
```

First row = [header](#tip "Field names. Without them there is no way to tell what each value is. Present 99% of the time.").

## 5. Add the FTP connector and its config

1. Mule Palette → **Add Modules** → **FTP** → drag it into the project (the class project had FTP `1.5.5`).
2. Global Elements → **Create** → **FTP Config**:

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

3. **Test Connection** → established successfully.

## 6. Flow 1: read the CSV and insert each row

`ftp-db-insert`:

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

1. **Scheduler** → Fixed Frequency → `2` → **MINUTES**.
2. **FTP → Read**:

| Field | Value |
|---|---|
| Connector configuration | `FTP_Config` |
| File path | `employees.csv` |
| MIME type | `application/csv` |

The file path is [joined to the working directory](#tip "Working directory + file path. Or leave the working directory empty and give the full path here.").

3. **Transform Message** → Java ([For Each needs it](#tip "For Each can't iterate CSV text. A Java list of objects can be iterated.")). The class used `payload map`; the field list wasn't recorded, so this one is for practice:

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

4. **For Each** (collection `#[payload]`) → inside it a Logger, **Database → Insert**, a Logger:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

Input parameters ([left = DB column, right = file field](#tip "Map them carefully. A wrong name gives null in that column.")):

```dataweave
#[{
  emp_id: payload.emp_id,
  emp_name: payload.emp_name,
  emp_status: payload.emp_status,
  emp_salary: payload.emp_salary,
  emp_designation: payload.emp_designation
}]
```

5. MySQL Workbench before the run: `select * from EMPLOYEES_INFO;` (class: records up to 211).

## 7. The path error in class, and the fix

With Working Directory `EMP` the debugger showed:

```text
Path '/EMP/employees.csv' doesn't exist
```

Why: the user's [home folder was FTP](#tip "The FTP user sees its home folder as /. The emp folder was only reachable through its alias /emp."), and the file was in `emp`.

Fix: give the path as the FTP user sees it, through the alias: Working Directory `/emp` + file path `employees.csv` (or no working directory and the full path `/emp/employees.csv`). The exact final value typed in class wasn't clear in the recording.

Check FileZilla Server's log window:

```text
USER ...
PASS ...
230 Logged on
RETR employees.csv
```

Expected: the payload arrives as CSV, then the rows appear in `EMPLOYEES_INFO`.

[Servers differ](#tip "Some servers want a leading slash, some don't, and Linux servers care about upper and lower case. Test the connection and path locally first.") on slashes and case.

## 8. Flow 2: Bulk insert

Copy Flow 1 and replace the For Each with one **Database → Bulk insert**:

```sql
insert into EMPLOYEES_INFO values (:emp_id,:emp_name,:emp_status,:emp_salary,:emp_designation)
```

It takes the whole list from the payload; each item's keys must match the `:names`. Use it when the file is [known to be small](#tip "Class drawing: For Each for 5 records about 500 ms, Bulk insert about 120 ms.").

## 9. FTP operations (shown in the palette)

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

`ftp-db-demo`:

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

1. **Scheduler** → Fixed Frequency → `1` → **MINUTES** ([not seconds](#tip "In class it was firing every 2 seconds by mistake, writing over and over. Changed to 1 minute.")).
2. **Database → Select**:

```sql
select * from EMPLOYEES_INFO
```

3. **Transform Message** (use CSV; the class's [Excel output broke](#tip "Excel said it repaired the xlsx file. The instructor's advice: if Excel doesn't work, use CSV.")):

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

4. **FTP → Write**:

| Field | Value |
|---|---|
| Connector configuration | `FTP_Config` |
| Path | for practice: `employees-out.csv` |
| Content | `#[payload]` |
| Write mode | **OVERWRITE**, **APPEND** or **CREATE_NEW** |

5. Run. Expected: the file appears in the FTP folder; open it in Notepad or Excel.

Write modes:

| Mode | Each run |
|---|---|
| Overwrite | Replaces the file content |
| Append | Adds to the end |
| Create new | Creates a new file |

With `select *` + **Append**, the class got [every row again](#tip "Append doesn't skip duplicates. Fetch only the new rows (delta), for example with a Day 53 watermark.") each run (100 … 217, then 100 … 217).

## 11. File and SFTP connectors (shown, not built)

| Where the file is | Connector | Config needs |
|---|---|---|
| Same server as the Mule runtime | **File** | Working directory only, no login |
| An FTP server | **FTP** | Host, port 21, user, password |
| An SFTP server | **SFTP** | Host, port (usually 22), user, password or key, known hosts file |

Same operations in all three. [SFTP is its own protocol](#tip "SFTP runs over SSH, not FTP plus security. FTP over TLS is FTPS, which has a separate connector."). Class project modules: Database `1.12.1`, File `1.3.4`, FTP `1.5.5`, SFTP `1.4.1`.

## 12. The finished XML (key parts)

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
