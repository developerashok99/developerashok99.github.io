# Day 21 Deep dive: design-first APIs and the RAML contract, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the lifecycle slide, the drawings and the Employee use case as it was discussed. This page explains the ideas behind it: **why** the design comes first, what the specification really does for you once it exists, how to choose between RAML and OAS, PUT and PATCH, two layers and three. It also covers the misconceptions people carry into interviews. For what was on screen, follow the links to the [super-detailed notes](../super-detailed-notes/day21.md).

## 1. The problem in one minute

The HR team wants a screen to create, update and fetch employees. Two teams start on the same day: the front-end team builds the screen, your team builds the API. Nobody writes anything down beyond "an employee has an id, a name, a salary".

Three weeks later the two halves meet in the test environment. The screen sends `employeeId`; your API expects `empId`. The screen sends the salary as `"80,000"` (text); your API expects a number. The screen calls `PUT` to change a designation and leaves the other fields empty, so your API, which treats `PUT` as "replace everything", wipes the salary. Each fix is small, but every one of them means changing code that was already "done", on both sides, and testing again.

**Design-first** avoids this by agreeing on the contract before anyone writes code. The contract is a file: every resource, method, header, field, type, example and error. Both teams build against the same file. The front-end team doesn't even have to wait for you: a mock built from that file answers their calls from day one.

## 2. The idea that makes everything else make sense

**The specification is not documentation written after the fact. It is a machine-readable contract that several tools read.** Once it exists, the mock, the documentation page, the Studio project skeleton and the API Manager entry are all generated from it.

```mermaid
flowchart TD
  Req[Requirement document] --> Spec[Write the spec in RAML]
  Spec --> Mock[Mock built from the spec]
  Mock --> Try[Consumers try the mock]
  Try -->|changes needed| Spec
  Try -->|approved| Pub[Publish to Exchange]
  Pub --> Build[Implement in Studio]
  Build --> Run[Secure, deploy, monitor]
```

What follows from it:

- **A change in design costs minutes; a change after implementation costs days.** That is the whole reason for the loop between the mock and the spec. Moving a field or renaming a header in RAML is an edit; after the build it is an edit plus code, tests and a redeploy, on both sides.
- **The spec is checked by machines, not only read by people.** The Design Center mock rejects a request that breaks the spec, and later (Day 26 onward) the APIkit router in your Mule app does the same. So "the code follows the spec" is enforced, not hoped for.
- **The output of the design phase is one file (or a small set of files), not a meeting.** When people ask "is the RAML ready?", they mean that file has been reviewed and published.
- **Everything else in the lifecycle hangs off the published spec.** Exchange stores it, Studio scaffolds from it, API Manager attaches policies to the API it describes. That is why the class put "publish to Exchange" between design and management.

### Where each step happens

- **Design, simulate, gather feedback:** Design Center (the RAML editor, the documentation panel, the mocking service)
- **Share:** Exchange, the organisation's catalogue of APIs and reusable pieces
- **Implement and test:** Anypoint Studio (or Anypoint Code Builder), with Postman for testing
- **Secure:** API Manager (policies)
- **Deploy, scale, read logs:** Runtime Manager
- **Watch health and performance:** Anypoint Monitoring

The class listed Anypoint Code Builder as "mostly for demos". That was the instructor's experience; MuleSoft develops Code Builder actively as its newer IDE, and some teams use it. Learn Studio first, since most existing projects are built in it, and expect to meet Code Builder too.

## 3. What a specification holds, with a small example

Here is the smallest useful piece of the Employee API in RAML 1.0, so the words "resource", "method", "schema" and "example" have something to point at. Day 23 builds the full version.

```raml
#%RAML 1.0
title: hr-employees-sapi
version: v1
mediaType: application/json

/employees:                 # resource: a thing, plural noun
  post:                     # method: what to do with it
    body:
      type: object          # schema: the rules
      properties:
        empId: string
        empName: string
        empSalary: number
      example:              # example: one sample that follows the rules
        empId: "P10300"
        empName: "Suresh"
        empSalary: 80000
    responses:
      201:
        body:
          example: { "statusCode": 201, "message": "employee created" }
  /{empId}:                 # nested resource with a URI parameter
    get:
      responses:
        200:
          body:
            type: object
```

