# Day 25 Deep dive: traits, fragments and reuse across the organisation, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the headers trait, the `common-headers-fragment` project, the publish dialog, the mock in Postman. This page explains what a trait really is to RAML, how a trait and a method are merged, why "trait vs fragment" is the wrong comparison, how versions of a shared fragment reach (or don't reach) the APIs that use it, and what to watch when sharing a mock. For the exact screens, follow the links to the [super-detailed notes](../super-detailed-notes/day25.md).

## 1. The problem in one minute

After Day 24, every method of the Employee API still repeats the same three headers. That is the small problem; a trait inside the spec solves it.

The bigger problem appears next month. The organisation has the Employee experience, process and system APIs, plus Payroll and Leave APIs: fifteen specs, each with its own copy of the headers and its own error type. Security asks for one more header, `x-client-app`, everywhere. Someone has to open fifteen projects, change fifteen copies, and will miss two. Meanwhile one team has renamed `transaction-id` to `transactionId`, and the logs no longer line up.

What's needed is one shared definition that every spec **uses**, with a version number, so a change is made once and adopted deliberately. In MuleSoft that is a **fragment published to Exchange**.

## 2. The idea that makes everything else make sense

**A trait is a kind of thing; a fragment is a way of packaging and sharing things.** They are not alternatives:

- A **trait** is a reusable piece of a **method**: headers, query parameters, responses, a description, security. It can live inline in the root file, in its own file in the same project, or in a fragment.
- A **data type** is a reusable description of **data**. Same three places.
- A **fragment** is a separate Design Center project whose content is one of these things (a trait, a data type, a resource type, a library, a security scheme...), published to Exchange with a version so **any** spec in the organisation can depend on it.

So the class's comparison is better put as: a trait **inside a spec** is reusable only in that spec; the **same trait published as a fragment** is reusable everywhere.

```mermaid
flowchart TD
  Frag[Fragment project] --> Pub1["Publish 1.0.0 to Exchange"]
  Pub1 --> Dep[API spec adds dependency]
  Dep --> Copy["Copy in exchange_modules"]
  Copy --> Inc["traits: !include that copy"]
  Frag --> Pub2["Change, publish 1.0.1"]
  Pub2 -.-> Bump[Spec owner changes version]
  Bump --> Inc
```

What follows from it:

- **A dependency is a copy of one exact version.** The spec includes a file under `exchange_modules/<group>/<asset>/<version>/`. Publishing 1.0.1 doesn't change what the spec uses; nothing changes until its owner moves to the new version.
- **That is a feature.** A shared fragment change can't silently break fifteen APIs. Each team adopts it, checks its spec, and republishes.
- **The version is part of the include path**, so moving to a new version means checking those paths.

## 3. Traits: how they really work

### 3.1 Declare, then apply

```raml
traits:
  headersTraits: !include /traits/headersTraits.raml

/employees:
  post:
    is: [headersTraits]
```

`traits:` gives the trait a name, the same way `types:` names a data type. `is:` applies it to a method (or to every method of a resource, if put at the resource). With more than one trait, `is: [businessHeaders, clientIdHeaders]`.

### 3.2 What RAML does with it: a merge

When RAML reads `is: [headersTraits]`, it **merges** the trait's content into the method, as if the headers had been written there. The rules, from the RAML 1.0 specification:

- **What the method states explicitly wins** over what the trait says. If both define a header's `example`, the method's value is kept.
- Everything else is **combined**: the method gets the trait's headers in addition to its own.
- Several traits are applied **left to right** in the order of the `is:` list.

That is what makes traits safe to share: a method can still add its own header or adjust one detail without editing the shared trait.

### 3.3 Parameters: one trait, many variations

A trait can take parameters, written `<<name>>`. RAML also provides some itself, such as `<<methodName>>` and `<<resourcePathName>>`.

```raml
#%RAML 1.0 Trait
queryParameters:
  limit:
    type: integer
    default: <<defaultLimit>>
```

```raml
    get:
      is: [ pageable: { defaultLimit: 20 } ]
```

The class didn't need this for headers, but you will meet it in pagination and search traits.

### 3.4 Traits and resource types

- A **trait** shapes a **method** ("every method needs these headers").
- A **resource type** shapes a **whole resource** ("every collection has GET to list and POST to create, with these responses"), applied with `type:` on the resource.

Most projects use traits a lot and resource types a little. In interviews, knowing which is which is usually enough.

## 4. Build the fragment, with a check after each step

The class's screens are in [super-detailed §6](../super-detailed-notes/day25.md#6-fragments).

### Step 1: create it

