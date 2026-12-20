# Day 21 Super steps: API lifecycle and the Employee use case

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Nothing was built in this class: it was slides and drawings, so there are no clicks today. These are the values the next classes use; each list says where you will meet them on screen.

## 1. The API lifecycle and where each step happens

| Stage | Steps | Tool or module |
|---|---|---|
| Design | Design → Simulate → Feedback → Validate | Design Center (output: the API specification) |
| Implementation | Develop, test | Anypoint Studio, Postman |
| Management | Secure (policies) | API Manager (spec published to Exchange first) |
| Management | Deploy, start/stop, logs, scaling | Runtime Manager |
| Management | High-level monitoring | Anypoint Monitoring |

- Design Center, Exchange, API Manager, Runtime Manager and Anypoint Monitoring are all opened from Anypoint Platform's **menu (☰)** at the top left. Runtime Manager is the one you used on Days 18 to 20.
- Simulate means a [mocking service](#tip "A fake API made from the specification, so users can see the requests and responses before any code exists.") built from the specification. You build it on Days 23 and 25.
- Development is in Studio, not [Anypoint Code Builder](#tip "The newer IDE. The instructor sees it used mostly for demos; real projects use Studio.").
- Test with Postman, because the [consumer may not be ready](#tip "The front-end, a third party or another team may still be building their side.").

## 2. Specification languages

| | RAML | OAS |
|---|---|---|
| Full name | RESTful API Modeling Language | OpenAPI Specification (old name Swagger) |
| Based on | YAML | JSON or YAML |
| Versions | 1.0 and 0.8 (use 1.0) | 2.0 and 3.0 |
| Used most in | MuleSoft projects | Non-MuleSoft projects |

Design Center supports both: you pick the language when you create a new API specification there (Day 23). The class uses [RAML 1.0](#tip "Design Center still offers 0.8, but 1.0 is the version to know and to write.").

What a specification holds: requests, responses, error responses, [schemas](#tip "The structure: field names and types, which never change. An example only shows sample values."), examples, resources, methods, security schemes.

## 3. The Employee use case

| | Value |
|---|---|
| Source | HR app (web or mobile); Postman for testing |
| Target | Employees database |
| Style | REST |
| Resource | `/employees` |

| Operation | Method | URL |
|---|---|---|
| Create employee | POST | `/employees` |
| Update employee | PATCH | `/employees` |
| Fetch employee | GET | `/employees/{empid}` |

- In Postman these are the method dropdown (left of the address bar) and the address bar.
- PATCH is a [partial update](#tip "On a promotion only designation and salary change out of many fields, so PATCH, not PUT.").
- [One resource, several methods](#tip "When the methods alone tell the operations apart, use one resource. Use separate resources only when they don't."). This is what the class built on Day 23.

## 4. Names for the API

- [Kebab case](#tip "Words joined with hyphens, not underscores. Most organisations use it for API names."): `hr-employees-sapi`, `hr-employees-sys-api`.
- Camel case for variables: `dbGetResponse`.
- Keep it short: `mobile-hr-employees-db-sapi` → `mob-hr-emp-db-sapi` ([why short](#tip "CloudHub limits application names to 42 characters.")). This is the name you type in Runtime Manager's **Application name** box (Day 18).

## 5. API-led layers and security (preview)

| Layer | Does | Suggested security |
|---|---|---|
| Experience API | Faces the consumer, little logic | HTTPS + OAuth |
| Process API | Business logic | Client ID enforcement or basic authentication |
| System API | Connects to the database | Like the Process API |

- [Skip a layer](#tip "Each API costs at least 0.1 vCore. Three layers for a simple task is 0.3 vCore, so skip the Process API unless future logic needs it.") when it adds nothing.
- The System API can be [reused](#tip "Any other feature that needs the same employees database calls the same System API.").

Policies are applied in a later class, in API Manager.