### Schema and example are different jobs

The class used a table: the columns are the schema, the rows are data. In RAML that difference has a practical edge:

- **The type (schema) is what gets enforced.** The mock, and later APIkit, compare every real request against it. `empSalary: "80,000"` fails because the type says number.
- **The example is what gets shown and returned.** The documentation panel displays it, and the mock sends it back as the response. Design Center also checks that your example obeys your type, which catches mistakes in the spec itself.

A spec with examples but no types looks complete in the documentation and validates nothing. A spec with types but no examples validates everything, but the mock has nothing useful to return. You want both.

## 4. RAML or OAS: how to choose

Both describe REST APIs: resources, methods, parameters, bodies, responses, security. They differ in where they came from and who uses them.

- **RAML** (RESTful API Modeling Language) is YAML-based and was promoted by MuleSoft. Its strength is reuse: data types, traits, resource types and libraries (Days 24–25). **1.0 is the current version**; 0.8 is the older one that Design Center still opens. RAML 1.0 has been the latest version for years, so "1.0" is the honest answer to "which version do you use?" and also to "what is the latest?".
- **OAS** (OpenAPI Specification) is the industry-wide standard, written in YAML or JSON. Version 2.0 is the format that used to be called Swagger; 3.x is the modern line. Most non-MuleSoft tools (API gateways, code generators, Spring Boot libraries) speak OAS.

How to choose in practice:

1. **Follow the project.** An existing MuleSoft estate is usually RAML; changing language halfway gives you two styles of everything.
2. **If outside partners or non-Mule teams will consume the contract**, OAS is often what they can load into their tools. Design Center and Exchange handle both.
3. **If you start fresh inside a MuleSoft team**, RAML is still the common choice, mainly for its reuse features.

The class's interview line is fine: "I've worked mainly with RAML; OAS describes the same things with different syntax, and I can pick it up." It is true: once you can read a RAML resource, the same resource in OAS is a matter of different key names.

### "Is the RAML ready?"

People say it the way they say "a Xerox" for a photocopy. In writing, prefer "the API specification is ready" or "the contract is published". It is also more accurate when the spec happens to be OAS.

## 5. Designing the Employee API: the decisions and why

### 5.1 POST, PUT or PATCH?

- **POST** creates something new under a collection: `POST /employees`. Sending it twice creates two employees (unless the API rejects the duplicate id), so it is **not idempotent**.
- **PUT** sends the **whole** resource and replaces what is stored: `PUT /employees/P10300` with every field. Sending the same PUT twice leaves the same result, so it **is idempotent**. Fields you leave out are, by the meaning of PUT, gone.
- **PATCH** sends **only the fields that change**: `PATCH /employees/P10300` with `{"empDesignation": "senior engineer", "empSalary": 95000}`. The rest stays as it was.

A promotion changes 2 or 3 fields out of 10–20, so PATCH is right. That is exactly the kind of review comment the class encouraged you to make: if a design document says PUT for a partial update, ask.

### 5.2 One resource with several methods, or one resource per action?

- **One noun, the method carries the action:** `POST /employees`, `PATCH /employees/{empId}`, `GET /employees/{empId}`. This is the REST convention and what the class built (Day 23).
- **Verb paths:** `/employees/add`, `/employees/update`, `/employees/fetch`. They work, and you will find them in older projects (the reference project shown in class used them), but they repeat in the path what the method already says.

The class's rule of thumb is a good one: if the methods alone tell the operations apart, use one resource. You need separate paths only when two operations would otherwise share the same method on the same resource, for example two different kinds of search.

One detail to notice: the class put PATCH on `/employees` with the id inside the body. The more common REST shape puts the id in the path, `PATCH /employees/{empId}`, so the URL names exactly which employee changes. Both are seen in real projects; the second is easier to secure and log, because the target is visible in the URL.

### 5.3 Source and target

- **Source:** where the request starts (the HR web or mobile app; Postman while there is no app).
- **Target:** where the data finally lands (the employees database).

Interviewers ask "which source and target systems have you worked with?" because the answer shows whether you understood the whole integration or only your piece. Name them concretely: "a React HR portal as source, an Oracle HR database and Salesforce as targets".

