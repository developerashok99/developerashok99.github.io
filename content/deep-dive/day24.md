# Day 24 Deep dive: splitting a RAML spec into examples and data types, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: each folder created, each block cut and pasted, each error on the way. This page explains what `!include`, `types` and `type` really do, why examples and data types are wired in differently, how to decide what to reuse, and the traps of moving YAML between files. For the exact files from class, follow the links to the [super-detailed notes](../super-detailed-notes/day24.md).

## 1. The problem in one minute

After Day 23 the Employee API is one file of about 300 lines. Three months later a change arrives: "add `department` to the employee". In the single file the employee's fields appear in the POST body, the PATCH body, the GET response, and in four examples. You change three of the seven places. The documentation now shows `department` in POST but not in GET, the mock returns an example without it, and a consumer files a defect.

The cure is the same as in any code: **one definition per thing, in its own file, referenced wherever it's needed**. Then the change is made once, and the root file stays short enough to read in one screen: resources, methods, and the names of what they use.

## 2. The idea that makes everything else make sense

There are two different mechanisms, and the class rightly stressed the difference:

- **`!include` pastes a file's content at that spot.** It is a YAML-level "insert here". Whatever the file holds behaves as if you had typed it in that place.
- **`types:` gives a definition a name.** Once named, it can be **used by name** with `type:` anywhere in the spec, as often as you like.

```mermaid
flowchart TD
  Root[Root RAML file] --> Ex["example: !include file.json"]
  Ex --> Paste[JSON inserted in place]
  Root --> Decl["types: name !include file.raml"]
  Decl --> Use["type: name at each body"]
  Use --> Val[Requests checked against it]
```

What follows from it:

- **An example is used once, so it is included right where it belongs.** It has no name because nothing else refers to it.
- **A type is meant to be shared, so it is declared once and referenced by name.** POST's response type and the error types can be used by several methods without repeating the include.
- **`!include` is not special to examples.** You could write `type: !include dataTypes/requests/postRequestDataType.raml` directly at the body; that is valid RAML. The class's way (declare under `types:`, then use the name) is the better habit: the type gets a name that appears in the documentation and in Studio, and reusing it costs one word.
- **The included file must make sense on its own.** A `.json` example is plain JSON. A `.raml` data type starts with `#%RAML 1.0 DataType` and holds one type declaration, written from column zero. That is why pasted blocks need Shift+Tab: they still carry the indentation of their old position.

## 3. Build it, with a check after each step

The class's folders and files are in [super-detailed §3–4](../super-detailed-notes/day24.md#3-examples-folder). The steps, with reasons and checks:

### Step 1: folders

```text
examples/
  requests/        postRequestExample.json, patchRequestExample.json
  responses/       postResponseExample.json, patchResponseExample.json, getResponseExample.json
  errorResponses/  400ErrorResponseExample.json, 500ErrorResponseExample.json
dataTypes/
  requests/        postRequestDataType.raml, patchRequestDataType.raml
  responses/       postResponseDataType.raml, getResponseDataType.raml
  errorResponses/  errorResponseDataType.raml
```

Subfolders are optional. With one resource they look like ceremony; with 25 resources they are the only way to find anything. The same layout appears in Studio after import (under `src/main/resources/api/`), so choose names you'd be happy to see there.

**You should see:** the folders in the left pane; the root file still marked as root.

### Step 2: move an example out

1. Cut the POST request example from the root file.
2. In `examples/requests`, create a new file of type **Other**, named `postRequestExample.json`, paste, and Format.
3. In the root file:

```raml
    body:
      application/json:
        type: postRequestDataType
        example: !include /examples/requests/postRequestExample.json
```

**You should see:** the same example in the documentation as before. Then test that it is still checked: change `empSalary` to `"80000"` in the JSON file. *Expected:* an error on the include line saying the salary should be a number. The example is validated against the type even from another file.

**One trap:** the example file must be **valid JSON**: double quotes, no trailing comma. Inside the RAML file you could write the example in YAML style; once it is a `.json` file, JSON rules apply.

### Step 3: move a type out

1. Create `dataTypes/requests/postRequestDataType.raml` with file type **Data Type**. The first line is `#%RAML 1.0 DataType`.
2. Cut from `type: object` to the end of the properties and paste below that line.
3. Select everything you pasted and press Shift+Tab until `type:` starts at column zero.

