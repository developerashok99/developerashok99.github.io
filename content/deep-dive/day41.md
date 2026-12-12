# Day 41 Deep dive: calling a SOAP service from Mule, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the calculator WSDL, the consumer configuration screens and the two Studio metadata tricks. This page explains the topic: what a WSDL really tells Studio, **why** the request is built the way it is, **what you see when it works**, and **what breaks** when the other side is an old SOAP system. It also covers testing the service from a Linux terminal. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day41.md).

## 1. The problem in one minute

Your company is building a new REST API for customer orders. Most of the data comes from modern systems, but the tax figure comes from a billing system installed fifteen years ago. It doesn't speak JSON over REST. It speaks **SOAP**: XML wrapped in an envelope, sent with HTTP POST, described by a **WSDL** file. Nobody is going to rewrite it for you.

So your API has to talk SOAP to that one system, while its own consumers keep getting plain JSON. That's all today's lesson is: **JSON in, SOAP to the old system, JSON out**.

You will rarely build a SOAP service in Mule. You will meet SOAP services to consume in banks, insurance, telecoms, logistics and public-sector work, and an interviewer will expect you to know the connector and the shape of the request and response.

## 2. The idea that makes everything else make sense

**The WSDL is a complete, machine-readable contract**, and the Web Service Consumer reads it so you don't have to. From the WSDL, Studio knows the operations, the exact XML each one expects, the XML it returns, and the address to send it to. Your job shrinks to two mappings: JSON to the request XML, and the response XML to JSON.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Mule flow
  participant S as SOAP service
  C->>M: POST /soap with JSON num1, num2
  M->>M: Transform builds Add XML
  M->>S: Consume wraps it in an envelope
  S-->>M: Envelope with AddResponse
  M->>M: Transform reads AddResult
  M-->>C: JSON response
```

What follows from it:

- **You write only what goes inside the SOAP Body.** The Consume operation adds the envelope, the SOAP headers you give it, and the HTTP details (POST, content type, the SOAPAction the WSDL defines). That's why the class's DataWeave produces only `<Add><intA/><intB/></Add>`.
- **Drop Consume first, then the Transform before it.** Studio can show the Transform the expected XML structure only once the Consume after it knows its operation. Placed the other way round, the Transform has no target shape to show.
- **The response is a Java object with three parts**, not raw XML: `body`, `headers` and `attachments`. The XML you want is in `payload.body`.
- **If the WSDL changes, Studio's view of it doesn't.** Metadata is read when you configure the connector. A new field in the provider's WSDL means refreshing the metadata (or re-selecting the operation), then fixing your mapping.

### What's inside a WSDL, in reading order

Open `http://www.dneonline.com/calculator.asmx?WSDL` in a browser and read it bottom-up, which is how you'd use it:

1. **`service`**: the service name (`Calculator`) and its **ports** (`CalculatorSoap`, `CalculatorSoap12`). Each port has the **address**, the real URL you send requests to.
2. **`binding`**: for each port, the protocol (SOAP 1.1 or 1.2) and the `soapAction` for each operation (`http://tempuri.org/Add`).
3. **`portType`**: the operations (`Add`, `Subtract`, `Multiply`, `Divide`) and which message goes in and out of each.
4. **`types`**: the XML Schema of those messages: `Add` has `intA` and `intB`, `AddResponse` has `AddResult`. The **target namespace** is `http://tempuri.org/`, which is where the `ns0` in your DataWeave comes from.

That maps one-to-one onto the four fields of the consumer configuration.

## 3. Build it, with a check after each step