## 6. How many layers does this need?

API-led connectivity (Day 04) gives three layers: **Experience** (shaped for one consumer), **Process** (business logic), **System** (talks to one back end). For the Employee use case, the class discussed when a layer can be skipped.

### How to choose

- **Build a System API** for the HR database almost always. Other projects that need employee data can reuse it, and the database details stay in one place.
- **Build an Experience API** when the consumer is outside your network or has its own needs (mobile wants less data than web, a partner needs a different format, a different security policy).
- **Build a Process API** when there is real logic to put in it: combining several systems, rules, orchestration. If it would only pass the request through, it adds a hop, a deployment and a cost, and nothing else.

### Why cost is part of the design

Each Mule application is deployed with its own capacity. On CloudHub the smallest size is 0.1 vCore, so three layers cost at least 0.3 vCore where one would cost 0.1. How this turns into money depends on the organisation's contract (MuleSoft's newer packaging prices usage differently from the classic per-vCore model), but the principle stays: **every API you add is something to run, monitor, secure and pay for**. "We may need it in future" is a reason to design the System API cleanly, not always a reason to deploy an empty Process API today.

### Security per layer

- **Experience API:** reachable from the internet, so the first thing attackers find. HTTPS always, plus a strong policy such as OAuth 2.0 (Day 21 only previews this; the OAuth sessions explain it).
- **Process and System APIs:** usually reachable only from inside, protected with lighter policies such as Client ID Enforcement. "Internal" is a reason for a lighter policy, not for none: an internal network can be reached by a compromised machine too.

## 7. The doubts you will have

### 7.1 Who writes the RAML, the architect or the developer?

Usually the **developer**, from the architect's design document. The architect decides the APIs, layers, resources and policies; the developer turns the agreed requests, responses and errors into RAML, then asks the lead when the document is unclear. In small teams one person does both.

### 7.2 Does the business really test the mock?

Often not, as the class admitted. But share the mock link or a Postman collection anyway. When something is wrong later, "you had the mock for two weeks" is a much better conversation than "nobody saw it". Front-end developers, at least, do use the mock: it lets them build the screen before your API exists.

### 7.3 Can I skip the spec and start in Studio?

You can build a Mule app with a plain HTTP Listener and no spec. You lose the mock, the generated documentation, the automatic request validation of APIkit, and the clean link to API Manager. For anything another team will call, write the spec first.

### 7.4 Is the design document the same thing as the spec?

No. The design document (Word, Confluence) is written for people: context, decisions, field rules, sequence diagrams. The spec is the formal, machine-readable part of it. Day 22 looks at the design document in detail.

### 7.5 Is RAML only usable with MuleSoft?

RAML is an open specification with its own tooling, but in practice almost all of its users are in the MuleSoft world. That is the honest reason OAS is better known outside it.

### 7.6 Is the version in the spec the same as the version in Exchange?

Not quite. The spec's `version: v1` is the API's **major version**, the one consumers see (often in the URL as `/api/v1/...`). Exchange gives every published asset its own three-part version (`1.0.0`, `1.0.1`, `1.1.0`). You can publish many asset versions while the API stays `v1`, as long as you don't break consumers.

### 7.7 Should the System API be designed with the same care as the Experience API?

Yes. It is the most reused layer, so its contract lives longest. A badly named field in a System API spreads into every Process API that calls it.

## 8. Common misconceptions

**"The spec is documentation; the real thing is the code."**
- *Why it's wrong:* the spec drives the mock, the scaffolded flows and the validation in the running app. Code that drifts from it starts rejecting valid requests or accepting invalid ones.
- *Better:* treat the spec as the source of truth; change it first, then the code.

**"API-led means always three APIs."**
- *Why it's wrong:* the layers are a way of thinking about responsibilities. Skipping a layer that would hold nothing is a valid, cheaper design.
- *Better:* justify each API by what it does or who reuses it.

**"PATCH and PUT are interchangeable."**
- *Why it's wrong:* PUT replaces the whole resource; a client that sends half the fields can erase the other half.
- *Better:* PATCH for partial changes, PUT only when the client sends the full record.

**"Internal APIs don't need security."**
- *Why it's wrong:* internal traffic can come from any compromised or misconfigured system.
- *Better:* lighter policies inside (Client ID Enforcement), stronger at the edge (OAuth 2.0).

