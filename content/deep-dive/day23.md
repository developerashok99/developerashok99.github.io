# Day 23 Deep dive: writing the Employee API in RAML, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every line typed into Design Center and every red error on screen. This page explains how RAML reads what you write, **why** each block sits where it does, what the editor and the mock should show at each step, and the real cause of the two problems the class couldn't fully explain. For the exact RAML from class, follow the links to the [super-detailed notes](../super-detailed-notes/day23.md).

## 1. The problem in one minute

On Day 22 the design document was agreed: three operations, three headers, five body fields, a success response and two errors. Now it must become a file that a machine understands. If the file is wrong, nothing warns the consumers: the documentation shows the wrong thing, the mock rejects good requests or accepts bad ones, and on Day 26 Studio generates flows from the mistakes.

So the job today is not only "type the RAML". It is: **type it so that the editor, the documentation panel and the mock all agree with the design document**, and check that after every block.

## 2. The idea that makes everything else make sense

**RAML is YAML, so meaning comes from indentation, not from order or from your intentions.** Every key belongs to the nearest key above it with less indentation. Three consequences explain almost every error the class met:

- A line indented one step too far becomes a **child** of the line above. `additionalProperties: false` pushed under `properties:` is no longer a setting of the object; it is read as a **property called `additionalProperties`**, whose definition is just `false`. Hence errors about a syntax problem with `'false'`.
- A line indented one step too little becomes a **sibling** of its parent. An `example:` that drifts left of `properties:` is no longer the body's example.
- **The order of keys at the same level doesn't matter.** YAML maps are unordered. `type`, `additionalProperties`, `properties` and `example` can come in any order, as long as they are at the same indentation.

The class concluded that `additionalProperties` must come "after `type: object` and before `properties`", and called it an order issue. More precisely, it is a **level** issue: it must sit at the same indentation as `type` and `properties`. Putting it right after `type: object` is a tidy habit, and it happened to fix the level, which is why the move worked.

The second idea: **every request to the mock is checked against the spec before an example comes back.**

```mermaid
flowchart TD
  In[Request reaches the mock] --> Path[Path and method exist?]
  Path --> H[Required headers present?]
  H --> HV[Header values valid?]
  HV --> B[Body matches the type?]
  B --> Ok[Return the response example]
  Path -->|no| Bad[Error instead of example]
  H -->|no| Bad
  HV -->|no| Bad
  B -->|no| Bad
```

What follows from it: if the mock returns a validation error for a request you believe is correct, the spec and the request disagree somewhere on that path. Read the error's wording: it names the header or field that failed.

## 3. Build it, with a check after each step

The class's full RAML is in [super-detailed §4–9](../super-detailed-notes/day23.md#4-root-level-information). Here are the same steps, each with the reason and what you should see.

### Step 1: the project

Design Center → Create → **New API Specification**, name `hr-employees-sapi` (the Day 22 naming rules), language **RAML 1.0**.

**You should see:** three panes: files on the left, the editor in the middle with `#%RAML 1.0` on line 1, and the documentation on the right. The first line is the file's identity. Without it, nothing else is read as RAML.

### Step 2: the root

```raml
#%RAML 1.0
title: hr-employees-sapi
description: Create, update and fetch employee details in the HR database
version: v1
protocols: [HTTPS]
mediaType: application/json
```

- `mediaType` set once at the root means each body can skip the `application/json:` line; the class wrote it in each body as well, which is also valid.
- Write `application/json` in lower case. Media types are case-insensitive by the standard, but lower case is what every tool and example uses.
- `protocols` says what the API accepts. The class wrote `HTTP`; a real API that carries employee data should say `HTTPS`.
- `version: v1` is the **major** version consumers see. The class suggested `v1.1` for small additions; more commonly `version` changes only on a breaking change (`v2`), and smaller changes are tracked in the Exchange asset version (`1.0.1`, `1.1.0`).

**You should see:** the title, version and description in the documentation pane.

