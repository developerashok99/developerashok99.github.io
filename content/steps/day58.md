# Day 58 Steps: log levels, DEBUG logs in Runtime Manager, and DataWeave flatten, flatMap, functions, XML and CSV

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. See the Logger levels

1. Any flow → **Logger** → **Level** dropdown.
2. Options: DEBUG, ERROR, **INFO** (default), TRACE, WARN. [FATAL is not in the list](#tip "FATAL is a log level, but the Logger component does not offer it.").

Order: `TRACE < DEBUG < INFO < WARN < ERROR < FATAL`. The threshold you set prints that level and everything to its right:

| Threshold | Printed |
|---|---|
| TRACE | TRACE, DEBUG, INFO, WARN, ERROR |
| DEBUG | DEBUG, INFO, WARN, ERROR |
| INFO | INFO, WARN, ERROR |
| WARN | WARN, ERROR |
| ERROR | ERROR |

A Logger set to ERROR [prints every time it runs](#tip "The class said it prints only when there is an error. Correction: the Logger does not know about errors; its level only tags the line. Put ERROR Loggers inside error handlers.").

## 2. Turn on DEBUG logs for a deployed app

1. **Runtime Manager** → click your deployed application.
2. **Settings** → **Logging** (default level **INFO**).
3. Level **DEBUG** → enter a package name:

| Package | Debug logs for |
|---|---|
| `org.mule` | the whole application |
| `org.mule.extension.http` | HTTP Listener and HTTP Request only |
| the connector's package (e.g. S3, Salesforce) | only that connector |

4. **Apply Changes**. Send a request and read the detailed log lines.
5. When the issue is found, set it back to **INFO** → **Apply Changes**.

Notes:

- Find a connector's package by opening [that connector's configuration](#tip "The class copied the S3 and Salesforce packages from there. The exact names were not recorded.") and copying it.
- Use [one connector's package](#tip "Verbose logging slows the app and fills the log. Give only the package you need, and turn it off right after.") rather than `org.mule`.
- On [CloudHub 2.0](#tip "MuleSoft notes that changing the log level there restarts the application, so plan it like a small deployment.") the same setting is on the app's page.
- In Studio, the same switches are in the project's `log4j2.xml` (the class showed its commented-out loggers).

## 3. flatten (DataWeave Playground)

Open the DataWeave Playground. Script pane:

```dataweave
%dw 2.0
output application/json
---
flatten([1, 2, 3, [4, 5], [8]])
```

Expected: `[1, 2, 3, 4, 5, 8]`.

[Only one level](#tip "An array inside an inner array stays an array. Apply flatten again to remove that level too."):

```dataweave
flatten(flatten([1, [2, [3, 4]]]))
```

Expected: `[1, 2, 3, 4]`.

## 4. Join two arrays of employees with flatten

```dataweave
%dw 2.0
output application/json
var a = [
  { "empid": 100, "empSalary": 50000, "empDesignation": "software engineer", "empName": "mahesh" },
  { "empid": 101, "empSalary": 60000, "empDesignation": "senior software engineer", "empName": "rajes" }
]
var b = [
  { "empid": 103, "empSalary": 50000, "empDesignation": "software engineer", "empName": "naresh" }
]
---
flatten(a + b)
```

Expected: an array of 3 employee objects. Try plain `a + b` first: the third employee sits [inside its own array](#tip "a + b appends b as one element. a ++ b joins the two arrays directly and needs no flatten.").

A typo like `flattea` gives "Unable to resolve reference of: …". Fix the spelling.

## 5. flatMap

The class's attempt failed:

```dataweave
arr flatMap $.empId
```

Error: "Expecting type Array but got …". The [mapper must return an array](#tip "flatMap is map then flatten, so each item must give an array. $.empId is a number.").

Working forms (from the Deep dive tab), with `a` and `b` from step 4 in the header:

```dataweave
---
{
  ids:  (a ++ b) map $.empid,        // [100, 101, 103]
  ids2: (a ++ b) flatMap [$.empid]   // same result: each value wrapped in an array
}
```

The docs cookbook script the class copied into the Playground (it runs):

```dataweave
%dw 2.0
output application/json
var myData = [{name:1},{name:2},{name:3}]
fun myExternalFunction(data): Array =
    if(data.name == 1)
        []
    else if(data.name == 2)
        [{name: 3}, {name:5}]
    else
        [data]
---
//flatten(myData map ((item, index) -> myExternalFunction(item)))
myData flatMap ((item, index) -> myExternalFunction(item))
```

Both the commented line and the last line give the same result. Paste it into the [script pane, not the payload pane](#tip "Pasting it into the payload pane gave: Unexpected character '%' at payload.").

## 6. Your own (named) function

```dataweave
%dw 2.0
output application/json
fun add(n, m) = n + m
---
{
  a: add(1, 2),
  b: add(5, 2),
  c: add(100, 2)
}
```

Expected:

```json
{ "a": 3, "b": 7, "c": 102 }
```

Write the function in the [header](#tip "Above the three dashes. Then call it by name anywhere in the body."), with `fun`, the name, the parameters, `=` and the expression.

## 7. XML to JSON

Input pane, the bookstore XML (the class's values were not all readable; these are for practice):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<bookstore>
  <book category="cooking">
    <title lang="en">Everyday Italian</title>
    <author>Giada De Laurentiis</author>
    <year>2005</year>
    <price>30.00</price>
  </book>
  <book category="children">
    <title lang="en">Harry Potter</title>
    <author>J K. Rowling</author>
    <year>2005</year>
    <price>29.99</price>
  </book>
  <book category="web">
    <title lang="en">Learning XML</title>
    <author>Erik T. Ray</author>
    <year>2003</year>
    <price>39.95</price>
  </book>
</bookstore>
```

1. Script `output application/json` / `payload`. Elements come through, [the attribute does not](#tip "Plain payload written as JSON drops XML attributes like category.").
2. Build an array of books:

```dataweave
%dw 2.0
output application/json
---
payload.bookstore.*book map ((item, index) -> {
  title: item.title,
  author: item.author,
  year: item.year,
  price: item.price
})
```

3. Add the attribute inside the map:

```dataweave
category: item.@category
```

Expected: each book shows its own category (cooking, children, web).

Not `payload.bookstore.book.@category`: it [reads only the first book](#tip "Plain .book gives the first book only, so every row said cooking in class. Use the current item inside map.").

## 8. JSON to XML: one root

Input pane: the JSON array of books from step 7.

```dataweave
%dw 2.0
output application/xml
---
{
  "bookstore": {
    "book": payload
  }
}
```

Plain `payload` fails: XML needs [one root element](#tip "The error in class: Trying to output second root, bookstore, while writing Xml.").

## 9. JSON to XML with attributes

The blog's pattern (element, then `@( … )`, then `:` and the value):

```dataweave
name @(lastName: person.LastName, age: person.Age): person.name
```

The class's bookstore version [did not work](#tip "It failed with the second-root error and an array-to-string error, and a hard-coded @(category: 'C') put C on every book. The instructor promised the script later.") in class. A working version (from the Deep dive tab). Input:

```json
[{"category": "cooking", "title": "Everyday Italian", "price": 30},
 {"category": "children", "title": "Harry Potter", "price": 29.99}]
```

Script:

```dataweave
%dw 2.0
output application/xml
---
bookstore: {
  (payload map (b) -> {
    book @(category: b.category): {
      title: b.title,
      price: b.price
    }
  })
}
```

Expected:

```xml
<?xml version='1.0' encoding='UTF-8'?>
<bookstore>
  <book category="cooking">
    <title>Everyday Italian</title>
    <price>30</price>
  </book>
  <book category="children">
    <title>Harry Potter</title>
    <price>29.99</price>
  </book>
</bookstore>
```

The [brackets around the map](#tip "A dynamic object: it spreads each {book: …} into bookstore, so you get sibling book elements.") are what make it work.

## 10. CSV to JSON and back

1. Input pane, CSV:

```text
empid,empsalary,empdes,empname
100,3000,software,mahesh
```

2. Script `output application/json` / `payload`. Expected: an array with one employee object.
3. JSON to CSV: put that JSON result in the input pane and change to CSV output (the class first left this line out):

```dataweave
%dw 2.0
output application/csv
---
payload
```

4. Drop the header row: `output application/csv header=false`.
5. Rename the columns:

```dataweave
%dw 2.0
output application/csv
---
payload map ((item, index) -> {
  employeeid: item.empid,
  employeesalary: item.empsalary
})
```

While typing you may see "Missing Object Field Expression" until the value is complete.
