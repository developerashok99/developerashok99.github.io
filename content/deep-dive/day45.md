# Day 45 Deep dive: map, reduce and the rest of DataWeave's toolkit, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: each function tried in the Playground, the tutorial screens and the articles shown. This page explains how to choose and combine them: what each function receives and returns, how `reduce`'s accumulator really starts, why a date must be parsed before it can be reformatted, and where the class's shortcuts stop working. Every example was run on the DataWeave 2.11 engine that ships with Studio. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day45.md).

## 1. The problem in one minute

An order system sends you an array of order lines. The finance team wants three things from it: no duplicate lines, a total per customer, and the dates as `2025-01-10` instead of `10-01-2025`. A Java developer would write three loops with counters and a map. In DataWeave there are no loops and no counters, so the same job looks impossible until you see the pattern: **every one of these jobs is "take a collection, apply a small function to each element, get a new value"**. The only question is which function gives back the shape you need.

## 2. The idea that makes everything else make sense

Each function on this page takes **a collection on the left and a lambda on the right**, calls the lambda once per element, and returns **a new value**. The input is never changed. Pick the function by asking what goes in and what must come out:

```mermaid
flowchart TD
  Q{"What goes in?"} -->|Array| A{"What must come out?"}
  Q -->|Object| O{"What must come out?"}
  A -->|"Same count, changed"| M[map]
  A -->|"Groups by a value"| G["groupBy: object of arrays"]
  A -->|"One value or object"| R[reduce]
  O -->|"Object, changed"| MO[mapObject]
  O -->|"Array"| P[pluck]
```

What follows from it:

- **The lambda describes one element.** You never write "for each"; the function does the looping. Your lambda answers "what should *this* element become?"
- **The parameters come in a fixed order.** For arrays: `(item, index)`, so `$` is the item and `$$` the index. For objects: `(value, key, index)`, so `$` is the value, `$$` the key and `$$$` the index.
- **Results chain.** `orders distinctBy $.orderId groupBy $.customer` reads left to right: each function's output is the next one's input. Add brackets when you chain more than two, so the reader (and the parser) can't get it wrong.
- **Null in, null out.** MuleSoft documents a `Null` version of `map`, `groupBy`, `orderBy`, `reduce` and others that returns `null`. A missing array doesn't crash the script; it gives `null` further on. An *empty* array gives an empty result (and `reduce` gives `null`, see §4.5).

## 3. A worked example

Input:

```json
[
  {"orderId": "A1", "customer": "ravi", "amount": 250, "date": "10-01-2025"},
  {"orderId": "A2", "customer": "asha", "amount": 90,  "date": "11-01-2025"},
  {"orderId": "A1", "customer": "ravi", "amount": 250, "date": "10-01-2025"},
  {"orderId": "A3", "customer": "ravi", "amount": 400, "date": "12-01-2025"}
]
```

Script:

```dataweave
%dw 2.0
output application/json
var orders = payload distinctBy $.orderId
---
{
  lines: orders map ((o, i) -> {
    line: i + 1,
    id: o.orderId,
    date: (o.date as Date {format: "dd-MM-uuuu"}) as String {format: "uuuu-MM-dd"}
  }),
  totals: (orders groupBy $.customer) mapObject ((list, name) -> {
    (name): list reduce ((o, sum = 0) -> sum + o.amount)
  }),
  lookup: orders reduce ((o, acc = {}) -> acc ++ {(o.orderId): o.amount}),
  biggestFirst: (orders orderBy -$.amount) map $.orderId,
  customers: (orders groupBy $.customer) pluck ((list, name) -> name as String)
}
```

Output:

```json
{
  "lines": [
    {"line": 1, "id": "A1", "date": "2025-01-10"},
    {"line": 2, "id": "A2", "date": "2025-01-11"},
    {"line": 3, "id": "A3", "date": "2025-01-12"}
  ],
  "totals": {"ravi": 650, "asha": 90},
  "lookup": {"A1": 250, "A2": 90, "A3": 400},
  "biggestFirst": ["A3", "A1", "A2"],
  "customers": ["ravi", "asha"]
}
```

Six functions, one script, and the input is untouched. The rest of the page explains each piece.

## 4. Function by function

### 4.1 `map`: same number of items, each one changed

`map(Array<T>, (item, index) -> R): Array<R>`. Four items in, four items out, always. If you find yourself wanting fewer, you want `filter` first (Day 44). `index` starts at 0, which is why the example writes `i + 1` for a human line number.