### Step 3: the resource tree

```raml
/employees:
  post:
  patch:
  /{empId}:
    get:
```

`post` and `patch` are indented under `/employees`, so they are its methods. `/{empId}` is indented under it too, so it's a nested resource: `/employees/{empId}`. Curly braces mark a **URI parameter**, and RAML 1.0 treats it as a required string unless you declare it under `uriParameters`.

**You should see:** two endpoints in the documentation, `/employees` with POST and PATCH and `/employees/{empId}` with GET.

### Step 4: the headers

```raml
  post:
    headers:
      transaction-id:
        type: string
        minLength: 32
        maxLength: 32
        example: "abcdefgh-jxbv8599-sjdf762-3746bb"
      origin:
        type: string
        enum: [mobile, web]
        example: mobile
      language:
        type: string
        required: false
        example: english
```

- No `required` on the first two: **in RAML 1.0 they are required by default**. `language` says `required: false`, so it moves under "Show optional" in Try it.
- `enum` values are compared exactly, case included: `Mobile` is not `mobile`.
- The **example must obey the rules** too. The class's first example was shorter than 32 characters, and the editor reported `should NOT be shorter than 32 characters` on the example. That's a feature: the spec is checked against itself.

**You should see:** the three headers under POST in the documentation, the first two marked required.

### Step 5: the request body

```raml
    body:
      application/json:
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
        example:
          empId: "P10300"
          empName: "Suresh"
          empSalary: 80000
          active: true
          empDesignation: "software engineer"
```

- `empName: string` is the short form of a property with only a type. Use the long form when you need a description, length or example.
- `additionalProperties: false` makes the body **closed**: a field that isn't listed gets a validation error. Without it (the default is `true`), a consumer can send anything extra and it passes.
- The class typed `empId` as `number`; the design document's id is `"P10300"`, which only a string can hold. Here it is a string. Decide this with your lead; it changes what the mock accepts.

**You should see:** no red marks. If the example misses a field, the editor lists `should have required property ...` for each missing one, because all five are required by default.

### Step 6: the responses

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
            example: { "statusCode": 400, "message": "bad request" }
      500:
        body:
          application/json:
            example: { "statusCode": 500, "message": "internal server error" }
```

`responses` sits at the same level as `headers` and `body`, because all three belong to the method. Status codes are keys under it.

**You should see:** under POST in the documentation, a Responses section with 201, 400 and 500 tabs.

### Step 7: PATCH and GET

- **PATCH** has the same headers, a body where most fields are optional (`required: false`, since a partial update sends only what changes), and **200** as the success code.
- **GET** under `/{empId}` has headers, no body, a **200** with the employee, and ideally a **404** for an unknown id.

**You should see:** both methods in the documentation with their own examples.

### Step 8: Try it

Documentation → POST → **Try it** → Send.

**You should see:** the mock returns the 201 example. To check that validation works, remove a required header. *Expected:* a 400 that names the missing header.

## 4. The two puzzles from class, explained

### 4.1 Why Try it kept failing on the `origin` enum

Every Try it request failed with a request validation error about the enum value, with `mobile` or `web` selected, and worked once the enum was removed. The class didn't find the cause. It is almost certainly **the name of the header**.

`Origin` is a standard HTTP header. When a web page sends a request to another site, the **browser fills in `Origin` itself** with the page's address and doesn't let the page's scripts change it (the Fetch standard lists it as a forbidden header name). Header names are case-insensitive, so the spec's `origin` and the browser's `Origin` are the same header. Try it runs in your browser, so the mock received something like `origin: https://anypoint.mulesoft.com`, which is not `mobile` or `web`. The enum rejected it, exactly as designed. Without the enum, any string passed.

Two observations support this. On Day 25 the same mock, called from **Postman** (which sends exactly the headers you type), accepted `origin: mobile`. And the sample design document from Day 22 named this header `x-channel`, not `origin`.

