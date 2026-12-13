# Day 14 Deep dive: property files, environments and secrets, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every screen, file and demo error. This page explains the topic. For each step it says **why** it is needed, **what you see when it works**, and **what breaks if you skip it**. It also covers what the class didn't: Linux, a list of failures with their fixes, and how real projects do it. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day14.md).

## 1. The problem in one minute

Your weather app talks to two outside systems: the weather API and a database. In every company those systems exist several times over: a **dev** copy for developers, a **UAT** copy for testers, and the real **prod** one. They have different addresses, ports and passwords.

If you type the dev address straight into the HTTP Request configuration, the app works on your laptop. Then the same app is deployed to production and **still talks to the dev systems**, because that is what is written inside it. Nobody notices until prod data is missing or test data shows up in front of real customers.

The fix is to stop writing environment details inside the app at all. The app only says *"the weather host"*. A separate file per environment says what that means today. The same app, unchanged, is deployed everywhere; only the file it reads changes.

**Rule of thumb:** if a value would differ between dev and prod (host, port, path, user, password, API key, timeouts, retry counts), it goes in the property file. If it is the same everywhere (flow logic, DataWeave mappings, error handling), it stays in the app.

## 2. The idea that makes everything else make sense

Mule fills in `${...}` placeholders **once, while the app is starting**. It does not do it for each request. Keep that in mind and every rule on this page follows from it.

```mermaid
flowchart TD
  Start[App starts] --> Env[Read mule.env]
  Env --> File[Open config/prod.yaml]
  File --> Fill[Fill in every placeholder]
  Fill --> Ready[App deployed]
  Ready --> Req[Requests arrive]
  Req --> P["p('key') reads a value"]
```

What follows from it:

