# Day 24 Steps: moving examples and data types into their own files

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Start from the one-file RAML of Day 23 (`hr-employees-sapi-7303`).

## 1. Create the folders

Design Center → file panel → **+** → **New folder**. Make these:

```text
examples/
├── errorResponses/
├── requests/
└── responses/
dataTypes/
├── errorResponses/
├── requests/
└── responses/
```

The [subfolders](#tip "Not required. With many resources, say 25, they make files easy to find.") are optional.

## 2. Move the POST request example out

1. Root file → select the POST request body's `example` value → **Ctrl+X**.
2. `examples/requests` → **New file** → **Other** → name `postRequestExample.json`.
3. Paste → right-click → **Format**:

   ```json
   {
     "empId": 1000,
     "empName": "Mahesh",
     "empSalary": 80000,
     "active": true,
     "empDesignation": "software engineer"
   }
   ```

4. On the file → **⋮** → **Copy path**.
5. Root file, where the example was:

   ```raml
           example: !include /examples/requests/postRequestExample.json
   ```

The included example is [still checked](#tip "It is validated against the type. empSalary as a string gave: should be number.").

## 3. Move the response and error examples out

Same steps. Files and contents:

| File | Content |
|---|---|
| `examples/responses/postResponseExample.json` | `{ "statusCode": 201, "message": "employee details created successfully in the db" }` |
| `examples/responses/patchResponseExample.json` | `{ "statusCode": 200, "message": "employee details updated successfully in the db" }` |
| `examples/requests/patchRequestExample.json` | the PATCH request example |
| `examples/errorResponses/400ErrorResponseExample.json` | `{ "statusCode": 400, "message": "bad request" }` |
| `examples/errorResponses/500ErrorResponseExample.json` | `{ "statusCode": 500, "message": "internal server error" }` |

- Make the 500 file by [duplicating](#tip "Faster than starting from nothing: duplicate the 400 file, rename it, change two values.") the 400 file.
- The two error files serve [PATCH and GET too](#tip "Error examples are usually the same for every resource, so one file is included in several places.").

```raml
    responses:
      201:
        body:
          application/json:
            example: !include /examples/responses/postResponseExample.json
      400:
        body:
          application/json:
            example: !include /examples/errorResponses/400ErrorResponseExample.json
      500:
        body:
          application/json:
            example: !include /examples/errorResponses/500ErrorResponseExample.json
```

## 4. Move the POST request data type out

1. Root file → select `type: object`, `additionalProperties` and the whole `properties` block of the POST body → **Ctrl+X**.
2. `dataTypes/requests` → **New file** → type **RAML data type** → name `postRequestDataType.raml`. Line 1 is the [fragment header](#tip "#%RAML 1.0 DataType tells Design Center the file holds one data type, not a whole API.").
3. Paste below it → select the lines → **Shift+Tab** until they start at the left ([why](#tip "Pasted lines keep their old deep indentation. Without fixing it the class got: Syntax error in the following text: ' properties: ...'.")). Tab = forward, Shift+Tab = back.

```raml
#%RAML 1.0 DataType
type: object
additionalProperties: false
properties:
  empName:
    description: this field defines the name of an employee
    type: string
    required: true
    example: "mahesh"
  empId:
    description: this field defines the id of an employee
    type: number
    required: true
    example: 1000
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
```

## 5. Declare the data type, then use it

Unlike examples, a data type is [declared first](#tip "Under types you give the file a name (an alias). After that you use only the name, anywhere in this API."), at the top of the root file:

```raml
types:
  postRequestDataType: !include /dataTypes/requests/postRequestDataType.raml
```

Then in the POST body:

```raml
    body:
      application/json:
        type: postRequestDataType
        example: !include /examples/requests/postRequestExample.json
```

A [wrong type name](#tip "The editor shows an error and suggests the type names that exist.") is caught at once.

## 6. Do the same for the rest

Response and error types: new **RAML data type** files with the `statusCode` / `message` structure, for example:

```raml
#%RAML 1.0 DataType
type: object
properties:
  statusCode: number
  message: string
```

Then PATCH and GET the same way (request, response, 400, 500). Not every file was shown on screen; the names below are from the Day 25 screen.

Cut and paste [carefully](#tip "Check where each block starts and ends. A RAML error can show up in a different file from the one with the mistake.").

## 7. The finished root file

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

/employees:
  post:
    description: This endpoint will help to create a new employee in HR database
    headers:
      # the three headers from Day 23 (moved to a trait on Day 25)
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
    # same shape: patchRequestDataType, patchResponseDataType (200), 400, 500
  /{empid}:
    get:
      # headers, then 200 with getResponseDataType, 400, 500
```

Paths: start them with [`/`](#tip "Copy path gives a leading slash, read from the root file's folder. The class wrote one path without it; that also works in the root file, but not inside subfolder files.").

Headers are still repeated in every method. Day 25 moves them to a trait.