**Fix:** don't reuse names that HTTP already defines. Call it `x-channel`, `channel` or `source-system`. Other names to avoid for custom headers: `Host`, `Referer`, `Cookie`, `Content-Length`, `Connection`.

### 4.2 Why `additionalProperties` "had to move"

As §2 explains, the line was at the wrong indentation, inside `properties`, so RAML read it as a property named `additionalProperties` with the invalid definition `false`. The error texts in class fit that: `Syntax error in the following text: 'false'`, `Expecting !!bool, !!null provided`, `should NOT have additional properties`. Put it at the level of `type` and `properties`, in any order.

## 5. The doubts you will have

### 5.1 Is a header name case-sensitive?

No. HTTP header names are case-insensitive, so `Transaction-ID` matches `transaction-id`. The class's examples `TransactionId` and `transactionID` fail because they **lack the hyphen**, not because of their case. JSON field names in the body are case-sensitive: `EmpId` is not `empId`. Header **values** checked by an `enum` are also case-sensitive.

### 5.2 What does `default` actually do for an optional header?

The class suggested `default: null` so an empty or missing `language` header "works". Some precision:

- An optional header that is **missing** already passes validation. `required: false` is enough.
- An HTTP header can't be `null`. It is either absent or has a text value. An **empty** value is an empty string, which passes `type: string` unless you add `minLength: 1`.
- `default` states the value the API **assumes** when the header is absent, for example `default: english`. It documents behaviour for consumers. Don't count on every tool inserting it for you; in your Mule flow, apply the fallback explicitly (`attributes.headers.language default "english"`).
- `default: null` on a `string` header contradicts the type. Use a real string, or leave `default` out.

### 5.3 How do I make a **body** field accept `null`?

That is a different case: JSON can send `"language": null`. In RAML 1.0 declare `type: string | nil`, or the shorthand `type: string?`. Optional (may be missing) and nullable (may be `null`) are separate decisions; agree both in the design document.

### 5.4 Is `empName?: string` the same as `required: false`?

Yes, for properties. A `?` at the end of a property name marks it optional. Teams usually pick one style; the long form is easier to read in reviews.

### 5.5 Should 400 and 500 have a `type` too, or only an example?

A type. The example is what the mock returns; the type tells consumers what every error will contain and lets Studio and APIkit work with it. On Day 24 these become shared error types.

### 5.6 How do I see the 400 or 500 example in the mock?

By default the mocking service returns the **lowest** status code defined for the method, so POST always answers 201. MuleSoft's *behavioral headers* page lists headers that change this, for example `MS2-Status-Code: 400` to ask for the 400 response. Useful for front-end teams that must build their error screens before your API exists.

### 5.7 Why does the documentation update a moment after I type?

Design Center saves and re-parses as you type. The star on a file name means unsaved changes. If the documentation looks stale, wait for the save or click into the root file, as the class did.

### 5.8 Should I copy the POST block for PATCH?

It's quick, and the class did it. Check three things after pasting: the method name, the success code (200, not 201) and which fields are now optional. Days 24–25 remove most of this duplication with types and traits.

## 6. When it breaks

**`should NOT be shorter than 32 characters`** (on an example)
- *Why:* the example breaks your own `minLength`
- *Fix:* make the example satisfy the rule, or correct the rule if the document says otherwise

**`should have required property ...`** (one per field)
- *Why:* the example misses fields that are required by default, or the example is indented so it no longer belongs to the body
- *Fix:* add the fields or mark them `required: false`; check the example's indentation

**`empId should be number`**
- *Why:* the type says number, the example sends a string (or the other way round)
- *Fix:* align the type with the design document; IDs are usually strings

**`Syntax error in the following text: 'false'`, `Expecting !!bool, !!null provided`**
- *Why:* `additionalProperties` (or another facet) indented into `properties`
- *Fix:* move it to the level of `type` and `properties`

