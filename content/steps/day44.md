# Day 44 Steps: DataWeave variables, comparisons, default, if/else, match, filter and filterObject

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

All scripts were typed in the DataWeave Playground (`https://dataweave.mulesoft.com/learn/dataweave`) or its Tutorial lessons.

## 1. Script variables with var (Tutorial 4.1)

Input:

```json
{"message": "Hello world!"}
```

Script:

```dataweave
%dw 2.0
var test = payload
var demo = test.message
output application/json
---
{
  var1: test.message,
  var2: demo
}
```

Output:

```json
{"var1": "Hello world!", "var2": "Hello world!"}
```

- Declare with `var` in the header; use it [by name only](#tip "Not vars.test. vars is for Set Variable and Transform target variables. A script var exists only inside this one script.").
- One var can be built from another (`demo` from `test`).
- For a long path used often, e.g. `payload.secondlevel.id`: `var test = payload.secondlevel`, then write `test.id`.

## 2. Logical operators (Tutorial 4.2)

Operators: `>` `<` `>=` `<=` `==` `!=` `~=` `not` `!` `and` `or`.

| Script typed | Result |
|---|---|
| `test.*id[1] == 2` (the value was 22) | `false` |
| `upper(...) == upper(...)` on two strings that differ only in case | `true` |
| `!isBlank("abc")` | `true` |

`isEmpty` and `isBlank` return booleans; [`!` flips them](#tip "Mixing not with and needs brackets: not binds more loosely than and, while ! binds tightly.").

## 3. == versus ~=

Typed one at a time (from MuleSoft's equality-operators tutorial):

```dataweave
"1" == 1
"true" == true
|2020-01-01| == "2020-01-01"
/a/ == "a"
typeOf("abc") == "String"
```

All `false`. With `~=` in place of `==`, the first four are [`true`](#tip "The similar operator tries to coerce one value to the type of the other before comparing.").

Input:

```json
{"number1": 100, "number2": "100"}
```

| Script | Output |
|---|---|
| `payload.number1 ~= payload.number2` | `true` |
| `payload.number1 == payload.number2` | `false` |

## 4. typeOf

| Script | Output |
|---|---|
| `typeOf(payload)` | `Object` |
| `typeOf(payload.number1)` | `Number` |
| `typeOf(true)` | `Boolean` (lower-case `true` / `false` only) |

The class's script:

```dataweave
if (typeOf(payload.number1) == "Number" and typeOf(payload.number2) == "Number")
  "number"
else
  "not a number"
```

Always `"not a number"`: the editor's tooltip says comparing `Type<100>` with `"Number"` always returns false. Fix used in class:

```dataweave
if (typeOf(payload.number1) ~= "Number" and typeOf(payload.number2) ~= "Number")
  "number"
else
  "not a number"
```

Both numbers → `"number"`; one a string → `"not a number"`. [`typeOf` returns a type](#tip "Not a string. typeOf(x) == Number or x is Number also work; the deep dive prefers is.").

## 5. default for missing fields

Input without `number2` (e.g. `{"number1": 100}`):

```dataweave
payload.number1 + (payload.number2 default 0)
```

Output `100`. When `number2` comes, it is used.

Strings, with `test2` missing:

```dataweave
payload.test1 ++ payload.test2
```

Error:

```text
Unable to call ++ with (String, Null)
```

Fix:

```dataweave
payload.test1 ++ (payload.test2 default "")
```

- `++` joins string + string, array + array, and [object + object](#tip "Two objects merge into one object. For a missing object use default {}.").
- One error in class was just [`default` misspelt](#tip "Check the spelling first when a default line fails.").

## 6. if / else (Tutorial 5.1)

Input:

```json
{"price": 120}
```

```dataweave
%dw 2.0
var action = if (payload.price < 100) "buy" else "hold"
output application/json
---
{ price: payload.price, action: action }
```

Output:

```json
{"price": 120, "action": "hold"}
```

Two conditions, input `{"price": 80}`:

```dataweave
%dw 2.0
var action = if ((payload.price < 100) and payload.action == "buy") "buy" else "hold"
output application/json
---
{ price: payload.price, action: action }
```

Output `{"price": 80, "action": "hold"}`: there is no `action` in the input, so [null == "buy" is false](#tip "Also, 'Buy' and 'buy' are different: string comparison is case sensitive."). With `or` instead of `and` it is `buy`.

Three or more conditions: put each in brackets.

## 7. else if (exercise: sell above 140)

```dataweave
%dw 2.0
var action = if (payload.price < 100) "buy"
  else if (payload.price > 140) "sell"
  else "hold"
output application/json
---
{ price: payload.price, action: action }
```

| Price | Action |
|---|---|
| below 100 | buy |
| 100 to 140 | hold |
| above 140 | sell |

`do` (local variables) was mentioned, not typed. [Rarely used](#tip "The class said do saves memory. Correction: it is only a scope for local declarations; its benefit is keeping helper names next to where they are used.").

## 8. match (Tutorial 5.2)

```dataweave
payload.action match {
  case "buy"  -> "Buy at market price"
  case "sell" -> "Sell at market price"
  case "hold" -> "Hold asset"
  else        -> "Invalid input"
}
```

- The `sell` text wasn't readable in the recording; `"Sell at market price"` is for practice.
- [Watch the quotes](#tip "Pasting from Notepad changed the double quotes in class and broke the script.") when pasting.

## 9. filter: even numbers

Input:

```json
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
```

```dataweave
payload filter ((item, index) -> isEven(item))
```

Output:

```json
[2, 4, 6, 8, 10]
```

Odd and other forms that work:

```dataweave
payload filter ((item, index) -> isOdd(item))
payload filter ((item, index) -> !isEven(item))
payload filter ((item, index) -> (item mod 2) == 0)
payload filter ((item, index) -> (item mod 2) != 0)
```

- [Item first, then index](#tip "The order is fixed by the function. You may rename them (x, i), but use the new names everywhere: renaming only one caused an error in class.").
- Tutorial 6.3 form: `filter(payload, (n, idx) -> (n mod 2) == 1)`.

## 10. filter: employees by salary

Input (names from class; Rajesh's salary is for practice):

```json
[
  {"name": "mahesh", "salary": 100000},
  {"name": "ramesh", "salary": 80000},
  {"name": "rajesh", "salary": 30000}
]
```

```dataweave
payload filter ((item, index) -> item.salary > 50000)
```

Output: Mahesh (1 lakh) and Ramesh (80,000).

Short form with [`$` and `$$`](#tip "$ is the item and $$ the index. Worth knowing to read other people's code."):

```dataweave
payload filter ($.salary > 50000)
```

On an object payload `filter` fails with `You called the function filter with these arguments…`. Use `filterObject` for objects; [strings do work](#tip "The class said filter is for arrays only. Correction: it has a String version too: 'hello world' filter ($$ mod 2) == 0 gives 'hlowrd'.") character by character.

## 11. filterObject (Tutorial 8.1)

Parameters: value, key, index (`$`, `$$`, `$$$`). Input: an object with an `age` key (the tutorial's).

```dataweave
payload filterObject (value, key, index) -> key == "age"
```

Output `{}`: [keys are of type Key](#tip "All object keys are type Key, not String, so == with a string is false."). Either fix works:

```dataweave
payload filterObject (value, key, index) -> key ~= "age"
```

```dataweave
payload filterObject (value, key, index) -> (key as String) == "age"
```

Output: only the `age` pair.

Also typed:

```dataweave
payload filterObject (value, key, index) -> value == "age"
```

Output `{}`: this tests the values, not the keys.

`as` converts types (`as String`, `as Number`); if it can't convert, it errors.
