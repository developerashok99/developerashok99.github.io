# Day 7 Deep dive: the Mule event, and where your data goes, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the debugger screens, the Set Variable demo and the tour of Anypoint Platform. This page explains the model behind them, so you can predict what `payload`, `attributes` and `vars` will hold at any point in any flow. It covers what the class only touched: how long variables live across Flow Reference and HTTP Request, which operations replace attributes, target variables, media types, and how Code Builder and Visualizer fit in today. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day07.md).

## 1. The problem in one minute

You build a flow: a caller sends `GET /empdetails?empid=123`, you look the employee up, and at the end you want to answer `{"requestedId": "123", "employee": {...}}`.

You write the final Transform with `attributes.queryParams.empid`. It comes out `null`. You check Postman: the parameter was sent. You log `attributes` at the start of the flow: it's there. You log it just before the Transform: it's `null`.

Nothing is broken. The Database Select between those two points **replaced** the message, and the query parameter went with it. This one surprise causes more "my data disappeared" questions from beginners than anything else in Mule. Once you know which parts of the event each component replaces and which it leaves alone, you stop being surprised.

## 2. The idea that makes everything else make sense

**A flow passes one event from component to component. Each component gets the event, may replace parts of it, and passes it on. Nothing is copied back; there's no history.** If a component replaces the payload, the old payload is gone unless you saved it.

The event has three parts that behave differently:

- **payload:** the main data. Almost every component that produces data replaces it.
- **attributes:** facts about *where the current payload came from*: for an HTTP request, the method, path, headers and parameters. When a component brings in new data, it brings its own attributes (or none), because the old ones describe data that's no longer there.
- **vars:** your own named values. Mule never touches them unless you tell it to.

Payload and attributes together are the **message**. When something fails, an **error** is added to the event too (Day 15).

```mermaid
flowchart TD
  L[Listener builds the event] --> SV["Set Variable saves empid"]
  SV --> DB["Select: new payload, no attributes"]
  DB --> TM["Transform reads vars.employeeID"]
  TM --> Out[Listener writes the response]
```

What follows from it:

- **Attributes belong to the payload, not to the request.** That's why they go when the payload is replaced by a connector. Once you see it like that, "attributes became null after the Select" is no longer odd: the database result has no HTTP headers.
- **Save what you'll need later, before the step that replaces it.** The class put the Set Variable *before* the Select for exactly this reason ([super-detailed §6.1](../super-detailed-notes/day07.md#61-where-to-place-set-variable)).
- **Variables are the only part you fully control.** Nothing from outside puts anything in `vars`, and no connector clears them.

## 3. Which components replace what

The class saw this with one Select. Here is the general rule, so you can predict it for components you haven't met yet.

**Operations that fetch or receive new data replace both payload and attributes.** Their result is a new message.

