# Day 14 Super steps: property files per environment and secure properties

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in Studio

Every step below says which part of the window to look at. The Studio window has five parts:

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│ File  Edit  Navigate  Search  Project  Run  Window  Help              (menu bar)  │
├───────────────────┬────────────────────────────────────────┬──────────────────────┤
│ PROJECT EXPLORER  │ [weather-app x] [dev.yaml] <- files    │ MULE PALETTE         │
│ (left)            │                                        │ [Search in palette]  │
│  your projects    │  CANVAS: your flow                     │ Favorites | Logger   │
│  > src/main/mule  │  Listener -> Logger -> Request         │ Core <--  | ...      │
│                   │                                        │ HTTP      |          │
│                   │  v Error handling  <- drop handlers    │ (left:    | (right:  │
│                   │                                        │ groups)   |  items)  │
│                   │ [Message Flow] [Global Elements]       │                      │
│                   │ [Configuration XML]  <- tabs UNDER     │                      │
│                   ├────────────────────────────────────────┤                      │
│                   │ BOTTOM PANEL: [Mule Properties]        │                      │
│                   │ [Console] [Problems] [Mule Debugger]   │                      │
│                   │ settings of the component you click    │                      │
└───────────────────┴────────────────────────────────────────┴──────────────────────┘
```

- **Click a component on the canvas** → its settings open in the **Mule Properties** tab of the bottom panel. The settings have their own tabs (General, Responses, Advanced…) down the **left edge** of that panel.
- A field with a small **fx** button on its left takes DataWeave: click **fx** so it turns on, and the field shows `#[ ]`. Type inside it.

## 1. Create one property file per environment

1. **Project Explorer** (left) → expand the weather project → right-click `src/main/resources` → **New** → **Folder** → a small window opens → name `config` → **Finish**. A `config` folder appears under `src/main/resources`.
2. Right-click `config` → **New** → **File** → name `dev.yaml` → **Finish**. It appears under `config` and opens as an empty tab in the middle.
3. Make `uat.yaml` and `prod.yaml` the same way (or click `dev.yaml` → **Ctrl+C**, click `config` → **Ctrl+V**, and give the new name in the window that opens).

What **Project Explorer** shows:

```text
src/main/resources/
└── config/
    ├── dev.yaml
    ├── uat.yaml
    └── prod.yaml
```

