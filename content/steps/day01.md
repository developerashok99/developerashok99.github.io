# Day 1 Steps: orientation and a quick database demo

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Day 1 was mostly an introduction. The only hands-on part was a short demo by the instructor. It is built properly, click by click, on [Day 5](#tip "Day 5 builds the same Listener → Select → Transform flow with every field, the SQL table and the errors."). Use this page as a preview.

## 1. The demo flow

```text
HTTP Listener → Logger → Database Select → Logger → Transform Message
```

## 2. Steps shown

1. Anypoint Studio → new Mule project → name `mule-db-demo`.
2. Drag an **HTTP Listener** → connector configuration with the defaults, port `8081` → Path: `/db` → **Ctrl+S**.
3. Mule Palette → **Add Modules** → drag **Database** into the module list.
4. Drag a **Logger** after the Listener ([why](#tip "In real projects you cannot step through a running app. The log lines are how you see what happened.")).
5. Drag the Database **Select** after the Logger → **Connector configuration** → **+**:

| Field | Value |
|---|---|
| Connection | MySQL Connection |
| JDBC Driver | **Configure** → **Add recommended libraries** |
| Host | `localhost` |
| Port | your MySQL port |
| User / Password | your MySQL user and password |
| Database | your database name (the name used in class was unclear) |

6. **Test Connection** → `Test connection successful` ([MySQL must be running](#tip "Test Connection opens a real connection, so the MySQL service has to be started first.")).
7. Query on the `EMPLOYEES_INFO` table (the query shown in MySQL Workbench):

```sql
select * from EMPLOYEES_INFO;
```

8. Drag a second **Logger** after the Select.
9. Drag a **Transform Message** at the end. Standard script (the exact class script was not readable):

```dataweave
%dw 2.0
output application/json
---
payload
```

10. Run the app → Console shows `DEPLOYED`.

## 3. Test in Postman

| Field | Value |
|---|---|
| Method | GET |
| URL | `http://localhost:8081/db` |

Expected: `200 OK` and the table rows as a [JSON array](#tip "The Select returns Java rows. The Transform Message turns them into JSON so the Listener can send them back.").

## 4. Reference: what the course practises

The common requirements named in class (about 80% of projects):

| Category | Examples |
|---|---|
| Web services | REST (create and consume), SOAP (consume) |
| File-based | File, FTP, SFTP |
| Databases | Oracle, MySQL, Microsoft SQL Server |
| Messaging | ActiveMQ, Anypoint MQ, VM, Kafka |
| Other systems | Salesforce, Jira, AWS S3, SAP |

For a [connector you have never used](#tip "Read its documentation, build a small proof of concept, then do the real work."), the class advice was documentation first, then a POC.