- **Database Select (and other Database operations):** payload becomes the result; attributes become `null`, as seen in the debugger in class ([super-detailed §5.1](../super-detailed-notes/day07.md#51-what-happened-after-the-database-select)).
- **HTTP Request:** payload becomes the response body; attributes become the *response's* attributes: `statusCode`, `reasonPhrase` and the response headers. The request's query parameters are gone (Day 11 shows this: [Day 11 §8](../super-detailed-notes/day11.md#8-http-request-overwrites-payload-and-attributes)).
- **File Read, and most other connector operations:** payload becomes the content they return; attributes become their own metadata (for a file, its name, size and times).

**Components that only shape data inside your flow change only what they say they change.**

- **Logger:** changes nothing.
- **Set Variable / Remove Variable:** change one variable; payload and attributes stay.
- **Set Payload:** replaces the payload with the value you give.
- **Transform Message:** replaces whatever its targets name: the payload by default, plus any variables (and, rarely, attributes) you add as targets.

The class used the word "overwrite"; Day 12 calls the same rule "propagation" ([Day 12 §5](../super-detailed-notes/day12.md#5-propagation--what-gets-overwritten)).

### Target variables: keep the payload, put the result aside

Saving things in a variable before a connector is one fix. The other is to tell the connector **not to touch the message at all**. Most operations have a **Target Variable** field (Advanced tab). If you set it, the operation's result goes into that variable, and the payload and attributes continue unchanged.

```xml
<db:select config-ref="Database_Config" target="employee">
  <db:sql>select * from EMPLOYEES_INFO where emp_id = :id</db:sql>
  <db:input-parameters>#[{ id: attributes.queryParams.empid }]</db:input-parameters>
</db:select>
```

After this, `vars.employee` holds the rows, and `attributes.queryParams.empid` still works. A second field, **Target Value**, chooses *what* goes into the variable. MuleSoft's *Enrich Data with Target Variables* page says the default is the result's payload; set it to `#[message]` and the variable holds both payload and attributes, so you can read `vars.employee.payload` and `vars.employee.attributes` (useful with HTTP Request, to keep the response's `statusCode`). Names can't contain hyphens.

When to use which:

- **Several later steps need the original request:** save the needed bits in variables at the start.
- **One call's result is a side lookup** (fetch the exchange rate, then carry on with the original payload): use a target variable on that call.

Day 12 builds this ([Day 12 §6](../super-detailed-notes/day12.md#6-target-variable)).

## 4. How long a variable lives

The class said a variable lives until the end of the flow. More precisely, **a variable belongs to the event, and lives as long as that event is being processed**, unless you remove or replace it. The difference shows up as soon as your app has more than one flow.

```mermaid
sequenceDiagram
  participant M as Main flow
  participant C as Child flow
  participant O as Other Mule app
  M->>C: Flow Reference passes the same event
  C-->>M: Returns; variables it set are still there
  M->>O: HTTP Request sends only body, headers, params
  O-->>M: Response replaces payload and attributes
```

### Across a Flow Reference: shared

A **Flow Reference** doesn't send anything anywhere. It runs another flow (or sub-flow) **with the same event**. MuleSoft's *Variables in Mule Apps* page says a variable can be used in the flow that created it and in any flows joined to it through Flow Reference. So:

- The child flow sees every variable the main flow set.
- A variable the child flow sets is still there when control comes back to the main flow.
- The child can also replace the payload, and the main flow sees the new payload.

This is convenient and also a trap: a child flow that reuses a common variable name (`vars.response`, `vars.id`) silently changes the caller's value. Teams prefix variable names or keep child flows to clearly documented inputs and outputs. Flow Reference comes properly on Day 8 ([Day 8 §6.3](../super-detailed-notes/day08.md#63-flow-reference)).

### Across an HTTP Request: not sent

An HTTP Request makes a real network call. Only what HTTP can carry goes over the wire: method, URL with its parameters, headers and body. **Variables are never sent.** The other application, even if it's another Mule app on the same server, starts with a fresh event and empty `vars`, exactly like your app did when Postman called it.

So if a downstream API needs a value you have in a variable, you put it in the request explicitly: in the body, a query parameter or a header. A common example is a correlation ID passed along in a header, so logs in both apps can be matched.

Back in your flow, the HTTP Request's response replaces payload and attributes as usual (Section 3), and your variables are unchanged.

### When the event ends

When the flow finishes and the Listener has sent the response, the event is done and its variables are gone. **Variables don't carry over from one request to the next.** If you need to remember something between requests (the last processed ID, a token valid for an hour), that's a job for the Object Store or a database, not a variable.

### Memory

A variable holds a reference to its value for the whole life of the event. If you put a 50 MB file into a variable at the start of a long flow, that memory can't be freed until the event ends. That's why Day 30 uses **Remove Variable** on large values once they're no longer needed ([Day 30 §2](../super-detailed-notes/day30.md#2-remove-variable)).

## 5. Reading the event: syntax that works and why

The class listed the expressions and the mistakes made while typing them ([super-detailed §4](../super-detailed-notes/day07.md#4-reading-values--dataweave-expressions)). A few points that explain the "why":

- **`payload`, `attributes`, `vars` are fixed names** that DataWeave provides inside Mule, all in lower case. DataWeave is case-sensitive everywhere: `Payload` is just an unknown name.
- **Selectors follow the data's own keys exactly.** `queryParams` has a capital P because the attribute is called that. A query parameter sent as `empId` must be read as `empId`, not `empid`.
- **Header keys: use lower case.** In class, `attributes.headers.'Content-Type'` returned nothing while `'content-type'` worked, because the keys showed up in lower case. HTTP itself treats header names as case-insensitive, but DataWeave's selector compares the key text exactly. Quotes are needed because of the `-`.
- **Everything in the URL is text.** `attributes.queryParams.empid` is the string `"123"`, never the number `123`, as the debugger showed ([super-detailed §6.3](../super-detailed-notes/day07.md#63-result)). Compare with `"123"`, or convert with `as Number` (Day 12).
- **A parameter sent twice** (`?empid=1&empid=2`): `attributes.queryParams.empid` gives the first value; `attributes.queryParams.*empid` gives all values as an array.
- **URI parameters only exist if the Listener's path declares them.** With path `/employees/{id}`, a call to `/employees/120` gives `attributes.uriParams.id` = `"120"`. With path `/empdetails`, `uriParams` is always empty, as in class.

**The evaluate-expression button (x+y) in the debugger** is the best way to learn this. Pause at a breakpoint, type `attributes.queryParams`, look at what comes back, then narrow it. Five minutes there saves hours of redeploying.

## 6. Media types: what format a value is in

Every value in the event carries a **media type** (MIME type) that says what format it's in: `application/json`, `application/xml`, `text/plain`, or `application/java` for a Java object. The debugger shows it next to the payload and each variable. It decides how the value is read, logged and sent.

### Where the media type comes from

- **From the source.** The Listener takes the request's `Content-Type` header. Postman's raw JSON body sets `application/json`, so the payload is JSON from the start. That's why `payload.empid` worked: Mule knew to read the body as JSON.
- **From a connector.** The Database connector returns Java objects (`application/java`).
- **From your DataWeave `output` directive.** `output application/json` in a Transform makes the result JSON text.

### When there's no output directive

MuleSoft's DataWeave documentation says that without an `output` directive, DataWeave works out the output type from the script's inputs, and if there's no input to go by, it uses `application/java`. That explains two things from class:

- The variable `employeeID`, made from `attributes.queryParams.empid` with no output directive, showed as **`application/java`** in the debugger. Attributes are Java objects, so the result was Java too. For a value used only inside the flow, that is fine and even best: no conversion needed.
- A Set Payload with just `payload` after the Select kept the Java list, so the Listener still couldn't send it. Only an explicit `output application/json` turns it into JSON text ([super-detailed §7.5](../super-detailed-notes/day07.md#75-same-thing-in-both)).

**Rule of thumb:** inside the flow, Java is fine. **At the edges** (whatever becomes the response body, or the body of an outgoing HTTP Request), always say the format explicitly with `output`.

### Two traps

- **A JSON variable is text.** If you store something with `output application/json`, the variable holds JSON *text* marked as JSON. DataWeave reads it back fine because of the media type, but a Java component would see a string or a stream, not an object.
- **Logging Java objects.** A Logger with `#[payload]` on a Java result may print a Java class name instead of readable data. To see the content, log a converted copy: `#[write(payload, "application/json")]`.

## 7. Set Payload, Set Variable, Transform Message: choosing in practice

The class showed that Transform Message can do the work of the other two ([super-detailed §7.3](../super-detailed-notes/day07.md#73-capabilities)). In real projects the choice is about **readability**:

- **Set Variable** for one simple value, especially at the top of a flow: "save the employee ID". Anyone reading the canvas sees what it does from its name.
- **Set Payload** for a fixed or very simple payload: a constant message, a small JSON built in one line.
- **Transform Message** for anything with mapping logic, or when you need to produce several outputs at once (payload plus two variables).

One limit of Transform Message with several targets: **the targets are calculated from the same input event and can't see each other.** A variable created as one target isn't available to the payload script in the same Transform. Day 12 hits this in class ([Day 12 §2.2](../super-detailed-notes/day12.md#22-multiple-targets--and-a-dependency-rule)).

## 8. The doubts you will have

### 8.1 Why does the Listener put the query parameters in attributes and not in the payload?

Because they're facts about the request, not the data. Keeping them apart means the payload is exactly what the client sent as the body, untouched, and you can transform it without worrying about mixing in headers.

### 8.2 There were 9 headers, but Postman sent none. Where did they come from?

Every HTTP client adds standard headers: `host` (required by HTTP/1.1), `content-length` and `content-type` for the body, `user-agent`, `accept`, `connection`, `accept-encoding`. Postman also adds its own `postman-token` and `cache-control`. A different client (a browser, `curl`, another Mule app) sends a different set. Never write a flow that depends on a header your API specification doesn't require.

### 8.3 Is the response the same event that came in?

It's the same event, after every component has worked on it. The Listener builds the response from whatever is there at the end: the payload becomes the body, and the status code and headers come from the Listener's response settings (200 by default). The original request is long gone by then. That's why, if the response needs anything from the request, you save it in a variable early.

### 8.4 Can I put values into attributes myself?

Transform Message can set attributes, but it's rarely worth it. Attributes are meant to describe where the payload came from. For your own values, use variables. The one time you set attributes on purpose is when the next component reads them, which is uncommon.

### 8.5 What happens to variables in an error handler?

They're still there. When an error happens, the same event moves to the error handler with an `error` added, so the handler can read `vars.employeeID` to build a useful message ("employee 123 not found"). That's another reason to save key request values at the start (Day 15).

### 8.6 Why was my variable `"123"` and not `123`?

Query and URI parameters are always text, because the URL is text. Convert where you need a number.

### 8.7 Is Anypoint Code Builder replacing Studio?

They're two IDEs for the same runtime. **Anypoint Studio** is the Eclipse-based desktop IDE that most existing projects use. **Anypoint Code Builder** is MuleSoft's newer IDE, delivered as an extension pack for Visual Studio Code. MuleSoft's documentation lists API design, API implementation from a specification, integration development and deployment to CloudHub and CloudHub 2.0 among its features. Both build the same kind of Mule application, so the event model, DataWeave and connectors work the same in either. The class's "99% use Studio" is the instructor's view; Studio is still very common in projects, Code Builder's share is growing, and job descriptions may mention either. Learn the concepts in Studio, and spend an afternoon opening the same project in Code Builder so neither surprises you.

### 8.8 What is Visualizer actually for?

It isn't another monitoring dashboard. **Anypoint Visualizer** (newer MuleSoft documentation calls it API Visualizer) draws a live **map of your application network**: which APIs and Mule apps call which, and which outside systems they reach. MuleSoft's docs describe three views:

- **Architecture:** the map itself, with nodes grouped into layers, so you can check API-led design and spot point-to-point shortcuts.
- **Troubleshooting:** the same map with performance and error data, linking to Anypoint Monitoring for detail.
- **Policies:** which APIs have which policies, to check before promoting to production.

The docs say apps on CloudHub, Runtime Fabric and standalone runtimes are discovered without extra configuration, though which views exist depends on your control plane region. The instructor is right that architects and leads use it more than developers, but it's worth knowing when you're new to a project: it shows you in one screen what calls what.

### 8.9 How do the platform modules fit together for one API?

The class toured the modules one by one ([super-detailed §12](../super-detailed-notes/day07.md#12-anypoint-platform-modules)). It's easier to remember them in the order one API passes through them:

1. **Design Center:** you write the RAML (or OAS) specification: resources, methods, request and response bodies, status codes.
2. **Exchange:** you publish the specification as a versioned asset, so consumers can read it and try the mock, and developers can import it.
3. **Studio or Code Builder:** you import the specification from Exchange, generate the flows from it with APIkit, and implement them.
4. **Runtime Manager:** you deploy the built application to an environment (for example Sandbox, then Production) and watch its status and logs.
5. **API Manager:** you register the API and apply policies (client ID enforcement, rate limiting). The running app is linked to this registration through **API Autodiscovery**, an API ID set in the app's configuration; the class does this later in the course.
6. **Anypoint Monitoring and Visualizer:** you watch how it behaves and what it talks to.

**Access Management** sits around all of it: who may do what, in which environment. A developer in a company usually gets rights to design, publish and deploy to non-production environments; production is often deployed by a pipeline or an operations team.

Seen this way, the instructor's short list for developers (Design Center, Exchange, Runtime Manager, API Manager) is simply steps 1, 2, 4 and 5 of the API's life, with step 3 happening on your machine.

## 9. When it breaks

**A value is `null` after a Database or HTTP Request step, though it was there before**
- *Why:* The connector replaced payload and attributes.
- *Fix:* Save the value in a variable before the call, or set a Target Variable on the call.

**`attributes.headers.'Content-Type'` returns nothing**
- *Why:* The header keys are lower case.
- *Fix:* `attributes.headers.'content-type'`.

**`vars.employeeId` is null, but you set `employeeID`**
- *Why:* Variable names are case-sensitive.
- *Fix:* Use exactly the name in the Set Variable; agree one naming style (camelCase) for the project.

**A comparison like `vars.employeeID == 123` is always false**
- *Why:* The variable is the string `"123"`.
- *Fix:* `vars.employeeID == "123"`, or store it with `attributes.queryParams.empid as Number`.

**`attributes.uriParams.id` is always null**
- *Why:* The Listener's path has no `{id}` placeholder, so Mule never extracts one.
- *Fix:* Set the path to `/employees/{id}` and call `/employees/120`.

**`Attempted to send invalid data through http response` (500)**
- *Why:* The final payload is still Java: no Transform, or one without `output application/json`.
- *Fix:* Convert at the end of the flow with an explicit output directive.

**A child flow "changes" a variable you set in the main flow**
- *Why:* Flow Reference shares the event; the child set a variable with the same name.
- *Fix:* Use distinct names, or prefix variables per flow.

**The downstream API says a value is missing, though it's in a variable**
- *Why:* Variables aren't sent over HTTP.
- *Fix:* Map it into the request body, a query parameter or a header.

**Postman: `404 Not Found` with `No listener for endpoint: /helloworld`**
- *Why:* A different app is the one running on 8081 (the class's Hello World case: [super-detailed §14](../super-detailed-notes/day07.md#14-practice-task--hello-world-application)).
- *Fix:* Check which app the console shows as `DEPLOYED`; stop the old one.

**Postman: `connect ECONNREFUSED 127.0.0.1:8081`**
- *Why:* Nothing is listening at that moment: the runtime is restarting or the deploy failed.
- *Fix:* Wait for `DEPLOYED`, or read the console for the deploy error.

## 10. How real projects do it

### Save request context once, at the top

Most production flows start with a small "capture" step: a Set Variable or a Transform that saves the few request values the flow will need later (IDs, a correlation ID, the caller's name from a header). After that, the flow never reads `attributes` again. It makes the flow independent of where in it a connector sits.

### Correlation IDs travel in headers

Mule gives every event a `correlationId` (you saw it in the debugger on Day 5). Teams log it in every Logger line and pass it on to downstream APIs in a header, so one request can be traced through several apps' logs. Since variables don't cross HTTP, the header is the way.

### Naming

Variables in camelCase with meaningful names (`employeeId`, `originalPayload`, `dbResult`), never `var1` or `temp`. Values saved from the request can share a prefix (`reqEmployeeId`, `reqCorrelationId`) so it's obvious where they came from.

### Explicit formats at the edges

Every response-building Transform has an explicit `output`. Values used only internally stay Java, which avoids repeated conversion.

### Studio, Code Builder and the platform

Developers build in Studio or Code Builder, specs live in Design Center and Exchange, deployments go through Runtime Manager (usually from a CI/CD pipeline, not by hand), and policies through API Manager. Monitoring and Visualizer are where operations and architects look. As a developer you'll touch most of them in your first month.

## 11. Interview corner

These go beyond the twelve questions in the super-detailed notes:

1. **Does a variable set in a flow called by Flow Reference exist after the call returns?** Yes. Flow Reference runs the other flow with the same event, so variables, payload and attributes are shared both ways.
2. **Are variables sent to another API through HTTP Request?** No. Only method, URL, headers and body go over the wire; the other app starts with empty `vars`. Put needed values into the request explicitly.
3. **What happens to attributes after an HTTP Request?** They're replaced with the response's attributes: status code, reason phrase and response headers.
4. **What is a target variable?** A setting on an operation that stores its result in a variable, leaving payload and attributes untouched. Target Value chooses what to store: the payload by default, or `#[message]` for payload and attributes.
5. **What media type does DataWeave produce without an output directive?** It infers from the inputs; with nothing to infer from, `application/java`.
6. **How do you read all values of a repeated query parameter?** `attributes.queryParams.*name` returns them all as an array; `.name` returns only the first.
7. **Do variables survive into the error handler?** Yes. The same event, with the error added, goes to the handler.
8. **Studio vs Code Builder?** Studio is Eclipse-based; Code Builder is a VS Code extension pack. Same runtime, same Mule apps, same DataWeave.

## 12. Try it yourself

1. **See attributes replaced.** In the Day 5 flow, put a Logger with `#[attributes.queryParams]` before the Select and another after it. Send `?empid=123`. *Expected:* the first prints `{empid: "123"}`-style output, the second prints `null`. Then add `target="employee"` to the Select and send again. *Expected:* both Loggers print the query parameters, and `vars.employee` holds the row.
2. **Prove that Flow Reference shares variables.** Create a second flow with no source that does Set Variable `fromChild` = `"hello"`. Call it with a Flow Reference from the main flow, then log `#[vars.fromChild]` in the main flow. *Expected:* `hello`.
3. **Watch a media type change.** Add a breakpoint after the Select and after the Transform, and look at the payload's media type in the debugger at each. *Expected:* `application/java` at the first, `application/json` at the second.

## 13. Where to read more

- The exact debugger screens and the class demo: [super-detailed notes for Day 7](../super-detailed-notes/day07.md), especially [what the debugger showed](../super-detailed-notes/day07.md#32-what-the-mule-debugger-showed) and [case-sensitivity mistakes](../super-detailed-notes/day07.md#43-case-sensitivity--demonstrated-mistakes).
- The first flow this all happens in: [Day 5 Deep dive](../deep-dive/day05.md#2-the-idea-that-makes-everything-else-make-sense).
- Flows and Flow Reference: [Day 8 §6](../super-detailed-notes/day08.md#6-flows).
- HTTP Request replacing the message: [Day 11 §8](../super-detailed-notes/day11.md#8-http-request-overwrites-payload-and-attributes).
- Target variables and propagation: [Day 12 §6](../super-detailed-notes/day12.md#6-target-variable) and [Day 12 §5](../super-detailed-notes/day12.md#5-propagation--what-gets-overwritten).
- The `error` part of the event: [Day 15 §5](../super-detailed-notes/day15.md#5-the-error-object).
- Removing large variables: [Day 30 §2](../super-detailed-notes/day30.md#2-remove-variable).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Installing Studio:** download the Linux archive (a `.tar.gz`, not a ZIP) and extract it into your home folder, for example `mkdir -p ~/anypoint-studio && tar -xvzf AnypointStudio-*.tar.gz -C ~/anypoint-studio`. Start it with `./AnypointStudio` from the extracted folder; there's no `.exe`.
- **GTK 3:** MuleSoft's Linux install page says Studio needs GTK 3. On Ubuntu desktops it's already there.
- **Workspace path:** when Studio asks for a workspace, type a full path like `/home/you/studio-workspace`. The docs warn that Studio doesn't expand `~`.
- **Notepad++:** not available natively; use any editor (gedit, VS Code) to paste and read the attributes from the debugger.
- **Testing without Postman:** `curl -i -X GET 'http://localhost:8081/empdetails?empid=123' -H 'Content-Type: application/json' -d '{"empid": 120}'`. Keep `-X GET`: with `-d`, curl sends a POST otherwise. `-i` shows the status line and response headers.
- **`ECONNREFUSED` or the wrong app answering:** `ss -ltnp | grep 8081` shows whether anything is listening on the port, and which process.
