# Interview Part 2 Super steps: RAML snippets, a public Exchange asset, the global error handler and DataWeave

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

Other screens in this session:

- **DataWeave Playground** (browser): three panes side by side: the **input** (`payload`) on the left, the **script** in the middle, the **output** on the right. Errors show where the output would be.
- **Exchange** (Anypoint Platform, browser): a list of your organization's assets; click one to open its page, which has a **Share** button.

## 1. What the class did

This session was interview questions and answers. Little was built. Below are only the parts you can practise: the RAML snippet, the Exchange demo, the error-handler setup shown in Studio, and the DataWeave scripts.

## 2. RAML: accept two JSON shapes and XML in one request

The snippet from the prep file. Put it in a Design Center spec (the RAML editor in the middle of the Design Center page) and try it with the mocking service.

```raml
/users:
  post:
    body:
      application/json:
        type: jsonOne | jsonTwo
      application/xml:
        type: xmlType
```

- [`jsonOne | jsonTwo`](#tip "The pipe makes a union type, so the APIkit router accepts either JSON shape without a bad request.") are two data types you declare under `types` (your own names).
- With only `application/json` listed, an XML body is rejected.

The other RAML answers were described, not typed. To try them, add these to one of your types (for practice):

```raml
types:
  employee:
    type: object
    additionalProperties: false
    minProperties: 3
    maxProperties: 5
    properties:
      name: string
      salary: number
      designation: string
      middleName: string | nil
```

- [`additionalProperties: false`](#tip "The default is true, so extra fields like status: active are accepted until you set it to false.") → send an extra field such as `"status": "active"`. Expected: rejected.
- [`string | nil`](#tip "Write nil, lowercase. Not null. Without it, a required field sent as null gets a bad request.") → send `"middleName": null`. Expected: accepted.
- For arrays use `minItems` / `maxItems`. [Not `additionalItems`](#tip "The class said additionalItems, but that keyword is JSON Schema. RAML 1.0 has no such facet.").

## 3. Make an Exchange asset public (demo)

1. Anypoint Platform → **Exchange**. You see your organization's assets (in class: `hr-employees-sapi-730am`, `hr-employees-sapi-9pm`, `hello-world`). Click your asset (the class used `hello-world`). Its page opens.
2. On the asset's page, click **Share**. A share dialog opens. Internal users can be added here too.
3. In the dialog, choose **Public** → **Save**.
4. Open the **Public portal**.

Expected: the portal page reads "Welcome to your developer portal!" and your asset is listed there. [The demo asset could not be tested](#tip "It had no resources. An asset with resources can be tried from the portal by anyone with the link.").

## 4. API Autodiscovery (steps as described)

Described from the project classes, not done in this session.

1. Design Center → publish the RAML to **Exchange**.
2. **API Manager** → **Manage API from Exchange** → pick the asset.
3. Gateway: the [embedded gateway](#tip "MuleSoft's default gateway. Flex Gateway is the other MuleSoft option.") → fill in the configuration → create. The API's status reads **Unregistered**. Copy the Autodiscovery ID shown with it.
4. Anypoint Studio → under the canvas, click the **Global Elements** tab → **Create** → in the window that opens, find **API Autodiscovery** → paste the ID → flow: the [main flow](#tip "The flow with the APIkit router, not any random flow. Otherwise the policies don't apply to your API.") → **OK**. A new row, API Autodiscovery, appears in the Global Elements list.
5. Deploy. Expected: in API Manager the status turns **Active** and its policies apply.

## 5. A global error handler

Shown on screen in the project app (`apikit-error-handler`, `hr-employees-sapi`), not built in this session.

1. **Project Explorer** (left) → expand your project → right-click `src/main/mule` → **New** → **Mule Configuration File** → name `error-handler.xml` → finish. The new file opens as a tab on the canvas, empty.
2. **Mule Palette** (right) → left column → **Core** → under the **Error Handling** heading, drag **Error Handler** onto the empty canvas. An error-handler box appears.
3. From the same heading, drag one **On Error Propagate** (or **On Error Continue**) into that box per error type. Click each orange bar → **Mule Properties** → **General** → **Type** → search icon → pick it, for example `APIKIT:BAD_REQUEST`, `APIKIT:NOT_FOUND`. Drag a **Transform Message** (Core → Components) into each one.
4. Add a last one with Type **ANY**, at the bottom of the box. [ANY goes last](#tip "Handlers are checked top to bottom like a Choice router. ANY first would catch everything, so the specific ones never run.").
5. Under the canvas → **Global Elements** tab → **Create** → in the window that opens, find **Configuration** → **OK**. In its settings, **Default Error Handler**: pick your handler from the dropdown → **OK**.
6. To check, click the **Configuration XML** tab (under the canvas). You see:

```xml
<configuration defaultErrorHandler-ref="global-error-handler" doc:name="Configuration" />
```

It is used by [flows without their own handler](#tip "The class said every error in the project. A flow that has its own error handler still uses that one.").

## 6. Keep going after an error (drawn, not built)

| Where the error happens | What to put there |
|---|---|
| Sub-flow | A **Try** scope inside the sub-flow, with its error handling set |
| For Each | **Try** inside the For Each, **On Error Continue** in the Try |
| Parallel For Each | Same: **Try** inside, **On Error Continue** |
| Scatter-Gather | **Try** + **On Error Continue** around the components of **every** route |

- Without that, a failing Scatter-Gather route ends in [`MULE:COMPOSITE_ROUTING`](#tip "Raised after all routes finish. The other routes still complete first.").
- Read route 1's result after the Scatter-Gather: `payload."0".payload`.
- In Studio these are all in **Mule Palette** → **Core** → **Scopes** (Try, For Each, Parallel For Each) and **Flow Control** (Scatter-Gather).

## 7. DataWeave scripts to try

Run each in the DataWeave Playground (script in the middle pane, data in the left pane, result in the right pane) or in a Transform Message in Studio.

**distinctBy**

```dataweave
[0,1,2,3,3,2,1,4] distinctBy $                             // [0,1,2,3,4]
[0,1,2,3,3,2,1,4] distinctBy (value) -> {"unique": value}  // [0,1,2,3,4]
```

Object input `{"a": 5, "a": 5, "b": 6}` (left pane):

```dataweave
payload distinctBy ((value, key) -> "key": value)          // {"a": 5, "b": 6}
```

This keeps [unique values](#tip "To keep unique keys instead, return the key: distinctBy ((value, key) -> key)."), not unique keys.

**Remove a key**

```dataweave
payload - "name"
```

**splitBy**

```dataweave
"hello world" splitBy " "     // ["hello", "world"]
```

**lookup** (syntax only)

```dataweave
lookup("flowName", payload, 2000)
```

[Flow or private flow only](#tip "It cannot call a sub-flow. Default timeout is 2000 ms. MuleSoft now marks lookup as deprecated; prefer Flow Reference with a target variable.").

**read**

Left pane (input), the JSON object as text:

```text
{ "message": "Hello world!" }
```

Middle pane (script):

```dataweave
%dw 2.0
output application/json
---
read(payload, 'application/json')
```

In class, where the output should be, the Playground showed "Exception while reading … Unexpected character". [Set the input type to text/plain](#tip "The Playground parses the input pane by its type. Text wrapped in quotes is not valid JSON, so it failed before the script ran.") (the type belongs to the payload in the left pane) and the right pane shows `{"message": "Hello world!"}`.

**write** (the class's database-column case, described)

```dataweave
write(payload, "application/json")
```

It returns the object as one string, ready for a text column. `read(…, "application/json")` turns it back.

**reduce**

```dataweave
[2,3] reduce ((item, acc = 4) -> acc + item)   // 9
```

[acc starts at 4](#tip "If acc has no start value it takes the first element, and item starts at the second.") → 4 + 2 + 3 = 9.

**Shown on screen, not discussed: default and a custom function**

```dataweave
{ "Fullname": payload.name default "XYZ Bank" }
```

If `payload.name` has no value, you get `"XYZ Bank"`.

```dataweave
%dw 2.0
output application/json
fun myfunction(p1) = upper(p1)
---
myfunction("Hello")
```

Both are worked through in Part 3.
