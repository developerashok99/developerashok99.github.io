# Day 44 Super steps: DataWeave variables, comparisons, default, if/else, match, filter and filterObject

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in the DataWeave Playground

All scripts were typed in the DataWeave Playground (`https://dataweave.mulesoft.com/learn/dataweave`) or its Tutorial lessons. No Studio today.

- Open the address in a browser. The page has three parts side by side: the **input** (`payload`) on the left, the **script** in the middle, the **output** on the right.
- Paste each input below into the input part (replace what is there), and type each script into the script part.
- The output part shows the result of the script as you type. When the script has a mistake, you see an error message instead of an output.
- In the script, typing a name shows a short list of suggestions (auto-suggest). Hovering over a marked part of the script shows a small tooltip box with a warning.
- The **Tutorial** lessons (4.1, 4.2, 5.1…) each come with their own input, script and output already filled in, plus a short text about the lesson. Change their script the same way.

## 1. Script variables with var (Tutorial 4.1)

1. Input (left):

   ```json
   {"message": "Hello world!"}
   ```

2. Script (middle). The two `var` lines go in the header, above `output` and the `---` line:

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

3. Output (right):

   ```json
   {"var1": "Hello world!", "var2": "Hello world!"}
   ```

- Declare with `var` in the header; use it [by name only](#tip "Not vars.test. vars is for Set Variable and Transform target variables. A script var exists only inside this one script.").
- One var can be built from another (`demo` from `test`).
- For a long path used often, e.g. `payload.secondlevel.id`: `var test = payload.secondlevel`, then write `test.id`.

## 2. Logical operators (Tutorial 4.2)

Open Tutorial 4.2. Its text lists the operators: `>` `<` `>=` `<=` `==` `!=` `~=` `not` `!` `and` `or`.

Type each script in the body (under `---`) and read the output on the right:

| Script typed | Result |
|---|---|
| `test.*id[1] == 2` (the value was 22) | `false` |
| `upper(...) == upper(...)` on two strings that differ only in case | `true` |
| `!isBlank("abc")` | `true` |

`isEmpty` and `isBlank` return booleans; [`!` flips them](#tip "Mixing not with and needs brackets: not binds more loosely than and, while ! binds tightly.").

## 3. == versus ~=

From MuleSoft's equality-operators tutorial. Type these in the script body one at a time; the output shows `false` for each:

```dataweave
"1" == 1
"true" == true
|2020-01-01| == "2020-01-01"
/a/ == "a"
typeOf("abc") == "String"
```

Change `==` to `~=` in each line. The output of the first four turns [`true`](#tip "The similar operator tries to coerce one value to the type of the other before comparing.").

Now put this in the input (left):

```json
{"number1": 100, "number2": "100"}
```

| Script | Output (right) |
|---|---|
| `payload.number1 ~= payload.number2` | `true` |
| `payload.number1 == payload.number2` | `false` |

## 4. typeOf

Same input. Type each script; read the output:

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

The output is always `"not a number"`. Hover over the comparison in the script: the editor's tooltip says comparing `Type<100>` with `"Number"` always returns false. Fix used in class (change `==` to `~=`):

```dataweave
if (typeOf(payload.number1) ~= "Number" and typeOf(payload.number2) ~= "Number")
  "number"
else
  "not a number"
```

With both numbers in the input, the output is `"number"`. Put quotes round one of them in the input: the output changes to `"not a number"`. [`typeOf` returns a type](#tip "Not a string. typeOf(x) == Number or x is Number also work; the deep dive prefers is.").

## 5. default for missing fields

1. Input without `number2` (e.g. `{"number1": 100}`). Script:

   ```dataweave
   payload.number1 + (payload.number2 default 0)
   ```

   Output `100`. Add `number2` back to the input and the output uses it.

2. Strings, with `test2` missing from the input:

   ```dataweave
   payload.test1 ++ payload.test2
   ```

   The output part shows the error:

   ```text
   Unable to call ++ with (String, Null)
   ```

3. Fix:

   ```dataweave
   payload.test1 ++ (payload.test2 default "")
   ```

   The error goes and the output shows the joined text.

- `++` joins string + string, array + array, and [object + object](#tip "Two objects merge into one object. For a missing object use default {}.").
- One error in class was just [`default` misspelt](#tip "Check the spelling first when a default line fails.").

## 6. if / else (Tutorial 5.1)

1. Open Tutorial 5.1. Input (left):

   ```json
   {"price": 120}
   ```

2. Script:

   ```dataweave
   %dw 2.0
   var action = if (payload.price < 100) "buy" else "hold"
   output application/json
   ---
   { price: payload.price, action: action }
   ```

3. Output (right):

   ```json
   {"price": 120, "action": "hold"}
   ```

4. Two conditions. Change the input to `{"price": 80}` and the script to:

   ```dataweave
   %dw 2.0
   var action = if ((payload.price < 100) and payload.action == "buy") "buy" else "hold"
   output application/json
   ---
   { price: payload.price, action: action }
   ```

   Output `{"price": 80, "action": "hold"}`: there is no `action` in the input, so [null == "buy" is false](#tip "Also, 'Buy' and 'buy' are different: string comparison is case sensitive."). Change `and` to `or`: the output's action turns `buy`.

Three or more conditions: put each in brackets.

## 7. else if (exercise: sell above 140)

Script:

```dataweave
%dw 2.0
var action = if (payload.price < 100) "buy"
  else if (payload.price > 140) "sell"
  else "hold"
output application/json
---
{ price: payload.price, action: action }
```

Change the price in the input and watch `action` in the output:

| Price | Action |
|---|---|
| below 100 | buy |
| 100 to 140 | hold |
| above 140 | sell |

`do` (local variables) was mentioned, not typed. [Rarely used](#tip "The class said do saves memory. Correction: it is only a scope for local declarations; its benefit is keeping helper names next to where they are used.").

## 8. match (Tutorial 5.2)

Open Tutorial 5.2 (literal pattern matching). Script body:

```dataweave
payload.action match {
  case "buy"  -> "Buy at market price"
  case "sell" -> "Sell at market price"
  case "hold" -> "Hold asset"
  else        -> "Invalid input"
}
```

Change `action` in the input to `buy`, `sell`, `hold` or anything else; the output shows the matching text.

- The `sell` text wasn't readable in the recording; `"Sell at market price"` is for practice.
- [Watch the quotes](#tip "Pasting from Notepad changed the double quotes in class and broke the script.") when pasting.

## 9. filter: even numbers

1. Input (left):

   ```json
   [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
   ```

2. Script body:

   ```dataweave
   payload filter ((item, index) -> isEven(item))
   ```

3. Output (right):

   ```json
   [2, 4, 6, 8, 10]
   ```

4. Replace the line with each of these; the first two give the odd numbers, the next the even, the last the odd:

   ```dataweave
   payload filter ((item, index) -> isOdd(item))
   payload filter ((item, index) -> !isEven(item))
   payload filter ((item, index) -> (item mod 2) == 0)
   payload filter ((item, index) -> (item mod 2) != 0)
   ```

- [Item first, then index](#tip "The order is fixed by the function. You may rename them (x, i), but use the new names everywhere: renaming only one caused an error in class.").
- Tutorial 6.3 form: `filter(payload, (n, idx) -> (n mod 2) == 1)`.

## 10. filter: employees by salary

1. Input (names from class; Rajesh's salary is for practice):

   ```json
   [
     {"name": "mahesh", "salary": 100000},
     {"name": "ramesh", "salary": 80000},
     {"name": "rajesh", "salary": 30000}
   ]
   ```

2. Script body:

   ```dataweave
   payload filter ((item, index) -> item.salary > 50000)
   ```

   Output: Mahesh (1 lakh) and Ramesh (80,000).

3. Short form with [`$` and `$$`](#tip "$ is the item and $$ the index. Worth knowing to read other people's code."), same output:

   ```dataweave
   payload filter ($.salary > 50000)
   ```

On an object payload `filter` fails: the output part shows `You called the function filter with these arguments…`. Use `filterObject` for objects; [strings do work](#tip "The class said filter is for arrays only. Correction: it has a String version too: 'hello world' filter ($$ mod 2) == 0 gives 'hlowrd'.") character by character. With an object in the input, auto-suggest offers `filterObject` as you type.

## 11. filterObject (Tutorial 8.1)

Open Tutorial 8.1. Parameters: value, key, index (`$`, `$$`, `$$$`). Its input is an object with an `age` key.

1. Script body:

   ```dataweave
   payload filterObject (value, key, index) -> key == "age"
   ```

   Output `{}`: [keys are of type Key](#tip "All object keys are type Key, not String, so == with a string is false.").

2. Either fix works:

   ```dataweave
   payload filterObject (value, key, index) -> key ~= "age"
   ```

   ```dataweave
   payload filterObject (value, key, index) -> (key as String) == "age"
   ```

   Output: only the `age` pair.

3. Also typed:

   ```dataweave
   payload filterObject (value, key, index) -> value == "age"
   ```

   Output `{}`: this tests the values, not the keys.

`as` converts types (`as String`, `as Number`); if it can't convert, it errors.