**"An example in the spec is enough to describe a field."**
- *Why it's wrong:* an example shows one value; it doesn't say the field is mandatory, how long it can be, or which values are allowed.
- *Better:* type plus constraints (required, length, enum) plus an example.

## 9. How real projects do it

- **The spec is reviewed like code.** A lead or architect checks names, methods, status codes and error shapes before it is published. Some teams keep the RAML in Git as well as in Design Center.
- **The mock is the first deliverable.** Front-end and partner teams get the mock link in the first sprint and build against it.
- **The spec is published to Exchange before implementation starts**, so Studio, API Manager and other teams all use the same version.
- **Templates and shared fragments** give every new API the same folder layout, headers and error format (Days 24–25).
- **Breaking changes get a new major version** (`v2`) and both versions run side by side for a while; additive changes (a new optional field) stay in `v1`.
- **Layer decisions are written down** with the reason, so nobody later asks why there is no Process API.

## 10. Interview corner

These questions go beyond the eight in the super-detailed notes:

1. **What is design-first, and what do you gain?** You agree on a machine-readable contract before coding. Consumers start early against a mock, design mistakes are cheap to fix, and the implementation is validated against the same contract.
2. **What is the difference between a schema (type) and an example in RAML?** The type is enforced: requests are validated against it. The example is shown in the documentation and returned by the mock.
3. **PUT vs PATCH, and which is idempotent?** PUT replaces the whole resource and is idempotent; PATCH changes some fields and is not guaranteed to be idempotent. POST is not idempotent.
4. **Why `/employees/{empId}` rather than `/getEmployee`?** Resources are nouns; the HTTP method is the verb. It keeps the API predictable and lets one resource serve several methods.
5. **When would you skip the Process layer?** When there is no orchestration or business logic to put in it; every extra API adds latency, deployment, monitoring and capacity cost.
6. **What does the developer receive before writing RAML?** A design document with the resources, methods, headers, request/response/error structures with field rules, the layer and the policies.
7. **Which Anypoint component holds the published spec, and why does it matter?** Exchange. Studio imports from it, API Manager manages the API it describes, and other teams discover it there.
8. **RAML or OAS for a new MuleSoft API consumed by external partners?** Either works in Design Center; choose OAS if the partners' tools need it, otherwise follow the organisation's standard (often RAML).

## 11. Try it yourself

1. **Classify the methods.** For each change, choose POST, PUT or PATCH: (a) onboard a new hire, (b) change only the phone number, (c) the HR system sends the complete employee record every night to overwrite yours. *Expected:* (a) POST to `/employees`, (b) PATCH to `/employees/{empId}`, (c) PUT to `/employees/{empId}`.
2. **Count the APIs.** One HR web portal, one HR database, no business logic beyond saving and reading. *Expected:* one Experience API and one System API (two in total) if the portal needs its own shape or is on the internet; or a single System API if the portal is internal and can use the System API's contract as it is. Write down which you chose and why.
3. **Spot the schema/example gap.** Write a RAML body with only an `example` and no `type`, open it in Design Center, and send a request with `empSalary` as text from the documentation panel. *Expected:* the request is accepted, because nothing describes what a valid salary is. Add `type` with `empSalary: number` and send it again. *Expected:* a validation error naming `empSalary`.

## 12. Where to read more

- The lifecycle as drawn in class and the module for each step: [super-detailed §2](../super-detailed-notes/day21.md#2-api-lifecycle--revisited).
- The first pass at the lifecycle, with the house-construction analogy: [Day 04 §2](../super-detailed-notes/day04.md#2-the-api-lifecycle).
- The Employee use case, methods and the one-resource decision: [super-detailed §6](../super-detailed-notes/day21.md#6-the-employee-use-case).
- Layers, cost and security per layer: [super-detailed §7](../super-detailed-notes/day21.md#7-applying-api-led-connectivity) and [§8](../super-detailed-notes/day21.md#8-security-per-layer-preview).
- The design document that the RAML is written from: [Day 22 Deep dive](../deep-dive/day22.md).
- Writing the RAML itself: [Day 23 Deep dive](../deep-dive/day23.md).
