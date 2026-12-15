# Day 7 Steps: the Mule event in the debugger, variables, Anypoint account, Hello World

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Debug the Day 5 app

1. Open the Day 5 project `db-select-demo` (Listener `/empdetails` → Logger → Database Select → Logger → Transform Message → Logger).
2. Right-click the first Logger after the Listener → **Add breakpoint**.
3. Right-click on white space in the canvas → **Debug**. Studio says errors exist in the project → [continue](#tip "The class continued past this warning and the app deployed.").
4. Postman → **GET** `http://localhost:8081/empdetails?empid=123`, **Body** → raw → JSON:

   ```json
   { "empid": 120 }
   ```

5. **Send**. Studio stops at the breakpoint. Open the **Mule Debugger** tab.

Expected:

| Entry | What you see |
|---|---|
| Payload | `{ "empid": 120 }`, the body, still JSON |
| Vars | 0 |
| Attributes | queryParams `empid=123`, uriParams empty, 9 headers, method GET, paths |

6. To read all attributes: click **Attributes** → Ctrl+A, Ctrl+C → paste into Notepad++. Part of it:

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

Vars is 0 because variables are [always empty at the start](#tip "Nothing from outside goes into variables. They are created only inside the flow."). The 9 headers came [without setting any](#tip "Postman adds default headers such as host, accept, content-type and user-agent. Its Headers tab shows them as auto-generated.").

## 2. Try expressions with x+y

Mule Debugger → **x+y** (evaluate expression) → type each one:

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

1. **Next processor** until you pass the **Database Select**.
2. At the next Logger, expected:

| Entry | After the Select |
|---|---|
| Payload | the database row (Java, `CaseInsensitiveHashMap`) |
| Attributes | `null` |
| Vars | unchanged |

The attributes are [lost](#tip "A connector that calls an outside system replaces payload and attributes with its own result.") after the Select.

## 4. Save the query parameter in a variable

1. Mule Palette → **Set Variable** → drop it [before the Database Select](#tip "After the Select the attributes are gone, so the query parameter must be saved before it.").
2. Settings:

| Field | Value |
|---|---|
| Name | `employeeID` |
| Value | click **fx**, then the expression below |

   ```dataweave
   #[ attributes.queryParams.empid ]
   ```

The key must match the Postman key exactly: `empid` ([case-sensitive](#tip "The audio said EMPID, but the Postman key was empid. The variable name is case-sensitive too: vars.employeeId would not find employeeID.")).

3. Flow now: Listener → Logger → **Set Variable** → Select → Logger → Transform Message → Logger.
4. **Ctrl+S** ([redeploys by itself](#tip "Saving rebuilds and redeploys the running app.")). Send the same Postman request.

Expected: **Vars** = 1, `employeeID = "123"`, media type `application/java` ([why Java](#tip "There is no output directive, so DataWeave keeps the Java type. Fine for a value used only inside the flow.")). After the Select, payload and attributes change but `employeeID` is still there to the end.

Read it later with:

```dataweave
vars.employeeID
```

## 5. Two other ways to set payload and variables

- **Set Payload** → Value:

  ```dataweave
  %dw 2.0
  output application/json
  ---
  payload
  ```

  Without the `output` line the payload [stays Java](#tip "The Listener cannot send a Java object as the HTTP body, so the response fails with an invalid-data error, as on Day 5.").

- **Transform Message** → **Add new target** → Output: **Variable** → give a name → write the script.

| Component | Sets |
|---|---|
| Set Payload | payload only |
| Set Variable | one variable |
| Transform Message | payload, variables and attributes |

## 6. Postman response at the end

Remove the breakpoint and **Resume**. Expected (`200 OK`):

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

1. Anypoint Platform → **Sign up**.
2. Fill in first name, last name, email, job title, country, state, company name (any), number of employees, username, password. Phone and industry are optional.
3. Tick **I'm not a robot** → agree → **Create account**.
4. Verify the email → **Sign in**.

The trial lasts about [30 days](#tip "After that, sign up again with a new username, using the same or a new email.").

## 8. Install Anypoint Studio

1. Anypoint Platform → **Anypoint Studio download** → Product: **Anypoint Studio**, Version: latest, your OS → enter your email → **Download** (a ZIP).
2. Right-click the ZIP → **Extract All**.
3. Move the folder to a [short path](#tip "Deep paths inside Downloads cause trouble. The class used a folder straight under the C drive.") such as `C:\`.
4. Open the folder → double-click **AnypointStudio.exe**.

Java and Maven come [embedded](#tip "Older versions needed Java and Maven installed separately. Now you just unzip and run."). The class used Studio 7.12 (runtime 4.4.0 EE); a newer one is fine.

Also install **Postman** and **Notepad++**.

## 9. Anypoint Platform modules: where to click

| Module | Open it from |
|---|---|
| Design Center | Home → **Start designing**, or ☰ → **Design Center** |
| Exchange | Home → **Discover and share**, or ☰ → **Exchange** |
| Runtime Manager | ☰ → **Runtime Manager** |
| API Manager | ☰ → **API Manager** |
| Anypoint Monitoring | ☰ → **Monitoring** |

Shown, not used today: Runtime Manager's **Deploy Application** form and API Manager's **Policies** page.

## 10. Practice: Hello World app

1. **File** → **New** → **Mule Project** → name `hello-world-demo-app` → **Finish**.
2. Drag **Listener** → **+** to create `HTTP_Listener_config` (defaults, port 8081) → Path: `/helloworld`.
3. Drag **Set Payload** after it → Value: `Hello World`.
4. Drag **Logger** after it.
5. Run → wait for `hello-world-demo-app … DEPLOYED` in the Console.
6. Postman → **GET** `http://localhost:8081/helloworld`. Expected: `Hello World`.

The Day 8 screen showed the value as `"HELLO WORLD"`; any text works.

Errors the class hit:

| Postman result | Cause |
|---|---|
| `404 Not Found`, `No listener for endpoint: /helloworld` | The old `db-select-demo` app was still the one running on 8081 |
| `Error: connect ECONNREFUSED 127.0.0.1:8081` | Sent while the runtime was restarting |

Stop the old app first: [one app per port](#tip "Only one running app can listen on 8081 at a time.").

Then practise in it: debug it, add a **Set Variable**, add a variable with **Transform Message → Add new target**, and watch the payload change.

### Finished flow (Configuration XML)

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