Design Center → Create → **New Fragment** (not New API Specification), then choose the fragment type (Trait). The class named it `common-headers-fragment` with the file `businessHeadersTraits.raml`.

**You should see:** a project whose root file starts with `#%RAML 1.0 Trait`. There is no endpoint or Try it, because a fragment isn't an API.

### Step 2: content

Paste the header definitions under `headers:`, at column zero.

**You should see:** no errors. If the editor opens read-only, click Edit spec.

### Step 3: publish

Publish → Publish to Exchange, with version **1.0.0** and a lifecycle state.

- **Development:** still changing; tell consumers not to build on it yet.
- **Stable:** agreed and safe to depend on.

Keep the group ID and asset ID the dialog proposes. They become part of the path every consumer includes, so changing them later breaks those paths.

**You should see:** the fragment in Exchange as a RAML fragment asset with version 1.0.0.

### Step 4: use it in the API

In the Employee spec: Dependencies → Add dependency → pick the fragment. It appears under `exchange_modules`. Then point the trait at it:

```raml
traits:
  # headersTraits: !include /traits/headersTraits.raml
  headersTraits: !include /exchange_modules/<group-id>/common-headers-fragment/1.0.0/businessHeadersTraits.raml
```

Keeping the name `headersTraits` means no `is:` line has to change. That is why the class warned that the names must match.

**You should see:** the documentation unchanged (same three headers), and Try it behaving as before. Then delete the old local `traits/` file, so nobody edits a copy that's no longer used.

### Step 5: change it

Change the fragment, publish **1.0.1**. In the Employee spec, change the dependency's version, then check the include path's version folder.

**You should see:** the new header in the Employee documentation only after the version is changed in the Employee spec.

## 5. The doubts you will have

### 5.1 Fragment or library?

A trait fragment holds **one** trait. When the shared content grows (three header traits, an error type, an address type), a **library** packages them together. It starts with `#%RAML 1.0 Library`, holds `traits:` and `types:` sections, and is used with `uses:`:

```raml
uses:
  common: /exchange_modules/<group-id>/common-library/1.0.0/common-library.raml

/employees:
  post:
    is: [common.businessHeaders]
    responses:
      400:
        body:
          application/json:
            type: common.ErrorResponse
```

The prefix (`common.`) shows at a glance what comes from outside. Many organisations publish one shared library instead of many single-item fragments.

### 5.2 Which version should I pick: latest, or the one I tested?

The one you tested, written explicitly. Move to a newer version as a deliberate change, then re-check the documentation, the mock and, after import, the Studio project.

### 5.3 What goes in a shared fragment, and what stays in the API?

Shared: things that **mean the same in every API**: standard headers, the error response, common objects (address, money), security schemes. Local: the API's own request and response types. A fragment that changes every time one API changes is shared in name only.

### 5.4 What are the built-in data types?

The scalar ones are `string`, `number`, `integer`, `boolean`, `date-only`, `time-only`, `datetime-only`, `datetime`, `file` and `nil`; plus `object`, `array`, `any` and unions (`string | nil`). The slide's "DateTime" is written `datetime` (with a time zone) or `datetime-only` (without) in RAML. In JSON all date and time types travel as strings; the RAML type adds the format check.

### 5.5 Who should be able to publish the shared fragment?

Usually the architects or a platform team. Exchange permissions decide who can publish to the organisation. If everyone can publish a new version of the headers, the standard isn't a standard.

### 5.6 Why share the spec with colleagues if they can find it in Exchange?

Sharing in Design Center gives **edit** access to the working project; Exchange shows **published** versions to read and depend on. Developers working on the same spec need the first; consumers need the second.

## 6. The mock for people without Anypoint access

Documentation → Mocking Service Configuration → **Make Public** gives a URL that works without Anypoint login. What to know before you send it, from MuleSoft's *mocking service* pages:

- **It answers with your examples**, after checking the request against the spec. It doesn't store anything, so a GET after a POST returns the GET example, not what you posted.
- **Turning the public link off and on again creates a different URL**, and you can set an expiry date. Send the link once the spec is reasonably stable.
- **Behavioral headers** change what it does: `MS2-Status-Code` picks a response code, `MS2-Example` a named example, `MS2-Delay` adds latency. Useful for front-end teams testing error and loading screens.
- **Anyone with the link can call it**, so keep real data out of the examples. That's good practice anyway.

## 7. Postman and company data

The class's warning stands: when you sign in to Postman, collections and environments sync to Postman's cloud. For company APIs that means URLs, headers and possibly tokens leave the company's machines.

