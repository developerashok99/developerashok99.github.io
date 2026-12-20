# Day 45 Super steps: map, mapObject, distinctBy, groupBy, reduce, orderBy, pluck, update, dates and numbers

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in the DataWeave Playground

All scripts were typed in the DataWeave Playground (`https://dataweave.mulesoft.com/learn/dataweave`) or its Tutorial lessons. No Studio today.

- The page has three parts side by side: the **input** (`payload`) on the left, the **script** in the middle, the **output** on the right.
- Paste each input below into the input part (replace what is there), and type each script into the script part. The output part shows the result as you type; a mistake shows an error message there instead.
- The **Tutorial** lessons (7.2, 7.4, 8.2…) come with their own input, script and output already filled in. Change their script the same way.
- Each one-line script below goes after the usual header, under the `---` line:

  ```dataweave
  %dw 2.0
  output application/json
  ---
  ```

## 1. map (Tutorial 7.2)

1. Input (left):

   ```json
   [1, 2, 3, 4, 5]
   ```

2. Script body:

   ```dataweave
   payload map ((item, index) -> item + 1)
   ```

3. Output (right):

   ```json
   [2, 3, 4, 5, 6]
   ```

4. Change `item + 1` to `item * 2`: the output turns `[2, 4, 6, 8, 10]`. Array in, array out; it runs once per item.

## 2. Exercise: map each item to an object

Same input. Script body:

```dataweave
payload map ((i, ix) -> { "value": i, "index": ix })
```

Short form, same result:

```dataweave
payload map { "value": $, "index": $$ }
```

Output (first two of five):

```json
[{"value": 1, "index": 0}, {"value": 2, "index": 1}]
```

Renamed parameters must match in the body.

## 3. One-line output (interview tip)

Change the header's output line and keep the body `payload`:

```dataweave
%dw 2.0
output application/json indent=false
---
payload
```

