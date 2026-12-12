# Day 44 Deep dive: DataWeave variables, conditions, null and filtering, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: each Playground screen, each operator tried and each error met. This page explains why DataWeave behaves that way: what `null` does as it moves through a script, why `==` and `~=` disagree, why `if` always needs an `else`, and what `filter` and `filterObject` receive and return. Every example was run on the DataWeave 2.11 engine that ships with Studio. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day44.md).

## 1. The problem in one minute

A partner sends customer records. The mapping builds a full name with `payload.first ++ " " ++ payload.middle ++ " " ++ payload.last`. It works in every test, because every test record has a middle name. In production the first customer without one arrives, `payload.middle` is `null`, `++` refuses to join a string with `null`, and the whole flow fails with an error for a field nobody cared about.

Almost every DataWeave bug in real projects looks like this: **a value you assumed was there is `null`, or is a different type than you assumed.** Day 44's tools (`default`, `~=`, `typeOf`, `if`, `match`, `filter`) are the answers to those two assumptions.

## 2. The idea that makes everything else make sense

DataWeave never stops when data is missing. **It hands you `null` and carries on**, until the `null` reaches something that can't accept it.

```mermaid
flowchart TD
  Miss["Field missing in input"] --> Null["Selector returns null"]
  Null --> Sel["Further selectors: still null"]
  Null --> Fn["Most core functions: null back"]
  Null --> Op["Operators like ++ + <: error"]
  Null --> Out["Writer: null in the output"]
  Op --> Fix["Fix with default"]
```

What follows from it:

- **Selectors are safe.** `payload.customer.address.city` on a record with no `customer` gives `null`, not an error.
- **Most core functions pass null through.** `upper(null)`, `null map ...`, `null filter ...` all return `null`. MuleSoft documents a separate `Null` version of `filter`, `map`, `groupBy`, `orderBy`, `reduce`, `flatten` and others for exactly this.
- **Operators are strict.** `"Hello " ++ null`, `1 + null` and `null < 100` all fail. That's where the class met `Unable to call ++ with (String, Null)`. Equality is the exception: `null == "buy"` is simply `false`.
- **The writer keeps nulls** unless you ask it not to (`skipNullOn`, Day 43).
- So the rule is: **put `default` where a null meets an operator**, and decide on purpose what the output should hold when data is missing.

### What `default` really does

`a default b` gives `a`, unless `a` is `null`; then it gives `b`. Only `null` triggers it. Running `{s: "" default "x", a: [] default "x", z: 0 default 5, f: false default true}` returns `""`, `[]`, `0` and `false`: empty and false values are kept.

**Mind the precedence.** `default` binds more loosely than `++` and `+`. So `"a" ++ payload.middle default ""` is read as `("a" ++ payload.middle) default ""`, and the `++` fails before `default` is reached. Always wrap it: `"a" ++ (payload.middle default "")`. That's why the class's working version had the brackets.

## 3. A worked example

Input:

```json
{"customer": {"first": "Asha", "last": "Rao"}, "price": 120, "qty": "2", "status": "GOLD"}
```

Script:

```dataweave
%dw 2.0
output application/json
var c = payload.customer
var discount = payload.discount default 0
---
{
  fullName: (c.first ++ " " ++ (c.middle default "")) ++ c.last,
  total:    payload.price * (payload.qty as Number) - discount,
  action:   if (payload.price < 100) "buy"
            else if (payload.price > 140) "sell"
            else "hold",
  tier:     lower(payload.status) match {
              case "gold"   -> 0.10
              case "silver" -> 0.05
              else          -> 0
            },
  qtyIsText: payload.qty is String,
  sameQty:   payload.qty ~= 2
}
```

Output:

```json
{
  "fullName": "Asha Rao",
  "total": 240,
  "action": "hold",
  "tier": 0.1,
  "qtyIsText": true,
  "sameQty": true
}
```

Read it line by line and every topic of the day is there:

