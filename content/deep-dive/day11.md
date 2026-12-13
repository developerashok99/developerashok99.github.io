# Day 11 Deep dive: calling someone else's API with HTTP Request, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the OpenWeatherMap account, the Postman tries, every Studio screen. This page explains the topic: what an HTTP Request really does to your Mule event, why each setting exists, what you see when it works, and what breaks when it doesn't. It also covers what the class left out: the Send body mode, HTTPS without extra setup, a list of failures with their fixes, and Linux. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day11.md).

## 1. The problem in one minute

Until now your apps got their data from a database. Most real data doesn't live in your database. It lives in **someone else's system**: a weather service, a payment gateway, a government PAN check, another team's System API. They don't give you a database login. They give you an **HTTP address** and a page of documentation.

So your API has to act as a **client** for a moment. Halfway through your flow it sends a request to that address, waits, gets an answer, and carries on. In Mule, that moment is the **HTTP Request** operation.

It sounds small, and the first call usually works within ten minutes. The trouble starts later:

- the payload you needed after the call is **gone**, because the response replaced it;
- the call works from Postman but not from Mule, because one of eleven details (protocol, port, path, a query parameter) is slightly different;
- the other side returns 401, 404 or nothing at all, and your consumer gets a 500 they can't understand.

This page is about doing the call in a way that survives those three.

## 2. The idea that makes everything else make sense

**An HTTP Request is an operation with an output, and an operation's output replaces the message.** Whatever was in `payload` and `attributes` before the call is swapped for the response's body and the response's attributes. Variables are the only part of the event that survive untouched.

```mermaid
flowchart TD
  L[Listener receives city] --> V["Set Variable keeps request"]
  V --> R[HTTP Request calls weather]
  R --> M["payload = weather JSON"]
  R --> A["attributes = status, headers"]
  M --> T[Transform builds reply]
  A --> T
  T --> Out[Listener sends reply]
```

What follows from it:

- **Save what you need before the call.** If a later step needs the city, a header or a query parameter from the original request, put it in a variable first (`vars.request.city`), or use a Target Variable (Day 12) so the response lands in a variable instead.
- **After the call, `attributes` describe the response, not the request.** `attributes.statusCode` is OpenWeatherMap's status code, `attributes.headers` are OpenWeatherMap's headers. The `queryParams` and `uriParams` your consumer sent are gone.
- **The Listener sends whatever the payload is at the end.** If you forget the final Transform, your consumer receives OpenWeatherMap's raw JSON, Kelvin and all.
- **It's the same rule you met with the Database Select on Day 7.** Any connector operation that returns something behaves this way. Learn it once.

### Listener and Request: the two ends of one conversation

An HTTP conversation always has a client and a server. The **Listener** makes your app the server: it waits on a port and turns each incoming request into a Mule event, so it can only be a flow's **source**. The **Request** makes your app the client: it builds a request from the current event, sends it and waits, so it can only sit in the **process** part of a flow, or inside an error handler.

The words *inbound endpoint* and *outbound endpoint* that the class used are older than Mule 4. In Mule 3 they were real XML elements (`http:inbound-endpoint`, `http:outbound-endpoint`), and messages carried *inbound* and *outbound properties*. Mule 4 has no such elements and replaced those properties with `attributes`. The words stayed in project talk ("inbound calls", "outbound calls"), so you'll hear them in meetings, but you won't find them in Studio's palette.

## 3. Before you open Studio: fill in a call sheet

Every HTTP call is fully described by a short list. If one item is wrong, the call fails, so collect them **before** configuring anything. For the class's weather call:

```text
Method          GET
Protocol        HTTP (class) or HTTPS (better, see Step 2)
Host            api.openweathermap.org
Port            80 for HTTP, 443 for HTTPS (the defaults)
Base path       none
Path            /data/2.5/weather
Query params    q = city name, appid = your API key
URI params      none
Headers         none required
Auth            the key, sent as a query parameter
Body            none (it's a GET)
```

Two more lines that the class's sheet didn't have, and that every real integration needs:

- **What comes back when it fails.** Which status codes (400, 401, 404, 429, 500), and what the error body looks like. You'll handle each one later (Day 13's validator, Day 15's error handlers).
- **How fast and how often.** The normal response time, and any rate limit. That decides your response timeout (Day 12) and whether you need caching or retries.

