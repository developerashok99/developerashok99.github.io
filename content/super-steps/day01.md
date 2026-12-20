# Day 1 Super steps: orientation and a quick database demo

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

Day 1 was mostly an introduction. The only hands-on part was a short demo by the instructor. It is built properly, click by click, on [Day 5](#tip "Day 5 builds the same Listener → Select → Transform flow with every field, the SQL table and the errors."). Use this page as a preview.

## 1. The demo flow

What the canvas shows at the end: one flow box with a blue title bar, and these round icons joined by arrows, left to right:

```text
HTTP Listener → Logger → Database Select → Logger → Transform Message
```

## 2. Steps shown

1. Menu bar → **File** → **New** → **Mule Project** (or **Shift+Alt+N**). Name: `mule-db-demo` → **Finish**. The project appears in **Project Explorer** (left), and an empty canvas for it opens in the middle.
2. **Mule Palette** (right) → left column → click **HTTP**. The right column shows **Listener** and **Request**. Drag **Listener** onto the canvas. A flow box appears with the Listener at its top left.
3. Click the Listener. Bottom panel → **Mule Properties** → **General**:
   - **Connector configuration**: click the **+** beside it. A window opens with the defaults; check the port is `8081` → **OK**.
   - **Path**: `/db`.
   - **Ctrl+S**.
4. **Mule Palette** → left column → **Add Modules**. The right column lists modules. Drag **Database** into the left column; it now shows there as its own group.
5. **Mule Palette** → **Core** → under **Components** → drag a **Logger** onto the canvas, to the right of the Listener ([why](#tip "In real projects you cannot step through a running app. The log lines are how you see what happened.")). An arrow joins them.
6. **Mule Palette** → left column → **Database** → drag **Select** to the right of the Logger. Click it → **Mule Properties** → **General** → **Connector configuration** → **+**. A window opens; fill it in:

| Field | Value |
|---|---|
| Connection | MySQL Connection |
| JDBC Driver | **Configure** → **Add recommended libraries** |
| Host | `localhost` |
| Port | your MySQL port |
| User / Password | your MySQL user and password |
| Database | your database name (the name used in class was unclear) |

7. In the same window click **Test Connection**. A small message box says `Test connection successful` ([MySQL must be running](#tip "Test Connection opens a real connection, so the MySQL service has to be started first.")) → **OK** → **OK** to close the window.
8. Query on the `EMPLOYEES_INFO` table (the query shown in MySQL Workbench). With the Select still clicked, type it in the **SQL Query Text** box of its **General** tab:

```sql
select * from EMPLOYEES_INFO;
```

9. **Mule Palette** → **Core** → **Logger**. Drag a second Logger to the right of the Select.
10. **Mule Palette** → **Core** → under **Components** → drag **Transform Message** to the end, right of the second Logger. Click it: the bottom panel shows **Input** (left), the mapping lines (middle) and the **Output** script (right). Standard script (the exact class script was not readable):

```dataweave
%dw 2.0
output application/json
---
payload
```

11. **Ctrl+S**. Run: **Project Explorer** (left) → right-click `mule-db-demo` → **Run As** → **Mule Application** (or the green Run button in the toolbar). Watch the **Console** tab in the bottom panel until it prints `DEPLOYED`.

## 3. Test in Postman

Method dropdown (left of the address bar) → **GET**. Type the URL in the address bar → **Send** (blue button, right of the address bar).

| Field | Value |
|---|---|
| Method | GET |
| URL | `http://localhost:8081/db` |

Expected: `200 OK` at the top right of the response area (lower half of Postman), and the table rows as a [JSON array](#tip "The Select returns Java rows. The Transform Message turns them into JSON so the Listener can send them back.") in the body.

## 4. Reference: what the course practises

Nothing to click here. The common requirements named in class (about 80% of projects); each one later appears as a module you add with **Mule Palette** → **Add Modules**, or as a Core component:

| Category | Examples |
|---|---|
| Web services | REST (create and consume), SOAP (consume) |
| File-based | File, FTP, SFTP |
| Databases | Oracle, MySQL, Microsoft SQL Server |
| Messaging | ActiveMQ, Anypoint MQ, VM, Kafka |
| Other systems | Salesforce, Jira, AWS S3, SAP |

For a [connector you have never used](#tip "Read its documentation, build a small proof of concept, then do the real work."), the class advice was documentation first, then a POC.
