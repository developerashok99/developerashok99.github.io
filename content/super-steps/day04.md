# Day 4 Super steps: API lifecycle, ESB and API-led connectivity (reference)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Nothing was built on Day 4. It was slides and drawings. No tool was opened. The tables below map each idea to the tool you will click in later sessions, with where that tool is.

## 1. API lifecycle → the tool for each step

| Step | What you do | Tool |
|---|---|---|
| Design | Write the request, response, errors and security | **Design Center** (RAML) |
| Implementation | Build the flow | **Anypoint Studio** |
| Deploy | Put the app on CloudHub or an on-premises server | **Runtime Manager** |
| Test | QA testing; performance testing | Postman, SoapUI; JMeter, LoadRunner |
| Secure | Apply policies | **API Manager** |
| Monitor | Requests, failures, response times | Anypoint Monitoring (logs in Runtime Manager) |

Where the tools are: **Design Center**, **Runtime Manager**, **API Manager**, **Exchange** and **Monitoring** are pages of Anypoint Platform in the browser, opened from the ☰ menu (Day 7 shows this). **Anypoint Studio** is the program on your laptop. Postman is a separate program.

- The design output is the [API specification](#tip "Also called the API spec or API contract. Written in RAML; OAS is the alternative.").
- [Secure is not last in practice](#tip "Security is written into the RAML from the start, and API Manager applies policies in every environment, including test. Only formal security testing comes after.").
- **Exchange** (also in Anypoint Platform) stores shared assets. Explained later.
- The Anypoint Platform account was [not created yet](#tip "The trial lasts about a month, so it was left for a few sessions to avoid making it twice.").

## 2. What makes MuleSoft an ESB tool

| Feature | Class example |
|---|---|
| Orchestration | Check stock → take payment → bill → delivery, in that order |
| Transformation | JSON from the app → XML for SAP |
| Enrichment | `firstName` + `middleName` + `lastName` → `fullName`; date of birth → age |

With n systems linked directly, links can reach [n × (n − 1) / 2](#tip "Four systems need up to 6 direct links, 50 systems up to 1,225. With a bus, each system connects once.").

## 3. API-led connectivity layers

| Layer | Does | Class example |
|---|---|---|
| Experience API | Faces the front-end; shapes data for it | Mobile API, Web app API |
| Process API | Business logic; calls System APIs (or other Process APIs) | Order history, Customers, Shipment status |
| System API | Connects to one back-end system | SAP customers, Salesforce customers, Toll shipments, UPS shipments |

- [Not mandatory](#tip "It is MuleSoft's best practice. If no business logic is needed, the Experience API may call the System API directly.").
- A System API whose [response shape changes](#tip "Changing only its inside logic needs no change above it. Changing its response structure means every consumer must change.") forces changes in the APIs that call it.

## 4. Sizes noted on the slide

| Slide | Correct figure |
|---|---|
| 0.1 vCore = 500 MB | CloudHub 1.0 heap for 0.1 vCore. On CloudHub 2.0 0.1 vCore has 1.4 GB total, 480 MB heap |

More apps means [more vCores](#tip "vCores are what MuleSoft licences are counted in, so splitting into many apps costs more.").

Auto-scaling is a paid MuleSoft feature; without it, resources are raised by hand before known busy days.
