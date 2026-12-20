# Day 19 Super steps: on-premises deployment with the Mule standalone runtime

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are

Today moves between four windows. The class used Windows.

- **Studio:** **Project Explorer** on the left. Right-click a project → **Properties** opens the project's settings window; **Mule Project** is one of the entries in its left list, with **Modules** and **Domain** under it.
- **Runtime Manager** (browser): environment in the top bar, **Applications** in the left menu. Click an app's name in the list to open it; its **Settings** page has the JAR file choice and the **Apply changes** button.
- **File Explorer:** the unpacked runtime folder, e.g. `mule-4.4.0`, with `apps`, `bin`, `conf`, `logs` and the other folders inside. You copy JARs into `apps` and watch files appear there.
- **Command Prompt** and **Notepad++:** to run `mule` commands and edit `conf\wrapper.conf`.

## 1. Follow-up from Day 18: try a newer HTTP connector on CloudHub 2.0

1. Studio → **Project Explorer** → double-click `pom.xml` (at the project root). Find the HTTP connector `<dependency>` → change its `<version>` to the latest `1.10.x` → **Ctrl+S**.
2. Export the JAR again (as on Day 18: right-click the project → **Export** → **Mule Deployable Archive**).
3. Runtime Manager → left menu **Applications** → click your application → **Settings** → choose the new JAR → **Apply changes** button.
4. The status beside the app shows **Applying configuration**. The [old version keeps serving](#tip "Zero downtime: the running version answers requests until the new one replaces it.") while it redeploys.

Result in class: no change, the payload still arrived as binary. Not resolved in this session.

## 2. Update connector versions from Studio instead of pom.xml

1. **Project Explorer** → right-click the project → **Properties** (at the bottom of the menu). The project's settings window opens, with a list on its left.
2. In that list → **Mule Project** → **Modules**. The right side lists the project's modules with their versions.
3. Modules with a [blue symbol](#tip "Blue means a newer version of that module exists.") beside them → select one → click **Update**.
4. Close the window, open `pom.xml`: the version is changed for you (in class, HTTP `1.10.3`).

If Studio hangs:

1. **Task Manager** (Ctrl+Shift+Esc on Windows) → find **OpenJDK** in the list → select it → **End task** button ([not a reboot](#tip "OpenJDK is Studio's own Java process. Ending it closes the frozen Studio without restarting the computer.")). Studio's window closes.
2. Open Studio again.

## 3. See where an app is deployed

Runtime Manager → left menu **Applications** → in the list of apps, look at the **Target type** column (e.g. CloudHub 2.0) and the **space** column.

## 4. Download and unpack the standalone runtime

1. MuleSoft download page → **Mule runtime** (standalone) → version (class: `4.4.0`) → OS: **Windows** → enter your details (email) → download the ZIP (a few hundred MB).
2. **File Explorer** → right-click the ZIP → extract it.
3. Rename the folder to something short, e.g. `mule-4.4.0`, and remove any [double nesting](#tip "A folder inside a folder of the same name makes the path long. Long paths cause problems on Windows."): opening `mule-4.4.0` should show `apps`, `bin`, `conf`… straight away.

The trial runtime runs for about one month.

## 5. Check the prerequisites

Open **Command Prompt** (Start menu → type `cmd`) and type:

```bat
java -version
mvn -version
```

Each prints its version. Class results: Java 11, Maven 3.8.6. If one is missing, download and install it. [Only Java is needed to run](#tip "Maven builds projects. The runtime itself needs only a supported JDK.") the runtime.

## 6. The folders you will use

Open `mule-4.4.0` in **File Explorer**. You see these folders:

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

1. **File Explorer** → `bin` → double-click `mule.bat`. A black console window opens and prints the runtime's start-up lines; leave it open. **Ctrl+C** in that window stops it.
2. Or **Command Prompt**: `cd` into the `bin` folder, then:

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

1. **File Explorer** → `conf` → right-click `wrapper.conf` → open it in **Notepad++**.
2. Scroll to the `wrapper.java.additional.<n>=…` lines. Leave them [as they are](#tip "They are the runtime's own system settings.").
3. Under them, add your lines with unused numbers:

   ```properties
   wrapper.java.additional.20=-Dmule.env=prod
   wrapper.java.additional.21=-Dsecure.key=<your key>
   ```

4. **Ctrl+S**, then **restart the runtime** ([why](#tip "wrapper.conf is read only when the runtime starts. Saving the file changes nothing while it runs.")): **Ctrl+C** in its console window and double-click `mule.bat` again, or `mule restart`.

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

1. Start the runtime (double-click `bin\mule.bat`; its console window stays open).
2. **File Explorer**: copy the weather app JAR (from Downloads, where Day 18 exported it) and paste it into `apps`.
3. Watch `apps`. After a short while, look for the [anchor file](#tip "Written only when the deployment succeeds. A folder with no anchor file means it failed."):

   ```text
   <app-name>-anchor.txt
   ```

4. Beside it, the JAR is expanded into a folder with the app's name.
5. Open `logs` → `mule_ee.log` and `<app-name>.log` in Notepad++. A failed deployment shows its error in both (and in the console window).

## 10. The errors the class hit, in order

**Error 1**, in the app log and `mule_ee.log` (no anchor file in `apps`):

```text
Could not find configuration property value for key mule.env
```

Fix: wrapper.conf had been edited but the runtime was not restarted → restart it.

**Error 2**: the same message after the restart.

Fix: the new line used number [`18`](#tip "18 already existed in the file. Two lines with the same number: only one is kept, so yours was lost."), which was already in the file → in Notepad++ change to `20` and `21` → save → restart. Also check that a line you think is commented out [really is](#tip "In class a line looked commented but was not. Read the raw file carefully.").

**Error 3**:

```text
HTTP Listener config on port 8081 … Address already in use
```

Fix: the [same app was still running in Studio](#tip "The laptop was acting as the server, and Studio's copy already held port 8081. Each app on one machine needs its own port.") → stop it in Studio (red stop button in the **Console** tab) or use another port. The anchor file then appears in `apps`.

## 11. Test it

Here the laptop is the server. Postman address bar:

```text
http://localhost:8081/weather
```

On a real server, use its IP instead of `localhost`, e.g. `http://10.1.25.50:8081/weather`.

## 12. Undeploy

**File Explorer** → `apps` → delete `<app-name>-anchor.txt` [while the runtime is running](#tip "The anchor file itself says: delete this file while Mule is running to remove the artifact in a clean way."). The app's folder goes away soon after.

## 13. Domain project (shown, not fully built)

1. Studio → **File** → **New** → **Mule Domain Project**. It shows as a new project in **Project Explorer**.
2. Put the shared configurations in it (connector configs, HTTP Listener config).
3. Deploy it into the runtime's `domains` folder, [not `apps`](#tip "A domain only holds shared configs for apps on the same runtime. It is not a normal app.").
4. In each app: **Project Explorer** → right-click the project → **Properties** → **Mule Project** → **Domain**.

The class opened the **Domain** setting but did not finish linking an app; it went into updating modules (section 2) instead. Domains work [only on-premises](#tip "Apps must share one runtime. CloudHub 1.0, 2.0 and Runtime Fabric run each app alone, so there is no domain to read from.").