- **Changing the environment needs a restart.** The file was chosen at start-up. Editing it, or changing `mule.env`, does nothing until the app is deployed again. On a server this catches people out (Day 19 shows exactly this: [the property was added but the runtime wasn't restarted](../super-detailed-notes/day19.md#92-error-1--missing-property)).
- **A missing value stops the app from starting.** If a placeholder can't be filled, Mule refuses to deploy instead of running with a hole in it. That is a good thing: it is much better to fail loudly at deploy time than to quietly connect to the wrong database.
- **A placeholder can sit inside a file name.** `config/${mule.env}.yaml` looks strange, but since Mule fills it in before it opens the file, it simply becomes `config/prod.yaml`.

### Why two ways to read a property: `${}` and `p()`

- `${weather.host}` is **text that Mule replaces in the XML configuration** while the app starts. It is the right tool for connector and listener fields.
- `p('weather.host')` is a **DataWeave function** that looks the value up when the script runs. Its full name is `Mule::p`, which is how the slide wrote it; plain `p()` also worked in class. It works everywhere DataWeave runs, including a separate `.dwl` file, which the XML replacement never reaches.

So the class rule "`${}` doesn't work in DataWeave" is better put as: **in DataWeave, always use `p()`**. A `${}` written inside an inline script may get filled in, but not in a separate `.dwl` file, so don't rely on it.

One real difference to remember: **a typo behaves differently in the two.** A wrong key in `${...}` stops the app from deploying, so you find out at once. A wrong key in `p('...')` quietly returns `null`, and you find out later, when a request sends an empty value. If a DataWeave field is suddenly empty, check the spelling of the key first.

## 3. Build it, with a check after each step

The class did four steps ([super-detailed §4–7](../super-detailed-notes/day14.md#4-step-1--create-property-files-per-environment)). Here they are again, each with what you should see.

### Step 1: one property file per environment

Put them in `src/main/resources/config/`: `dev.yaml`, `uat.yaml`, `prod.yaml`. Every file has **the same keys**; only the values differ.

```yaml
# ---- HTTP Listener ----
http:
  listener:
    host: "0.0.0.0"
    port: "8081"
    path: "/weather"

# ---- Weather API ----
weather:
  request:
    host: "api.openweathermap.org"
    port: "80"
    path: "/data/2.5/weather"
```

Three YAML rules that the class glossed over:

1. **Indent with spaces, never Tab.** YAML does not allow tab characters for indentation. Studio's editor usually inserts spaces for you, but a plain editor (gedit, nano, vim with default settings) may insert a real tab, and the file then fails to load. In vim, `:set expandtab` fixes it.
2. **Put values in quotes.** Mule treats every property as text anyway. Quotes stop YAML from reading something like `08080`, `yes` or `on` as a number or a true/false value before Mule ever sees it.
3. **`#` starts a comment**, so use comment headings for each system. Real projects have 10–15 configurations in one file.

**You should see:** nothing yet. The files are only read once Step 2 is done.

### Step 2: the Configuration properties global element

Global Elements → Create → **Configuration properties**, with File set to `config/${mule.env}.yaml`.

**Why is it a *global* element?** The file is loaded once for the whole app, and every connector configuration reads from it. It doesn't belong to one flow, so it isn't a component inside a flow.

**Use a forward slash** in the path. Studio on Windows accepts a backslash, but on Linux, and inside the packaged app, only `/` works. Writing `/` everywhere means the app runs the same on every machine.

### Step 3: use the keys

- In connector and listener fields: `${http.listener.port}`, `${weather.request.host}`.
- In DataWeave: `p('weather.appid')`.

**You should see:** the fields now show `${...}` instead of real values. The real values exist only in the files.

### Step 4: tell Mule which environment it is

Run → Run Configurations → your Mule application → **Environment** tab → add `mule.env` = `dev`. Then Apply and Run.

**You should see:** the app reaches **DEPLOYED** in the console, and a request to `http://localhost:8081/weather` uses the values from `dev.yaml`. To prove which file loaded, put a deliberately different value in one file (for example a different listener path) and see which URL answers.

**If you press Run the old way** (right-click → Run), nothing passes `mule.env`. The app then fails to deploy with:

```text
Could not find configuration property value for key mule.env
```

Nothing is wrong with your files; Mule just wasn't told the environment. There are two fixes:

- Always start the app with your Run Configuration. The toolbar's Run button reuses the **most recent** configuration, which is listed first in its drop-down, so check it.
- Or give `mule.env` a safe **default**: Global Elements → Create → **Global Property**, name `mule.env`, value `dev`. A value passed at start-up always beats this default (see §4.2), so prod still gets `prod`, and a quick local run no longer trips over it.

```xml
<global-property name="mule.env" value="dev" />
```

## 4. The doubts you will have

### 4.1 Do these files go into Git, even prod?

Yes, the property files are part of the app and are committed, prod included. That is exactly why secrets in them must be encrypted (§6). What never goes into Git is the **encryption key**.

### 4.2 The same key is in the file and also passed at start-up. Which wins?

Mule checks these places in order, and the first one that has the key wins:

1. **Deployment properties**: set in Runtime Manager (CloudHub, Runtime Fabric) or by the deployment tool
2. **System properties**: `-D...` / `-M-D...` start-up arguments, or `wrapper.conf` on a server
3. **Environment variables** of the machine
4. **Application properties**: your property files, secure ones included
5. **Global properties**: the `<global-property>` defaults in the app

So the file is near the bottom on purpose. It holds the normal values, and anything set at deploy time can override a single value without anyone editing the file. Interviewers like this question.

### 4.3 Can both global elements point at the same file?

Yes. In class, both the Configuration properties and the Secure Properties Config read `config/${mule.env}.yaml`, which works. Many teams instead keep secrets in a separate file (`config/prod-secure.yaml`) so it is obvious which values are encrypted. Either way is fine; pick one style per project.

### 4.4 Why do I need `secure::` if the value is already marked with `![...]`?

Because **two different readers** load the file:

- The plain *Configuration properties* element reads every key and hands back exactly what is written, so `![nHk3...]` comes back as that scrambled text.
- The *Secure Properties Config* element reads the same keys, **decrypts** the `![...]` ones, and publishes them under the `secure::` name.

`${weather.appid}` asks the first reader and gets the scrambled text, which is why the API rejected it in class. `${secure::weather.appid}` asks the second reader and gets the real value. (`secure::` also works for values that aren't encrypted, so you can't break anything by using it.)

### 4.5 Can the encryption key itself sit in the property file?

No, for two reasons. First, it would defeat the point: whoever reads the file would have both the lock and the key. Second, Mule doesn't allow it: a secure property can't depend on a plain configuration property. That's why the key is always `${secure.key}`, supplied at start-up.

### 4.6 Should every environment have its own key?

Yes. If dev and prod share one key, every developer who knows the dev key can decrypt prod's passwords from Git. Give each environment its own key, and only the people who run that environment should know it.

### 4.7 Is a 16-character key like `aaaaaaaaaaaaaaaa` good enough?

AES needs a key of exactly 16, 24 or 32 bytes. That is a **length** rule, not a strength rule. A key anyone could guess is a weak key at any length. Use a random one, for example `openssl rand -base64 12`, which prints exactly 16 characters.

### 4.8 What does `mule.env` become on CloudHub, where there's no Run Configuration?

A **property** set in Runtime Manager on the app's **Properties** tab: `mule.env` = `prod`, `secure.key` = the prod key. These are deployment properties, top of the list in §4.2.

### 4.9 How do I change a key later?

Decrypt each value with the old key, encrypt it again with the new key, replace the values in the file, and change the key wherever it is supplied. Then redeploy. That's the reason to keep the number of encrypted values small (the class said 3–4 per project is typical).

## 5. When it breaks

**`Could not find configuration property value for key mule.env`**
- *Why:* Nothing passed `mule.env` (plain right-click Run, or a server not restarted after editing `wrapper.conf`)
- *Fix:* Run with your Run Configuration, add a `global-property` default, or restart the server

**The app won't deploy and the message names your file**
- *Why:* Wrong folder, wrong name, `.yml` vs `.yaml`, or wrong **case**: `mule.env=Prod` looks for `Prod.yaml`
- *Fix:* The value of `mule.env` must match the file name exactly. Linux file names are case-sensitive; a Windows laptop may hide this until you deploy

**`Could not find configuration property value for key weather.host`**
- *Why:* A typo in the key, or the key is missing from **this environment's** file
- *Fix:* Keep the same keys in every file; compare the files side by side (`diff dev.yaml prod.yaml`)

**The file fails to load with an error about indentation or parsing**
- *Why:* A Tab character, or wrong indentation
- *Fix:* Spaces only; line up child keys under their parent

**A DataWeave field arrives empty (`null`)**
- *Why:* A typo in `p('...')`: it returns `null` instead of failing
- *Fix:* Check the key's spelling

**The API rejects the key and the log shows `![...]` being sent**
- *Why:* `secure::` missing from the reference (the class's own mistake)
- *Fix:* `${secure::key}` or `p('secure::key')`

**A decryption error, or `MULE:EXPRESSION` from a `p('secure::…')` line**
- *Why:* Wrong key, or a different algorithm or mode from the one used to encrypt
- *Fix:* Key, algorithm, mode and the random-IV setting must all match what you encrypted with ([Day 15 shows this error](../super-detailed-notes/day15.md#82-what-happened))

**AES says the key length is not sufficient**
- *Why:* The AES key isn't 16, 24 or 32 bytes
- *Fix:* Use a key of the right length

**`Address already in use` on deploy**
- *Why:* Another app (often the same app still running in Studio) has port 8081
- *Fix:* Stop the other app, or use a different port in that environment's file

**`could not resolve the address`**
- *Why:* The host in this environment's file doesn't exist (the class's made-up UAT host)
- *Fix:* Get the real address from the other team, in writing


## 6. Secrets: what encryption gives you, and what it doesn't

Secure Properties uses **symmetric** encryption (AES or Blowfish): **the same key both locks and unlocks**. The class compared symmetric and asymmetric in general, but this is the part that matters here: whoever has the key and the repository can read every secret in it. So the whole security of this setup is **keeping the key away from the code**.

Encryption does **not** make the secret vanish. It moves the problem from "the password is in Git" to "the key must be kept somewhere safe". The key ends up in one of these places:

- **Studio:** inside your Run Configuration, which Studio saves as a plain file in your workspace (under `.metadata/.plugins/org.eclipse.debug.core/.launches/`). Fine for a dev key; never put the prod key in your laptop's Studio.
- **Your own server:** in `conf/wrapper.conf` or in the start command. Make the file readable only by the user that runs Mule: `chmod 600 conf/wrapper.conf`.
- **CloudHub / Runtime Fabric:** in the app's Properties in Runtime Manager, **marked as protected** so the value is hidden on screen (§8).

### Never paste a real secret into a website

The class used a web page to encrypt values. That's fine for practice values. For anything real, use MuleSoft's **Secure Properties Tool JAR** on your own machine: MuleSoft says the JAR is the only supported way to encrypt properties and doesn't support web-hosted versions. Typing a production password into someone else's web page means it has left your control.

### Random IVs: why the same password should not look the same twice

By default, the same value and key always give the same encrypted text. Someone who can read the files then can't decrypt them, but **can see** that dev and prod use the same password, because the `![...]` text is identical. Newer versions of the module can add a random starting value to each encryption (`--use-random-iv` in the tool, `useRandomIVs="true"` in the config), so the same password looks different every time. The setting must match on both sides: encrypt with it, decrypt with it.

## 7. Encrypting on Linux

You need **Java** (the tool supports OpenJDK 8, 11 and 17) and the **Secure Properties Tool JAR**, downloaded from MuleSoft's *Secure Configuration Properties* documentation page.

```bash
java -version                                  # any OpenJDK 8, 11 or 17
sudo apt install openjdk-17-jre-headless       # Ubuntu/Debian, if java is missing
```

Encrypt one value:

```bash
read -rs KEY        # type the 16-character key and press Enter; nothing is shown, nothing lands in history
java -cp secure-properties-tool.jar com.mulesoft.tools.SecurePropertiesTool \
  string encrypt AES CBC "$KEY" 'my-db-password'
```

The tool prints the encrypted text. Put it in your YAML as `password: "![the text]"`. To check it, run the same command with `decrypt` and the encrypted text. If you get your password back, the key, algorithm and mode are right, and your Secure Properties Config must use exactly the same three.

Three Linux details that bite:

1. **Single quotes around the value.** Inside double quotes bash changes `$` and `!`: a password like `pa$$word!` would be silently changed before the tool ever sees it. Single quotes pass it exactly as typed.
2. **Keep keys out of your shell history.** Typing the key on the command line saves it in `~/.bash_history`. `read -rs KEY` avoids that.
3. **The tool can't take a `#` in the value.** If a password contains `#`, check with your team before using this tool for it.

The class's own slide example used Blowfish (`string encrypt Blowfish CBC MyMuleSoftKey mahesh` gave `dTiMggBF7rw=`). The same command with `decrypt` and that text gives `mahesh` back, which is a quick way to see that the tool is working.

The tool can also encrypt a whole file: `file` mode encrypts each value, and `file-level` encrypts the entire file. That's the "bulk encryption" the class skipped. Most projects only need `string` for their few secrets.

## 8. How real projects do it

### Studio on your laptop

- *How `mule.env` and the key get in:* Run Configuration → Environment tab
- *Watch out:* Dev key only; the toolbar Run button reuses the last configuration

### Your own server (standalone runtime)

- *How `mule.env` and the key get in:* `bin/mule start -M-Dmule.env=prod -M-Dsecure.key="$KEY"`, or lines in `conf/wrapper.conf`: `wrapper.java.additional.<n>=-Dmule.env=prod`
- *Watch out:* Each `<n>` must be a number not used yet in that file (Day 19's second error), and the runtime must be **restarted** after editing it ([Day 19 §6.3](../super-detailed-notes/day19.md#63-confwrapperconf--runtime-properties))

### CloudHub 1.0

- *How `mule.env` and the key get in:* Runtime Manager → the app → **Properties** tab
- *Watch out:* To hide `secure.key` on screen, list it in `mule-artifact.json`: `"secureProperties": ["secure.key"]`

### CloudHub 2.0 / Runtime Fabric

- *How `mule.env` and the key get in:* Runtime Manager → the app → **Properties** tab
- *Watch out:* Mark the key as **protected** in the Properties tab; the `mule-artifact.json` list has no effect on CloudHub 2.0

### CI/CD pipeline (Maven deploy)

- *How `mule.env` and the key get in:* The pipeline passes them as deployment properties (`<properties>` in the Mule Maven plugin) from its own secret store
- *Watch out:* The key lives in the pipeline's secrets, never in the repository


Values set in Runtime Manager **override** the ones in your files (deployment properties are top of §4.2), which is why one change there needs no new build. The listener port is a good example of a value that changes by deployment target: on CloudHub 1.0 it must be 8081, or 8091 behind a dedicated load balancer ([Day 17 §9.5](../super-detailed-notes/day17.md#95-ports-cloudhub-10)).

## 9. Interview corner

These questions go beyond the eight in the super-detailed notes:

1. **Property precedence: if `mule.env` is in a file and also passed with `-D`, which wins?** The `-D` system property. Order: deployment, system, environment, application files, global properties.
2. **Where does the secure key live in production, and how is it hidden?** It's passed as a property at deploy time, never stored in the code. On CloudHub 1.0 it's listed under `secureProperties` in `mule-artifact.json`; on CloudHub 2.0 and RTF it's marked as protected in Runtime Manager.
3. **Is Secure Properties encryption symmetric or asymmetric, and what does that mean for you?** Symmetric: one key both encrypts and decrypts, so protecting the key is everything.
4. **What happens with a wrong key?** Decryption fails. Used in a config field, the app fails at start-up; through `p('secure::…')` in DataWeave, it fails when that line runs, as a `MULE:EXPRESSION` error.
5. **`${}` vs `p()`?** `${}` is replaced in the XML when the app starts; `p()` is a DataWeave function that reads the value when the script runs (and returns `null` for an unknown key).
6. **How do you encrypt a whole file?** The tool's `file` or `file-level` mode.
7. **Why use random IVs?** So the same secret doesn't produce the same encrypted text, which would show that two environments share a password.
8. **How would you rotate a key?** Decrypt with the old key, encrypt again with the new one, update the files and wherever the key is supplied, then redeploy.

## 10. Try it yourself

1. **See the environment switch.** Give `dev.yaml` the listener path `/weather-dev` and `uat.yaml` the path `/weather-uat`. Run once with `mule.env=dev` and once with `uat`. *Expected:* only the matching URL answers each time; the other path gets a 404, because no listener is waiting there.
2. **Break it on purpose.** Remove `mule.env` from your Run Configuration and run. *Expected:* the deploy fails with `Could not find configuration property value for key mule.env`. Then add the `global-property` default with value `dev` and run again. *Expected:* it deploys with the dev values.
3. **Round-trip a secret on Linux.** Encrypt `hello123` with AES/CBC and a 16-character key, put it in `dev.yaml` as `test: "![...]"`, and log `p('secure::test')` from a Transform. *Expected:* the log shows `hello123`. Then log `p('test')`. *Expected:* the scrambled text. That's the difference `secure::` makes.

## 11. Where to read more

- The exact screens, files and demo errors from class: [super-detailed notes for Day 14](../super-detailed-notes/day14.md).
- A wrong secure key surfacing as `MULE:EXPRESSION`: [Day 15 §8.2](../super-detailed-notes/day15.md#82-what-happened).
- Why the listener port changes on CloudHub: [Day 17 §9.5](../super-detailed-notes/day17.md#95-ports-cloudhub-10).
- Passing properties to your own server, and the errors you'll meet: [Day 19 §6.3](../super-detailed-notes/day19.md#63-confwrapperconf--runtime-properties) and [Day 19 §9](../super-detailed-notes/day19.md#9-live-deployment-and-errors).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** run `./AnypointStudio` from the folder you extracted. Menus and shortcuts (Ctrl+/ to comment) are the same.
- **Paths:** always write `config/${mule.env}.yaml` with forward slashes; a backslash works only on Windows.
- **File names are case-sensitive:** `prod.yaml` and `Prod.yaml` are different files, so `mule.env` must match exactly.
- **YAML in a plain editor:** make sure Tab inserts spaces (in vim: `:set expandtab`).
- **Encrypting values:** use the JAR in a terminal with single quotes around the value and `read -rs` for the key (§7).
- **Your own server:** `bin/mule` instead of `mule.bat`, and `chmod 600 conf/wrapper.conf` so only the Mule user can read the key (§8).
