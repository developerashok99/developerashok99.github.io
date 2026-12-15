# Interview Part 2 Steps: RAML snippets, a public Exchange asset, the global error handler and DataWeave

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. What the class did

This session was interview questions and answers. Little was built. Below are only the parts you can practise: the RAML snippet, the Exchange demo, the error-handler setup shown in Studio, and the DataWeave scripts.

## 2. RAML: accept two JSON shapes and XML in one request

The snippet from the prep file. Put it in a Design Center spec and try it with the mocking service.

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

1. Anypoint Platform → **Exchange** → open your asset (the class used `hello-world`).
2. Click **Share**. Internal users can be added here too.
3. Choose **Public** → **Save**.
4. Open the **Public portal**.

Expected: "Welcome to your developer portal!" and the asset listed there. [The demo asset could not be tested](#tip "It had no resources. An asset with resources can be tried from the portal by anyone with the link.").

## 4. API Autodiscovery (steps as described)

Described from the project classes, not done in this session.

1. Design Center → publish the RAML to **Exchange**.
2. **API Manager** → **Manage API from Exchange** → pick the asset.
3. Gateway: the [embedded gateway](#tip "MuleSoft's default gateway. Flex Gateway is the other MuleSoft option.") → fill in the configuration → create. Status: **Unregistered**. Copy the Autodiscovery ID.
4. Anypoint Studio → **Global Elements** → **Create** → **API Autodiscovery** → paste the ID → flow: the [main flow](#tip "The flow with the APIkit router, not any random flow. Otherwise the policies don't apply to your API.").
5. Deploy. Expected: the API Manager status turns **Active** and its policies apply.

## 5. A global error handler

Shown on screen in the project app (`apikit-error-handler`, `hr-employees-sapi`), not built in this session.

1. `src/main/mule` → right-click → **New** → **Mule Configuration File** → name `error-handler.xml`.
2. Drag in an **Error Handler**. Add one **On Error Propagate** (or **On Error Continue**) per error type, for example `APIKIT:BAD_REQUEST`, `APIKIT:NOT_FOUND`, each with a **Transform Message**.
3. Add a last one with Type **ANY**. [ANY goes last](#tip "Handlers are checked top to bottom like a Choice router. ANY first would catch everything, so the specific ones never run.").
4. **Global Elements** → **Create** → **Configuration** → **Default Error Handler**: pick your handler.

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

## 7. DataWeave scripts to try

Run each in the DataWeave Playground or a Transform Message.

**distinctBy**

```dataweave
[0,1,2,3,3,2,1,4] distinctBy $                             // [0,1,2,3,4]
[0,1,2,3,3,2,1,4] distinctBy (value) -> {"unique": value}  // [0,1,2,3,4]
```

Object input `{"a": 5, "a": 5, "b": 6}`:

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

Playground input (the JSON object as text):

```text
{ "message": "Hello world!" }
```

```dataweave
%dw 2.0
output application/json
---
read(payload, 'application/json')
```

In class the Playground showed "Exception while reading … Unexpected character". [Set the input type to text/plain](#tip "The Playground parses the input pane by its type. Text wrapped in quotes is not valid JSON, so it failed before the script ran.") and it gives `{"message": "Hello world!"}`.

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
