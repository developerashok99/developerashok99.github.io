# Day 54 Deep dive: files, FTP and SFTP integrations, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the FileZilla screens, the three flows and the path error. This page explains the topic: how a file integration decides which file is "new", why you move a file after processing it, what Append really does, and how FTP, FTPS and SFTP differ. It also covers a list of failures with their fixes, how real projects do it, and how to run your own FTP and SFTP server on Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day54.md).

## 1. The problem in one minute

Every night at 1 a.m. the HR system drops `employees.csv` into a folder on a file server. Your Mule app reads it at 2 a.m. and loads the rows into the database. On Monday that works.

On Tuesday the file is still there, because nobody removed it, and HR's export failed that night. Your app reads Monday's file again and inserts every employee a second time. On Wednesday HR's export is slow and is still writing the file at 2 a.m.; your app reads half a file and loads half the employees. On Thursday the app runs on two CloudHub workers, both pick up the file, and everything goes in twice again.

None of these are bugs in a connector. They are the questions every file integration has to answer:

- **Which file is new?** How does the app know it has not processed this file before?
- **Is the file complete?** Has the sender finished writing it?
- **What happens to it afterwards?** Deleted, moved to an archive, or left for someone else?
- **What if the processing fails halfway?** Is it safe to run again?

The class built the happy path. This page is about those four questions, because they decide whether the integration survives its first month.

## 2. The idea that makes everything else make sense

**A folder has no memory.** A database can mark a row as processed; a file server can only hold files. So the only reliable way to say "this one is done" is to **change where the file is**: move it to `processed/` when it worked, and to `error/` when it didn't. The input folder then always means "files nobody has handled yet".

```mermaid
flowchart TD
  Poll[Poll the input folder] --> Found{New file?}
  Found -->|No| Poll
  Found -->|Yes| Stable{Size stopped changing?}
  Stable -->|No| Poll
  Stable -->|Yes| Proc[Read and process]
  Proc --> Ok{Worked?}
  Ok -->|Yes| Done[Move to processed]
  Ok -->|No| Err[Move to error]
```

What follows from it:

- **Moving is better than deleting.** Both empty the input folder, but a moved file can be looked at and replayed when someone asks "what did we receive on the 3rd?". Delete only when the business says the file has no value after loading.
- **The move is the last step, never the first.** If you move first and the database insert then fails, the file sits in `processed/` and nobody retries it. If the insert fails before the move, the file stays in the input folder and the next poll tries again.
- **Retrying means the load must be safe to repeat** (idempotent). If 300 of 500 rows went in before a failure, the retry inserts those 300 again unless the database refuses duplicates. Give the table a primary key on the employee ID, or use an upsert (`INSERT ... ON DUPLICATE KEY UPDATE` in MySQL), and a second run changes nothing.
- **A half-written file looks like a normal file.** The poller must wait until the file stops growing, or the sender must signal "complete" (see §4.4).

### The two ways to start a file flow

- **Scheduler + Read** (what the class built): the flow wakes on a timer and reads a file whose **name you know**. Good when the sender always uses the same name. If the file isn't there, Read fails and you must handle that error.
- **On New or Updated File** (the source the class only showed): the connector itself lists the folder on a schedule and starts the flow once **per matching file**, with the file's name, size and timestamp in `attributes`. Good when names change (`employees_20261213.csv`) or several files can arrive.

The source decides "new" in one of three ways, which MuleSoft's *On New or Updated File* page describes: **Auto delete** (the file is deleted after processing), **Move to directory** (it is moved after processing, same effect but the file is kept), or **Watermark** (only files created or updated after the last poll). Without one of them, the same file triggers the flow on every poll. That is the source version of the Tuesday story.

## 3. Build it, with a check after each step

