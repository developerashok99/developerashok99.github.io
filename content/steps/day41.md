# Day 41 Steps: consuming a SOAP service with the Web Service Consumer

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Look at the WSDL

1. Browser → open the [WSDL](#tip "SOAP's contract, like RAML for REST. It lists the operations, their inputs and outputs, and the service address."):

   ```text
   http://www.dneonline.com/calculator.asmx?WSDL
   ```

2. Find the types **Add**, **AddResponse**, **Subtract**, **Multiply**, **Divide**. Add takes `intA` and `intB`.
3. Find the bindings **CalculatorSoap** and **CalculatorSoap12** (soapAction `http://tempuri.org/Add`).

## 2. New project and listener

1. **File** → **New** → **Mule Project** → name `consume-soap-service-7303` (class: Mule Server 4.4.0 EE).
2. Drag an **HTTP Listener** → default config (port 8081) → Path:

   ```text
   /soap
   ```

3. Add a Start Logger after it (and an End Logger at the end, as usual).

## 3. Add the Web Service Consumer module

1. Mule Palette → **Add Modules** → **Web Service Consumer** (under W) → drag it into the palette.
2. Drag **Consume** (its [only operation](#tip "The module has just one operation. For HTTP you use the HTTP module; for SOAP, this one.")) right after the Listener.
3. Drop Consume [first](#tip "Once Consume is configured, a Transform Message placed before it already knows the XML shape Consume expects. That is the hack in section 5."), before any Transform Message.

## 4. Configure the consumer

Consume → **Connector configuration** → **+** → **General** tab:

| Field | Value |
|---|---|
| WSDL Location | `http://www.dneonline.com/calculator.asmx?WSDL` |
| Service | `Calculator` |
| Port | `CalculatorSoap` |
| Address | `http://www.dneonline.com/calculator.asmx` |
| SOAP version | `SOAP11` (default) |
| MTOM enabled | `false` |

1. Enter the WSDL Location first: Service, Port and Address then fill themselves.
2. Address is the WSDL URL [without ?WSDL](#tip "The service listens at the plain address. If it does not fill in, remove ?WSDL yourself.").
3. [Port must match the SOAP version](#tip "The class said either port works. Correction: CalculatorSoap goes with SOAP11, CalculatorSoap12 with SOAP12.").
4. If nothing fills in, open the WSDL and copy the service name and port from it.
5. **OK**.

Back on Consume:

| Field | Value |
|---|---|
| Connector configuration | `Web_Service_Consumer_Config` |
| Operation | `Add` |
| Body | `payload` |

## 5. Build the SOAP request with a Transform before Consume

Our API's input (JSON from Postman):

```json
{"num1": 100, "num2": 105}
```

1. Drag a **Transform Message** before Consume. Its output side already shows the XML `Add` structure.
2. Input side → **Define metadata** → **+** → type id (your own name) → Type: **JSON** → **Example**.
3. Notepad → write the example above → **Save As** → All files → `input10.json` → pick it in the dialog.
4. The input shows `num1`, `num2`.
5. Drag **num1 → intA** and **num2 → intB**. Generated script:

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

`ns0` is a [short name](#tip "A prefix for the namespace URI http://tempuri.org/, so it is not written in full each time. ns0#Add means Add belongs to that namespace.") for the namespace.

If the input metadata does not load:

1. Put a [helper Transform Message](#tip "Its output becomes the next Transform's input, so payload appears on the left side for drag and drop.") before it whose output is the example JSON.
2. Map num1 → intA, num2 → intB as above.
3. [Delete the helper Transform](#tip "If you leave it, every request's numbers are overwritten by the example values.") afterwards.

## 6. Test and look at the response

1. Studio showed "Error exists in required project", but nothing was red in the XML: [deploy anyway](#tip "It was only a warning in class. The app ran.").
2. Run in **Debug**. Postman → **POST** `http://localhost:8081/soap` ([POST, not GET](#tip "The class used GET with a body. Correction: a body on a GET has no defined meaning and many clients drop it. Send JSON with POST.")) → Body → raw → JSON:

   ```json
   {"num1": 195, "num2": 200}
   ```

3. Debugger: payload is JSON at the Listener, XML after the Transform.
4. After Consume (no **Target Variable** set in **Advanced**, so the result is the payload): a **SoapOutputEnvelope** (Java) with **body**, **headers**, **attachments**. The body:

   ```xml
   <AddResponse xmlns="http://tempuri.org/">
     <AddResult>395</AddResult>
   </AddResponse>
   ```

Use **Add**: on this [free service](#tip "The dneonline calculator is a free internet demo. Only Add worked reliably in class.") the other operations may not work.

## 7. Map the response to JSON

1. Drag a **Transform Message** after Consume.
2. Build the path in the preview: `payload` → `payload.body.AddResponse` → `.AddResult`.

   ```dataweave
   %dw 2.0
   output json
   ---
   {
     Response: payload.body.AddResponse.AddResult,
     "serviceused": "addition"
   }
   ```

3. Send the request again. Expected:

   ```json
   {"Response": "395", "serviceused": "addition"}
   ```

- `"395"` is [a string](#tip "XML values are text. Write payload.body.AddResponse.AddResult as Number to return a number.").
- `Response` without quotes is fine: with `output json`, DataWeave quotes every key.
- `serviceused` is hard-coded. A Set Payload would also do; the class used Transform out of habit.

## 8. The finished flow

```text
Listener /soap
  → Start Logger
  → Transform Message  (JSON → ns0#Add XML)
  → Consume  (Web_Service_Consumer_Config, operation Add)
  → Transform Message  (payload.body.AddResponse.AddResult → JSON)
  → End Logger
```

The class's reference project `consume-soap-service-730` had the same shape, with extra Loggers before and after the SOAP call.