The output part now shows the JSON [on one line](#tip "Saves space when you keep the expected output in the Playground during a screen-share interview, e.g. in a var out = ... in the header.").

## 4. mapObject (Tutorial 8.2)

1. Open Tutorial 8.2. Input: any flat object (the tutorial's; for practice `{"name": "Asha", "city": "Pune"}`).
2. Script body:

   ```dataweave
   payload mapObject (value, key, index) -> { (upper(key)): value }
   ```

3. Output: the same object with every key in upper case.

- Parameters: value, key, index (`$`, `$$`, `$$$`).
- The result needs [curly braces](#tip "Without them the class got an invalid input error.").
- [`(key)` in brackets](#tip "Brackets mean 'use the key's value'. Plain key on the left is the literal word key.") on the left side; the value side needs none: `upper(value)` changes values.

Short form, same output:

```dataweave
payload mapObject { (upper($$)): $ }
```

## 5. distinctBy

1. Input (practice):

   ```json
   [{"id": 1, "name": "a"}, {"id": 2, "name": "b"}, {"id": 1, "name": "a"}]
   ```

2. Script body:

   ```dataweave
   payload distinctBy $.id
   ```

3. Output: each `id` once (two objects, not three). For uniqueness on two fields, concatenate them in the criterion.

## 6. groupBy (Tutorial 7.4)

1. Open Tutorial 7.4. Input:

   ```json
   [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
   ```

2. Script body:

   ```dataweave
   payload groupBy (n, idx) -> isEven(n)
   ```

3. Output, [an object of arrays](#tip "groupBy returns an object, not an array. The keys are the group values."):

   ```json
   {"false": [1, 3, 5, 7, 9], "true": [2, 4, 6, 8, 10]}
   ```

4. Exercise: the tutorial's input of calendar events. Script body:

   ```dataweave
   payload groupBy $.dayOfWeek
   ```

   The output has keys like `Wednesday` (3 items), `Saturday`, `Sunday`. In the input, change one event's `dayOfWeek`: a new group appears in the output.

## 7. reduce: a sum (Tutorial 7.5)

1. Open Tutorial 7.5. Input `[1, 2, 3]`. Script body:

   ```dataweave
   payload reduce ((n, total) -> total + n)
   ```

   Output `6`.

2. Change the input to `[5, 2, 3]` and write it with `i` (item) and `a` (accumulator). Type each script; read the output:

| Script | Steps | Output |
|---|---|---|
| `payload reduce ((i, a) -> a + i)` | a = 5, then 5+2, 7+3 | `10` |
| `payload reduce ((i, a = 0) -> a + i)` | 0+5, 5+2, 7+3 | `10` |
| `payload reduce ((i, a = 12) -> a + i)` | 12+5, 17+2, 19+3 | `22` |

[No starting value](#tip "Then the accumulator starts as the first item and the loop starts from the second item.") → the first item.

## 8. reduce: array to object

The example is from MuleSoft's tutorial on reduce, read in class.

1. Input (keys from class; ids for practice):

   ```json
   [{"id": 1, "name": "dev"}, {"id": 2, "name": "test"}, {"id": 3, "name": "uat"}, {"id": 4, "name": "prod"}]
   ```

2. Script body:

   ```dataweave
   payload reduce ((item, acc = {}) -> acc ++ { (item.name): item.id })
   ```

3. Output:

   ```json
   {"dev": 1, "test": 2, "uat": 3, "prod": 4}
   ```

[`acc = {}`](#tip "The output is an object, so the accumulator starts as an empty object. Array to object is a common interview question: reduce.").

## 9. reduce: array to array (DZone example)

The example is from the DZone article on reduce, read in class.

1. Input (practice):

   ```json
   [{"country": "India", "capital": "New Delhi"}, {"country": "Japan", "capital": "Tokyo"}]
   ```

2. Script body:

   ```dataweave
   payload reduce ((value, acc = []) -> acc ++ [value.country ++ "-" ++ value.capital])
   ```

3. Output:

   ```json
   ["India-New Delhi", "Japan-Tokyo"]
   ```

4. Remove `= []`. The output part shows:

   ```text
   You called the function ++ with these arguments: Object, String
   ```

   The [accumulator was the first item](#tip "With no starting value, acc is the first object, and you cannot add a string to an object."). Put `= []` back.

## 10. orderBy

1. Input (practice; the class sorted a list of people):

   ```json
   [{"name": "Ravi", "age": 30}, {"name": "Mahesh", "age": 25}]
   ```

2. Script body:

   ```dataweave
   payload orderBy ((item, index) -> item.age)
   ```

   Output: age 25, then 30. Change `item.age` to `item.name`: Mahesh comes first.

- Ordering by the object itself fails: the output part shows `You cannot compare a value of the type Object.` Order by a key inside it.
- Descending for numbers:

  ```dataweave
  payload orderBy -$.age
  ```

- The class also put a minus on letters (`-$.letter`). [Correction](#tip "The minus works only for numbers. For strings and dates sort ascending and reverse with a range, as MuleSoft's reference shows.") for strings:

  ```dataweave
  (payload orderBy $.letter)[-1 to 0]
  ```

## 11. pluck (Tutorial 8.3)

1. Open Tutorial 8.3. Input: any object (the tutorial's).
2. Script body:

   ```dataweave
   payload pluck (v, k, idx) -> {(k): v}
   ```

3. Output: an array (square brackets) with one object per key-value pair. Array → object is reduce; object → array is pluck.

## 12. update (Tutorial 8.4)

1. Open Tutorial 8.4. Input (practice):

   ```json
   {"firstName": "Asha", "age": 34}
   ```

2. Script body:

   ```dataweave
   payload update {
     case age at .age -> age + 1
     case .status! -> "retired"
   }
   ```

3. Output:

   ```json
   {"firstName": "Asha", "age": 35, "status": "retired"}
   ```

- [`!` adds the field](#tip "status was not in the input. The ! means create it if it is missing.").
- The class also changed `firstName` the same way. Not used by the instructor in real projects.

## 13. Dates

No input needed. Type each line as the script body; the output shows the date and time:

```dataweave
now()
now() >> "IST"
now() >> "GMT"
```

- `now()` is the server's time. [CloudHub servers run in UTC](#tip "As said in class. Don't rely on any server's zone: convert explicitly with >>.").
- [Prefer region IDs](#tip "IST is ambiguous (Irish and Israel time use it too). Use 'Asia/Kolkata' or an offset like '+05:30' in real code.") in real code: `now() >> "Asia/Kolkata"`.

Format a date. Type each line; the output shows a string in that shape:

```dataweave
now() as String {format: "yyyy-MM-dd"}
now() as String {format: "dd-MM-yy"}
now() as String {format: "dd-MMM-yyyy"}
```

| Letter | Means |
|---|---|
| `yyyy` / `yy` | Year (small letters) |
| `MM` | Month number (capitals; small `mm` is minutes) |
| `MMM` | Month name |
| `dd` | Day (small letters) |

A date from JSON is a String (`typeOf` → `String`). Change its format in [two steps](#tip "Converting the string straight to the new format does nothing: it is already a String. Parse it with its current format first."): parse with the current format, then format.

```dataweave
("10-01-2025" as Date {format: "dd-MM-yyyy"}) as String {format: "yyyy-MM-dd"}
```

Output `"2025-01-10"`. The date value is for practice; the two steps are what the class showed.

## 14. Number formatting

1. Script body:

   ```dataweave
   100 as String {format: "#,##"}
   ```

   Output `"1,00"`: [grouping of 2](#tip "The pattern sets groups of two digits. Use #,##0 for normal thousands separators: 1234.5 as String {format: '#,##0.00'} gives '1,234.50'.").

2. Whole script:

   ```dataweave
   %dw 2.0
   var price = "100"
   output application/json
   ---
   price as Number as String {format: "###.00"}
   ```

   Output `"100.00"` (in quotes: a String). Formatting a number [makes it a String](#tip "First coerce the text to a Number with as Number, then format it with as String {format: ...}.").