- `var c` names a value so the body stays short. `var discount` turns a missing field into `0` once, at the top.
- `default ""` keeps `++` away from `null`.
- `payload.qty` arrived as the **string** `"2"`. `as Number` converts it before multiplying. (`as` fails loudly if it can't convert, for example `"abc" as Number`.)
- `if … else if … else` returns a value: it is an expression, like everything else.
- `lower(...)` before `match` makes the comparison case-insensitive; `"GOLD" == "gold"` is `false`.
- `is String` checks a type; `~=` compares after converting one side.

## 4. Variables

- **Script variables** (`var x = ...` above `---`) are used by name. **Flow variables** set by Set Variable are read as `vars.x`. Both can appear in one script: `var limit = vars.maxAmount default 5000`.
- **A script variable lives only in that script.** It is gone when the Transform finishes. To pass a value to later processors, write it to a flow variable (Transform Message can set a variable as its target).
- **Variables can't change.** `var x = 1` then `var x = 2` is an error (the engine reports a duplicated variable). DataWeave has no assignment; you compute a new value instead.
- **`do` gives a local scope** to a piece of the body: `var total = do { var tax = 0.18 --- price * (1 + tax) }`. The real benefit is **keeping helper names close to where they're used**, so a 300-line script stays readable. (The class suggested it saves memory; MuleSoft's docs describe `do` only as a scope for declarations, so treat memory as a side note at most.)

## 5. Comparing values

### 5.1 `==` versus `~=`

`==` is true only when **type and value** both match. `~=` first tries to convert one side to the other's type. From MuleSoft's operator reference: `"true" == true` is `false`, `"true" ~= true` is `true`, `'1' ~= 1` is `true`.

When to use which: input from CSV files, query parameters, headers and many XML documents arrives as **strings**. Comparing `attributes.queryParams.limit == 10` is always false, because the left side is `"10"`. Either convert once (`attributes.queryParams.limit as Number == 10`) or compare with `~=`. Converting is clearer, and it fails loudly on bad input instead of quietly being false.

### 5.2 Checking types: `typeOf` and `is`

`typeOf(x)` returns a **type**, not a string. That's why `typeOf(100) == "Number"` is `false`: a type is never equal to a string. Three ways that work:

```dataweave
typeOf(100) == Number      // true: compare with the type itself
100 is Number              // true: the clearest
typeOf(100) ~= "Number"    // true: converts the type to text first (what the class used)
```

Prefer `is`. It reads like English and it is also what `match` uses (`case is String`).

### 5.3 `and`, `or`, `not`, `!`

`and` and `or` work as in any language. One trap: **`not` binds more loosely than `and`**, while `!` binds tightly. On the 2.11 engine `not false and false` is `true` (read as `not (false and false)`), but `!false and false` is `false`. When you mix them, add brackets.

## 6. `if` and `match`

**`if` is an expression, so `else` is required.** MuleSoft's flow-control page says every `if` must have a matching `else`; the expression must produce a value whichever way it goes. Chain with `else if`. Each branch may return anything: a string, an object, an array.

