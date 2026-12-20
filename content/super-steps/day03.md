# Day 3 Super steps: APIs, REST vs SOAP and environments (reference)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Nothing was built on Day 3 and no tool was opened. It was slides and drawings. Below are the examples and tables from the class, for quick reference, with a line on where you meet each one later.

## 1. The balance-check example from the drawing

Request the app sends to the API:

```json
{ "acNo": 1234, "reqType": "Balcheck" }
```

Query the API runs (the instructor's illustration):

```sql
SELECT account_balance
FROM balance_check
WHERE account_number = 1234;
```

Response back to the app:

```json
{ "acNo": 1234, "Bal": 25000 }
```

Where you see this later: on Day 5 you send a JSON body like this from Postman (**Body** tab → **raw** → **JSON**) and the API runs a SQL query in a Database **Select**.

The same API serves the web app, Android and iOS ([one API, many front-ends](#tip "The API only cares that the request has the agreed format, not which app or language sent it.")).

## 2. Same data in JSON and XML

```json
{
  "acNo": "12345",
  "reqType": "balanceCheck"
}
```

```xml
<custData>
  <acNo>12345</acNo>
  <reqType>balancecheck</reqType>
</custData>
```

In Postman both are typed in the same place: **Body** tab → **raw**, then **JSON** or **XML** in the dropdown at the right end of that row.

JSON was labelled [light weight](#tip "XML repeats every name in an opening and a closing tag, so the same data takes more text."), XML heavy.

## 3. REST vs SOAP

| | REST | SOAP |
|---|---|---|
| Full form | REpresentational State Transfer | Simple Object Access Protocol |
| Protocol | HTTP | HTTP, SMTP, UDP (slide) |
| Message format | JSON, XML, HTML, plain text | XML only |
| Designed with | RAML | WSDL |
| Caching | Possible | Not practical |
| In this course | Create and consume | Consume only |

- SOAP caching is [not practical](#tip "SOAP calls are normally HTTP POST, which HTTP caches do not store. An app can still cache SOAP results itself.").
- SOAP is [consume only](#tip "That is the course's scope, not a Mule limit. APIkit for SOAP can also expose a SOAP service from a WSDL.") in this course.

## 4. The caching example

```sql
SELECT * FROM employees
WHERE resignation_date = '2024-10-15';
```

Asked 20 times a day, the answer never changes (a past date), so it can be [cached](#tip "Cache only data that does not change. 'Resigned as of today' changes, so caching it would return old data."). Caching in Mule comes later in the course.

## 5. Environments

| Environment | Who uses it | For |
|---|---|---|
| Dev | Developers | Building and basic testing |
| SIT / QA | Testing team | Testing every case and error |
| UAT | Business users / clients | Checking the requirement; sign-off |
| Pre-prod | Performance testers | Load testing; sizing CPU and memory |
| Prod | Real users | The live system |
| DR | During a disaster | A copy of Prod in another data centre |

Each one has its [own servers](#tip "Its own app server, database and Salesforce, so work in one stage does not disturb another."). Many companies have only 3 or 4: for example Dev, Testing, Prod.

Prod deployments are done by a separate team, after approvals, [outside business hours](#tip "The class example: a bank open 9 AM to 9 PM deploys at about 10 PM to midnight.").
