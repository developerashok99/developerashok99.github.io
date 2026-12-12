# Day 26 Deep dive: from a published spec to a running API, with APIkit, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every Exchange screen, flow name and Postman result. This page explains the topic. It says **why** the spec goes through Exchange, **what scaffolding really builds and how the router decides**, and **what breaks** when you touch the wrong thing. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day26.md).

## 1. The problem in one minute

By Day 25 you had a finished RAML: resources, methods, data types, examples, a headers fragment. That file is a **contract**. It says "POST `/employees` takes this body and returns 201 with this shape". Now someone has to build the Mule app that keeps that promise.

You could build it by hand: one HTTP Listener per resource and method, a check on every field of every body, a 404 for unknown paths, a 405 for wrong methods, a 415 for a wrong content type. That's a lot of code, and it is code that **copies the contract**. The day the RAML changes, the copy is out of date, and nobody notices until a consumer gets an answer the spec never promised.

APIkit removes the copy. The app reads the RAML itself, at start-up, and uses it to check every request. You only write what the spec can't know: what to do with a valid request.

The route the spec takes to get there matters too. You publish it to **Exchange**, and Studio imports it from there as a **versioned dependency**. That version number is what lets you say later, "this build implements version 1.0.1 of the contract".

## 2. The idea that makes everything else make sense

**The spec is part of the running app.** It isn't a picture that Studio used once to draw flows. It sits inside the deployed app, and the APIkit Router consults it on every request before your code runs.

```mermaid
flowchart TD
  Req[Request arrives] --> L["Listener on /api/*"]
  L --> R[APIkit Router]
  R --> Spec[Checks it against the RAML]
  Spec -->|valid| Flow["Flow named after method and path"]
  Spec -->|invalid| Err["APIKIT error, e.g. BAD_REQUEST"]
  Err --> H[Error handler sets httpStatus]
  Flow --> Resp[Listener sends the response]
```

What follows from it:

- **The Listener stops caring about paths.** It listens on `/api/*`, a wildcard, and accepts everything under it. Rejecting an unknown resource is now the router's job, and that is why `/api/employees1` came back as a 404 with `"Resource not found"` in class, a message from APIkit's error handler, not from the Listener.
- **Validation is free.** Required fields, types, enums, headers marked required in your trait: the router checks them all against the data types you wrote on Day 24 and 25. A bad body never reaches your flow; it becomes `APIKIT:BAD_REQUEST` and a 400.
- **Routing is by name.** After validation, the router hands the request to the flow whose **name** spells out the method, the resource, the media type (when the method has a body) and the router configuration. The flow's position in the file doesn't matter. Its name does.
- **Changing the contract means changing the dependency.** Since the RAML lives inside the app, a new spec version needs a new build. Day 30 shows exactly that ([Day 30 Deep dive](../deep-dive/day30.md)).

## 3. Build it, with a check after each step

