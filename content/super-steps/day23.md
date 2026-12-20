# Day 23 Super steps: the Employee API in RAML (Design Center)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in Design Center

- **Anypoint Platform home** has **Design Center** (also reached with **Start designing**). It opens on the **Projects** page, empty at first, with a **Create** button.
- Once a specification is open, the window has three parts side by side:

```text
┌──────────────┬──────────────────────────────┬──────────────────────────┐
│ FILES (left) │ RAML EDITOR (middle)         │ DOCUMENTATION (right)    │
│  the project │  you type the RAML here;     │  built from your RAML:   │
│  files, e.g. │  Enter at an indentation     │  title, version,         │
│  hr-employ…  │  shows suggestions           │  endpoints, methods,     │
│  .raml       │                              │  headers, body, Try it   │
└──────────────┴──────────────────────────────┴──────────────────────────┘
```

- Mistakes are reported against the RAML in the editor as you type, as `Error: …` messages. The exact messages from class are quoted below where they came up.

## 1. Create the project

1. **Anypoint Platform** home → click **Design Center** (or **Start designing**). The **Projects** page opens.
2. Click **Create**. A list opens: New API Specification, New Fragment, New AsyncAPI, Import from file, Sync from existing GitHub repo. Click **New API Specification**. A small form opens.
3. Fill in:

| Field | Value |
|---|---|
| Project name | `hr-employees-sapi` + your own suffix (class: `hr-employees-sapi-7303`) |
| How to design | **I'm comfortable designing it my own way** |
| Specification language | **RAML 1.0** |

