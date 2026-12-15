# Day 14 Steps: property files per environment and secure properties

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Create one property file per environment

1. Right-click `src/main/resources` → **New** → **Folder** → `config`.
2. Right-click `config` → **New** → **File** → `dev.yaml`.
3. Make `uat.yaml` and `prod.yaml` the same way (or Ctrl+C, Ctrl+V and rename).

```text
src/main/resources/
└── config/
    ├── dev.yaml
    ├── uat.yaml
    └── prod.yaml
```

4. `dev.yaml` (from the slide; [same keys in every file](#tip "Only the values change per environment. The code always refers to the key.")):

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
- Use `#` [comment headings](#tip "Real projects have 10 to 15 configurations. A heading per configuration keeps the file readable.") per configuration. **Ctrl + /** comments or uncomments lines.
- In `uat.yaml` and `prod.yaml` change only the values. The class's UAT host was [made up](#tip "A host like uat.api.openweathermap.org does not exist. In a real project get each environment's host and key from the provider, in writing.").

## 2. Add the Configuration properties global element

1. Open the flow XML → **Global Elements** tab → **Create**.
2. **Global Configurations** → **Configuration properties** (or search for it) → **OK**.
3. **File**:

   ```text
   config/${mule.env}.yaml
   ```

   - [Relative to `src/main/resources`](#tip "Studio looks there first. Use a forward slash: a backslash only works on Windows.").
   - [`mule.env`](#tip "Its value (dev, uat, prod) is passed when the app starts. The name is the organisation's choice; it must match everywhere.") makes it dynamic; a fixed `config/dev.yaml` would always load Dev.

## 3. Use the keys in components

**`${key}` in configuration fields:**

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

**`p('key')` inside DataWeave** (the `appid` query parameter is fx):

```dataweave
{
  q: payload.city,
  appid: p('weather.appid')
}
```

[Not `${}` here](#tip "Inside DataWeave always use p() with the key in single quotes. ${} may work in an inline script but not in a separate .dwl file.") (the slide wrote it as `Mule::p('key')`; `p('key')` works too).

## 4. Pass the environment with a Run Configuration

1. **Run** → **Run Configurations…** (or **Debug Configurations…**).
2. New configuration → name: `prod-configuration`.
3. **Project**: select the application.
4. **Environment** tab → add variable `mule.env` = `prod` (or `dev`, `uat`).
5. **Apply** → **Run** (or **Debug**).

Toolbar Run / Debug buttons: the drop-down lists your configurations; a plain click uses the [first or most recent one](#tip "Check which configuration you are using before you click, or you may run with the wrong environment.").

## 5. Test it, and the errors seen in class

1. Postman: **GET** `http://localhost:8081/weather`, body `{ "city": "Mumbai" }`.

| What happened | Cause and fix |
|---|---|
| Old URL `/weather/city` no longer matched | The path in the file is `/weather`. Use the new path |
| `You called the function '-' with these arguments: null and Number` | Wrong city sent; the success validator from Day 13 included 404, so the mapping failed. In debug the target variable showed city not found (404) |
| `could not resolve the address` with `mule.env` = `uat` | The UAT host is made up |

## 6. Same thing with .properties

The class copied a folder `config1` with `dev.properties`, `uat.properties`, `prod.properties` and changed the global element's File to `config1/${mule.env}.properties`. Same result; only the syntax differs.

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

1. Check your Studio version: **Help** → **About Anypoint Studio** (the class used 7.12.0).
2. Newer Studio: Mule Palette → **Add Modules** → **Secure Properties**. Older Studio: add it from **Exchange**.
3. Check: Global Elements → **Create** now lists **Secure Properties Config** ([before, it doesn't](#tip "Without the module there is no Secure Properties option at all.")).

## 8. Encrypt the API key

The class used MuleSoft's Secure Properties Tool web page:

| Field | Value |
|---|---|
| Operation | Encrypt |
| Algorithm | AES |
| Mode | CBC |
| Key | `<your-16-character-key>` |
| Value | `<your-api-key>` |

- A short key gave [key length not sufficient](#tip "AES needs a 16, 24 or 32 byte key. Blowfish accepted a shorter one.") with AES.
- Never share the key. The same key, algorithm and mode are needed to decrypt.

The JAR way (slide; class values replaced with placeholders):

```bat
java -cp secure-properties-tool.jar com.mulesoft.tools.SecurePropertiesTool string encrypt Blowfish CBC <your-key> <value>
java -cp secure-properties-tool.jar com.mulesoft.tools.SecurePropertiesTool string decrypt Blowfish CBC <your-key> <encrypted-value>
```

Arguments: `string`, `encrypt`/`decrypt`, algorithm, mode, key, value. ([Prefer the JAR for real secrets](#tip "MuleSoft supports only the JAR for encrypting. A real password typed into a web page has left your control."))

## 9. Put the encrypted value in the file

Wrap it in [`![...]`](#tip "This marks the value as encrypted, so the Secure Properties Config decrypts it."):

```yaml
weather:
  appid: "![<encrypted-value>]"
```

## 10. Add the Secure Properties Config global element

Global Elements → **Create** → **Secure Properties Config**:

| Field | Value |
|---|---|
| File | `config/${mule.env}.yaml` |
| Key | `${secure.key}` |
| Algorithm | AES |
| Mode | CBC |

The key is [not hard-coded](#tip "Anyone with the code could decrypt the secrets. The key is passed when the app starts, like mule.env."). Run Configuration → **Environment** tab → add `secure.key` = `<your-16-character-key>`, beside `mule.env`.

## 11. Read it with secure::

```text
In configuration fields:   ${secure::weather.appid}
In DataWeave:              p('secure::weather.appid')
```

Class mistake: the reference was still `${weather.appid}`, without [`secure::`](#tip "Without secure:: Mule sends the encrypted text as it is, and the API rejects it."). Adding `secure::` fixed it.

## 12. The finished XML (Global Elements)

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