The class did these steps on screen ([super-detailed §2–8](../super-detailed-notes/day26.md#2-why-publish-to-exchange)). Here is what each one is for and how you know it worked.

### Step 1: publish the spec to Exchange

In Design Center, **Publish → Publish to Exchange**. You are asked for two different version numbers, and people mix them up:

- **Asset version** (`1.0.0`): the version of this *package* in Exchange. It follows semantic versioning. Every publish needs a new one; Exchange won't accept the same version twice. A fix to an example is `1.0.1`; a new optional field is `1.1.0`; a breaking change is `2.0.0`.
- **API version** (`v1`): the version written in the RAML itself, the one consumers see and that usually ends up in the URL. Many asset versions can carry the same API version. You don't bump `v1` to `v2` unless you break consumers.

**Lifecycle state** (`Stable`, or `Development` while you're still changing it) tells other teams how much to trust it.

**You should see:** the asset page with type **REST API**, version 1.0.0, and the resources listed in the left panel. The asset's ID (`hr-employees-sapi-7303` in class) is what Studio will look for.

### Step 2: create the project and choose "Import a published API"

File → New → Mule Project, give the name, choose the runtime, then in **API implementation** pick the Exchange option, sign in with your Anypoint account (or your company's SSO domain), and choose the asset and version.

Why this option rather than the local ZIP or Design Center? Because it records **which version** of the contract you implement, in `pom.xml`, in the same way you depend on a connector. The ZIP option gives you files with no version attached; it exists for networks where Studio can't reach the platform.

**You should see**, after Finish, two new dependencies in `pom.xml`: the spec itself (classifier `raml`, type `zip`, your organisation ID as `groupId`) and `mule-apikit-module`. The spec's files appear under the project's API folder, read-only.

### Step 3: let it scaffold

Keep **Scaffold flows from these API specifications** ticked. Studio generates:

- a **main flow**: Listener on `/api/*` → APIkit Router, with an error handler that has one On Error Propagate per APIkit error;
- a **console flow** (a second Listener with the APIkit Console operation, for a browser test page);
- **one flow per method and resource** (and per media type when the method has a body), each holding a Transform Message that returns the **example** from your RAML. In MuleSoft's words, it is a mock implementation you replace later with your actual business logic;
- the **router configuration**, a global element whose API definition points at the imported RAML.

**You should see:** no red marks. If the RAML had an error Design Center tolerated, scaffolding may still succeed and the problem shows up only when a request hits that resource. That's why you test every resource, not just one.

### Step 4: run it and test the contract, not your code

Run the app and send requests from Postman (or `curl`, see the bottom of this page). You haven't written any logic yet, so every test here is a test of **the spec plus APIkit**:

- `GET /api/employees/1000` with the required headers → **200** and the example employee.
- `POST /api/employees` with a valid body → **201** and the example message.
- `GET /api/employees1` → **404** `{"message": "Resource not found"}`.
- `POST` with a broken body → **400**, with a message from the router saying what didn't match.
- A method the spec declares but has no flow → **501 Not Implemented**.

**You should see** each of these status codes. If a bad body gets a 201, validation is off, or the body doesn't break any rule the data type actually states (an extra field is allowed unless the type says otherwise).

## 4. The doubts you will have

### 4.1 Why can't I rename `post:\employees:application\json:hr-employees-sapi-7303-config`?

Because, by default, **the name is the routing table**. MuleSoft documents the pattern as `action:\resource[:content-type][:config-name]`: method, resource, media type when there is a body, and the router config. When a valid POST arrives, the router builds that string and looks for a flow with exactly that name. Rename it and the router finds nothing, so the request ends as **501 Not Implemented**.

There is one official way out: **flow mappings**. In the router configuration you can map a resource and method to any flow name you like (`apikit:flow-mapping` with `resource`, `action` and `flow-ref`). It's useful when you convert an old project to APIkit. In a new project, keep the generated names and put your logic in flows you *can* name freely (Day 27).

### 4.2 What does the `(empid)` in the GET flow name mean?

It's the URI parameter from the RAML's `/{empid}`; the generated name writes it in round brackets. The router extracts the real value from the URL and makes it available as `attributes.uriParams.empid`, which is what the scaffolded "store the URI parameter" Transform Message reads.

### 4.3 Where do the error messages and status codes come from?

From the main flow's error handler that scaffolding generated. Each On Error Propagate catches one APIkit error, sets the payload to a small message and sets a variable named `httpStatus`. The Listener's **Error Response** sends `payload` as the body and `vars.httpStatus` as the status code. The documented mapping:

- `APIKIT:BAD_REQUEST` → 400
- `APIKIT:NOT_FOUND` → 404
- `APIKIT:METHOD_NOT_ALLOWED` → 405
- `APIKIT:NOT_ACCEPTABLE` → 406
- `APIKIT:UNSUPPORTED_MEDIA_TYPE` → 415
- `APIKIT:NOT_IMPLEMENTED` → 501

The variable name `httpStatus` comes from the router configuration's **HTTP status var name** field. Change one without the other and every error comes back as **500**, the Listener's default. That's the half-hour mismatch the class ran into.

### 4.4 Does the router check security?

No. MuleSoft's scaffolding reference says so plainly: the router validates payloads, headers and parameters, but does not enforce authentication. Client ID checks, OAuth and rate limits are **API Manager policies**, applied to the same Exchange asset (that's the second reason to publish there).

### 4.5 Exchange option, ZIP option, Design Center option: does it matter which I used?

For the code, no: all three give you a RAML inside the project. For the team, yes. With the Exchange option the spec is a **versioned dependency**, so updating it is a version change in `pom.xml` (Day 30). With a ZIP, the files are copied in, and updating means copying them in again and hoping you got the right ones.

### 4.6 Should I keep the console flow?

The console serves an interactive page for the API, built from the RAML. It's handy on your laptop. In real projects most teams delete it, for two reasons: it opens a second endpoint nobody secures or monitors, and the same "try it" page already exists in Exchange. If you keep it for local work, make sure it doesn't reach production.

### 4.7 Main flow, private flow, sub flow: why does it matter here?

The generated resource flows are **private flows**: no source, but they can have their own error handler. The router calls them, so they don't need a Listener. Day 27 adds your own implementation flows the same way. Day 28 adds a **sub flow** for the initial variables: no source and no error handler of its own, so errors in it go to the flow that called it.

### 4.8 The spec changes after go-live. What happens to my flows?

You change the RAML in Design Center, publish a new asset version, and update the dependency in Studio. Studio can then regenerate flows from the new version. In practice it adds flows for **new** method-resource pairs and leaves the ones you've already written; MuleSoft's Studio page only says it regenerates flows and asks you to accept, so commit your work first and check the result. Day 30 does this end to end, including the router configuration that also stores the version.

## 5. When it breaks

**Every request returns 404 `Resource not found`, even good ones**
- *Why:* The URL doesn't start with the Listener path plus the RAML resource. With a Listener on `/api/*`, the resource `/employees` is at `/api/employees`
- *Fix:* Check the full URL; `localhost:8081/employees` won't work, `localhost:8081/api/employees` will

**A valid request returns 501 `Not Implemented`**
- *Why:* The router found the resource and method in the RAML but no flow with the matching name: a renamed flow, a typo, or a method added to the spec without re-scaffolding
- *Fix:* Restore the generated name, or let Studio generate the missing flow

**A request returns 400 though the body looks right**
- *Why:* The body breaks a rule in the data type: a required field missing, a string where a number is expected, a value outside an enum, or a required header (from your trait) not sent
- *Fix:* Read the router's message: it names the field. Compare with the data type, not with your memory of it

**415 Unsupported Media Type**
- *Why:* The request has no `Content-Type: application/json`, or a different one from what the RAML declares for that method
- *Fix:* Send the header the spec declares

**Every APIkit error comes back as 500**
- *Why:* The variable the error handler sets and the one the Listener's Error Response reads have different names
- *Fix:* Make both use the name in the router configuration's HTTP status var name (`httpStatus` by default)

**The import asks you to log in again, or can't find the asset**
- *Why:* The Anypoint account saved in Studio expired (trial accounts do), or you're signed in to a different organisation from the one that owns the asset
- *Fix:* Add the account again in Studio's Anypoint Platform preferences; for a company account, sign in through its custom SSO domain

## 6. How real projects do it

### The spec is the first deliverable

Teams publish the RAML and its mock before any Mule code exists. Consumers build against the mock in Exchange while the integration team implements it (Day 25's mocking service). The implementation is "done" when it passes the same requests the mock answered.

### Versions mean something

- Every change to the spec gets a new asset version, and the app's `pom.xml` names exactly which one it implements. "Which contract is in production?" then has an answer.
- Breaking changes (removing a field, making an optional field required, renaming a resource) get a new **major** version and, usually, a new API version in the URL (`/v2/...`), with the old one kept alive until consumers move.

### The scaffolded file stays thin

The generated flows only call implementation flows in other files (Day 27). That keeps the generated part easy to regenerate and keeps your logic out of the way when the spec changes.

### Policies live in API Manager

Client ID enforcement, OAuth, rate limiting and IP allow-lists are applied in API Manager to an API instance created from the same Exchange asset, not written in the flows. The router checks the contract; policies check who's calling.

### Sharing outside the company

A public portal makes the spec visible to anyone with the link. Real teams use it for documented public APIs only. For partners, they share with specific people instead, because a public portal shows every resource and example to anyone who finds the URL.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **What's the difference between asset version and API version in Exchange?** The asset version is the semver of the package in Exchange and changes with every publish. The API version (`v1`) is in the RAML, visible to consumers, and changes only for breaking changes.
2. **A request with an unknown path returns 404. Which component sent it?** The APIkit Router raises `APIKIT:NOT_FOUND`; the main flow's error handler turns it into 404. The Listener on `/api/*` accepted the request.
3. **How does the router know which flow to call?** By the flow name pattern `method:\resource[:media-type]:config`, or by explicit flow mappings in the router configuration.
4. **What gives 501 Not Implemented in an APIkit app?** A method and resource that exist in the spec but have no matching flow.
5. **Does APIkit enforce authentication?** No. It validates the request against the contract. Security is applied as API Manager policies.
6. **Where is the HTTP status of an APIkit error set?** In the generated error handler, in the variable named by the router config (`httpStatus`), which the Listener's Error Response reads; the default is 500 if it isn't set.
7. **Why import from Exchange rather than a local RAML ZIP?** The spec becomes a versioned Maven dependency, so the build records exactly which contract it implements and updating is a version change.
8. **Can a scaffolded flow live in another XML file?** Yes. Flow names are global within the app; the router finds the flow by name, wherever it is.

## 8. Try it yourself

1. **Break the routing on purpose.** Rename the POST flow by adding `-x` to the end and send a valid POST. *Expected:* 501 `Not Implemented`. Put the name back and send it again. *Expected:* 201.
2. **Watch validation work without code.** Send the POST body with `empSalary` as `"eighty thousand"` (a string). *Expected:* 400, and a message naming `empSalary`. Then remove a required header. *Expected:* 400 again, this time about the header.
3. **Break the status mapping.** In the generated error handler, change the variable name in one On Error Propagate from `httpStatus` to `httpstatus` and repeat test 2. *Expected:* 500 instead of 400. Undo it.

## 9. Where to read more

- The exact screens from class: [super-detailed notes for Day 26](../super-detailed-notes/day26.md); the generated flows in [§6.1](../super-detailed-notes/day26.md#61-what-it-generates) and the error-response mapping in [§8.4](../super-detailed-notes/day26.md#84-where-the-error-response-comes-from).
- The spec you are importing (data types, traits, fragments): [Day 25 super-detailed notes](../super-detailed-notes/day25.md#3-traits).
- What happens next to these flows: [Day 27 Deep dive](../deep-dive/day27.md).
- Updating the spec version in Studio, and the router configuration that also stores it: [Day 30 Deep dive](../deep-dive/day30.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Workspace path:** the class used `D:\WSAPS`. On Linux choose a folder in your home, for example `~/studio-workspace`; avoid spaces in the path.
- **Testing without Postman:** `curl` does the same job from a terminal:

```bash
curl -i http://localhost:8081/api/employees/1000 -H 'transaction-id: t-1'
curl -i -X POST http://localhost:8081/api/employees \
  -H 'Content-Type: application/json' -H 'transaction-id: t-2' \
  -d '{"empId":1000,"empName":"Suresh","empSalary":80000,"active":true,"empDesignation":"software engineer"}'
```

  Use the header names your trait actually requires. `-i` prints the status line, so you see 201, 400 or 404 at once.
- **Port already in use:** if the app won't start because 8081 is taken, `ss -ltnp | grep 8081` shows which process holds it.