### 4.2 `mapObject` and dynamic keys

`mapObject(Object, (value, key, index) -> Object): Object`. The lambda must return an **object** (that's the "invalid input" the class met without curly braces). Inside it, the left side of `:` is a key:

- `{key: value}` makes a key literally named `key`.
- `{(key): value}` uses the **value of** the expression in brackets as the key name. The same rule applies anywhere you build an object: `{(o.orderId): o.amount}` in `reduce` above.

`payload mapObject ((value, key) -> {(upper(key)): value})` upper-cases every key.

### 4.3 `pluck`: object to array

`pluck(Object, (value, key, index) -> R): Array<R>`. One array item per key-value pair. `{name: "Asha", age: 34} pluck $$` gives `["name", "age"]`; `pluck ((v, k) -> {(k): v})` gives `[{"name": "Asha"}, {"age": 34}]`. In the example, `name as String` turns the Key into a plain string (keys are of type Key, Day 44).

### 4.4 `distinctBy` and `groupBy`

- `distinctBy` keeps the **first** item for each value of the criterion, in the original order. For uniqueness on two fields, combine them: `distinctBy ($.orderId ++ "|" ++ $.line)`. The separator stops `"A1" ++ "23"` and `"A12" ++ "3"` from looking the same.
- `groupBy` returns an **object**: one key per distinct value, each holding an **array** of the items in that group. Keys are always strings, so `groupBy isEven($)` gives keys `"false"` and `"true"`, and keys appear in the order they were first met. Because the result is an object, continue with `mapObject` or `pluck`, not `map`.

### 4.5 `reduce`: the general-purpose loop

`reduce` carries one value, the **accumulator**, from item to item. The lambda gets `(item, accumulator)` and returns the next accumulator. The last one is the result.

How it starts (MuleSoft's reference confirms both rules):

- **With a start value** (`(item, acc = 0)`): the lambda runs for every item, starting with the first.
- **Without one:** the accumulator **is** the first item, and the lambda runs from the second item.
- **Empty array, no start value:** the result is `null`. With a start value, you get the start value. So `[] reduce ((i, a = 0) -> a + i)` is `0`, but `[] reduce ((i, a) -> a + i)` is `null`.

The rule to remember: **give a start value whose type is the type you want back.** `acc = {}` to build an object, `acc = []` for an array, `acc = 0` for a sum. Without it, the first item is the accumulator; for an array of objects that's an object, and `acc ++ "text"` fails with the `You called the function ++ with these arguments: Object, String` error the class saw ([super-detailed §8.3](../super-detailed-notes/day45.md#83-array--array-dzone)).

`reduce` *can* do the work of `map`, `filter` and `groupBy`, but then the reader has to work out what it does. Use the specific function when one exists, and for sums use the core function `sum(list.amount)`. Keep `reduce` for real accumulation: array to object, running totals, joining into one string.

### 4.6 `orderBy`

Ascending only. For **numbers**, a minus inside the criterion reverses it: `orderBy -$.amount`. For **strings and dates** the minus doesn't work (you can't negate text, and the 2.11 engine refuses the call). MuleSoft's reference says `orderBy` has no descending option and shows the general fix: sort ascending, then reverse with a range: `(payload orderBy $.name)[-1 to 0]`. The class notes say `orderBy -$.letter` sorts letters descending; use the range form instead.

Order by **a field**, not by the whole item: `orderBy $` on objects fails with `You cannot compare a value of the type Object`.

### 4.7 `update`: change a few fields, keep the rest

Added in DataWeave 2.3 (Mule 4.3 and later):

```dataweave
var emp = {firstName: "Asha", age: 34}
---
{
  older:   emp update { case age at .age -> age + 1 },           // age 35
  retired: emp update { case .status! -> "retired" },             // adds status
  only40s: emp update { case age at .age if (age > 40) -> age + 1 } // unchanged
}
```

- `case <name> at <path>` names the current value so you can compute the new one.
- `!` after the path means **create it if it's missing** (an upsert). Without `!`, a missing path is left alone.
- `if (...)` makes the change conditional.

Without `update`, you'd rebuild the object key by key, or use `++` and get duplicate keys (Day 44). For one or two fields of a large object, `update` is the clean choice.

## 5. Dates: parse first, then format

### 5.1 Why the direct way does nothing

`"10-01-2025"` from JSON is a **String**. `"10-01-2025" as String {format: "uuuu-MM-dd"}` returns `"10-01-2025"` unchanged, with no error: it was already a string, so there is nothing to format. That silent "nothing happened" is why the class found that the direct way doesn't work.

The format must be applied twice, to two different types:

1. **Parse:** `"10-01-2025" as Date {format: "dd-MM-uuuu"}`. The pattern describes **the text you have**. Result: a Date value.
2. **Format:** `... as String {format: "uuuu-MM-dd"}`. The pattern describes **the text you want**.

If the text doesn't fit the pattern, step 1 fails with a coercion error that names the bad value. That is useful: a wrong date format is found at once, not in the target system.

### 5.2 Pattern letters that bite

The letters come from Java's `java.time` formatter:

- **`MM` is month, `mm` is minutes.** Formatting `|2025-01-10T09:30:00|` with `"dd-mm-uuuu"` gives `"10-30-2025"`: the minutes landed where the month should be. This is the most common date bug in integrations.
- **`dd` is day of month; `DD` is day of the year.**
- **`HH` is 0–23; `hh` is 1–12** and needs `a` for AM/PM.
- **`uuuu` or `yyyy` for the year.** MuleSoft's date-formatting cookbook recommends `u`; `y` is year-of-era. Both gave the same result for these dates, but follow the docs in new code. **Never `YYYY`**: that's a week-based year and is wrong around New Year.
- `MMM` gives `Jan`, `MMMM` gives `January`.

### 5.3 Types and time zones

- **Date** `|2025-01-10|` has no time. **DateTime** `|2025-01-10T09:30:00Z|` has date, time and zone. **LocalDateTime** has date and time but no zone.
- `now()` returns a **DateTime**. MuleSoft's reference says it delegates to Java's `ZonedDateTime.now()`, so it uses the zone of the machine (the JVM) it runs on. That's why it showed Indian time on a laptop in India.
- `>>` moves a DateTime to another zone, keeping the same instant: `|2025-01-10T09:30:00Z| >> "Asia/Kolkata"` gives `2025-01-10T15:00:00+05:30`. Use **region IDs** like `Asia/Kolkata` or offsets like `+05:30`. Three-letter codes such as `IST` worked in class, but Java treats them as legacy and some are ambiguous (IST is also used for Irish and Israel time), so avoid them in real code.
- The class said CloudHub servers run in UTC. MuleSoft's DataWeave pages don't state this, and you shouldn't depend on any server's zone anyway: **convert explicitly** with `>>` whenever the zone matters.

## 6. Numbers: formatting means making a string

`as String {format: "..."}` turns a Number into text using Java's decimal patterns:

- `0` always prints a digit (padding with zeros); `#` prints one only if needed.
- `1234.5 as String {format: "#,##0.00"}` gives `"1,234.50"`.
- `7 as String {format: "000"}` gives `"007"`.
- `"100" as Number as String {format: "0.00"}` gives `"100.00"`: convert text to a number first, then format.

Be careful with odd patterns. The class tried `100 as String {format: "#,##"}`, which gives `"1,00"`, because the pattern sets a grouping size of 2. Use `#,##0` for normal thousands separators.

## 7. The doubts you will have

### 7.1 `map` or `mapObject`?

Look at the input. Square brackets: `map`. Curly braces: `mapObject` (or `pluck` if you want an array back). Using `map` on an object fails because there's no Object version of it.

### 7.2 Why does `groupBy` give `"true"` with quotes?

Object keys are always text. The value `true` becomes the key `"true"`.

### 7.3 Which duplicate does `distinctBy` keep?

The first one met, in input order. If you need "the latest", sort first, then `distinctBy`.

### 7.4 Is `reduce` slow?

For typical integration payloads, no. But `acc ++ [x]` builds a new array on each step, so for very large arrays prefer `map`/`filter` or the specific function.

### 7.5 Can I keep the expected output in the Playground during an interview?

Yes. Put it in a `var` above `---`, as the class suggested; `indent=false` on the output keeps your own result compact for comparison.

## 8. When it breaks

**`You called the function ++ with these arguments: Object, String` inside `reduce`**
- *Why:* No start value, so the accumulator is the first item (an object)
- *Fix:* Give a start value of the right type: `acc = []`, `acc = {}`, `acc = ""`

**`reduce` returns `null`**
- *Why:* The array was empty and no start value was given
- *Fix:* Always give a start value

**`You cannot compare a value of the type Object` from `orderBy`**
- *Why:* Sorting by the whole item
- *Fix:* Sort by a field: `orderBy $.age`

**`orderBy -$.name` fails**
- *Why:* Minus only works for numbers
- *Fix:* `(payload orderBy $.name)[-1 to 0]`

**A key named literally `key` (or `name`) appears in the output**
- *Why:* The key wasn't in brackets
- *Fix:* `{(key): value}`

**The date didn't change format**
- *Why:* Formatting a String does nothing
- *Fix:* Parse with the old pattern, then format with the new one

**The month shows a number like 30 or 45**
- *Why:* `mm` (minutes) instead of `MM` (month)
- *Fix:* Capital `MM`

**A coercion error naming your value, from `as Number` or `as Date`**
- *Why:* The text doesn't fit (letters in a number, a date in another layout)
- *Fix:* Check the input; for optional values, guard with `default` or `if`

## 9. How real projects do it

- **Reach for the specific function first** (`map`, `filter`, `groupBy`, `sum`, `distinctBy`), and use `reduce` only for real accumulation. Reviewers read intent from the function name.
- **Name intermediate results** with `var`: `var unique = payload distinctBy $.orderId`. It documents the steps and avoids computing the same thing twice.
- **Agree on date formats in the API contract** (ISO 8601, `uuuu-MM-dd'T'HH:mm:ssXXX`) and convert only at the edges.
- **Store and send times with a zone or in UTC,** and convert to local time only for display.
- **Keep money out of floating-point formatting surprises:** round with `as String {format: "0.00"}` only at the very end.
- **Write MUnit tests for empty and missing arrays,** where `reduce` returns `null` and `groupBy` returns `{}`.

## 10. Interview corner

These go beyond the nine questions in the super-detailed notes:

1. **What does `reduce` return for an empty array?** `null` if no start value is given; otherwise the start value.
2. **How do you sort strings in descending order?** `(arr orderBy $.name)[-1 to 0]`; the minus trick works only for numbers.
3. **Which duplicate does `distinctBy` keep?** The first one in input order.
4. **What are the parameters of `pluck` and `mapObject`?** `(value, key, index)`.
5. **What does `!` mean in `update`?** Create the field if it doesn't exist (upsert).
6. **Why is `mm` dangerous in a date pattern?** It means minutes; month is `MM`.
7. **How do you convert a DateTime to India time?** `dt >> "Asia/Kolkata"`; prefer region IDs to three-letter codes.
8. **How do you format 1234.5 as `1,234.50`?** `1234.5 as String {format: "#,##0.00"}`.

## 11. Try it yourself

1. **Group and count.** Input `["a", "b", "a", "c", "a"]`. Script `payload groupBy $ mapObject ((v, k) -> {(k): sizeOf(v)})`. *Expected:* `{"a": 3, "b": 1, "c": 1}`.
2. **Array to lookup object.** Input `[{"code": "IN", "name": "India"}, {"code": "JP", "name": "Japan"}]`. Use `reduce` with `acc = {}`. *Expected:* `{"IN": "India", "JP": "Japan"}`.
3. **Reformat a date.** Input `{"d": "25/12/2024"}`. *Expected:* `"Dec 25, 2024"`, using the parse pattern `dd/MM/uuuu` and the format pattern `MMM dd, uuuu`.

## 12. Where to read more

- `map` and `mapObject` as shown in class: [super-detailed §3](../super-detailed-notes/day45.md#3-map) and [§5](../super-detailed-notes/day45.md#5-mapobject).
- The accumulator walk-through from class: [super-detailed §8](../super-detailed-notes/day45.md#8-reduce).
- `orderBy`, `pluck` and `update` screens: [super-detailed §9–11](../super-detailed-notes/day45.md#9-orderby).
- Dates and numbers in class: [super-detailed §12](../super-detailed-notes/day45.md#12-dates) and [§13](../super-detailed-notes/day45.md#13-number-formatting-and-coercion).
- `filter`, `default` and null handling: [Day 44 Deep dive](../deep-dive/day44.md#2-the-idea-that-makes-everything-else-make-sense).
- `flatten`, `flatMap` and your own functions: [Day 58 Deep dive](../deep-dive/day58.md#7-flatten-and-flatmap).