```raml
#%RAML 1.0 DataType
type: object
additionalProperties: false
properties:
  empId:
    type: string
    example: "P10300"
  empName: string
  empSalary: number
  active: boolean
  empDesignation: string
```

4. In the root file, declare it, then use it:

```raml
types:
  postRequestDataType: !include /dataTypes/requests/postRequestDataType.raml
```

**You should see:** first a syntax error in the new file (the pasted indentation), which disappears after Shift+Tab; then, in the root file, no error at `type: postRequestDataType`. Misspell the name on purpose. *Expected:* an error and a suggestion list of the type names you declared.

### Step 4: the paths

Copy path in Design Center gives paths starting with `/`. In RAML 1.0 **a path that starts with `/` is read from the root file's folder**, not from the disk's root; a path without it is read from the folder of the file that contains the `!include`. In the root file both point to the same place, which is why the class's mix of `/dataTypes/...` and `dataTypes/...` worked. Inside a file that sits in a subfolder they differ, so prefer the `/` form everywhere.

### Step 5: repeat for responses and errors

Same steps for the responses and the 400/500 errors. **You should see:** the root file shrinks to roughly the resource tree, headers, and one or two lines per body and response.

## 4. Reuse: one definition, used where it truly fits

The class noticed that the create response and the error response had the same two fields and asked: should they share one type? The answer depends on **whether they mean the same thing**, not on whether they look alike today.

- **POST and PATCH success responses** (`statusCode`, `message`) mean the same thing: share one type.
- **All error responses of the organisation** should share one type, because consumers handle errors the same way everywhere.
- **Success and error** look alike in class, but real error responses grow fields (correlation ID, error code, field errors). Tie them together now and every change to one changes the other.

When one type is "the other plus a few fields", RAML 1.0 can say so through inheritance:

```raml
types:
  StatusMessage: !include /dataTypes/responses/statusMessage.raml
  ErrorResponse:
    type: StatusMessage          # everything StatusMessage has...
    properties:
      correlationId: string      # ...plus this
      errorCode: string
```

A practical point for PATCH: its fields are mostly optional, while POST's are required. Inheritance is for **adding** to a type, not for loosening it, so write a separate `patchRequestDataType` rather than trying to derive it from POST's.

### Names

The class used names like `postRequestDataType` and `400errorResponseDataType`. Common practice is a **PascalCase noun for what the data is**: `Employee`, `EmployeeCreateRequest`, `ErrorResponse`, and keep names starting with a letter. A type named after the HTTP method has to be renamed when another method reuses it; a type named after its meaning doesn't.

## 5. The doubts you will have

### 5.1 Can the data-type file hold its own example?

Yes. A type can carry an `example` (or several named `examples`). Then every place that uses the type gets a sensible example without an extra include. Teams that do this keep the request examples in `examples/` only where a method needs a different one.

### 5.2 What are `examples` (plural)?

A map of **named** examples, for when one example isn't enough, such as a permanent and a contract employee. You can't have `example` and `examples` on the same node. The mock picks one by default; MuleSoft's *behavioral headers* page shows the `MS2-Example` header to ask for a particular one by name.

### 5.3 Can I use a JSON Schema instead of a RAML type?

Yes: `type: !include schemas/employee.json` with a JSON Schema file is valid in RAML 1.0, and teams migrating from older specs sometimes do it. Such a type can't be extended with RAML inheritance, so you lose the reuse of §4. Pick one style per project; RAML types are the usual choice in new MuleSoft specs.

### 5.4 Why did an error show up in a file I didn't touch?

Because included files are checked in the context where they're used. A broken type is reported where it is declared, where it is used, and wherever an example is checked against it. Fix the first error in the root file first, then look again.

### 5.5 Does the mock see the change at once?

Yes. Design Center re-reads the whole project after each save, so the documentation and the mock reflect the split files. If the documentation looks stale, open the root file and wait for the save.

### 5.6 Will Studio understand the folders?

Yes. When the spec is imported (Day 26), the whole project, folders included, is copied into the Mule project, and APIkit reads the root file and follows the includes. That is why a broken include in Design Center becomes a broken build in Studio.