4. In the `dev.yaml` tab type (from the slide; [same keys in every file](#tip "Only the values change per environment. The code always refers to the key.")), then **Ctrl+S**:

```yaml
#### HTTP Listener Config Details ####

http:
  listener:
    host: "0.0.0.0"
    port: "8081"
    path: "/weather"

#### Weather REST Service Config Details ####

weather:
  request:
    host: "api.openweathermap.org"
    port: "80"
    path: "/data/2.5/weather"
  reconnection:
    frequency: "2000"
    attempts: "3"
  appid: "<your-api-key>"
```

- The API key was added as another `weather` key; its exact name wasn't recorded, `appid` is for practice.
- Use `#` [comment headings](#tip "Real projects have 10 to 15 configurations. A heading per configuration keeps the file readable.") per configuration. **Ctrl + /** comments or uncomments the selected lines.
- In `uat.yaml` and `prod.yaml` change only the values. The class's UAT host was [made up](#tip "A host like uat.api.openweathermap.org does not exist. In a real project get each environment's host and key from the provider, in writing.").

## 2. Add the Configuration properties global element

1. **Project Explorer** → `src/main/mule` → double-click the flow XML. Under the canvas → **Global Elements** tab (between Message Flow and Configuration XML) → **Create** (button on the right of the list).
2. A **Choose Global Type** window opens with a tree of types. Expand **Global Configurations** → **Configuration properties** (or type `configuration properties` in the filter box at its top) → **OK**.
3. A settings window opens. **File**:

   ```text
   config/${mule.env}.yaml
   ```

   → **OK**. `Configuration properties` now shows in the Global Elements list.

   - [Relative to `src/main/resources`](#tip "Studio looks there first. Use a forward slash: a backslash only works on Windows.").
   - [`mule.env`](#tip "Its value (dev, uat, prod) is passed when the app starts. The name is the organisation's choice; it must match everywhere.") makes it dynamic; a fixed `config/dev.yaml` would always load Dev.

## 3. Use the keys in components

**`${key}` in configuration fields.** The configurations open from **Global Elements** → click the row → **Edit**; the Listener and Request themselves open by clicking them on the canvas (**Message Flow** tab) → **Mule Properties**.

| Where | Field | Value |
|---|---|---|
| Listener configuration | Host | `${http.listener.host}` |
| Listener configuration | Port | `${http.listener.port}` |
| Listener | Path | `${http.listener.path}` |
| Request configuration | Host | `${weather.request.host}` |
| Request configuration | Port | `${weather.request.port}` |
| Request operation | Path | `${weather.request.path}` |
| Request configuration → Reconnection | Frequency | `${weather.reconnection.frequency}` |
| Request configuration → Reconnection | Attempts | `${weather.reconnection.attempts}` |

Reconnection is in the Request configuration window → **Connection** tab, near the bottom (Day 13).

**`p('key')` inside DataWeave** (the `appid` query parameter is fx). Click the Request → **Mule Properties** → **Query Parameters**:

```dataweave
{
  q: payload.city,
  appid: p('weather.appid')
}
```

[Not `${}` here](#tip "Inside DataWeave always use p() with the key in single quotes. ${} may work in an inline script but not in a separate .dwl file.") (the slide wrote it as `Mule::p('key')`; `p('key')` works too).

**Ctrl+S**.

## 4. Pass the environment with a Run Configuration

1. Menu bar → **Run** → **Run Configurations…** (or **Debug Configurations…**). A large window opens: a list of launch types on the left, the settings on the right.
2. In the left list, select the Mule application type → click the new-configuration button at the top of that list. On the right, **Name**: `prod-configuration`.
3. **Project**: select the application (tick it in the project list on the right).
4. **Environment** tab (along the top of the right side) → **Add** (or **New**) → Name `mule.env`, Value `prod` (or `dev`, `uat`) → **OK**. The variable shows as a row in the table.
5. **Apply** (bottom right) → **Run** (or **Debug**). The **Console** prints `DEPLOYED`.

Toolbar Run / Debug buttons: the small arrow beside each opens a drop-down listing your configurations; a plain click on the button uses the [first or most recent one](#tip "Check which configuration you are using before you click, or you may run with the wrong environment.").

## 5. Test it, and the errors seen in class

1. Postman: method **GET**, address bar `http://localhost:8081/weather`, **Body** → **raw** → **JSON**: `{ "city": "Mumbai" }` → **Send**.

| What happened | Cause and fix |
|---|---|
| Old URL `/weather/city` no longer matched | The path in the file is `/weather`. Use the new path |
| `You called the function '-' with these arguments: null and Number` | Wrong city sent; the success validator from Day 13 included 404, so the mapping failed. In debug the target variable showed city not found (404) |
| `could not resolve the address` with `mule.env` = `uat` | The UAT host is made up |

To see the target variable: debug, step past the Request, then **Mule Debugger** → **Variables and watches** → expand `weatherResponse`.

## 6. Same thing with .properties

The class copied a folder `config1` with `dev.properties`, `uat.properties`, `prod.properties` into `src/main/resources` (it shows next to `config` in **Project Explorer**), then changed the global element's File (**Global Elements** → Configuration properties → **Edit**) to `config1/${mule.env}.properties`. Same result; only the syntax differs.

```properties
#### HTTP Listener Config Details ####

http.listener.host= 0.0.0.0
http.listener.port= 8081
http.listener.path= /weather

#### Weather REST Service Config Details ####

weather.request.host= api.openweathermap.org
weather.request.port= 80
weather.request.path= /data/2.5/weather
weather.reconnection.frequency= 2000
weather.reconnection.attempts= 3
```

## 7. Add the Secure Properties module

1. Check your Studio version: menu bar → **Help** → **About Anypoint Studio** → a window shows the version (the class used 7.12.0).
2. Newer Studio: **Mule Palette** (right) → left column → **Add Modules** → drag **Secure Properties** to the left column. Older Studio: add it from **Exchange** (**Search in Exchange**, in the same left column).
3. Check: under the canvas → **Global Elements** → **Create** now lists **Secure Properties Config** ([before, it doesn't](#tip "Without the module there is no Secure Properties option at all.")).

## 8. Encrypt the API key

The class used MuleSoft's Secure Properties Tool web page (a form in the browser):

| Field | Value |
|---|---|
| Operation | Encrypt |
| Algorithm | AES |
| Mode | CBC |
| Key | `<your-16-character-key>` |
| Value | `<your-api-key>` |

- A short key gave [key length not sufficient](#tip "AES needs a 16, 24 or 32 byte key. Blowfish accepted a shorter one.") with AES.
- Never share the key. The same key, algorithm and mode are needed to decrypt.

The JAR way (slide; class values replaced with placeholders). Run it in a command prompt opened in the folder with the JAR:

```bat
java -cp secure-properties-tool.jar com.mulesoft.tools.SecurePropertiesTool string encrypt Blowfish CBC <your-key> <value>
java -cp secure-properties-tool.jar com.mulesoft.tools.SecurePropertiesTool string decrypt Blowfish CBC <your-key> <encrypted-value>
```

Arguments: `string`, `encrypt`/`decrypt`, algorithm, mode, key, value. The result prints on the next line. ([Prefer the JAR for real secrets](#tip "MuleSoft supports only the JAR for encrypting. A real password typed into a web page has left your control."))

## 9. Put the encrypted value in the file

In the `dev.yaml` tab, replace the key's value and wrap it in [`![...]`](#tip "This marks the value as encrypted, so the Secure Properties Config decrypts it."), then **Ctrl+S**:

```yaml
weather:
  appid: "![<encrypted-value>]"
```

## 10. Add the Secure Properties Config global element

Under the canvas → **Global Elements** → **Create** → in the **Choose Global Type** window find **Secure Properties Config** (type `secure` in the filter box) → **OK**. In the settings window:

| Field | Value |
|---|---|
| File | `config/${mule.env}.yaml` |
| Key | `${secure.key}` |
| Algorithm | AES |
| Mode | CBC |

**OK**. The key is [not hard-coded](#tip "Anyone with the code could decrypt the secrets. The key is passed when the app starts, like mule.env."). **Run** → **Run Configurations…** → your configuration → **Environment** tab → add `secure.key` = `<your-16-character-key>`, a second row beside `mule.env` → **Apply**.

## 11. Read it with secure::

```text
In configuration fields:   ${secure::weather.appid}
In DataWeave:              p('secure::weather.appid')
```

Class mistake: the reference was still `${weather.appid}`, without [`secure::`](#tip "Without secure:: Mule sends the encrypted text as it is, and the API rejects it."). Adding `secure::` fixed it: change it in the Request's **Query Parameters** → **Ctrl+S** → send the Postman request again.

## 12. The finished XML

To compare with yours: under the canvas, click the **Configuration XML** tab (next to Message Flow and Global Elements). The global elements are at the top:

```xml
<configuration-properties doc:name="Configuration properties"
                          file="config/${mule.env}.yaml"/>

<secure-properties:config name="Secure_Properties_Config"
                          file="config/${mule.env}.yaml"
                          key="${secure.key}">
  <secure-properties:encrypt algorithm="AES" mode="CBC"/>
</secure-properties:config>

<http:listener-config name="HTTP_Listener_config">
  <http:listener-connection host="${http.listener.host}" port="${http.listener.port}"/>
</http:listener-config>

<http:request-config name="HTTP_Request_configuration_openweather">
  <http:request-connection host="${weather.request.host}" port="${weather.request.port}">
    <reconnection>
      <reconnect frequency="${weather.reconnection.frequency}" count="${weather.reconnection.attempts}"/>
    </reconnection>
  </http:request-connection>
</http:request-config>
```

In the flow: Listener path `${http.listener.path}`, Request path `${weather.request.path}`, and the query parameter:

```dataweave
{
  q: payload.city,
  appid: p('secure::weather.appid')
}
```