**`match` has four kinds of `case`** (MuleSoft's *Pattern Matching* page):

```dataweave
payload.price match {
  case p if p < 100  -> "buy"         // a guard: any condition
  case p if p > 140  -> "sell"
  else               -> "hold"
}

value match {
  case "buy"         -> 1             // a literal
  case is Number     -> 2             // a type
  case s matches /^S\d+$/ -> 3        // a regular expression
  else               -> 0
}
```

The class used only literals and called `match` rare. Guards and types make it more useful than that: a long `if / else if` chain on one value often reads better as `match`. **Always write `else`.** If no case matches and there is no `else`, the script fails at runtime with an error saying none of the cases matched.

## 7. `filter` and `filterObject`

### 7.1 What each one receives and returns

From MuleSoft's function reference:

```text
filter(items: Array<T>, criteria: (item: T, index: Number) -> Boolean): Array<T>
filter(text: String, criteria: (character: String, index: Number) -> Boolean): String
filter(value: Null, ...): Null
```

- **Array in, array out**, with the same items in the same order, minus those whose condition was `false`. The items themselves are not changed.
- **The lambda gets the item and its index**, in that order. `$` is the item, `$$` the index.
- **The condition must return a Boolean.**

`filterObject` is the same idea for an object: **object in, object out**. Its lambda gets `(value, key, index)`, so `$` is the value, `$$` the key, `$$$` the position.

```dataweave
%dw 2.0
output application/json
var emps = [{name: "mahesh", salary: 100000},
            {name: "ramesh", salary: 80000},
            {name: "rajesh", salary: 40000}]
---
{
  high:     emps filter ((e, i) -> e.salary > 50000),
  names:    emps filter ($.salary > 50000) map $.name,   // ["mahesh", "ramesh"]
  notFirst: emps filter ($$ > 0) map $.name,             // ["ramesh", "rajesh"]
  noNulls:  {name: "Asha", age: 34, city: null}
              filterObject ((value, key) -> value != null) // {name: "Asha", age: 34}
}
```

### 7.2 Why `key == "age"` finds nothing

MuleSoft's types page says it directly: a **Key is not a String**. Keys carry more than their text (a namespace and attributes in XML), so `==` against a string is false for every key, and the class got `{}`. Use `(key as String) == "age"` or `key ~= "age"`. The first one states the intent more clearly.

### 7.3 A correction about strings

The class said `filter` works only on arrays and not to mention strings in an interview. MuleSoft's reference documents a `String` version: `"hello world" filter ($$ mod 2) == 0` returns `"hlowrd"` (characters at even positions). The error the class saw, `You called the function filter with these arguments…`, is what you get when `filter` receives an **object**; that's the case to answer with `filterObject`. In an interview, "arrays (and strings, character by character); for objects use `filterObject`" is the accurate answer.

## 8. The doubts you will have

### 8.1 Is `$` bad style?

For a one-line condition, `$` is fine and common. Once the lambda spans lines, or nests inside another lambda (where `$` would mean the inner item), name the parameters.

### 8.2 Can I rename `item` and `index`?

Yes, any names, but the **order is fixed by the function**: the first parameter always receives the item. Renaming in the parameter list without renaming in the body is the usual cause of an "unable to resolve reference" error.

### 8.3 Is there a `for` loop?

No. `map`, `filter` and `reduce` are DataWeave's loops: each takes a function and applies it to every item. Mule's **For Each** scope is for running *processors* (connectors, loggers) per item, not for transforming data.

### 8.4 Does `++` on two objects replace duplicate keys?

No. `{x: 1} ++ {x: 2}` gives `{x: 1, x: 2}`: both keys are kept, and `.x` then returns the first, `1`. The JSON writer will happily print both. To overwrite a field, build the object without the old key (`obj - "x" ++ {x: 2}`), or use `update` (Day 45).

### 8.5 Why did a string comparison fail when the values look equal?

Case (`"Buy"` vs `"buy"`), extra spaces (`trim`), or a type difference (`"100"` vs `100`). Output `typeOf(...)` and the value side by side to see which.

## 9. When it breaks

**`Unable to call ++ with (String, Null)`**
- *Why:* One side of `++` is `null`, usually a missing field
- *Fix:* `(field default "")`, with brackets

**A comparison with `<` or `>` fails with an error saying the types can't be compared**
- *Why:* A missing field is `null`, and `null < 100` has no meaning
- *Fix:* `(payload.price default 0) < 100`, or check for null first

**`typeOf(x) == "Number"` is always false**
- *Why:* `typeOf` returns a type, not text
- *Fix:* `x is Number`

**`filterObject` with `key == "..."` returns `{}`**
- *Why:* Keys are of type Key
- *Fix:* `(key as String) == "age"`

**`You called the function filter with these arguments…`**
- *Why:* `filter` was given an object (or another type it has no version for)
- *Fix:* `filterObject` for objects; check the input with `typeOf(payload)`

**The script fails saying no match case matched**
- *Why:* A `match` without `else` met a value no case covers
- *Fix:* Always end with `else ->`

**Quotes look right but the script won't compile**
- *Why:* Text copied from a document or chat brought curly quotes (`“buy”`)
- *Fix:* Retype the quotes in the editor

## 10. How real projects do it

- **Decide null rules per field, with the API owner.** "Missing middle name → empty string" is a business decision; "missing price → 0" can be a costly one. Often the right answer is to reject the request in validation instead of defaulting.
- **Convert types at the edge.** Turn CSV and query-parameter strings into numbers and dates once, near the top (`var qty = payload.qty as Number`), and work with real types after that.
- **Name things.** `var activeCustomers = payload filter ($.status == "ACTIVE")` reads better than a long inline chain, and it can be reused.
- **Prefer `is` over `typeOf(...) ~= "..."`**, and `match` with guards over long `if` chains on one value.
- **Test the nulls.** In MUnit, include a test record with every optional field missing. It catches the `++` and `<` failures before production does.

## 11. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **What does `default` treat as missing?** Only `null` (which includes an absent field). Empty strings, empty arrays and `false` are kept.
2. **Why does `"a" ++ x default ""` still fail when `x` is null?** `default` has lower precedence than `++`; write `"a" ++ (x default "")`.
3. **How do you check whether a value is a number?** `x is Number`. `typeOf(x) == "Number"` is always false because `typeOf` returns a type.
4. **Is `else` optional in DataWeave's `if`?** No; `if` is an expression and must always produce a value.
5. **What happens if `match` has no matching case and no `else`?** A runtime error.
6. **What does `{a: 1} ++ {a: 2}` return?** An object with both keys; selecting `.a` gives `1`.
7. **Does `filter` work on strings?** Yes, character by character, returning a string. For objects use `filterObject`.
8. **What are `$`, `$$` and `$$$` in `filterObject`?** Value, key, index.

## 12. Try it yourself

1. **Break and fix a name.** Input `{"first": "Asha", "last": "Rao"}`, script `payload.first ++ " " ++ payload.middle`. *Expected:* the `++` with Null error. Then write `payload.first ++ " " ++ (payload.middle default "-")`. *Expected:* `"Asha -"`.
2. **Strings that look like numbers.** Input `{"limit": "10"}`. Output `{a: payload.limit == 10, b: payload.limit ~= 10, c: payload.limit as Number == 10}`. *Expected:* `false`, `true`, `true`.
3. **Drop empty fields.** Input `{"name": "Asha", "email": null, "phone": null, "city": "Pune"}`. Use `filterObject` to keep only non-null values. *Expected:* `{"name": "Asha", "city": "Pune"}`.

## 13. Where to read more

- Variables and operators as shown in class: [super-detailed §3–5](../super-detailed-notes/day44.md#3-variables-in-a-script).
- The `default` and `++` errors from class: [super-detailed §6](../super-detailed-notes/day44.md#6-the-default-operator).
- `if`, `do` and `match` screens: [super-detailed §7](../super-detailed-notes/day44.md#7-if--else) and [§8](../super-detailed-notes/day44.md#8-pattern-matching--match).
- `filter` and `filterObject` in class: [super-detailed §9](../super-detailed-notes/day44.md#9-working-with-arrays--filter) and [§10](../super-detailed-notes/day44.md#10-filterobject).
- Selectors and why they return null: [Day 43 Deep dive §6](../deep-dive/day43.md#6-selectors-how-to-read-the-input).
- `map`, `reduce` and the rest of the array toolkit: [Day 45 Deep dive](../deep-dive/day45.md#2-the-idea-that-makes-everything-else-make-sense).