## 6. When it breaks

**`Syntax error in the following text: ' properties: …'`** (in a new data-type file)
- *Why:* pasted lines keep their old indentation
- *Fix:* select all and Shift+Tab until `type:` starts at column zero

**An unknown type, with a list of suggestions**
- *Why:* a typo in `type:` or a declaration missing under `types:`
- *Fix:* use the declared name exactly; names are case-sensitive

**An include that can't be found**
- *Why:* wrong folder, wrong file name or case, or a path without `/` used inside a subfolder
- *Fix:* use Copy path; prefer paths that start with `/`

**A data-type file that won't parse at all**
- *Why:* the first line is missing or not `#%RAML 1.0 DataType`
- *Fix:* create the file as a Data Type in Design Center, so the header is written for you

**The example now fails though it worked inside the root file**
- *Why:* the example was YAML-style (unquoted keys, single quotes) and is now in a `.json` file
- *Fix:* convert it to strict JSON, then Format

**A type changed and three methods broke**
- *Why:* unrelated things shared one type because they looked alike
- *Fix:* split the type; share only what means the same thing (§4)

## 7. How real projects do it

- **A project template** (Design Center project or Exchange asset) with the folder layout already there. New specs are duplicated from it, as the class described, so every API in the organisation looks the same.
- **Organisation-wide types** (error response, address, money) live in shared fragments or libraries, not copied into each spec (Day 25).
- **Named examples** cover the main cases: a full record, a minimal record, each error.
- **Two kinds of change are handled differently.** A new API starts from the template. An enhancement to an existing API changes the spec first, is published as a new asset version, and is then re-imported into Studio so the scaffolding and validation match.
- **Reviews look at the root file first.** If it doesn't read like a table of contents, something is still inline that should be a type.

## 8. Interview corner

These questions go beyond the six in the super-detailed notes:

1. **What does `!include` actually do?** It inserts the content of another file at that spot; RAML then reads it as if it were written there.
2. **Can you include a data type directly at `type:` without declaring it under `types:`?** Yes, it's valid; declaring it gives it a name for reuse and for documentation.
3. **What does a leading `/` in an include path mean in RAML 1.0?** The path is read from the root file's location; without it, from the including file's folder.
4. **How do you build an error type that adds fields to a common one?** Type inheritance: `type: StatusMessage` plus extra `properties`.
5. **`example` vs `examples`?** One value vs a map of named values; they can't be used together on the same node.
6. **What must the first line of a data-type file be?** `#%RAML 1.0 DataType`.
7. **Can RAML use JSON Schema?** Yes, by including a JSON Schema file as a type, though it can't take part in RAML type inheritance.

## 9. Try it yourself

1. **Share the error type.** Create `errorResponseDataType.raml` once and use it for the 400 and 500 of all three methods. *Expected:* `types:` has one error entry, and each `400:`/`500:` body says `type: errorResponseDataType`. The documentation shows the same fields under every error.
2. **Extend it.** Declare `ErrorResponse` as `type: StatusMessage` plus `correlationId`. *Expected:* the documentation of an error lists `statusCode`, `message` and `correlationId`, and an example without `correlationId` is flagged as missing a required property.
3. **Test the path rule.** In a data-type file inside `dataTypes/requests/`, add an `example: !include examples/requests/postRequestExample.json` without the leading `/`. *Expected:* the include isn't found, because it's read from `dataTypes/requests/`. Add the `/`. *Expected:* it resolves.

## 10. Where to read more

- The folders and files exactly as built in class: [super-detailed §3](../super-detailed-notes/day24.md#3-examples-folder) and [§4](../super-detailed-notes/day24.md#4-data-types).
- The reuse discussion from class: [super-detailed §5](../super-detailed-notes/day24.md#5-reuse-within-the-spec).
- Why reuse across APIs needs fragments: [super-detailed §6](../super-detailed-notes/day24.md#6-limits--reuse-across-apis-needs-fragments).
- The spec this page splits up: [Day 23 Deep dive](../deep-dive/day23.md#3-build-it-with-a-check-after-each-step).
- Traits and fragments, the next step: [Day 25 Deep dive](../deep-dive/day25.md).