**A request validation error about an enum value in Try it, though the value is in the list**
- *Why:* the header is named `origin`, which the browser sets itself (§4.1)
- *Fix:* rename the header; meanwhile test with Postman against the mock URL

**`Required key ... not found` or a "required header is missing" message**
- *Why:* a required field or header wasn't sent
- *Fix:* send it, or mark it optional if the design says so

**Methods show up as separate resources, or a resource vanishes from the documentation**
- *Why:* indentation: a method aligned with `/employees` instead of under it
- *Fix:* select the block and use Tab / Shift+Tab to move it a level

## 7. How real projects do it

- **They start from a template** with folders, shared headers and error types already in place (Days 24–25), not from an empty file.
- **Header names come from an organisation standard**, usually with a prefix (`x-transaction-id`, `x-channel`), never from words HTTP already uses.
- **Every field has a type, constraints and an example**, and every error code has a type. The mock is shared with consumers as soon as the spec validates.
- **IDs are strings with patterns; money uses `number` with agreed precision; dates use `date-only` or `datetime`.**
- **The spec is reviewed before publishing to Exchange**, by a lead who reads the documentation pane, not the YAML, because that is what consumers will read.
- **Strictness is a decision**: `additionalProperties: false` for system APIs that write to a database is common; some teams keep experience APIs open so new consumer fields don't break old versions.

## 8. Interview corner

These questions go beyond the seven in the super-detailed notes:

1. **Does the order of keys matter in RAML?** No, YAML maps are unordered; the indentation level decides what belongs to what.
2. **Are HTTP header names case-sensitive? Are JSON keys?** Header names: no. JSON keys: yes.
3. **What is the difference between optional and nullable in RAML?** Optional (`required: false` or `name?`) may be missing; nullable (`string | nil` or `string?`) may be present with `null`.
4. **What does the mocking service return, and how do you get an error example?** The example of the lowest defined status code; a behavioral header such as `MS2-Status-Code` selects another.
5. **Why should a custom header not be called `origin`?** `Origin` is a standard header that browsers set themselves, so browser-based tools can't send your value.
6. **How is `/employees/{empId}` declared, and is the parameter required?** As a nested resource under `/employees`; a URI parameter is always required, and is a string unless declared otherwise in `uriParameters`.
7. **Where do you put `additionalProperties: false`?** At the object's level, beside `type` and `properties`; it makes the object reject undeclared fields.
8. **Which success codes for create, update and fetch?** 201 for create, 200 for update and fetch (204 if an update returns no body).

## 9. Try it yourself

1. **Prove the indentation rule.** In your spec, move `additionalProperties: false` to just after `properties:` at the same level, then to the end of the object, still at the same level. *Expected:* no error either time. Then indent it one step further, under `properties`. *Expected:* the syntax error from class.
2. **Find the `origin` cause.** Copy the mock URL (Documentation → Mocking Service Configuration) into Postman and POST with `origin: mobile` and the other headers. *Expected:* 201. Then rename the header in RAML to `x-channel`, keep the enum, and use Try it. *Expected:* 201 from Try it too.
3. **See an error example from the mock.** In Postman, add the header `MS2-Status-Code: 400` to a valid POST. *Expected:* the 400 example from your spec instead of 201.

## 10. Where to read more

- The full RAML as typed in class: [super-detailed §6–9](../super-detailed-notes/day23.md#6-post--headers).
- The Try it error from class: [super-detailed §10](../super-detailed-notes/day23.md#error-seen).
- `default` as taught in class: [super-detailed §11](../super-detailed-notes/day23.md#11-optional-headers-and-default).
- `additionalProperties` and strict validation, first met on Day 10: [Day 10 §5](../super-detailed-notes/day10.md#5-strict-validation-apikit-router).
- Where the field rules come from: [Day 22 Deep dive §4](../deep-dive/day22.md#4-from-a-design-document-row-to-raml).
- Splitting this 300-line file into examples and types: [Day 24 Deep dive](../deep-dive/day24.md).
