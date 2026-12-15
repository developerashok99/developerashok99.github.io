# Day 25 Steps: traits, a fragment in Exchange, and the public mock

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Start from the Day 24 project (`hr-employees-sapi-7303`).

## 1. Data types: reference only

| Built-in type | Holds |
|---|---|
| `string` | Text |
| `number` | Numbers |
| `integer` | Whole numbers |
| `boolean` | true / false |
| `date-only` | A date, e.g. `"2025-01-25"` |
| `time-only` | A time |

| Keyword | Use |
|---|---|
| `types` | Declare a data type in the root file, with a name |
| `type` | Use that name at a body or property |
| `traits` | Declare a trait in the root file, with a name |
| `is` | Apply traits to a method |

A JSON date travels as a string; the RAML property can still be [`date-only`](#tip "It checks that the string has the date format. JSON itself has no date type.").

## 2. Move the headers into a trait

1. **+** → **New folder** → `traits`.
2. `traits` → **New file** → **RAML** → **Trait** → name `headersTraits.raml`.
3. Type `headers:` ([suggestions](#tip "The editor offers every method-level node a trait can hold: headers, body, responses, security schemes and more.") appear) → paste the three headers from the POST method → fix the indentation with **Tab** / **Shift+Tab**.

```raml
#%RAML 1.0 Trait
headers:
  transaction-id:
    description: transaction-id is useful to track the journey of a request in Mulesoft layers
    type: string
    required: true
    minLength: 32
    maxLength: 32
    example: "abcdefgh-jxbv8599-sjdf762-3746bb"
  origin:
    description: This header will help us to understand from where the request is initiated
    type: string
    required: true
    enum:
      - mobile
      - web
    example: "mobile"
  language:
    description: language used by the user
    type: string
    required: false
    example: "english"
```

## 3. Declare the trait and apply it with `is`

Root file, under `types:`:

```raml
traits:
  headersTraits: !include /traits/headersTraits.raml
```

In each method, replace the `headers:` block with:

```raml
    is:
      - headersTraits
```

- Do it for `post`, `patch` and `get`, and [delete the old headers](#tip "The trait now supplies them. Each method gets the same headers from one file.").
- More than one trait: `is: [ traitA, traitB ]`.

The root file went from about 330 lines to about 100.

## 4. Test again with Try it

Documentation → endpoint → **Try it**. **Format** = pretty JSON, **Minify** = one line.

| Request | Expected |
|---|---|
| POST, all headers | `201`, "employee details created successfully in the db" |
| PATCH, all headers | `200`, "employee details updated successfully" |
| GET without `origin` | `Request validation error: required header origin is missing` |

The enum error from Day 23 still [showed in Try it](#tip "The browser sends its own Origin header, so Try it cannot send origin: mobile. Postman can, see step 8.").

## 5. Share the project

Design Center → project → **Share** → pick people from your organisation by email. They [need Anypoint access](#tip "Sharing only adds the project to their Design Center list. For people without access, use the public mock in step 8.").

## 6. Make the headers a fragment

1. Design Center → **Create** → **New Fragment** ([not a spec](#tip "A fragment is not a full API. It cannot be documented or tested alone; it is used inside other specs.")).
2. Name: `common-headers-fragment`.
3. Fragment type: **Trait**. Root file: `businessHeadersTraits.raml` ([why this name](#tip "origin and language are business details about the request. Transaction and correlation IDs are technical ones. Names should say what they hold.")).
4. Paste the headers content (as in step 2).
5. If it opens read-only → **Edit spec**.

## 7. Publish it to Exchange

**Publish** → **Publish to Exchange**:

| Setting | Value |
|---|---|
| Asset version | `1.0.0` |
| Lifecycle state | **Development** (or **Stable** when final) |
| Advanced: group ID, asset ID, asset name | Leave the defaults |

Keep the [default IDs](#tip "They default to the project name. Changing them only makes the asset harder to find.").

Publish again after a change: `1.0.1`, then `1.0.2`. Publish only when something changed.

## 8. Use the fragment in the API

1. Open `hr-employees-sapi-7303` → left panel → **Dependencies** → **Add dependency** → pick `common-headers-fragment` → add.
2. It appears under `exchange_modules`.
3. Root file → comment out the local trait and include the fragment's file:

```raml
traits:
  #headersTraits: !include /traits/headersTraits.raml
  headersTraits: !include /exchange_modules/<your-org-id>/common-headers-fragment/1.0.1/businessHeadersTraits.raml
```

Keep the [name `headersTraits`](#tip "The methods say is: - headersTraits. If the name here differs, every method shows an error.").

When the fragment gets a new version, [update this path](#tip "The API uses the exact version in the path. A new publish changes nothing until you move to it.") in each API that uses it.

## 9. Make the mock public and test it in Postman

1. Documentation panel → **Mocking service configuration** → **Make public** → copy the URL.
2. Postman → **POST** `<your-public-mock-url>/employees`
3. Headers:

| Key | Value |
|---|---|
| `transaction-id` | `abcdefgh-jxbv8599-sjdf762-3746bb` |
| `origin` | `mobile` |

4. Body → **raw** → **JSON**:

```json
{
  "empId": 1000,
  "empName": "Mahesh",
  "empSalary": 80000,
  "active": true,
  "empDesignation": "software engineer"
}
```

Expected:

| Change | Result |
|---|---|
| Everything correct | the 201 example response |
| Remove `transaction-id` | an error saying the header is missing |
| `origin` not `mobile` / `web` | an error |
| No body | `You must provide a body` |

The class called the header "transactionId" out loud; the RAML name is [`transaction-id`](#tip "Send the name exactly as the RAML has it, with the hyphen. Case does not matter for header names.").

## 10. Share a Postman collection

1. Save the requests in a **collection** → export it to a file → send the file.
2. Colleagues → **Import** → the file.

[Signing in to Postman](#tip "Signed-in collections sync to Postman's cloud. For company APIs, use only what your team has approved.") is a team decision.

## 11. The finished root file

```raml
#%RAML 1.0
title: hr-employees-sapi-7303
description: This API will facilitate creating, updating and fetching employee details using HR database
version: v1
protocols:
  - HTTP
mediaType:
  - application/json

types:
  postRequestDataType: !include /dataTypes/requests/postRequestDataType.raml
  postResponseDataType: !include /dataTypes/responses/postResponseDataType.raml
  patchRequestDataType: !include /dataTypes/requests/patchRequestDataType.raml
  patchResponseDataType: !include /dataTypes/responses/patchResponseDataType.raml
  getResponseDataType: !include /dataTypes/responses/getResponseDataType.raml
  400errorResponseDataType: !include /dataTypes/errorResponses/400errorResponseDataType.raml
  500errorResponseDataType: !include /dataTypes/errorResponses/500errorResponseDataType.raml

traits:
  #headersTraits: !include /traits/headersTraits.raml
  headersTraits: !include /exchange_modules/<your-org-id>/common-headers-fragment/1.0.1/businessHeadersTraits.raml

/employees:
  post:
    description: This endpoint will help to create a new employee in HR database
    is:
      - headersTraits
    body:
      application/json:
        type: postRequestDataType
        example: !include /examples/requests/postRequestExample.json
    responses:
      201:
        body:
          application/json:
            type: postResponseDataType
            example: !include /examples/responses/postResponseExample.json
      400:
        body:
          application/json:
            type: 400errorResponseDataType
            example: !include /examples/errorResponses/400ErrorResponseExample.json
      500:
        body:
          application/json:
            type: 500errorResponseDataType
            example: !include /examples/errorResponses/500ErrorResponseExample.json
  patch:
    is:
      - headersTraits
    # body: patchRequestDataType; responses 200 (patchResponseDataType), 400, 500
  /{empid}:
    get:
      is:
        - headersTraits
      # responses 200 (getResponseDataType), 400, 500
```