**Where the answers come from:** the provider's documentation, their RAML or OpenAPI spec (which also states rules like "`city` is required, at most 10 characters"), and best of all their **Postman collection**, because a request that already works removes guessing. If those don't exist or don't answer the question, write down your questions after reading what there is, and send them to the provider's named contact (the SPOC). The class's advice about this is in [super-detailed §6](../super-detailed-notes/day11.md#6-practical-friction-with-other-teams-apis).

## 4. Build it, with a check after each step

The class built this in [super-detailed §7.7–7.9](../super-detailed-notes/day11.md#77-building-the-mule-application). Here are the steps again, each with its reason and what you should see.

### Step 1: prove the call works outside Mule

Before Mule is involved, call the API from Postman or a terminal:

```bash
curl -s "https://api.openweathermap.org/data/2.5/weather?q=Hyderabad&appid=$OWM_KEY"
```

**Why:** if this fails, no Mule setting will fix it. You learn the exact URL, the parameter names and what the response looks like, with one moving part instead of ten.

**You should see:** a JSON object with `"name": "Hyderabad"`, a `"main"` object holding `temp`, `temp_min`, `temp_max`, and `"cod": 200`. With a wrong key you get a 401 with a message saying the key is invalid. A key that was created a few minutes ago may also be refused for a while until the provider activates it, so a 401 on a brand-new key doesn't always mean you copied it wrong.

### Step 2: the Request configuration (protocol, host, port, base path)

Click **+** next to *Connector configuration* and fill in the "where" part of the call sheet.

**Why a global element:** everything that is the same for every call to this system (protocol, host, port, base path, timeouts, TLS, authentication) lives once, in a configuration. Each Request operation only says "which path, which method, which parameters". The configuration also owns a **pool of connections** that all operations using it share, so ten operations calling the same host don't each open their own. One configuration per target system is the normal rule; name it after the system (`HTTP_Request_configuration_openweather`, as in class).

**HTTP or HTTPS?** The class used HTTP on port 80 and it worked, because OpenWeatherMap accepts both. For anything real, choose **HTTPS** (port 443):

- With HTTP, the whole URL, **including `appid=<your key>`**, travels as readable text. Anyone on the network path can copy your key.
- For a public site like this one you don't need any extra TLS setup. When the protocol is HTTPS and no TLS context is configured, Mule uses the **Java runtime's built-in trusted certificates**, which already trust the public certificate authorities. Set Protocol to HTTPS, Port to 443, and it works.
- You need a TLS context with a truststore only when the server's certificate is *not* signed by a public authority: an internal service with a company certificate, or a self-signed one. That is the "trust store and key store" the class promised for a later session.

**You should see:** under *Configuration* in the operation's screen, Studio shows the full URL it will call, for example `https://api.openweathermap.org/data/2.5/weather`. Read it. Most "works in Postman, fails in Mule" bugs are visible right there: `http` vs `https`, a missing `/`, a base path doubled with the path.

### Step 3: the Request operation (method, path, parameters)

Set **Method** to GET and **Path** to `/data/2.5/weather`. Add two query parameters. In the XML they become one DataWeave object:

```xml
<http:request method="GET" doc:name="Get weather"
    config-ref="HTTP_Request_configuration_openweather"
    path="/data/2.5/weather">
  <http:query-params><![CDATA[#[{
    q     : payload.city,
    appid : p('weather.appid')
  }]]]></http:query-params>
</http:request>
```

Three things are going on in that block:

1. **It's DataWeave, so literals need quotes.** `payload.city` is an expression; a fixed key typed into the field would have to be `"abc123..."` in quotes. Without quotes DataWeave tries to read the key as the name of something, can't find it, and Studio shows the red mark the class saw ([§7.8](../super-detailed-notes/day11.md#78-a-red-mark--error-or-not)).
2. **The key is not typed here at all.** `p('weather.appid')` reads it from a property file, which Day 14 sets up, and `p('secure::weather.appid')` once it's encrypted. A key typed into the flow ends up in Git, in every copy of the project and in every environment.
3. **Mule builds the query string for you.** You don't write `?q=...&appid=...` into the path. Mule adds the `?`, the `&` and the URL-encoding (a city like `New York` becomes `New%20York`). Writing the query string into the path by hand skips that encoding, which breaks on spaces and special characters.

**You should see:** the red mark disappears and the operation shows no warnings.

### Step 4: keep what you'll need afterwards

Put a **Set Variable** before the Request: name `request`, value `payload`. Later steps read `vars.request.city`.

**Why:** after the call, `payload` is OpenWeatherMap's JSON. It happens to contain the city's name too (`payload.name`), but that's the provider's spelling of it ("Mumbai" might come back as a different form), not what your consumer sent. When your response promises to echo the consumer's input, take it from the consumer's input.

Day 12 shows the other option, a **Target Variable**, which leaves the payload alone and puts the response into a variable.

### Step 5: watch the event change in the debugger

Put a breakpoint on the Request and on the step after it, send `{"city": "Mumbai"}` from Postman, and compare.

**You should see, before the Request:** `payload` is `{"city": "Mumbai"}`; `attributes` is `HttpRequestAttributes` with your Postman headers, `method` GET, empty `queryParams`.

**You should see, after the Request:** `payload` is the weather JSON; `attributes` is now `HttpResponseAttributes` with `statusCode` 200, `reasonPhrase` OK and OpenWeatherMap's headers; `vars.request` still holds `{"city": "Mumbai"}`. The type name of `attributes` changing from *Request* to *Response* is the clearest picture of the rule in §2.

## 5. The doubts you will have

### 5.1 The debugger showed my payload in the Body field. Was it sent to OpenWeatherMap?

No. The Body field **defaults to the current payload**, but whether a body is sent depends on the **Send body mode** in the Request configuration:

- **AUTO** (the default): it depends on the method. GET, HEAD and OPTIONS requests go **without** a body; POST, PUT, PATCH and DELETE send it.
- **ALWAYS**: the body is sent whatever the method.
- **NEVER**: no body, whatever the method.

The catch is with POST and PUT. If you forget to set the Body, **the current payload is sent as it is**. When you call a System API with POST after building nothing for it, that API receives whatever your flow was holding, which is how a consumer's request ends up forwarded to a third party by accident. Always build the body you mean to send (a Transform just before the Request), or set the Body field explicitly.

### 5.2 Which steps replace attributes, and which leave them alone?

Operations that **produce output** replace payload and attributes: HTTP Request, Database Select/Insert, File Read, Salesforce Query, and so on. Each one puts its own kind of attributes in place: HTTP response attributes, file attributes, and so on.

Steps that **only work on the event** don't touch attributes in this way: Logger, Set Variable, Remove Variable, Flow Reference into a flow that doesn't change them. When you're unsure, set a breakpoint after the step and look. That takes ten seconds and settles it.

### 5.3 Our own API takes the city in a GET body. Is that right?

It works between Postman and Mule, but it's poor design. The HTTP standard (RFC 9110) says a body on a GET has **no defined meaning**, and some proxies, gateways and HTTP clients drop it. Mule's own HTTP Request would drop it too (§5.1). A lookup like this belongs in the URL: `GET /weather?city=Mumbai`, read in the flow as `attributes.queryParams.city`. Day 10 builds this properly with RAML, which also lets APIkit reject a call with no city before your flow runs.

### 5.4 What's the difference between base path and path?

They're joined: `protocol://host:port` + **base path** (in the configuration) + **path** (in the operation). Use the base path for the part every call to that system shares, typically a version: base path `/data/2.5`, then operation paths `/weather` and `/forecast`. When the provider moves to version 3.0, you change one field. If you put a path in both places by mistake, Mule joins them and you call `/data/2.5/data/2.5/weather`, which is a 404. Studio's full-URL preview (Step 2) shows this at once.

### 5.5 The class said a domain name maps to an IP and a port. Does it?

Only to an IP. DNS turns `api.openweathermap.org` into one or more IP addresses; it says nothing about ports. The **port** comes from the URL, or, when the URL has none, from the scheme: 80 for `http`, 443 for `https`. That's why `https://api.openweathermap.org` and `https://api.openweathermap.org:443` are the same address, and why Mule's Port field defaults to 80 or 443 depending on the Protocol you choose.

### 5.6 Why go through a System API when I could call OpenWeatherMap straight from the Process API?

You could, and on small projects people do. The System API pays off when several apps need the same system: the key, the URL, the units conversion, the error mapping and the timeout live in **one** place. When OpenWeatherMap changes its API or you switch provider, one System API changes and its consumers don't notice. That's the API-led idea from Day 4 seen from the code side: each layer calls the next with an HTTP Request, and only the System API knows the provider's details.

### 5.7 Is every red mark in Studio a real error?

No. Studio validates as you type and sometimes marks a field before you've finished, or marks a pasted value whose quotes it didn't like. The test is simple: open the **Problems** view, or save and let the app deploy. If the console says `DEPLOYED` and the Problems view is empty, the mark was cosmetic. If the deploy fails, the console names the real problem.

### 5.8 Should I log the outgoing URL to debug?

Log the city and the status code, not the full URL. Here the URL contains `appid`, and logs are kept, shipped and read by many people. If you need to see the full request while developing, the debugger shows it without writing it anywhere.

## 6. When it breaks

**`HTTP:UNAUTHORIZED` (status 401)**
- *Why:* The key is wrong, still a placeholder like `{API key}`, or too new to be active yet
- *Fix:* Copy the key again from your account page; test it with curl first (Step 1); wait a while if it was just created

**`HTTP:BAD_REQUEST` (status 400)**
- *Why:* A parameter the provider can't use: placeholder coordinates (the class's "wrong latitude"), an empty `q`, a number sent as text
- *Fix:* Compare your query parameters with the working curl or Postman call, value by value

**`HTTP GET on resource 'http://api.openweathermap.org:80/data/2.5/weather' failed: not found (404).`**
- *Why:* Either the city doesn't exist (OpenWeatherMap answers 404 for an unknown city), or the path is wrong. The text in the message tells you which URL was called
- *Fix:* If the URL is right, it's the data: handle it as a client error (Day 15). If the URL is wrong, fix the base path and path (§5.4)

**`HTTP:CONNECTIVITY`**
- *Why:* Mule couldn't reach the host at all: a typo in the host, no internet, DNS not resolving, or a company network that only allows outbound calls through a proxy
- *Fix:* `curl` the same URL from the same machine. If curl fails too, it's the network, not Mule. Behind a corporate proxy, configure the proxy in the Request configuration

**`HTTP:TIMEOUT`**
- *Why:* The provider didn't answer within the response timeout (10 seconds unless you change it)
- *Fix:* See [Day 12's response timeout](../super-detailed-notes/day12.md#7-response-timeout)

**An HTTPS call fails with a Java message about `PKIX path building failed` or an unknown certificate**
- *Why:* The server's certificate isn't signed by an authority your Java runtime trusts (internal or self-signed certificate, or a company proxy that inspects TLS)
- *Fix:* Ask the provider for their certificate chain and configure a truststore in a TLS context. Don't switch to "insecure" mode outside a lab

**The call reaches OpenWeatherMap but `q` is empty**
- *Why:* `payload.city` found nothing: Postman's body type was Text instead of JSON, so Mule didn't read the body as JSON, or the field is spelled differently (`City`)
- *Fix:* In Postman choose raw → JSON; check the spelling and case of the field name

**The flow fails after the call with `You called the function '-' with these arguments`**
- *Why:* The Transform reads a field that isn't in the payload, so it gets `null`. Usually the response is somewhere else (a Target Variable) or the call returned an error body
- *Fix:* Look at the payload in the debugger after the Request; see [Day 12 §6.4](../super-detailed-notes/day12.md#64-the-mapping-broke--as-expected)

**The consumer gets OpenWeatherMap's whole JSON back**
- *Why:* No Transform after the Request, so the Listener returns the provider's payload
- *Fix:* End the flow with a Transform that builds your documented response

## 7. How real projects do it

### One configuration per system, values from properties

Each target system gets one Request configuration, named for the system. Host, port, base path, timeouts and keys come from property files (`${weather.host}`, `p('secure::weather.appid')`), so the same app calls the provider's sandbox in dev and its real endpoint in prod. Day 14 builds exactly this for the weather app.

### HTTPS by default

Calls to anything outside your network use HTTPS. Many organisations also use HTTPS between their own layers; whether internal calls may stay on HTTP is a security-team decision, not a developer's (Day 13 comes back to this). Calling a public HTTPS site needs no truststore; calling an internal one usually does.

### The provider's contract is written down

Teams keep the provider's spec (RAML/OpenAPI) or Postman collection next to the code, and a short page per integration: URL per environment, auth, rate limit, typical response time, error codes, and the contact person. When something breaks at 2 a.m., that page saves an hour.

### Every call has a timeout, a retry decision and error handling

Three questions for every Request: How long do we wait (Day 12)? Do we retry, and only for which failures (Day 13)? What does our consumer see when the provider fails (Day 15)? A provider's 404 for "city not found" should reach your consumer as a clear 4xx with your own message, not a 500 with OpenWeatherMap's text.

### Tracing a request across layers

When an Experience API calls a Process API that calls three System APIs, one consumer request becomes four or five HTTP calls. Mule's HTTP Request has a **Send correlation ID** setting (AUTO, ALWAYS or NEVER) that passes the current event's correlation ID to the next app as a header, so all the logs for one consumer request can be found by one ID. Keep it on, and include the correlation ID in your log lines.

### Short, systematic names

Apps are named for source, target, business object and layer, for example `sfdc-db-customer-eapi`, kept short because CloudHub limits application names. The [class's naming drawing](../super-detailed-notes/day11.md#43-who-is-who) shows the pattern.

## 8. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **Does an HTTP Request on GET send the payload as the body?** Not with the default Send body mode, AUTO: GET, HEAD and OPTIONS go without a body. ALWAYS forces it; NEVER suppresses it for every method.
2. **What type are `attributes` after an HTTP Request?** HTTP response attributes: `statusCode`, `reasonPhrase`, `headers`. The listener's request attributes are gone.
3. **How do you call an HTTPS API that uses a public certificate?** Set protocol HTTPS and port 443. Without a TLS context, Mule uses the Java runtime's default trusted certificates. A truststore is only needed for certificates not signed by a public authority.
4. **Where do you put the API key?** In a property, encrypted with Secure Properties, read with `p('secure::...')` or `${secure::...}`. Never typed into the flow, never in logs.
5. **Why put a version like `/v1` in the base path rather than each operation's path?** It's shared by every call to that system, so a version change is one edit.
6. **What did "inbound endpoint" and "outbound endpoint" mean in Mule 3, and what replaced them in Mule 4?** They were Mule 3 XML elements; Mule 4 uses the HTTP Listener (source) and HTTP Request (operation), and `attributes` replaced inbound properties.
7. **A provider's call works in Postman but returns 404 from Mule. Where do you look first?** The full URL Studio shows for the operation, then the error message, which names the URL Mule called: usually a base path/path mix-up or `http` vs `https`.
8. **What happens to a POST if you don't set the Body?** The current payload is sent, whatever it is. Always build the request body on purpose.

## 9. Try it yourself

1. **Watch the attributes change.** Add a Logger before and after the Request with the message `#[attributes.statusCode default "no status"]`. *Expected:* the first Logger prints `no status`, because request attributes have no status code; the second prints `200`. In the debugger, the type of `attributes` changes from HTTP request attributes to HTTP response attributes.
2. **Move to HTTPS.** Change the Request configuration to Protocol HTTPS, Port 443, with no TLS context, and call it again. *Expected:* the same 200 response; the URL preview now starts with `https://`.
3. **Make it a proper GET.** Change your API to read the city from `attributes.queryParams.city` and call `http://localhost:8081/weather?city=Pune` with no body. Keep a Set Variable before the Request that saves the city. *Expected:* the same weather response, and your API now works with clients that refuse to send a body on GET.

## 10. Where to read more

- The exact screens, the Postman tries and the debugger from class: [super-detailed notes for Day 11](../super-detailed-notes/day11.md).
- The call sheet as drawn in class: [§5 What you need to call any REST API](../super-detailed-notes/day11.md#5-what-you-need-to-call-any-rest-api).
- Listener vs Request side by side: [§3.2](../super-detailed-notes/day11.md#32-which-component-for-which-purpose).
- The same overwrite rule with the Database connector: [Day 7, the overwrite problem](../detailed-notes/day07.md#2-️-the-overwrite-problem--why-this-matters-so-much).
- Shaping the response, Target Variable and response timeout: [Day 12](../super-detailed-notes/day12.md).
- Reconnection and the response validator, including the 404 above: [Day 13 §4](../super-detailed-notes/day13.md#4-response-validator).
- Moving the key out of the flow: [Day 14 Deep dive](../deep-dive/day14.md#1-the-problem-in-one-minute).
- Turning the provider's 404 into a clean error for your consumer: [Day 15 §7](../super-detailed-notes/day15.md#7-on-error-propagate).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** run `./AnypointStudio` from the folder you extracted it to.
- **Postman:** install it from its website's Linux download or with `sudo snap install postman`. Or skip it and use `curl`, which every Linux system has.
- **Call your own API from a terminal:** `curl -s 'http://localhost:8081/weather' -H 'Content-Type: application/json' -d '{"city":"Mumbai"}' -X GET`. Use single quotes around the JSON so the shell leaves the double quotes alone.
- **Keep the key out of your history:** `read -rs OWM_KEY` then use `$OWM_KEY` in the URL, as in Step 1.
- **Is the port free?** `ss -ltnp | grep 8081` shows what is already listening on 8081 before you run the app.
- **Is it the network or Mule?** `getent hosts api.openweathermap.org` checks that the name resolves; `curl -v https://api.openweathermap.org` shows the connection and TLS handshake step by step.
