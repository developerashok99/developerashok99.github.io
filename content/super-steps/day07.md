# Day 7 Super steps: the Mule event in the debugger, variables, Anypoint account, Hello World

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

## 1. Debug the Day 5 app

1. **Project Explorer** (left) → open the Day 5 project `db-select-demo` with the **>** arrow; its flow is on the canvas (Listener `/empdetails` → Logger → Database Select → Logger → Transform Message → Logger).
2. On the canvas, right-click the first Logger after the Listener → **Add breakpoint**.
3. Right-click on white space in the canvas (inside the canvas, not on a component) → **Debug**. Studio says errors exist in the project → [continue](#tip "The class continued past this warning and the app deployed."). Wait for `DEPLOYED` in the **Console** tab (bottom panel).
4. Postman: method dropdown (left of the address bar) → **GET**. Address bar: `http://localhost:8081/empdetails?empid=123`. Under the address bar → **Body** tab → **raw** → **JSON** (dropdown at the right end of that row):

   ```json
   { "empid": 120 }
   ```

5. **Send** (blue button, right of the address bar). Postman keeps waiting; Studio stops at the breakpoint. Bottom panel → open the **Mule Debugger** tab.

Expected, in the **Variables and watches** area of the Mule Debugger tab (click the arrow beside an entry to expand it):

| Entry | What you see |
|---|---|
| Payload | `{ "empid": 120 }`, the body, still JSON |
| Vars | 0 |
| Attributes | queryParams `empid=123`, uriParams empty, 9 headers, method GET, paths |

6. To read all attributes: click the **Attributes** entry → **Ctrl+A**, **Ctrl+C** → open Notepad++ → **Ctrl+V**. Part of it:

   ```text
   Method=GET
   Listener path=/empdetails
   Query String=empid=123
   Request Uri=/empdetails?empid=123
   Scheme=http
   Headers=[
      content-type=application/json
      user-agent=PostmanRuntime/7.42.0
      host=localhost:8081
      ...
   ]
   Query Parameters=[
      empid=123
   ]
   URI Parameters=[]
   ```

Vars is 0 because variables are [always empty at the start](#tip "Nothing from outside goes into variables. They are created only inside the flow."). The 9 headers came [without setting any](#tip "Postman adds default headers such as host, accept, content-type and user-agent. Its Headers tab shows them as auto-generated."). To see them in Postman: **Headers** tab under the address bar.

## 2. Try expressions with x+y

**Mule Debugger** tab (bottom panel) → click the **x+y** button (evaluate expression). In the box it opens, type each expression below; Studio shows the value it gives for the paused event.

```dataweave
payload
payload.empid
attributes.queryParams
attributes.queryParams.empid
attributes.uriParams
attributes.headers
attributes.headers.'content-type'
```

Mistakes the class made on purpose:

| Typed | Result |
|---|---|
| `Payload.empid` | Does not work: `payload` is lower case |
| `attributes.headers.'Content-Type'` | Nothing: header keys are stored in lower case |
| `queryParams` with a letter missing | Nothing |

Header names with a `-` need [quotes](#tip "Without quotes, DataWeave reads the dash as a minus sign.").

## 3. See the Select overwrite payload and attributes

1. **Mule Debugger** tab → **Next processor**, again and again, until you pass the **Database Select** on the canvas.
2. At the next Logger, expected in **Variables and watches**:

| Entry | After the Select |
|---|---|
| Payload | the database row (Java, `CaseInsensitiveHashMap`) |
| Attributes | `null` |
| Vars | unchanged |

The attributes are [lost](#tip "A connector that calls an outside system replaces payload and attributes with its own result.") after the Select.

## 4. Save the query parameter in a variable

1. **Mule Palette** (right) → **Search in palette** box (top) → type `Set Variable`. Drag **Set Variable** onto the canvas and drop it on the arrow [before the Database Select](#tip "After the Select the attributes are gone, so the query parameter must be saved before it."), so it sits between the first Logger and the Select.
2. Click it → bottom panel → **Mule Properties** → **General**:

| Field | Value |
|---|---|
| Name | `employeeID` |
| Value | click **fx**, then the expression below |

   ```dataweave
   #[ attributes.queryParams.empid ]
   ```

The key must match the Postman key exactly: `empid` ([case-sensitive](#tip "The audio said EMPID, but the Postman key was empid. The variable name is case-sensitive too: vars.employeeId would not find employeeID.")).

3. Flow now, on the canvas left to right: Listener → Logger → **Set Variable** → Select → Logger → Transform Message → Logger.
4. **Ctrl+S** ([redeploys by itself](#tip "Saving rebuilds and redeploys the running app.")); wait for `DEPLOYED` in the **Console**. In Postman, **Send** the same request.

Expected, in **Mule Debugger** → **Variables and watches**: **Vars** = 1; expand it to see `employeeID = "123"`, media type `application/java` ([why Java](#tip "There is no output directive, so DataWeave keeps the Java type. Fine for a value used only inside the flow.")). Step on with **Next processor**: after the Select, payload and attributes change but `employeeID` is still there to the end.

Read it later with:

```dataweave
vars.employeeID
```

## 5. Two other ways to set payload and variables

- **Set Payload** (find it with **Search in palette**) → click it → **Mule Properties** → **General** → **Value**:

  ```dataweave
  %dw 2.0
  output application/json
  ---
  payload
  ```

  Without the `output` line the payload [stays Java](#tip "The Listener cannot send a Java object as the HTTP body, so the response fails with an invalid-data error, as on Day 5.").

- **Transform Message** → click it → above the script, the **Add new target** icon (the **+**, next to **Output Payload**) → a small window: Output: **Variable** → give a name → **OK** → write the script in the now-empty script area. The dropdown above the script switches between the payload and each variable.

| Component | Sets |
|---|---|
| Set Payload | payload only |
| Set Variable | one variable |
| Transform Message | payload, variables and attributes |

## 6. Postman response at the end

On the canvas, right-click the Logger → **Remove breakpoint**. **Mule Debugger** tab → **Resume**. Postman stops waiting and shows, in the lower half, `200 OK` at the top right and this body:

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

An [array with one object](#tip "The Select returns a list of rows. The keys are the table's column names.").

## 7. Create an Anypoint Platform account

In the browser:

1. Anypoint Platform → **Sign up**. A sign-up form opens.
2. Fill in first name, last name, email, job title, country, state, company name (any), number of employees, username, password. Phone and industry are optional.
3. Tick **I'm not a robot** → agree → **Create account**.
4. Open your email, click the verification link → back on Anypoint Platform → **Sign in** with the username and password. The Anypoint Platform home page opens.

The trial lasts about [30 days](#tip "After that, sign up again with a new username, using the same or a new email.").

## 8. Install Anypoint Studio

1. Anypoint Platform → **Anypoint Studio download**. A download page opens: Product: **Anypoint Studio**, Version: latest, your OS → enter your email → **Download**. A ZIP file downloads (it is large; the class waited 15 to 20 minutes).
2. In your Downloads folder, right-click the ZIP → **Extract All**.
3. Move the extracted folder to a [short path](#tip "Deep paths inside Downloads cause trouble. The class used a folder straight under the C drive.") such as `C:\`.
4. Open the folder → double-click **AnypointStudio.exe**. Studio starts; its window is the one in section 0.

Java and Maven come [embedded](#tip "Older versions needed Java and Maven installed separately. Now you just unzip and run."). The class used Studio 7.12 (runtime 4.4.0 EE); a newer one is fine. In **Project Explorer**, expanding a project shows the runtime it uses (the class saw **Mule Server 4.4.0 EE** and **JRE System Library [JDK 8 (Embedded)]**).

Also install **Postman** and **Notepad++**.

## 9. Anypoint Platform modules: where to click

From the Anypoint Platform home page. **☰** is the menu button at the top left; it lists every module.

| Module | Open it from |
|---|---|
| Design Center | Home → **Start designing**, or ☰ → **Design Center** |
| Exchange | Home → **Discover and share**, or ☰ → **Exchange** |
| Runtime Manager | ☰ → **Runtime Manager** |
| API Manager | ☰ → **API Manager** |
| Anypoint Monitoring | ☰ → **Monitoring** |

Shown, not used today: Runtime Manager's **Deploy Application** form and API Manager's **Policies** page.

## 10. Practice: Hello World app

1. Studio menu bar → **File** → **New** → **Mule Project** → name `hello-world-demo-app` → **Finish**. It appears in **Project Explorer** and its empty canvas opens.
2. **Mule Palette** → **HTTP** → drag **Listener** onto the canvas. Click it → **Mule Properties** → **General** → **Connector configuration** → **+** → keep the defaults (port 8081) → **OK**; it shows `HTTP_Listener_config`. **Path**: `/helloworld`.
3. **Search in palette** → `Set Payload` → drag it right of the Listener → **General** → **Value**: `Hello World`.
4. **Mule Palette** → **Core** → **Logger** (under Components) → drag it right of the Set Payload.
5. **Ctrl+S**. **Project Explorer** → right-click `hello-world-demo-app` → **Run As** → **Mule Application** → wait for `hello-world-demo-app … DEPLOYED` in the **Console**.
6. Postman → **GET** `http://localhost:8081/helloworld` → **Send**. Expected in the response area: `Hello World`.

The Day 8 screen showed the value as `"HELLO WORLD"`; any text works.

Errors the class hit (both in Postman's response area):

| Postman result | Cause |
|---|---|
| `404 Not Found`, `No listener for endpoint: /helloworld` | The old `db-select-demo` app was still the one running on 8081 |
| `Error: connect ECONNREFUSED 127.0.0.1:8081` | Sent while the runtime was restarting |

Stop the old app first: [one app per port](#tip "Only one running app can listen on 8081 at a time."). Red **Stop** in the **Console** tab.

Then practise in it: debug it, add a **Set Variable**, add a variable with **Transform Message → Add new target**, and watch the payload change in the **Mule Debugger** tab.

### Finished flow (Configuration XML)

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements).

```xml
<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="0.0.0.0" port="8081"/>
</http:listener-config>

<flow name="hello-world-demo-appFlow">
  <http:listener config-ref="HTTP_Listener_config" path="/helloworld"/>
  <set-payload value="Hello World"/>
  <logger level="INFO"/>
</flow>
```