- **Ask what the team uses**: a company workspace, exported collections in the repository, or Postman without sign-in.
- **Keep secrets in environment variables**, and never commit or export their real values.
- **Mock and dev URLs are less sensitive than production**; production credentials should never be in a personal account.

## 8. Common misconceptions

**"Traits and fragments are two alternatives."**
- *Why it's wrong:* a trait is content; a fragment is packaging. A trait can be published as a fragment.
- *Better:* ask "trait or data type?" for *what* is reused, "local file or fragment?" for *how far* it is shared.

**"Publishing a new fragment version updates every API."**
- *Why it's wrong:* each spec depends on one exact version and includes a copy of it.
- *Better:* announce the new version; each API owner upgrades and republishes.

**"A trait replaces whatever the method says."**
- *Why it's wrong:* RAML merges; the method's explicit values win.
- *Better:* keep shared defaults in the trait; override only where an API truly differs.

**"The fragment's name doesn't matter."**
- *Why it's wrong:* group ID, asset ID and version form the include path in every consumer, and the name is how people find it in Exchange.
- *Better:* a meaningful name from the start (the class's "business headers" reasoning), unchanged after the first publish.

**"A public mock is private because the URL is long."**
- *Why it's wrong:* anyone who has the link can use it.
- *Better:* sample data only, an expiry date, and switch it off when the test phase ends.

## 9. How real projects do it

- **A shared library or set of fragments per organisation** (headers, errors, common types, security schemes), owned by the platform or architecture team and published as Stable.
- **Semantic versions with meaning:** a patch version for wording, a minor version for additions, a major version for anything that breaks consumers. Breaking changes are announced with a migration window.
- **API templates already depend on the shared fragments**, so a new API starts with the standard headers and errors in place.
- **Upgrades are part of normal work:** when the shared library moves to a new version, each team upgrades in its next change, re-imports into Studio and runs its tests.
- **Mocks are shared early, with an expiry**, and Postman collections live in an approved workspace or in the repository.

## 10. Interview corner

These questions go beyond the six in the super-detailed notes:

1. **Is a fragment an alternative to a trait?** No. A fragment is a published, versioned package; it can contain a trait, a data type, a resource type, a library or a security scheme.
2. **If a method and its trait define the same header, which wins?** The method's explicit definition; the rest is merged in.
3. **In what order are several traits applied?** Left to right, as listed in `is:`.
4. **What's the difference between a trait and a resource type?** A trait shapes a method; a resource type shapes a whole resource and its methods.
5. **How does a fragment change reach the APIs that use it?** Only when each API's owner moves the dependency to the new version and updates the include; nothing changes automatically.
6. **When would you use a library instead of single fragments?** When several related traits and types are shared together; `uses:` gives them a prefix like `common.ErrorResponse`.
7. **What can you pass to a trait?** Parameters in `<<name>>`, given at `is:` time, plus reserved ones such as `<<methodName>>` and `<<resourcePathName>>`.
8. **How do you let a business user test without Anypoint access?** Make the mocking service public and share the URL or a Postman collection, with sample data only.

## 11. Try it yourself

1. **Watch the merge.** Keep `is: [headersTraits]` on POST and also declare `language` under POST's `headers` with `type: string`, `required: false` and `example: telugu`. *Expected:* the documentation shows all three headers, and `language` shows `telugu`: the method's value won.
2. **Prove versions are pinned.** Publish your fragment as 1.0.0, use it, then add a header and publish 1.0.1. *Expected:* the Employee documentation doesn't show the new header. Change the dependency to 1.0.1 and fix the include path. *Expected:* it does.
3. **Ask the public mock for an error.** Call the public mock URL from Postman with valid headers and body plus `MS2-Status-Code: 500`. *Expected:* your 500 example instead of 201.

## 12. Where to read more

- Data types theory and the built-in types slide: [super-detailed §2](../super-detailed-notes/day25.md#2-data-types--theory).
- The headers trait as built in class: [super-detailed §3.4](../super-detailed-notes/day25.md#34-creating-a-headers-trait).
- The fragment, publish dialog and dependency: [super-detailed §6](../super-detailed-notes/day25.md#6-fragments).
- The public mock and Postman: [super-detailed §7](../super-detailed-notes/day25.md#7-mocking-service--sharing-with-the-business) and [§8](../super-detailed-notes/day25.md#8-postman-collections).
- Why types are declared and named: [Day 24 Deep dive](../deep-dive/day24.md#2-the-idea-that-makes-everything-else-make-sense).
- Why the `origin` header fails in Try it: [Day 23 Deep dive §4.1](../deep-dive/day23.md#41-why-try-it-kept-failing-on-the-origin-enum).
