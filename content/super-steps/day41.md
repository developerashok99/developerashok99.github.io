# Day 41 Super steps: consuming a SOAP service with the Web Service Consumer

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

## 1. Look at the WSDL

1. Browser → open the [WSDL](#tip "SOAP's contract, like RAML for REST. It lists the operations, their inputs and outputs, and the service address."):

   ```text
   http://www.dneonline.com/calculator.asmx?WSDL
   ```

   The browser shows a long XML page.
2. Near the top, under the types, find **Add**, **AddResponse**, **Subtract**, **Multiply**, **Divide**. Add takes `intA` and `intB`.
3. Further down, find the bindings **CalculatorSoap** and **CalculatorSoap12** (soapAction `http://tempuri.org/Add`). Keep this tab open: you may need to copy names from it in section 4.

## 2. New project and listener

1. Menu bar → **File** → **New** → **Mule Project** (or Shift+Alt+N). Name `consume-soap-service-7303` (class: Mule Server 4.4.0 EE) → **Finish**. The project appears in **Project Explorer** and an empty canvas opens.
2. **Mule Palette** (right) → **HTTP** → **Listener** → drag it onto the canvas. A flow box with a blue title bar appears around it.
3. Click the Listener → **Mule Properties** → **Connector configuration** → **+** → keep the defaults (port 8081) → **OK**. **Path**:

   ```text
   /soap
   ```

4. **Mule Palette** → **Core** → **Logger** → drag it after the Listener → **Display Name** `Start Logger`. (Add an `End Logger` at the end later, as usual.)

## 3. Add the Web Service Consumer module

1. **Mule Palette** → left column → **Add Modules**. The right column lists the modules alphabetically. Scroll to W → **Web Service Consumer** → drag it into the left column of the palette. It now shows there as its own group.
2. Click that group → the right column shows **Consume** (its [only operation](#tip "The module has just one operation. For HTTP you use the HTTP module; for SOAP, this one.")). Drag it onto the canvas right after the Listener.
3. Drop Consume [first](#tip "Once Consume is configured, a Transform Message placed before it already knows the XML shape Consume expects. That is the hack in section 5."), before any Transform Message.

## 4. Configure the consumer

Click Consume → **Mule Properties** → **Connector configuration** → **+**. A configuration window opens on its **General** tab:

| Field | Value |
|---|---|
| WSDL Location | `http://www.dneonline.com/calculator.asmx?WSDL` |
| Service | `Calculator` |
| Port | `CalculatorSoap` |
| Address | `http://www.dneonline.com/calculator.asmx` |
| SOAP version | `SOAP11` (default) |
| MTOM enabled | `false` |

1. Enter the WSDL Location first. After a moment, Service, Port and Address fill themselves.
2. Address is the WSDL URL [without ?WSDL](#tip "The service listens at the plain address. If it does not fill in, remove ?WSDL yourself.").
3. [Port must match the SOAP version](#tip "The class said either port works. Correction: CalculatorSoap goes with SOAP11, CalculatorSoap12 with SOAP12.").
4. If nothing fills in, go to the WSDL tab in your browser and copy the service name and port from it.
5. **OK**. The window closes.

Back on Consume's **Mule Properties**:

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

1. **Mule Palette** → **Core** → **Transform Message** → drag it between the Start Logger and Consume. Click it: the bottom panel shows **Input** (left), the mapping area (middle) and the **Output** (right). The output side already shows the XML `Add` structure (`Add` with `intA`, `intB`).
2. Input side → **Define metadata** (a link on the payload). A window opens → **+** → type id (your own name) → Type: **JSON** → **Example**.
3. Notepad → write the example above → **Save As** → Save as type: All files → `input10.json`. Back in Studio, pick that file in the dialog.
4. The input side now lists `num1`, `num2`.
5. Drag **num1** (left) onto **intA** (right), and **num2** onto **intB**. A line joins each pair. Generated script (right side):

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

1. Put a [helper Transform Message](#tip "Its output becomes the next Transform's input, so payload appears on the left side for drag and drop.") before it whose output script is the example JSON.
2. Click the real Transform again: `payload` with num1, num2 now shows on its left. Map num1 → intA, num2 → intB as above.
3. [Delete the helper Transform](#tip "If you leave it, every request's numbers are overwritten by the example values.") afterwards (click it on the canvas → Delete key).

## 6. Test and look at the response

1. Studio showed "Error exists in required project", but nothing was red in the XML: [deploy anyway](#tip "It was only a warning in class. The app ran.").
2. Right-click a component → **Toggle breakpoint** on the ones you want to stop at. **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
3. Postman → method dropdown → **POST** → address `http://localhost:8081/soap` ([POST, not GET](#tip "The class used GET with a body. Correction: a body on a GET has no defined meaning and many clients drop it. Send JSON with POST.")) → **Body** tab → **raw** → **JSON**:

   ```json
   {"num1": 195, "num2": 200}
   ```

   **Send**.
4. Studio → **Mule Debugger** tab (bottom panel): payload is JSON at the Listener, XML after the Transform.
5. After Consume (no **Target Variable** set in its **Advanced** tab, so the result is the payload): a **SoapOutputEnvelope** (Java) with **body**, **headers**, **attachments**. Expand **body**:

   ```xml
   <AddResponse xmlns="http://tempuri.org/">
     <AddResult>395</AddResult>
   </AddResponse>
   ```

Use **Add**: on this [free service](#tip "The dneonline calculator is a free internet demo. Only Add worked reliably in class.") the other operations may not work.

## 7. Map the response to JSON

1. **Mule Palette** → **Core** → **Transform Message** → drag it after Consume.
2. Click it. Build the path while watching the preview: `payload` → `payload.body.AddResponse` → `.AddResult`. The script:

   ```dataweave
   %dw 2.0
   output json
   ---
   {
     Response: payload.body.AddResponse.AddResult,
     "serviceused": "addition"
   }
   ```

3. Add the `End Logger` after it. **Ctrl+S** → Postman → **Send** again. Expected in the response body:

   ```json
   {"Response": "395", "serviceused": "addition"}
   ```

- `"395"` is [a string](#tip "XML values are text. Write payload.body.AddResponse.AddResult as Number to return a number.").
- `Response` without quotes is fine: with `output json`, DataWeave quotes every key.
- `serviceused` is hard-coded. A Set Payload would also do; the class used Transform out of habit.

## 8. The finished flow

On the canvas, left to right:

```text
Listener /soap
  → Start Logger
  → Transform Message  (JSON → ns0#Add XML)
  → Consume  (Web_Service_Consumer_Config, operation Add)
  → Transform Message  (payload.body.AddResponse.AddResult → JSON)
  → End Logger
```

The class's reference project `consume-soap-service-730` had the same shape, with extra Loggers before and after the SOAP call.