The class built `consume-soap-service-7303` ([super-detailed §5–9](../super-detailed-notes/day41.md#5-building-the-project)). Here are the steps with their reasons and checks.

### Step 1: listener and module

HTTP Listener on `/soap`, then **Add Modules → Web Service Consumer**, and drop its only operation, **Consume**, after the Listener.

**You should see:** a Consume with a red error mark until it has a configuration. That's expected.

### Step 2: the consumer configuration

```text
WSDL Location : http://www.dneonline.com/calculator.asmx?WSDL
Service       : Calculator
Port          : CalculatorSoap
Address       : http://www.dneonline.com/calculator.asmx
SOAP Version  : SOAP11
```

**Why each field:**

- **WSDL Location** is the contract. It can be a URL or a local file; more on that in §6.
- **Service** and **Port** pick one entry from the WSDL's `service` section. One WSDL can describe several services, and each service can be reachable through several ports.
- **Address** is where requests go. It usually matches the address in the WSDL, which here is the WSDL URL without `?WSDL`. It's a separate field because the real address often differs: a dev and a prod endpoint behind the same contract. That makes it the field to put in your property file, as on Day 14.
- **SOAP Version** must match the port. `CalculatorSoap` is SOAP 1.1, `CalculatorSoap12` is SOAP 1.2. Picking the 1.2 port with the SOAP11 setting is a classic mismatch.

**You should see:** after you enter the WSDL location, Service and Port drop-downs fill in. If they stay empty, Studio couldn't fetch or parse the WSDL (§5).

### Step 3: choose the operation

On Consume, set the configuration and **Operation = Add**. Leave Body as `payload`.

**You should see:** the Consume's input metadata showing the `Add` structure.

### Step 4: build the request XML

Drop a **Transform Message before** Consume. Its output side already shows `Add` with `intA` and `intB`. Give the input a JSON example (`{"num1": 100, "num2": 105}`) and map the fields:

```dataweave
%dw 2.0
output application/xml
ns ns0 http://tempuri.org/
---
{
  ns0#Add: {
    ns0#intA: payload.num1,
    ns0#intB: payload.num2
  }
}
```

**Why the namespace matters:** the service doesn't know an element called `Add`. It knows `Add` **in the namespace `http://tempuri.org/`**. Leave the `ns0#` off and the XML looks right to a human but is a different element to the service, which then rejects it or sees empty numbers. `ns0` itself is only a local nickname; any prefix bound to the same URI works.

**If the input side won't show your JSON**, the class's workaround works: a temporary Transform before this one that outputs the example JSON, so its output becomes this Transform's input. **Delete it after mapping**, or every request gets the example's numbers instead of the caller's.

**You should see:** in a debug run, the payload is JSON before the Transform and XML after it.

### Step 5: call it and read the envelope

Send the request. Use **POST** with a JSON body:

```text
POST http://localhost:8081/soap
Content-Type: application/json

{"num1": 195, "num2": 200}
```

(The class sent the body with a GET. Mule accepted it, but a body on a GET has no defined meaning in HTTP, and many clients, proxies and gateways drop it. Use POST for anything that carries a body.)

**You should see:** in the debugger after Consume, the payload is a SOAP output envelope with `body`, `headers` and `attachments`, and the body holds:

```xml
<AddResponse xmlns="http://tempuri.org/">
  <AddResult>395</AddResult>
</AddResponse>
```

### Step 6: map the answer back to JSON

```dataweave
%dw 2.0
output application/json
---
{
  result: payload.body.AddResponse.AddResult as Number,
  operation: "add"
}
```

**Why `as Number`:** everything in XML is text. Without it you return `"395"`, a string, which is what the class's response showed. A consumer of a JSON API expects a number for a sum. Convert in the mapping, where the type is known.

**Why the selectors work without `ns0#` here:** a DataWeave selector without a namespace matches the element by its local name. That's convenient for reading. For **writing** XML, the namespace must be explicit, as in Step 4.

**You should see:** `{"result": 395, "operation": "add"}` with HTTP 200.

## 4. The doubts you will have

### 4.1 Why isn't SOAP just "REST with XML"?

REST uses the HTTP method and the URL to say what you want (`GET /employees/1000`). SOAP sends **every** call as a POST to the **same** address and puts the operation inside the message (and in the SOAPAction header). The contract is the WSDL, and the format is always XML in an envelope. That's why one connector with one operation, Consume, covers all of SOAP: the operation is data, not a different endpoint.

### 4.2 Can I build the XML with Set Payload instead of DataWeave?

You can write the XML as text, but you lose the metadata check and you have to get the namespaces and escaping right by hand. DataWeave writing `application/xml` escapes special characters (`&`, `<`) for you. A customer name like `Smith & Sons` breaks a hand-built string but is fine through DataWeave.

### 4.3 What happens when the service says no?

A SOAP service reports a problem with a **SOAP Fault** inside the response envelope, usually with HTTP 500. The Web Service Consumer turns it into the error **`WSC:SOAP_FAULT`**, which you can handle in an On Error branch like any other error type. Other types it can raise include `WSC:CONNECTIVITY`, `WSC:TIMEOUT`, `WSC:BAD_REQUEST`, `WSC:BAD_RESPONSE` and `WSC:INVALID_WSDL` (MuleSoft's connector reference lists them all).

### 4.4 Where do SOAP headers go, such as a security token?

Not in the Body mapping. Consume has a separate **Headers** field for the XML SOAP headers, and a separate transport-headers field for HTTP headers. Many old services expect a username token or a session ID in the SOAP header; the provider's documentation says which.

### 4.5 Do I need `?WSDL` in the address?

No. `?WSDL` is how this kind of server returns its contract. The service itself listens at the plain address. Sending requests to the `?WSDL` URL is a mistake that gets you HTML or the WSDL back instead of an answer.

### 4.6 Why did only Add work reliably?

The calculator is a free public demo service with no promises. It may be slow, rate-limited or down. In a real project, the provider gives you a test endpoint with an agreed availability; the code is the same.

## 5. When it breaks

**The Service and Port drop-downs stay empty**
- *Why:* Studio couldn't download or parse the WSDL: no internet, a proxy, or a URL typo
- *Fix:* Open the WSDL URL in a browser (or with `curl`, see On Linux); if it loads there, check Studio's proxy settings, or keep a local copy of the WSDL (§6)

**`WSC:SOAP_FAULT`**
- *Why:* The service received the request and rejected it: wrong element names, missing namespace, invalid values, or a business rule
- *Fix:* Read the fault text in the error; compare your XML with the WSDL's `types` section, namespace included

**The call works but the numbers arrive empty, or the sum is 0**
- *Why:* The elements were sent without the `http://tempuri.org/` namespace, so the service didn't recognise them as `intA` and `intB`
- *Fix:* Write every element with its prefix: `ns0#Add`, `ns0#intA`, `ns0#intB`

**Every request returns the same result, whatever you send**
- *Why:* The temporary example Transform is still in the flow, overwriting the caller's input
- *Fix:* Delete it after mapping

**An error about the SOAP version or an unexpected content type**
- *Why:* The SOAP Version setting doesn't match the port (`CalculatorSoap12` needs SOAP12)
- *Fix:* Use `CalculatorSoap` with SOAP11, or `CalculatorSoap12` with SOAP12

**`WSC:CONNECTIVITY` or `WSC:TIMEOUT`**
- *Why:* The service is down or slow (common with the free demo), or the Address is wrong
- *Fix:* Check the Address; test the service directly with curl; add retry or a clear error response for consumers

## 6. How real projects do it

### Keep the WSDL in the project

Production apps rarely point at a remote WSDL URL. The provider's WSDL is copied into `src/main/resources/wsdl/` and the configuration points at that file. MuleSoft's reference says the location can be remote or local. Then:

- the app doesn't depend on the provider's server being up **at deploy time** just to read the contract;
- a change on the provider's side can't silently change your app's metadata;
- the contract version is in Git with the code that uses it.

### Put the address in properties

The **Address** differs per environment (the provider's test endpoint vs. production). Put it in `config/dev.yaml` / `prod.yaml` and use `${billing.soap.address}`, as on Day 14. The WSDL stays the same; only the address moves.

### Wrap it in a system API

In API-led design, the SOAP call lives in a **system API** that exposes a clean REST/JSON interface. Every process API above it gets JSON and never sees an envelope, a namespace or a SOAP fault. When the old system is finally replaced, only that system API changes.

### Security and transport

- Old SOAP services often use **WS-Security** (username tokens, signatures, encryption). The Web Service Consumer supports it in the configuration.
- For timeouts, TLS or a proxy, the connector can use a **custom HTTP Request configuration** as its transport. MuleSoft's configuration notes say that HTTP configuration's response validator must accept error status codes (typically up to 500), or the connector can't read the SOAP fault.

### Handle faults on purpose

Map `WSC:SOAP_FAULT` to a meaningful response for your consumers (a 502 or 422 with a readable message, depending on the cause) instead of letting a raw fault reach them as a generic 500.

## 7. Interview corner

These questions go beyond the six in the super-detailed notes:

1. **What's the difference between the Service, Port and Address in the configuration?** Service and Port select an entry in the WSDL's `service` section; Address is the endpoint the requests go to, which can be overridden per environment.
2. **Which error type does a SOAP Fault become?** `WSC:SOAP_FAULT`.
3. **Why do you need the namespace in the request?** SOAP services match elements by name *and* namespace; an element without the right namespace is a different element.
4. **Where do SOAP headers go in Mule 4?** In Consume's Headers field, separate from the Body.
5. **SOAP 1.1 vs 1.2, in one line?** Different envelope namespaces and content types (`text/xml` with a SOAPAction header for 1.1, `application/soap+xml` for 1.2); the consumer's SOAP Version must match the port.
6. **Remote WSDL URL or local file in production?** Local file in `src/main/resources`, so deploys don't depend on the provider and contract changes are deliberate.
7. **Which kinds of WSDL can't the Web Service Consumer use?** RPC-style WSDLs; it supports document-literal services.
8. **How do you get only the response XML?** `payload.body`; `headers` and `attachments` are the other two parts of the envelope object.

## 8. Try it yourself

1. **See the namespace matter.** Remove `ns0#` from `intA` and `intB` only, and call the API. *Expected:* the service doesn't recognise the numbers; you get a fault or a wrong result instead of 395. Put the prefixes back.
2. **Return a number.** Change the final mapping to use `as Number`. *Expected:* `{"result": 395, ...}` without quotes around 395.
3. **Make it fail and handle it.** Set the Address to `http://www.dneonline.com/wrong.asmx`. *Expected:* a `WSC:` error. Add an On Error Propagate for `WSC:CONNECTIVITY` and `WSC:BAD_RESPONSE` that returns a clear JSON message, and check which type you actually got in the debugger.

## 9. Where to read more

- The exact screens from class: [super-detailed notes for Day 41](../super-detailed-notes/day41.md).
- The configuration fields as shown in class: [§6 Web Service Consumer config](../super-detailed-notes/day41.md#6-web-service-consumer-config).
- The metadata workarounds: [§7.2 When the metadata doesn't load](../super-detailed-notes/day41.md#72-when-the-metadata-doesnt-load).
- Putting the address in property files: [Day 14 Deep dive](../deep-dive/day14.md#1-the-problem-in-one-minute).
- Calling several services in parallel, the next lesson: [Day 42 Deep dive](../deep-dive/day42.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Read the WSDL in a terminal:** `curl -s 'http://www.dneonline.com/calculator.asmx?WSDL' | xmllint --format - | less` (`xmllint` is in `libxml2-utils`: `sudo apt install libxml2-utils`). Quote the URL so the shell doesn't treat `?` as a wildcard.
- **Call the SOAP service directly, without Mule,** to tell whether a problem is yours or theirs:

```bash
curl -s http://www.dneonline.com/calculator.asmx \
  -H 'Content-Type: text/xml; charset=utf-8' \
  -H 'SOAPAction: "http://tempuri.org/Add"' \
  -d '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><Add xmlns="http://tempuri.org/"><intA>195</intA><intB>200</intB></Add></soap:Body></soap:Envelope>'
```

- **Call your Mule API:** `curl -s -X POST http://localhost:8081/soap -H 'Content-Type: application/json' -d '{"num1": 195, "num2": 200}'`
- **The example JSON file:** there's no Notepad "Save as type: All files" step; `echo '{"num1": 100, "num2": 105}' > input10.json` or any editor does it.
- **Local WSDL file:** keep it at `src/main/resources/wsdl/calculator.wsdl` and refer to it with forward slashes; the name is case-sensitive.
