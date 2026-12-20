# Day 25 Super steps: traits, a fragment in Exchange, and the public mock

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Start from the Day 24 project (`hr-employees-sapi-7303`).

## 0. Where things are

- **Design Center, inside a project:** files panel on the **left** (with its **+** button for New folder / New file, and **Dependencies**), the editor in the **middle**, the documentation on the **right** (with **Try it** and **Mocking service configuration**). **Share** and **Publish** are buttons of the open project, above the editor.
- **Design Center Projects page:** the list of your projects, with the **Create** button (New API Specification, **New Fragment**, …).
- **Postman:** method dropdown at the left of the address bar, **Send** (blue) at its right. Under the address bar: tabs **Headers** and **Body**. The response appears in the lower half, with the status at its top right.

## 1. Data types: reference only

Nothing to click. You type these names in the editor (middle) after `type:`.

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

1. Files panel (left) → **+** → **New folder** → `traits`. The folder appears in the files list.
2. On `traits` → **New file** → **RAML** → **Trait** → name `headersTraits.raml` → confirm. The file opens in the editor (middle) with the first line `#%RAML 1.0 Trait`.
3. Files panel → root file → in the editor, select the three headers under the POST method's `headers:` → **Ctrl+C**.
4. Files panel → `headersTraits.raml` → on line 2 type `headers:` and press Enter. [Suggestions](#tip "The editor offers every method-level node a trait can hold: headers, body, responses, security schemes and more.") appear under the cursor. Indent once → **Ctrl+V** → select the pasted lines → **Tab** / **Shift+Tab** until they sit one level under `headers:` and no error shows.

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

Files panel → root file → in the editor, under the `types:` block, at the left edge:

```raml
traits:
  headersTraits: !include /traits/headersTraits.raml
```

(**⋮** → **Copy path** on `headersTraits.raml` gives the path.)

In each method, select the whole `headers:` block → delete it → type in its place:

```raml
    is:
      - headersTraits
```

- Do it for `post`, `patch` and `get`, and [delete the old headers](#tip "The trait now supplies them. Each method gets the same headers from one file.").
- More than one trait: `is: [ traitA, traitB ]`.

What you see: the root file went from about 330 lines to about 100, and the documentation panel (right) still lists the three headers under each method.

## 4. Test again with Try it

Documentation panel (right) → click the endpoint → the method → **Try it**. The headers appear as fields, with `language` under **Show optional**. Above the body: **Format** = pretty JSON, **Minify** = one line. Click **Send**; the response shows under the form.

| Request | Expected |
|---|---|
| POST, all headers | `201`, "employee details created successfully in the db" |
| PATCH, all headers | `200`, "employee details updated successfully" |
| GET without `origin` | `Request validation error: required header origin is missing` |

The enum error from Day 23 still [showed in Try it](#tip "The browser sends its own Origin header, so Try it cannot send origin: mobile. Postman can, see step 8.").

## 5. Share the project

Inside the project → **Share** → type people from your organisation by email → confirm. They [need Anypoint access](#tip "Sharing only adds the project to their Design Center list. For people without access, use the public mock in step 8."); the project then shows in their Design Center **Projects** list.

## 6. Make the headers a fragment

1. Go back to the Design Center **Projects** page → **Create** → **New Fragment** ([not a spec](#tip "A fragment is not a full API. It cannot be documented or tested alone; it is used inside other specs.")). A small form opens.
2. Name: `common-headers-fragment`.
3. Fragment type: **Trait**. Root file: `businessHeadersTraits.raml` ([why this name](#tip "origin and language are business details about the request. Transaction and correlation IDs are technical ones. Names should say what they hold.")). Confirm. The fragment opens in the editor, with that file in the files panel.
4. In the editor, under the first line, paste the headers content (as in step 2).
5. If it opens read-only (others may have it open) → click **Edit spec**, then paste.

## 7. Publish it to Exchange

Inside the fragment project → **Publish** → **Publish to Exchange**. A form opens:

| Setting | Value |
|---|---|
| Asset version | `1.0.0` |
| Lifecycle state | **Development** (or **Stable** when final) |
| Advanced: group ID, asset ID, asset name | Leave the defaults |

Keep the [default IDs](#tip "They default to the project name. Changing them only makes the asset harder to find.") → confirm Publish.

Publish again after a change: `1.0.1`, then `1.0.2`. Publish only when something changed.

## 8. Use the fragment in the API

1. Open `hr-employees-sapi-7303` from the Projects page → files panel (left) → **Dependencies** → **Add dependency** → pick `common-headers-fragment` from the list → add.
2. It appears in the files panel under `exchange_modules` (folders `<your-org-id>/common-headers-fragment/1.0.1/`, with the trait file inside).
3. Root file → in the editor, put `#` in front of the local trait line to comment it out, and add the fragment's file under it (**⋮** → **Copy path** on the fragment's file gives the path):

```raml
traits:
  #headersTraits: !include /traits/headersTraits.raml
  headersTraits: !include /exchange_modules/<your-org-id>/common-headers-fragment/1.0.1/businessHeadersTraits.raml
```

Keep the [name `headersTraits`](#tip "The methods say is: - headersTraits. If the name here differs, every method shows an error.").

When the fragment gets a new version, [update this path](#tip "The API uses the exact version in the path. A new publish changes nothing until you move to it.") in each API that uses it.

## 9. Make the mock public and test it in Postman

1. Documentation panel (right) → **Mocking service configuration** → switch on **Make public**. A public URL shows → copy it.
2. Postman: method dropdown (left of the address bar) → **POST**. Address bar: `<your-public-mock-url>/employees`
3. Under the address bar → **Headers** tab → one row per header:

| Key | Value |
|---|---|
| `transaction-id` | `abcdefgh-jxbv8599-sjdf762-3746bb` |
| `origin` | `mobile` |

4. **Body** tab → **raw** → **JSON** (dropdown at the right end of that row). Type:

```json
{
  "empId": 1000,
  "empName": "Mahesh",
  "empSalary": 80000,
  "active": true,
  "empDesignation": "software engineer"
}
```

5. Click **Send** (blue, right of the address bar). The response shows in the lower half.

Expected:

| Change | Result |
|---|---|
| Everything correct | the 201 example response |
| Remove `transaction-id` | an error saying the header is missing |
| `origin` not `mobile` / `web` | an error |
| No body | `You must provide a body` |

The class called the header "transactionId" out loud; the RAML name is [`transaction-id`](#tip "Send the name exactly as the RAML has it, with the hyphen. Case does not matter for header names.").

## 10. Share a Postman collection

1. Postman: save the requests in a **collection** (it shows in Postman's left side bar) → export the collection to a file → send the file.
2. Colleagues: Postman → **Import** → choose the file. The collection appears in their side bar.

[Signing in to Postman](#tip "Signed-in collections sync to Postman's cloud. For company APIs, use only what your team has approved.") is a team decision.

## 11. The finished root file

To compare with yours: Design Center → files panel → root file.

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
