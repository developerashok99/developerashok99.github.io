# Day 19 Steps: on-premises deployment with the Mule standalone runtime

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Follow-up from Day 18: try a newer HTTP connector on CloudHub 2.0

1. `pom.xml` → HTTP connector dependency → change the version to the latest `1.10.x`.
2. Export the JAR again (as on Day 18).
3. Runtime Manager → your application → **Settings** → choose the new JAR → **Apply changes**.
4. Status shows **Applying configuration**. The [old version keeps serving](#tip "Zero downtime: the running version answers requests until the new one replaces it.") while it redeploys.

Result in class: no change, the payload still arrived as binary. Not resolved in this session.

## 2. Update connector versions from Studio instead of pom.xml

1. Right-click the project → **Properties** → **Mule Project** → **Modules**.
2. Modules with a [blue symbol](#tip "Blue means a newer version of that module exists.") → click **Update**.
3. Open `pom.xml`: the version is changed for you (in class, HTTP `1.10.3`).

If Studio hangs:

1. **Task Manager** → find **OpenJDK** → **End task** ([not a reboot](#tip "OpenJDK is Studio's own Java process. Ending it closes the frozen Studio without restarting the computer.")).
2. Open Studio again.

## 3. See where an app is deployed

Runtime Manager → **Applications** → look at the **Target type** (e.g. CloudHub 2.0) and the **space** columns.

## 4. Download and unpack the standalone runtime

1. MuleSoft download page → **Mule runtime** (standalone) → version (class: `4.4.0`) → OS: **Windows** → enter your details (email) → download the ZIP.
2. Extract the ZIP.
3. Rename the folder to something short, e.g. `mule-4.4.0`, and remove any [double nesting](#tip "A folder inside a folder of the same name makes the path long. Long paths cause problems on Windows.").

The trial runtime runs for about one month.

## 5. Check the prerequisites

Command Prompt:

```bat
java -version
mvn -version
```

Class results: Java 11, Maven 3.8.6. If one is missing, download and install it. [Only Java is needed to run](#tip "Maven builds projects. The runtime itself needs only a supported JDK.") the runtime.

## 6. The folders you will use

| Folder | Used for |
|---|---|
| `apps` | Copy the application JAR here |
| `bin` | `mule.bat`: start and stop the runtime |
| `conf` | `wrapper.conf`: properties and memory |
| `domains` | Domain projects |
| `logs` | `mule_ee.log` plus one log per app |
| `policies` | API policies (later, with API Manager) |
| `lib`, `services`, `tools` | Leave alone |

`apps` is empty at first.

## 7. Start and stop the runtime

Windows, either:

1. Double-click `bin\mule.bat`. It runs in a console window; **Ctrl+C** stops it.
2. Or Command Prompt, from the `bin` folder:

   ```bat
   mule start
   mule stop
   mule restart
   ```

Linux form, from the deep dive:

```bash
$MULE_HOME/bin/mule console     # foreground, like double-clicking mule.bat; Ctrl+C stops it
$MULE_HOME/bin/mule start
$MULE_HOME/bin/mule stop
$MULE_HOME/bin/mule restart
```

The runtime [must be running](#tip "A running runtime watches apps and deploys what you copy in. A JAR copied in earlier is deployed when it starts.") before an app deploys.

## 8. Add mule.env and secure.key to wrapper.conf

On CloudHub these went in the deployment's **Properties** tab. Here:

1. Open `conf\wrapper.conf` in **Notepad++**.
2. Leave the existing `wrapper.java.additional.<n>=…` lines [as they are](#tip "They are the runtime's own system settings.").
3. Add your lines with unused numbers:

   ```properties
   wrapper.java.additional.20=-Dmule.env=prod
   wrapper.java.additional.21=-Dsecure.key=<your key>
   ```

4. Save, then **restart the runtime** ([why](#tip "wrapper.conf is read only when the runtime starts. Saving the file changes nothing while it runs.")).

| Part | Rule |
|---|---|
| `-D` | Required before the property name |
| Number (`20`, `21`) | Must be unique in the file |
| After editing | Restart the runtime |

[High numbers like 50, 51](#tip "The class suggested them when unsure. MuleSoft's docs add that gaps in the numbers need wrapper.ignore_sequence_gaps=TRUE in the file, or the wrapper may stop reading at the gap.") were suggested in class if you are unsure. Linux check from the deep dive, before choosing:

```bash
grep -n 'ignore_sequence_gaps' $MULE_HOME/conf/wrapper.conf
grep -n '^wrapper.java.additional' $MULE_HOME/conf/wrapper.conf | tail -3
```

## 9. Deploy the weather app

1. Start the runtime (`bin\mule.bat`).
2. Copy the weather app JAR into `apps`.
3. Look in `apps` for the [anchor file](#tip "Written only when the deployment succeeds. A folder with no anchor file means it failed."):

   ```text
   <app-name>-anchor.txt
   ```

4. The JAR is expanded into a folder with the app's name.
5. Watch `logs\mule_ee.log` and `logs\<app-name>.log`. A failed deployment shows its error in both.

## 10. The errors the class hit, in order

**Error 1**, in the app log and `mule_ee.log`:

```text
Could not find configuration property value for key mule.env
```

Fix: wrapper.conf had been edited but the runtime was not restarted → restart it.

**Error 2**: the same message after the restart.

Fix: the new line used number [`18`](#tip "18 already existed in the file. Two lines with the same number: only one is kept, so yours was lost."), which was already in the file → change to `20` and `21` → restart. Also check that a line you think is commented out [really is](#tip "In class a line looked commented but was not. Read the raw file carefully.").

**Error 3**:

```text
HTTP Listener config on port 8081 … Address already in use
```

Fix: the [same app was still running in Studio](#tip "The laptop was acting as the server, and Studio's copy already held port 8081. Each app on one machine needs its own port.") → stop it in Studio (or use another port). The anchor file then appears.

## 11. Test it

Here the laptop is the server:

```text
http://localhost:8081/weather
```

On a real server, use its IP instead of `localhost`, e.g. `http://10.1.25.50:8081/weather`.

## 12. Undeploy

Delete `<app-name>-anchor.txt` from `apps` [while the runtime is running](#tip "The anchor file itself says: delete this file while Mule is running to remove the artifact in a clean way.").

## 13. Domain project (shown, not fully built)

1. **File** → **New** → **Mule Domain Project**.
2. Put the shared configurations in it (connector configs, HTTP Listener config).
3. Deploy it into the runtime's `domains` folder, [not `apps`](#tip "A domain only holds shared configs for apps on the same runtime. It is not a normal app.").
4. In each app: right-click the project → **Properties** → **Mule Project** → **Domain**.

The class opened the **Domain** setting but did not finish linking an app; it went into updating modules (section 2) instead. Domains work [only on-premises](#tip "Apps must share one runtime. CloudHub 1.0, 2.0 and Runtime Fabric run each app alone, so there is no domain to read from.").