The class built three flows ([super-detailed §6–10](../super-detailed-notes/day54.md#6-flow-1--ftp-read--for-each-insert)). Here they are as one robust flow, step by step, each with what you should see.

### Step 1: know your server before you open Studio

Get these from the file server team, in writing: host, port, protocol (FTP, FTPS or SFTP), username, how you log in (password or key), the folder for input, and where processed files should go. Then test them **outside Mule** with a plain client (FileZilla client, WinSCP, or `sftp`/`lftp` on Linux).

**You should see:** you log in, `ls` shows the folder, and you can download the file by hand. If a plain client can't do it, Mule won't either, and you have saved yourself an hour of debugging Studio.

### Step 2: the connector configuration

- **Working directory**: the folder that relative paths start from. Write it as the server shows it to *you*, not as it sits on the server's disk.
- **Host / Port**: `21` for FTP, `22` for SFTP.
- **Transfer mode BINARY**: sends the bytes exactly as they are. ASCII mode lets the server change line endings, which can corrupt anything that isn't plain text (an `.xlsx` file, a zip). Keep BINARY unless you have a reason.
- **Passive mode true**: in FTP the file travels over a **second** connection. In passive mode your app opens that second connection to the server, which is what works through firewalls and NAT. That is why it is the default.

**You should see:** Test Connection succeeds. That proves login only, not that your path is right.

### Step 3: the path, and why it broke in class

This is the part that cost the class most of its time ([§7.1](../super-detailed-notes/day54.md#71-the-path-error)). The rule is: **an FTP path is a path on the server as your user sees it**, and a user usually sees a "jail": their home folder appears as `/`.

In class the user's home was the desktop `FTP` folder, and `employees.csv` was in a different folder reachable only through the alias `/emp`. So `/EMP/employees.csv` didn't exist for that user, even though the file existed on the disk. Three facts to take from it:

- **The server's disk path means nothing to the client.** `C:\Users\...\Desktop\emp` is how the server stores it; the client sees `/emp`.
- **Case matters on most servers.** Linux servers treat `EMP` and `emp` as different folders. FileZilla on Windows forgave it; a real server usually won't.
- **Working directory + file path are joined.** With working directory `/emp`, the file path is just `employees.csv`. With no working directory, use the full path `/emp/employees.csv`. Mixing them (working directory set *and* a full path in Read) is the usual source of confusion.

**You should see:** the Read operation returns the file, with `attributes.fileName` = `employees.csv` and `attributes.size` greater than 0. The server's log shows your login and a `RETR employees.csv` line, as FileZilla's did.

### Step 4: CSV to rows

The payload arrives as CSV text. A Transform with `output application/java` turns it into a list of objects, one per row, keyed by the header names.

```dataweave
%dw 2.0
output application/java
---
payload map (row) -> {
  emp_id: row.empid as Number,
  emp_name: row.empname,
  emp_status: row.empstatus,
  emp_salary: row.empsalary as Number
}
```

Two details that bite:

- **Header names are keys, exactly as written.** A header `emp id` (with a space) or a byte-order mark at the start of the file makes `row.empid` return `null`. If a column arrives empty, log `keysOf(payload[0])` and look at the real names.
- **Everything in CSV is text.** Cast numbers and dates yourself, as above, or the database may reject them or store them wrongly.

**You should see:** in the debugger, the payload is an array with one entry per data row, and no entry for the header.

### Step 5: For Each insert or Bulk insert

- **For Each + Insert** makes one database round trip per row. The class measured about 500 ms for 5 rows.
- **Bulk insert** sends all rows in one batch. The class measured about 120 ms for the same 5 rows ([§8](../super-detailed-notes/day54.md#8-flow-2--bulk-insert)).

The real difference is not speed, it is **what a failure looks like**. With For Each, row 301 failing leaves 300 rows in the table. With Bulk insert, behaviour on a bad row depends on the database and driver, so wrap it in a transaction if you need all or nothing. Either way, the primary key or upsert from §2 is what makes a rerun safe.

For a large file (hundreds of thousands of rows), don't build one huge list: a **Batch Job**, or For Each with a **batch size**, keeps memory steady. The class's rule (bulk for files you know are small) is a good default.

**You should see:** `select count(*) from EMPLOYEES_INFO` grows by exactly the number of data rows. Run the flow twice: with a primary key, the second run fails on duplicates (or changes nothing with an upsert) instead of doubling the table.

### Step 6: move the file, last

After the insert, add **Move**: source path `employees.csv`, target directory `processed/`. Put the same Move to `error/` in the flow's error handler. If you use the On New or Updated File source, its **Move to directory** setting does this for you.

**You should see:** after a good run the input folder is empty and `processed/employees.csv` exists. Break the insert on purpose (wrong table name): the file lands in `error/`.

A detail: if two files with the same name arrive on different days, the second Move fails because the target exists. Use **Rename to** with a date in the name (`employees_2026-12-13.csv`), or move into a dated folder.

## 4. The doubts you will have

### 4.1 Why did List change between 1.x and 2.x?

In FTP and SFTP connector 1.x, List returned each file **with its content**. MuleSoft's upgrade guides for the 2.0 versions say List now returns only the file **paths and attributes**, and no longer reads the content. Reading every file just to list a folder was slow and used memory for files you might not want. So in 2.x the pattern is List, then For Each with Read for the files you choose. The class's project used FTP 1.5.5, so if you copy that code into a newer project, check every List.

### 4.2 What does Append actually do?

It adds the new bytes to the end of the existing file. That's all. It doesn't merge rows or skip duplicates. So:

- **Append needs delta data.** If the query is `select *`, every run appends the whole table again, which is what the class saw (100 to 217, then 100 to 217 again). Fetch only the rows changed since the last run with a watermark ([Day 53 §7](../super-detailed-notes/day53.md#7-select-using-the-watermark)).
- **Append only makes sense for line-based text.** Appending a CSV adds rows (but you'll want the header only once: use `header=false` on the appended runs). Appending an **`.xlsx` file breaks it**, because an xlsx is a zip archive with its own internal structure; two of them stuck together are not one valid workbook. That is the most likely reason Excel offered to "repair" the class's file, together with the scheduler firing every 2 seconds and writing over a file that was still being written.

### 4.3 Overwrite, Append or Create new: which one for a daily export?

- **Overwrite**: the file always holds the full current picture. Simple, but the reader may catch it mid-write.
- **Append**: a growing log of changes. Needs delta data and a plan for when the file gets too large.
- **Create new**: fails if the name already exists. Combine it with a **unique name** (`employees_${timestamp}.csv`) and you get one file per run, which is what most receiving systems prefer. It also means a run can never silently destroy a previous file.

### 4.4 How do I avoid reading a file that is still being written?

Three ways, best first:

1. **The sender writes under a temporary name and renames when done** (`employees.csv.tmp` → `employees.csv`), and you only match `*.csv`. A rename on the same server is instant, so you never see a half file. Ask the sender team for this.
2. **The sender drops a marker file** (`employees.done`) after the data file. You poll for the marker and then read the data file.
3. **Size check**: the source's **Time Between Size Check** setting (Advanced tab) reads the size twice with a pause between, and only processes the file if it didn't change. MuleSoft's page describes it as a way to wait until a file is completely written.

And do the same when **you** are the sender: write `employees.csv.tmp`, then Rename.

### 4.5 FTP, FTPS and SFTP: what is actually different?

The class described SFTP as "FTP with extra security". More precisely, they are different protocols:

- **FTP**: the old protocol. Port 21 for commands plus a second connection for data. **Username, password and file contents travel as plain text.** Anyone on the network path can read them.
- **FTPS**: FTP wrapped in TLS, the same encryption HTTPS uses. Same commands and the same two-connection design, but encrypted. MuleSoft has a separate **FTPS connector** for it.
- **SFTP**: the **SSH File Transfer Protocol**. Nothing to do with FTP except the job it does. It runs over one SSH connection, usually port 22, and can log in with a password or an **SSH key**. This is what most companies use today, because one port is easy to open in a firewall and key login avoids shared passwords.

So when a team says "secure FTP", ask which one. The connector, the port and the firewall rule all differ.

### 4.6 What are "known hosts" and "identity file" in the SFTP config?

- **Identity file**: your **private key**, used instead of (or as well as) a password. The server holds the matching public key. MuleSoft's SFTP connection example keeps it in `src/main/resources/keys/` and points at it with `${app.home}/keys/private.pem`, plus a **passphrase** if the key has one. Use PEM format; MuleSoft's troubleshooting page notes that PuTTY's PPK format fails with connector 2.0 and later.
- **Known hosts file**: the list of server keys you trust. It is how your app checks that it is talking to the real server and not an impostor. Get the server's key from the server team and put it there.
- **Preferred authentication methods**: the order to try, for example `PUBLIC_KEY` then `PASSWORD`.

### 4.7 When do I use the File connector instead?

When the folder is on the **same machine as the Mule runtime**: a local disk, or a network share mounted into that machine's file system (NFS on Linux, a mapped drive on Windows). No host, no login: the runtime's own operating-system user needs permission to the folder. On CloudHub there is no folder you control, so the File connector is only useful there for temporary files. For anything that must survive a restart, use FTP/SFTP or S3 (Day 57).

### 4.8 Do I need to close the connection, or worry about connection limits?

The connector manages connections for you. But file servers often limit how many sessions one user may open. A scheduler firing every 2 seconds, or many parallel For Each iterations, can hit that limit, and the server then refuses new logins. Keep the poll frequency sensible (minutes, not seconds) and keep parallel reads low.

### 4.9 What happens on two CloudHub workers?

Whether each worker polls depends on the platform and the connector version. For the **On New or Updated File** source, MuleSoft's FTP upgrade guide says newer versions poll on the primary node only by default in a cluster (CloudHub 2.0 included), while in 2.x every worker polled. Don't rely on either: the safe design is the one from §2 (process, then move), with an idempotent load so a second pickup does no harm. If in doubt, run file-polling apps on one worker.

## 5. When it breaks

**`Path '/EMP/employees.csv' doesn't exist`**
- *Why:* The path isn't valid for this user: wrong case, the server's disk path instead of the user's view, or working directory and file path joined wrongly
- *Fix:* Log in with a plain client as the same user, `cd` to the file, and copy the path it shows

**Test Connection works, but the first Read or List hangs, then times out**
- *Why:* Classic FTP data-connection problem: the login connection (port 21) is open, but the passive data ports are blocked by a firewall
- *Fix:* Ask the server team for the passive port range and get it opened from the Mule server; or move to SFTP, which needs one port

**Login refused with a correct password**
- *Why:* The user exists but has no access from your IP, or the server only allows FTPS or key login
- *Fix:* Check the server log; confirm the protocol and allowed IPs with the server team

**The same file is processed on every poll**
- *Why:* On New or Updated File with no Auto delete, Move to directory or Watermark
- *Fix:* Set one of the three; Move to directory is the usual choice

**Half the rows load, or the CSV ends mid-line**
- *Why:* The file was read while the sender was still writing it
- *Fix:* Temporary name and rename, a marker file, or Time Between Size Check (§4.4)

**Every row is inserted twice after a rerun**
- *Why:* The load isn't idempotent and the file was processed again
- *Fix:* Primary key or upsert, and move the file only after a successful load

**A column arrives as `null` although the file has values**
- *Why:* The header name differs from the key you used (spaces, case, a byte-order mark)
- *Fix:* Log the real keys; rename them in the transform

**Excel says the file needs repair**
- *Why:* Append on an `.xlsx`, overlapping writes, or ASCII transfer mode
- *Fix:* Overwrite or Create new for Excel, BINARY mode, sensible schedule; or write CSV

**Create directory or Write is refused**
- *Why:* The user lacks Create or Write permission on that folder (as the class showed with FileZilla's permission boxes)
- *Fix:* Ask the server team for the permission, or write only where you are allowed

**Move fails because the target already exists**
- *Why:* A file with the same name was moved there earlier
- *Fix:* Rename with a timestamp, or move into a dated folder

## 6. How real projects do it

### The folder layout

Agree one layout with the sender and stick to it:

```text
/hr/inbound/      files waiting to be processed (you read here)
/hr/processed/    loaded successfully (moved here, kept 30–90 days)
/hr/error/        failed; someone looks at these
/hr/outbound/     files you write for others
```

Your MuleSoft user needs read and delete (or rename) on `inbound`, write on `processed` and `error`, and nothing anywhere else.

### Configuration and secrets

Host, port, user, folders and the poll schedule go into the per-environment property files, with the password or key passphrase encrypted ([Day 14 Deep dive](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)). Dev and prod point at different servers or at least different folders; never let a dev app poll the prod inbound folder, or it will "steal" real files.

### Protocol

Plain FTP is acceptable only inside a closed network, and many security teams forbid it everywhere. Expect **SFTP with key login** for anything leaving the company, sometimes with the file itself also encrypted (PGP) before it is sent.

### Deployment targets

- **On-premises / your own server**: all three connectors work; the File connector can read local or mounted folders.
- **CloudHub 1.0 and 2.0**: FTP/SFTP/FTPS reach outside servers; the partner usually needs your app's **outbound IP** to allow it. CloudHub 1.0 gives static IPs per app as an option; CloudHub 2.0 gives them per private space. The File connector is only for scratch files there.
- **Runtime Fabric**: like on-premises, but the "local" disk belongs to a container that can be replaced at any time, so treat it like CloudHub.

### Monitoring

A file that never arrives is the most common failure, and no error is raised for it. Add a check: if no file was processed by 3 a.m., log an error or send an alert.

### Big files

For files of hundreds of MB, keep the payload **streamed** (the connector streams by default) and avoid steps that load it all into memory (logging `#[payload]`, converting the whole file to Java at once). Batch processing reads the records as a stream.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **How do you make sure a file is processed only once?** Move it out of the input folder after a successful load (or use the source's Move to directory, Auto delete or Watermark), and make the load idempotent with a key or upsert so a repeat does no harm.
2. **Move or delete after processing?** Move: it gives an audit trail and lets you replay a file. Delete only if the business agrees the file has no later value.
3. **How do you avoid reading a half-written file?** The sender writes to a temp name and renames; or a marker file; or the connector's Time Between Size Check.
4. **FTP vs FTPS vs SFTP?** FTP is plain text; FTPS is FTP over TLS; SFTP is a different protocol that runs over SSH, usually port 22, with password or key login.
5. **Why does FTP need passive mode?** FTP uses a second connection for data. In passive mode the client opens it, which works through firewalls and NAT; the server's passive port range must be open.
6. **Your Append file has duplicates. Why?** Append adds whatever you write; the query must return only new rows, tracked with a watermark.
7. **How do you process a 2 GB CSV?** Stream it, and use a Batch Job (or For Each with a batch size) so only a slice of records is in memory at a time.
8. **What does the File connector need that FTP doesn't?** Operating-system permission for the runtime's user on the folder; there is no login of its own.

## 8. Try it yourself

1. **Make the load safe to repeat.** Add a primary key on `emp_id` (or use `INSERT ... ON DUPLICATE KEY UPDATE`) and run the For Each flow twice on the same file. *Expected:* the row count after the second run is the same as after the first.
2. **Switch to the source.** Replace Scheduler + Read with **On New or Updated File** on the input folder, with Move to directory `processed`. Drop two CSV files in. *Expected:* the flow runs once per file, both files end up in `processed`, and nothing runs again on the next poll.
3. **Prove the Excel append theory.** Write the DB rows to `out.xlsx` with mode Append, twice. *Expected:* Excel reports a problem with the file. Repeat with Overwrite: it opens cleanly. Repeat with CSV and Append: it opens, with the rows twice.

## 9. Where to read more

- The exact FileZilla screens, permissions and alias: [super-detailed §4](../super-detailed-notes/day54.md#4-ftp-servers-and-filezilla-installation).
- The path error as it happened: [super-detailed §7.1](../super-detailed-notes/day54.md#71-the-path-error).
- List in 1.x vs 2.x: [super-detailed §9.1](../super-detailed-notes/day54.md#91-list-in-1x-vs-2x).
- Write modes and the Excel problem: [super-detailed §10.1](../super-detailed-notes/day54.md#101-write-modes) and [§10.2](../super-detailed-notes/day54.md#102-problems-in-the-demo).
- Fetching only new rows for Append: [Day 53 §7](../super-detailed-notes/day53.md#7-select-using-the-watermark).
- Putting the same file into cloud storage instead: [Day 57 Deep dive](../deep-dive/day57.md).

## On Linux

The class was taught on Windows with FileZilla Server. On Linux, these are the only things that change for this lesson:

- **An FTP server for practice:** `sudo apt install vsftpd`. In `/etc/vsftpd.conf` set `local_enable=YES` and `write_enable=YES` (and `chroot_local_user=YES` with `allow_writeable_chroot=YES` to jail users in their own home, which vsftpd otherwise refuses when that home is writable), then `sudo systemctl restart vsftpd`. Real Linux users log in, so create one: `sudo adduser muleftp`.
- **An SFTP server instead (closer to real work):** `sudo apt install openssh-server`, `sudo systemctl enable --now ssh`, then test with `sftp muleftp@localhost`. Every Linux user with SSH access can use SFTP; no extra software. For key login, put the public key in `/home/muleftp/.ssh/authorized_keys`.
- **Folders and permissions:** `sudo -u muleftp mkdir -p /home/muleftp/hr/{inbound,processed,error}`. The FTP/SFTP user needs write permission on a folder to create, rename or move files in it.
- **Paths:** forward slashes, and case-sensitive: `/hr/Inbound` and `/hr/inbound` are different folders. With a chroot jail, the user's home appears as `/`.
- **Is the server listening?** `ss -ltnp | grep -E ':21|:22'` shows the FTP and SSH ports.
- **Test without Mule:** `lftp -u muleftp localhost` (FTP) or `sftp muleftp@localhost` (SFTP), then `ls`, `put`, `get`. Install the client with `sudo apt install lftp`.
- **File connector:** the folder must be readable and writable by the Linux user that runs Studio or the Mule runtime; check with `ls -l` and fix with `chown` or `chmod`, not by running Mule as root.
- **Line endings:** a CSV made on Windows has `\r\n` line endings; on Linux `file employees.csv` shows "with CRLF line terminators". DataWeave reads both, but a stray `\r` can end up in the last column if a file mixes them.
