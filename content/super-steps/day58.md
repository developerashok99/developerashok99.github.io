# Day 58 Super steps: log levels, DEBUG logs in Runtime Manager, and DataWeave flatten, flatMap, functions, XML and CSV

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in Runtime Manager and the DataWeave Playground

This lesson mostly uses two web pages, plus one dropdown in Studio.

**Runtime Manager** (Anypoint Platform, in the browser):

- The first page is the **applications list**: each deployed app on one row, with its runtime version (4.8.x in class) and its status (**Started**).
- Click an app's name to open **the app's page**. Its own menu (Dashboard, Logs, Settings…) is on the **left** side of that page.
- **Settings** has tabs along its top; **Logging** is one of them. **Apply Changes** saves what you change in Settings.

**DataWeave Playground** (`dataweave.mulesoft.com/learn/dataweave` in class):

- Three panes side by side: the **input** (`payload`) on the left, the **script** in the middle, the **output** on the right.
- The output pane updates as you type. When the script has a mistake, the error message shows where the output would be.
- Code that starts with `%dw 2.0` always goes in the **script** pane. Data (JSON, XML, CSV) goes in the **input** pane.

## 1. See the Logger levels

1. In Studio, on the canvas, click any **Logger** (round blue icon in a flow). Its settings open in the bottom panel → **Mule Properties**.
2. Find the **Level** dropdown (under **Message**) and open it.
3. You see five options: DEBUG, ERROR, **INFO** (the one already chosen), TRACE, WARN. [FATAL is not in the list](#tip "FATAL is a log level, but the Logger component does not offer it.").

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

1. Anypoint Platform → **Runtime Manager**. The applications list opens. Click the name of your deployed application (status **Started**). The app's page opens.
2. Left side of the app's page → **Settings** → tab **Logging**. The level shown is **INFO** (the default).
3. Choose the level **DEBUG** and type a package name next to it:

| Package | Debug logs for |
|---|---|
| `org.mule` | the whole application |
| `org.mule.extension.http` | HTTP Listener and HTTP Request only |
| the connector's package (e.g. S3, Salesforce) | only that connector |

4. Click **Apply Changes**. Send a request to the app (Postman), then open **Logs** in the left menu of the app's page. You see many more lines than before for each request: which input went where, which connection was used.
5. When the issue is found, go back to **Settings** → **Logging**, set it back to **INFO** → **Apply Changes**.

Notes:

- Find a connector's package by opening [that connector's configuration](#tip "The class copied the S3 and Salesforce packages from there. The exact names were not recorded.") and copying it.
- Use [one connector's package](#tip "Verbose logging slows the app and fills the log. Give only the package you need, and turn it off right after.") rather than `org.mule`.
- On [CloudHub 2.0](#tip "MuleSoft notes that changing the log level there restarts the application, so plan it like a small deployment.") the same setting is on the app's page.
- In Studio, the same switches are in the project's `log4j2.xml`: in **Project Explorer** (left), expand your project → `src/main/resources` → double-click `log4j2.xml`. It opens as a tab on the canvas. The class showed its [commented-out loggers](#tip "Lines between the comment marks do nothing until you remove the marks, for example the HTTP wire logging line.").

## 3. flatten (DataWeave Playground)

1. Open the DataWeave Playground in the browser.
2. Middle pane (script): replace what is there with:

```dataweave
%dw 2.0
output application/json
---
flatten([1, 2, 3, [4, 5], [8]])
```

3. Right pane (output) shows: `[1, 2, 3, 4, 5, 8]`.

[Only one level](#tip "An array inside an inner array stays an array. Apply flatten again to remove that level too."). Change the last line to:

```dataweave
flatten(flatten([1, [2, [3, 4]]]))
```

The output pane shows: `[1, 2, 3, 4]`.

## 4. Join two arrays of employees with flatten

Script pane:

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

Output pane: an array of 3 employee objects. Try plain `a + b` first: in the output, the third employee sits [inside its own array](#tip "a + b appends b as one element. a ++ b joins the two arrays directly and needs no flatten.") (extra `[ ]` around it).

A typo like `flattea` puts "Unable to resolve reference of: …" where the output would be. Fix the spelling and the output comes back.

## 5. flatMap

The class's attempt failed. In the script body:

```dataweave
arr flatMap $.empId
```

Instead of output you see the error "Expecting type Array but got …". The [mapper must return an array](#tip "flatMap is map then flatten, so each item must give an array. $.empId is a number.").

Working forms (from the Deep dive tab), with `a` and `b` from step 4 kept in the header (above `---`):

```dataweave
---
{
  ids:  (a ++ b) map $.empid,        // [100, 101, 103]
  ids2: (a ++ b) flatMap [$.empid]   // same result: each value wrapped in an array
}
```

The output pane shows both keys with the same list.

The docs cookbook script the class copied into the Playground (it runs). Select everything in the **script** pane (middle) and paste:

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

Both the commented line and the last line give the same result (swap the `//` to check). Paste it into the [script pane, not the payload pane](#tip "Pasting it into the payload pane gave: Unexpected character '%' at payload.").

## 6. Your own (named) function

Script pane:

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

Output pane:

```json
{ "a": 3, "b": 7, "c": 102 }
```

Write the function in the [header](#tip "Above the three dashes. Then call it by name anywhere in the body."), with `fun`, the name, the parameters, `=` and the expression.

## 7. XML to JSON

Left pane (input), replace the payload with the bookstore XML (the class's values were not all readable; these are for practice):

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

1. Middle pane (script): `output application/json` / `payload`. The output pane shows the books as JSON. Elements come through, [the attribute does not](#tip "Plain payload written as JSON drops XML attributes like category.") (no `category` anywhere).
2. Build an array of books. Script pane:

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

The output pane shows a JSON array with 3 objects.

3. Add the attribute inside the map (a new line inside the `{ }`):

```dataweave
category: item.@category
```

Output pane: each book shows its own category (cooking, children, web).

Not `payload.bookstore.book.@category`: it [reads only the first book](#tip "Plain .book gives the first book only, so every row said cooking in class. Use the current item inside map.").

## 8. JSON to XML: one root

Left pane (input): paste the JSON array of books from step 7's output.

Script pane:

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

The output pane shows XML with `<bookstore>` at the top. Plain `payload` as the body fails: XML needs [one root element](#tip "The error in class: Trying to output second root, bookstore, while writing Xml.").

## 9. JSON to XML with attributes

The blog's pattern (element, then `@( … )`, then `:` and the value):

```dataweave
name @(lastName: person.LastName, age: person.Age): person.name
```

On the blog's example the output showed `lastName` and `age` as attributes and the name as the value of the tag.

The class's bookstore version [did not work](#tip "It failed with the second-root error and an array-to-string error, and a hard-coded @(category: 'C') put C on every book. The instructor promised the script later.") in class. A working version (from the Deep dive tab). Left pane (input):

```json
[{"category": "cooking", "title": "Everyday Italian", "price": 30},
 {"category": "children", "title": "Harry Potter", "price": 29.99}]
```

Script pane:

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

Output pane:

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

1. Left pane (input), CSV:

```text
empid,empsalary,empdes,empname
100,3000,software,mahesh
```

2. Script pane: `output application/json` / `payload`. Output pane: an array with one employee object.
3. JSON to CSV: copy that JSON from the output pane into the left pane, and change the script to CSV output (the class first left this line out):

```dataweave
%dw 2.0
output application/csv
---
payload
```

The output pane shows the header line and one data line.

4. Drop the header row: change the output line to `output application/csv header=false`. The output pane now shows only the data line.
5. Rename the columns. Script pane:

```dataweave
%dw 2.0
output application/csv
---
payload map ((item, index) -> {
  employeeid: item.empid,
  employeesalary: item.empsalary
})
```

The output's header line now reads `employeeid,employeesalary`. While typing you may see "Missing Object Field Expression" until the value is complete.
