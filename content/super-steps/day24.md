# Day 24 Super steps: moving examples and data types into their own files

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Start from the one-file RAML of Day 23 (`hr-employees-sapi-7303`).

## 0. Where things are in Design Center

- **Left: the files panel.** It lists the project's files and folders. Its **+** button makes a **New folder** or a **New file**. Each file has a **⋮** (three dots) menu with **Copy path**, **Duplicate** and the like.
- **Middle: the editor.** It shows the file you click on the left. The **root file** (`#%RAML 1.0`, the main API file) is marked as the root in the files panel; every other file is a JSON example or a RAML fragment.
- **Right: the documentation**, built from the root file.
- Mistakes show as `Error: …` messages against the RAML in the editor. A star on a file name means it is not saved yet.

## 1. Create the folders

1. Files panel (left) → **+** → **New folder** → type `examples` → confirm. The folder appears in the files list.
2. Make the other folders the same way. To make a subfolder, do it on the parent folder (class: **+ → New folder** with the parent chosen). Make these:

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

What you see: the files panel shows the two folders with their three subfolders each, and the root file still alone at the top level.

## 2. Move the POST request example out

1. Files panel → click the **root file**. In the editor (middle), find the POST request body's `example:` and select its value (the `{ … }` block) → **Ctrl+X**. The value disappears from the editor.
2. Files panel → on `examples/requests` → **New file** → **Other** → name `postRequestExample.json` → confirm. The empty file opens in the editor.
3. Click in the editor → **Ctrl+V** → right-click in the editor → **Format**. The JSON is laid out on separate lines:

   ```json
   {
     "empId": 1000,
     "empName": "Mahesh",
     "empSalary": 80000,
     "active": true,
     "empDesignation": "software engineer"
   }
   ```

4. Files panel → on `postRequestExample.json` → **⋮** (three dots beside its name) → **Copy path**. The file's path is now on the clipboard.
5. Files panel → click the root file. Where the example was, type `example: !include ` and paste the path (**Ctrl+V**):

   ```raml
           example: !include /examples/requests/postRequestExample.json
   ```

The included example is [still checked](#tip "It is validated against the type. empSalary as a string gave: should be number."): put `empSalary` in quotes in the JSON file and the editor reports `should be number`.

## 3. Move the response and error examples out

Same steps each time: in the root file, select the example value → **Ctrl+X** → files panel → the right `examples/…` folder → **New file** → **Other** → name → **Ctrl+V** → right-click → **Format** → **⋮** → **Copy path** → back in the root file, `example: !include ` + paste. Files and contents:

| File | Content |
|---|---|
| `examples/responses/postResponseExample.json` | `{ "statusCode": 201, "message": "employee details created successfully in the db" }` |
| `examples/responses/patchResponseExample.json` | `{ "statusCode": 200, "message": "employee details updated successfully in the db" }` |
| `examples/requests/patchRequestExample.json` | the PATCH request example |
| `examples/errorResponses/400ErrorResponseExample.json` | `{ "statusCode": 400, "message": "bad request" }` |
| `examples/errorResponses/500ErrorResponseExample.json` | `{ "statusCode": 500, "message": "internal server error" }` |

- Make the 500 file by [duplicating](#tip "Faster than starting from nothing: duplicate the 400 file, rename it, change two values.") the 400 file: files panel → **⋮** on `400ErrorResponseExample.json` → **Duplicate**, then rename it and change `400` → `500` and `"bad request"` → `"internal server error"` in the editor.
- The two error files serve [PATCH and GET too](#tip "Error examples are usually the same for every resource, so one file is included in several places.").

The POST responses in the root file now read:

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

1. Files panel → root file. In the editor, select `type: object`, `additionalProperties` and the whole `properties` block of the POST body → **Ctrl+X**.
2. Files panel → on `dataTypes/requests` → **New file** → type **RAML data type** → name `postRequestDataType.raml` → confirm. The new file opens in the editor with line 1 already filled: the [fragment header](#tip "#%RAML 1.0 DataType tells Design Center the file holds one data type, not a whole API.").
3. Click on the line under it → **Ctrl+V**. The lines come in deeply indented and the editor shows an error. Select the pasted lines → **Shift+Tab** until they start at the left edge ([why](#tip "Pasted lines keep their old deep indentation. Without fixing it the class got: Syntax error in the following text: ' properties: ...'.")). Tab = forward, Shift+Tab = back. The error goes away.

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

Unlike examples, a data type is [declared first](#tip "Under types you give the file a name (an alias). After that you use only the name, anywhere in this API."). Files panel → root file → in the editor, under the root lines (above `/employees:`), at the left edge:

```raml
types:
  postRequestDataType: !include /dataTypes/requests/postRequestDataType.raml
```

(Get the path with **⋮** → **Copy path** on the data type file, as before.)

Then in the POST body, where you cut the lines:

```raml
    body:
      application/json:
        type: postRequestDataType
        example: !include /examples/requests/postRequestExample.json
```

A [wrong type name](#tip "The editor shows an error and suggests the type names that exist.") is caught at once: the editor shows an error on that line and lists the type names that exist.

## 6. Do the same for the rest

Response and error types: files panel → the right `dataTypes/…` folder → **New file** → **RAML data type** → name, with the `statusCode` / `message` structure, for example:

```raml
#%RAML 1.0 DataType
type: object
properties:
  statusCode: number
  message: string
```

Add each one under `types:` in the root file, then use its name in place of the cut lines. Then PATCH and GET the same way (request, response, 400, 500). Not every file was shown on screen; the names below are from the Day 25 screen.

Cut and paste [carefully](#tip "Check where each block starts and ends. A RAML error can show up in a different file from the one with the mistake."): if an error shows, look at the other files in the files panel too.

## 7. The finished root file

To compare with yours: files panel → click the root file.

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