The [suffix](#tip "The class added the batch number so the name does not clash with an older project when it is imported into Studio.") is optional for you.

4. Confirm the form. The editor opens: the files list on the left shows the root file (class: `hr-employees-sapi-7303.raml`), the middle shows its RAML, and the right shows the documentation.

Layout: files on the left, the RAML editor in the middle, the documentation on the right. In the middle, press Enter at the right indentation to get [suggestions](#tip "Typing desc offers description. The suggestions depend on the level you are at."): a small list appears under the cursor.

## 2. Root-level information

In the **RAML editor** (middle), at the top of the file, with no indentation:

```raml
#%RAML 1.0
title: hr-employees-sapi-7303
description: This API will facilitate creating, updating and fetching employee details using HR database
version: v1
protocols:
  - HTTP
mediaType:
  - application/json
```

The class typed `Application/json`; lower case is the usual form. Descriptions on this page have the class's typos fixed.

What you see: the **documentation** panel (right) now shows the title and version.

## 3. The resource tree

Under the root lines, back at the left edge (no indentation), type:

```raml
/employees:
  post:
  patch:
  /{empid}:
    get:
```

Resource names are [plural nouns](#tip "No verbs such as createEmployee or add. The method already says the action.").

What you see: the documentation panel (right) lists the endpoints **`/employees`** and **`/{empid}`**.

## 4. POST: headers

In the editor, put the cursor at the end of `post:`, press Enter, and type one level deeper:

```raml
    description: This endpoint will help to create a new employee in HR database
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

- The example must be [exactly 32 characters](#tip "The example is checked against its own rules. A shorter one gave: should NOT be shorter than 32 characters."). If it is not, the editor shows `Error: should NOT be shorter than 32 characters`.
- `required` is true by default; `required: false` makes `language` optional.
- `enum` values are [case-sensitive](#tip "Mobile with a capital M is rejected. To allow iot, add it to the enum list.").
- Write the second and third header fast: in the editor, select the whole `transaction-id` block, **Ctrl+C**, put the cursor on the next line at the same indentation, **Ctrl+V**, then change the name and values.

## 5. POST: request body

In the editor, under `post:`, at the same indentation as `headers:` (not under it):

```raml
    body:
      application/json:
        type: object
        additionalProperties: false
        properties:
          empId:
            description: this field defines the id of an employee
            type: number
            required: true
            example: 1000
          empName:
            description: this field defines the name of an employee
            type: string
            required: true
            example: "Mahesh"
          empSalary:
            description: this field reflects the salary of an employee
            type: number
            required: true
            example: 75000
          active:
            description: this field defines the status of an employee
            type: boolean
            required: true
            example: true
          empDesignation:
            description: this field defines the designation of an employee
            type: string
            required: true
            example: "software engineer"
        example: {
          "empId": 1000,
          "empName": "Mahesh",
          "empSalary": 80000,
          "active": true,
          "empDesignation": "software engineer"
        }
```

- [`additionalProperties: false`](#tip "Rejects fields that are not listed. It must sit at the same indentation as type and properties. Indented under properties it is read as a field and gives errors.") goes at the same level as `type` and `properties`.
- The example must hold every field: [all are required](#tip "A missing field in the example gave: should have required property ... for each one.").
- Here `empId` is a number (a string id gave `Error: empId should be number`). The Day 22 document used the string `"P10300"`.
- Indent many lines at once: in the editor, select them with the mouse → **Tab**.

Design Center [auto-saves](#tip "A star on the file name means unsaved. It goes away once saved."): watch the file name in the files list (left) and on the editor's tab; the star disappears when it is saved.

## 6. POST: responses

In the editor, under `post:`, at the same indentation as `headers:` and `body:`:

```raml
    responses:
      201:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example:
              statusCode: 201
              message: "employee details created successfully in the db"
      400:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example:
              statusCode: 400
              message: "bad request"
      500:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example:
              statusCode: 500
              message: "internal server error"
```

In class each response property also had `description`, `type`, `required` and `example` lines. Copy the 400 block (select → **Ctrl+C** → **Ctrl+V** under it) for 500 and change the values.

Order built: method → headers → body → responses.

## 7. PATCH and GET

PATCH: in the editor, select every line under `post:` (description, headers, body, responses) → **Ctrl+C** → put the cursor under `patch:` one level deeper → **Ctrl+V**, then change:

| What | New value |
|---|---|
| description | `This endpoint will help to update an employee in HR database` (for practice) |
| request example | e.g. a new `empDesignation` (for practice: `"senior software engineer"`) |
| success code | `200` |
| success message | `"employee details updated successfully in the db"` |

GET under `/{empid}:`: the same three headers, no body, response `200` with the employee details, plus 400 and 500. The employee id comes in the [URI](#tip "The id names one resource, so it is a URI parameter: /employees/{empid}.").

What you see: in the documentation panel (right), `/employees` lists POST and PATCH, and `/{empid}` lists GET.

## 8. Test with Try it

1. **Documentation** panel (right) → click `/employees` → click **POST** → click **Try it**. A request form opens in the same panel, sent to a [mock](#tip "A simulated API that Design Center builds from your RAML. No Mule app is running yet.").
2. The mandatory headers are shown as fields; `language` is hidden under **Show optional** (click it to see it). `origin` is a drop-down that offers only the enum values (`mobile`, `web`).
3. The **Body** box is filled from the example. **Minify** puts it on one line → click **Send**. The response shows under the form.

Expected: 201. What the class got: `400 Bad Request`, a request validation error about the enum value, every time ([why](#tip "Origin is a header the browser sets itself, and header names ignore case. Try it runs in the browser, so the mock got the page address, not mobile. Postman on Day 25 sent origin: mobile and it worked.")).

- Removing a mandatory field from the Body box gave a "Required key … not found" error for that field, so validation works.
- Without the enum it worked.

Don't name your own header `origin`; something like `x-channel` avoids the problem.

## 9. Optional header: `language`

The class suggested `default: null`. Not needed: with [`required: false`](#tip "The header can simply be left out. default only states the value the API assumes when it is missing, and null is not a string. To accept null, use type: string | nil.") the consumer can leave it out. In Try it, that is why `language` sits under **Show optional**.

## 10. The finished RAML (one file, before Day 24)

To compare with yours: the whole file in the **RAML editor** (middle).

```raml
#%RAML 1.0
title: hr-employees-sapi-7303
description: This API will facilitate creating, updating and fetching employee details using HR database
version: v1
protocols:
  - HTTP
mediaType:
  - application/json

/employees:
  post:
    description: This endpoint will help to create a new employee in HR database
    headers:
      transaction-id:
        type: string
        required: true
        minLength: 32
        maxLength: 32
        example: "abcdefgh-jxbv8599-sjdf762-3746bb"
      origin:
        type: string
        required: true
        enum: [mobile, web]
        example: "mobile"
      language:
        type: string
        required: false
        example: "english"
    body:
      application/json:
        type: object
        additionalProperties: false
        properties:
          empId: number
          empName: string
          empSalary: number
          active: boolean
          empDesignation: string
        example: { "empId": 1000, "empName": "Mahesh", "empSalary": 80000, "active": true, "empDesignation": "software engineer" }
    responses:
      201:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example: { "statusCode": 201, "message": "employee details created successfully in the db" }
      400:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example: { "statusCode": 400, "message": "bad request" }
      500:
        body:
          application/json:
            type: object
            properties:
              statusCode: number
              message: string
            example: { "statusCode": 500, "message": "internal server error" }
  patch:
    # same headers, body and 400/500 as post; success is 200:
    # { "statusCode": 200, "message": "employee details updated successfully in the db" }
  /{empid}:
    get:
      # same headers; no body; 200 with the employee details, plus 400 and 500
```

Shortened here: descriptions dropped and the short property form used. The file was over 300 lines; Day 24 splits it up.
