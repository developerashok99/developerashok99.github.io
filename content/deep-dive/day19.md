# Day 19 Deep dive: running Mule on your own server, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the download page, each folder of the runtime, and the three errors met while deploying. This page explains the topic. It shows how a standalone runtime behaves (what it reads at start-up, what it watches, what proves a deployment worked), why each of the class's errors happened, and how a real server is set up so they don't. The class used Windows and `mule.bat`; the commands here are for Linux, and the differences are collected in **On Linux** at the bottom. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day19.md).

## 1. The problem in one minute

On CloudHub you upload a JAR and a web page does the rest. On your own server there is no web page. You are the platform:

- you install the runtime and the Java it needs;
- you start it, and make sure it starts again after the server reboots;
- you give it `mule.env` and the secure key, because there is no Properties tab;
- you deploy by copying a file, and you decide from a log and a marker file whether that worked;
- you make sure two apps don't fight over the same port.

Every error the class hit was one of these jobs done halfway: a property added but not loaded, a property line silently overwritten, and a port already taken. Once you know how the runtime reads its files, each of them is a two-minute fix.

## 2. The idea: a long-running server that watches folders

A standalone Mule runtime is a Java process that you start once and that then runs for weeks. At start-up it reads its own settings and deploys whatever it finds. After that it keeps watching the `apps/` folder and reacts to files appearing or disappearing.

```mermaid
flowchart TD
  Start["bin/mule start"] --> Conf["Reads conf/wrapper.conf"]
  Conf --> Dom["Deploys domains/ first"]
  Dom --> Apps["Deploys apps/"]
  Apps --> Watch["Keeps watching apps/"]
  Watch --> Drop["You copy in a JAR"]
  Drop --> Anchor["Anchor file appears"]
```

What follows from it:

- **`wrapper.conf` is read once, when the runtime starts.** It holds the Java start-up options, including your `-Dmule.env=…`. Saving the file changes nothing in a running runtime; only a restart loads it. That was the class's first error ([super-detailed §9.2](../super-detailed-notes/day19.md#92-error-1--missing-property)).
- **A JAR already in `apps/` is deployed when the runtime starts.** The notes say that dropping a JAR before the runtime runs "does nothing". More precisely, nothing happens *yet*; the runtime deploys it at start-up. That's also why, after each restart in class, the failed app was retried on its own.
- **Domains come before apps.** Everything in `domains/` is deployed first, so apps that depend on a domain find it ready (§5).
- **The anchor file is the truth.** When an app deploys successfully, the runtime writes `<app-name>-anchor.txt` into `apps/`. An app folder without its anchor file means a failed deployment. Deleting the anchor file while the runtime runs undeploys the app cleanly.
- **The JAR doesn't stay.** The runtime unpacks it into a folder with the app's name and removes the original `.jar`. Don't be surprised when your file "disappears"; look for the folder and the anchor.

## 3. Build it, with a check after each step

### Step 1: Java, and the right package

The runtime needs a supported **JDK** on the server; Maven is only for *building* projects, not for running the runtime (the class checked both, but only Java matters here). Which Java depends on the Mule version: 4.6 to 4.8 support Java 8, 11 and 17; **4.9 and later support only Java 17**.

```bash
java -version
```

MuleSoft offers two downloads. The **Enterprise Edition** (`mule-enterprise-standalone-*.zip`) is what companies run, and on a laptop it starts with a time-limited trial licence that isn't meant for production. **Mule Kernel** (`mule-standalone-*.zip`) is the open-source edition; it can't take an Enterprise licence and lacks Enterprise features, so stay with Enterprise to match class.

**You should see:** a Java version your Mule version supports.

### Step 2: unpack to a short path, and name it

```bash
sudo mkdir -p /opt/mule
sudo unzip mule-enterprise-standalone-4.*.zip -d /opt/mule
export MULE_HOME=/opt/mule/mule-enterprise-standalone-4.x.y   # the folder unzip created
ls "$MULE_HOME"
```

**You should see:** `apps  bin  conf  domains  lib  logs  policies  services` and a few more. MuleSoft's documentation calls this folder `$MULE_HOME`, and so does this page. Keep the path short and free of spaces, as the class advised.

### Step 3: start it and watch it come up

```bash
$MULE_HOME/bin/mule console     # in the foreground: you see the log, Ctrl+C stops it
# or
$MULE_HOME/bin/mule start       # in the background
$MULE_HOME/bin/mule status
tail -f $MULE_HOME/logs/mule_ee.log
```

`console` is the Linux equivalent of double-clicking `mule.bat` in class: handy for learning, but it stops when you close the terminal. On a server you use `start`, `stop`, `restart` and `status`.

**You should see:** the log ends with a summary box listing the `default` domain and each app with the status **DEPLOYED**. On an empty runtime, only the domain.

### Step 4: give it the environment and the key

There are two ways, and both create **Java system properties** for the runtime's JVM.

On the start command, for a quick test:

```bash
read -rs KEY
$MULE_HOME/bin/mule start -M-Dmule.env=prod -M-Dsecure.key="$KEY"
```

In `conf/wrapper.conf`, so they survive restarts:

```properties
wrapper.java.additional.20=-Dmule.env=prod
wrapper.java.additional.21=-Dsecure.key=the-prod-key
```

The rules, and why each one exists:

- **`-D` is required** because each line is literally an extra argument added to the `java` command line; `-Dname=value` is how Java defines a system property.
- **Each number must be unused.** The file is a list of key–value pairs, and `wrapper.java.additional.18` is the key. Two lines with the same key don't add up; one of them is lost. That was the class's second error: the new line reused 18, which the file already had ([super-detailed §9.3](../super-detailed-notes/day19.md#93-error-2--still-missing-after-restart)).
- **Mind the gaps.** The class suggested jumping to safe numbers like 50 and 51. MuleSoft's docs also use high numbers, but they add that `wrapper.ignore_sequence_gaps` must be set to true for numbers outside the normal sequence; otherwise the wrapper may stop reading at the first gap and skip yours. Check the file before you choose:

```bash
grep -n 'ignore_sequence_gaps' $MULE_HOME/conf/wrapper.conf
grep -n '^wrapper.java.additional' $MULE_HOME/conf/wrapper.conf | tail -3
```

If the setting is there and `TRUE`, high numbers are fine. If not, use the next numbers after the highest one in use.

- **Restart after every edit:** `$MULE_HOME/bin/mule restart`.
- **Protect the file.** The key now sits in plain text: `chmod 600 $MULE_HOME/conf/wrapper.conf`, owned by the user that runs Mule ([Day 14 Deep dive §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)).

**You should see:** after the restart, `ps -ef | grep -- '-Dmule.env'` shows the property on the Java command line. (It also shows the key to anyone who can run `ps` on the server, which is one more reason real servers limit who can log in.)

### Step 5: deploy

```bash
cp target/weather-app-1.0.0-mule-application.jar $MULE_HOME/apps/
ls $MULE_HOME/apps/
tail -f $MULE_HOME/logs/weather-app-1.0.0-mule-application.log
```

**You should see:** within a few seconds the JAR is replaced by a folder of the same name, and then `weather-app-1.0.0-mule-application-anchor.txt` appears. The app's own log and `mule_ee.log` both say it deployed.

The app's name on the runtime is the JAR's file name without `.jar`, version and all. Many teams rename the file to something stable (`weather-app.jar`) before copying, so the folder, the log and the anchor keep the same name from release to release.

### Step 6: test, redeploy, undeploy

```bash
curl -s "http://localhost:8081/weather?city=Mumbai"     # use your app's real path
```

- **Redeploy:** copy a new JAR with the **same file name** into `apps/`. The runtime undeploys the old version and deploys the new one.
- **Undeploy:** `rm $MULE_HOME/apps/<app-name>-anchor.txt`. The runtime removes the app cleanly.

**You should see:** the same response as in Studio. From another machine, use the server's address instead of `localhost`, and make sure the server's firewall allows the port.

## 4. What the logs are for

- **`logs/mule_ee.log`** is the runtime's own log: start-up, shutdown, the deployment summary, and every deployment failure.
- **`logs/<app-name>.log`** is one log per app: your Logger output and that app's errors.
- A domain gets its own log too.

When a deployment fails, the reason is in both the app's log and `mule_ee.log`. The app's `log4j2.xml` decides the file's size and rotation (for example, roll over at 100 MB and keep 10 files). On a server that runs for months, rotation is what stops logs from filling the disk.

## 5. Domain projects: shared configuration, and its price

### What a domain really is

A **domain** is a special project that holds **global configurations** (connector configs, a shared HTTP Listener config, shared properties) and no flows. Apps on the **same runtime** that are linked to it can use those configurations by name, as if they were their own. The class's DB-password example is the classic use: change it once in the domain, not in five apps.

The other classic use answers the class's third error. Normally two apps on one runtime can't both listen on port 8081. If they share **one HTTP Listener config from a domain**, they can: the domain opens the port once, and each app's listener just uses its own path (`/weather`, `/orders`). That's how some teams run many small APIs on one port.

### How the link works

- The domain is built like an app and deployed to **`domains/`**, not `apps/`. At start-up the runtime deploys domains first.
- An app declares its domain in `pom.xml`: a dependency on the domain project with `<classifier>mule-domain</classifier>` and `<scope>provided</scope>`. Studio adds this when you pick the domain in the app's properties ([super-detailed §7.3](../super-detailed-notes/day19.md#73-facts)). `provided` means "the runtime will supply this; don't pack it into my JAR".
- An app can belong to only one domain. Without one, it uses `default`.
- If the domain isn't deployed (or is still deploying), its apps fail to start.

### Where domains work

Only on **standalone runtimes you run yourself**. MuleSoft states that domains can only be deployed when Mule runs on-premises, and that domain projects can't be installed through Runtime Manager. So:

- not on CloudHub 1.0 or 2.0, and not on Runtime Fabric, where each app runs alone in its worker or container;
- on hybrid servers they work, but you copy the domain into the server's `domains/` folder yourself.

The simple and detailed notes for this day call domains "on-premises/RTF only" in their folder maps. That contradicts the class and the docs: **Runtime Fabric doesn't support domains**.

### The price

A domain couples apps together. A change to the domain affects every app linked to it, so it needs testing with all of them. And an app that depends on a domain can't move to CloudHub or RTF without first getting its own copies of the configurations. Many teams that plan to move to the cloud avoid domains for that reason, and share configuration through property files and templates instead.

## 6. The doubts you will have

### 6.1 Why does editing `wrapper.conf` need a restart, when redeploying an app re-reads its own property files?

Because they belong to different things. Your YAML files belong to the **app** and are read each time the app deploys. `wrapper.conf` belongs to the **runtime's JVM** and becomes Java start-up arguments; a running JVM can't receive new start-up arguments. So: app files → redeploy the app; `wrapper.conf` → restart the runtime, which redeploys every app on it.

### 6.2 One runtime with many apps, or many runtimes?

One runtime shares one JVM heap among all its apps, so one memory-hungry app can starve the others, and a restart touches all of them. Several runtimes on one server isolate groups of apps, but each needs its own folder, its own memory and its own set of ports. Teams usually group apps by importance or by team. The runtime's memory is set in `wrapper.conf` too, as the class mentioned. The Java Service Wrapper that reads this file uses `wrapper.java.initmemory` and `wrapper.java.maxmemory` for the heap, so look for those lines. The heap must fit inside the server's RAM with room for the operating system.

### 6.3 How is this different from a CloudHub worker?

A worker runs one app and has a fixed size you bought in vCores. A standalone runtime runs as many apps as its JVM can hold, on whatever machine you give it. You gain flexibility and lose isolation.

### 6.4 Do I deploy with Maven on a server?

Not to a plain standalone runtime: there is nothing to receive the upload. Pipelines build the JAR with Maven, then copy it to the server (`scp` or a deployment tool) into `apps/`. Once the server is registered with Runtime Manager (hybrid, Day 20), the Mule Maven plugin can deploy to it.

### 6.5 The app folder is there but there's no anchor file. What now?

The deployment failed. Open the app's log or `mule_ee.log`, search for the first ERROR, fix the cause, and copy the JAR in again. The runtime retries the app on every start until it succeeds or you remove it.

### 6.6 The class worked through a remote desktop. Is that normal?

Yes. Production servers sit inside the company network, and you reach them through a jump server, VPN or remote desktop, with access approved per server. On Linux servers that usually means `ssh` through a bastion host, and often `sudo -u mule` to act as the user that owns the runtime.

## 7. When it breaks

**`Could not find configuration property value for key mule.env`**
- *Why:* The runtime wasn't restarted after editing `wrapper.conf`, or the line has a duplicate number, sits after an ignored gap, or is commented out
- *Fix:* Check the line with `grep`, fix the number, restart; confirm with `ps -ef | grep -- '-Dmule.env'`

**The property line is in the file, the runtime was restarted, and it still isn't seen**
- *Why:* Another line uses the same `wrapper.java.additional.<n>` number, so only one survives (the class's second error)
- *Fix:* Give every line its own number; list them with `grep -n '^wrapper.java.additional' conf/wrapper.conf`

**`Address already in use` for the HTTP Listener on port 8081**
- *Why:* Something else holds the port: another app on the same runtime, the same app still running in Studio (the class's case), or any other program
- *Fix:* Find it with `ss -ltnp | grep ':8081'`; stop it, give this app another port in its property file, or share one listener config through a domain

**An app folder with no anchor file**
- *Why:* The deployment failed
- *Fix:* Read the first ERROR in the app's log and in `mule_ee.log`

**The runtime won't start, or stops at once**
- *Why:* Often a Java version the Mule version doesn't support, or an expired trial licence
- *Fix:* Check `java -version` against the supported list, and read the end of `mule_ee.log`

**`mule_ee.log` is missing or not updated**
- *Why:* The user running Mule can't write to `logs/` (common after unpacking with `sudo` and starting as yourself)
- *Fix:* Give the folder to the user that runs Mule: `sudo chown -R mule:mule $MULE_HOME`

**The app works on the server but not from another machine**
- *Why:* The server's firewall blocks the port, or the listener's host is `localhost` instead of `0.0.0.0`
- *Fix:* Open the port in the firewall and use host `0.0.0.0`

**Studio stops responding**
- *Why:* Studio is a Java program; a stuck JVM keeps its window frozen
- *Fix:* Find and end the process (`pgrep -af -i anypoint`, then `kill <pid>`), then start Studio again. The class did the same with Task Manager by ending the OpenJDK process

## 8. How real projects do it

### A dedicated user, not root

The runtime runs as its own user (often `mule`) that owns `$MULE_HOME`. It never runs as root: an app bug then can't touch the rest of the server. A side effect: ports below 1024 (80, 443) need root, so the app listens on 8081 and a load balancer or reverse proxy in front takes the public 443.

### Started by the operating system

MuleSoft documents installing the runtime as a Unix daemon with `bin/mule install`, then starting it with `bin/mule start`. Its docs note this does **not** create a systemd unit named `mule.service`. Many teams write their own unit file instead, so `systemctl` can start it at boot and restart it after a crash (see On Linux).

### Versioned folders

Teams unpack each runtime version into its own folder (`/opt/mule/mule-enterprise-standalone-4.9.x`) and point a link at the one in use (`/opt/mule/current`). Upgrading is then: unpack the new version, copy over `conf/` settings and the licence, switch the link, restart. Going back is switching the link back.

### Configuration in code, secrets kept out of it

The extra `wrapper.conf` lines, firewall rules and service files are written by a configuration tool (Ansible, Puppet, or the pipeline), not by hand on each server, so Dev, UAT and Prod match. The secure key comes from the company's secret store at deploy time, and the file holding it is readable only by the `mule` user.

### Two or more servers behind a load balancer

One server is a single point of failure, exactly as one CloudHub worker is ([Day 17 Deep dive §5](../deep-dive/day17.md#5-high-availability-and-capacity-are-different-jobs)). Production runs the same apps on at least two servers with a load balancer in front, and deploys to both. Hybrid server groups and clusters (Day 20) make that easier to manage.

## 9. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **Why does a `wrapper.conf` change need a runtime restart but a YAML change only an app redeploy?** `wrapper.conf` sets the JVM's start-up arguments; YAML files belong to the app and are read each time it deploys.
2. **Two ways to pass `mule.env` to a standalone runtime?** `-M-Dmule.env=prod` on `bin/mule start`, or `wrapper.java.additional.<n>=-Dmule.env=prod` in `conf/wrapper.conf`.
3. **What happens to a JAR you copy into `apps/`?** The runtime unpacks it into a folder, removes the JAR, deploys it, and writes `<app>-anchor.txt` on success.
4. **How can two apps on one runtime both use port 8081?** Through one shared HTTP Listener config in a domain project; each app uses its own path.
5. **Why can't a domain be used on CloudHub or Runtime Fabric?** Each app runs alone in its own worker or container, so there is no shared runtime to load a domain into. Domains also can't be installed through Runtime Manager.
6. **How do you run Mule as a service on Linux?** `bin/mule install` then `bin/mule start` as MuleSoft documents, or a systemd unit that runs `bin/mule start` and `stop` as a non-root user.
7. **An app is deployed on a server but unreachable from outside. Two things to check?** The listener host (`0.0.0.0`, not `localhost`) and the server's firewall for that port.

## 10. Try it yourself

1. **Catch the restart rule.** With the runtime running, add `wrapper.java.additional.<next>=-Dmule.env=dev` and copy in the weather app's JAR. *Expected:* no anchor file and `Could not find configuration property value for key mule.env` in the log. Run `bin/mule restart`. *Expected:* the anchor file appears without copying anything again, because the runtime retries the app at start-up.
2. **Cause and find a port clash.** Run the weather app in Studio, then start the standalone runtime with the same app. *Expected:* `Address already in use` in the app's log, and `ss -ltnp | grep ':8081'` names Studio's Java process. Stop the app in Studio and restart the runtime. *Expected:* the anchor file appears.
3. **Undeploy cleanly.** Delete the app's anchor file. *Expected:* within seconds the app's folder is removed and `curl` to its path no longer answers.

## 11. Where to read more

- The folder-by-folder tour from class: [super-detailed §6](../super-detailed-notes/day19.md#6-runtime-folder-structure).
- `wrapper.conf` as shown in class: [super-detailed §6.3](../super-detailed-notes/day19.md#63-confwrapperconf--runtime-properties).
- The three live errors: [super-detailed §9](../super-detailed-notes/day19.md#9-live-deployment-and-errors).
- Domain projects as taught: [super-detailed §7](../super-detailed-notes/day19.md#7-domain-projects).
- The CloudHub 2.0 problem carried over from Day 18: [super-detailed §2](../super-detailed-notes/day19.md#2-follow-up-the-cloudhub-20-binary-payload-problem), and how to debug it: [Day 18 Deep dive §5](../deep-dive/day18.md#5-when-the-cloud-app-fails-and-the-local-one-didnt).
- How properties reach each kind of runtime: [Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it).
- The same runtime, managed from Runtime Manager: [Day 20 Deep dive](../deep-dive/day20.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting and stopping:** `$MULE_HOME/bin/mule` instead of `mule.bat`. `mule console` runs in the foreground (Ctrl+C stops it); `mule start`, `stop`, `restart` and `status` run it in the background.
- **Unpacking:** `unzip` into a short path such as `/opt/mule`; folder and app names are case-sensitive.
- **Owner and permissions:** create a user for Mule and give it the folder, then protect the file with the key:

  ```bash
  sudo useradd --system --home-dir /opt/mule --shell /usr/sbin/nologin mule
  sudo chown -R mule:mule /opt/mule
  sudo -u mule chmod 600 $MULE_HOME/conf/wrapper.conf
  sudo -u mule $MULE_HOME/bin/mule start
  ```

- **Editing `wrapper.conf`:** any editor (`nano`, `vim`) instead of Notepad++; use `grep -n` to check numbers before adding lines.
- **Ports:** `ss -ltnp | grep ':8081'` shows who holds a port; `sudo ufw allow 8081/tcp` opens it on Ubuntu's firewall. Ports below 1024 need root, so keep 8081.
- **Running as a service:** MuleSoft documents `bin/mule install` then `bin/mule start`. If you prefer systemd, a minimal unit at `/etc/systemd/system/mule.service`:

  ```ini
  [Unit]
  Description=Mule runtime
  After=network-online.target

  [Service]
  Type=forking
  User=mule
  ExecStart=/opt/mule/current/bin/mule start
  ExecStop=/opt/mule/current/bin/mule stop

  [Install]
  WantedBy=multi-user.target
  ```

  Then `sudo systemctl daemon-reload && sudo systemctl enable --now mule`.
- **Logs:** `tail -f $MULE_HOME/logs/mule_ee.log` instead of opening the file in an editor.
- **A frozen Studio:** `pgrep -af -i anypoint` and `kill <pid>` instead of Task Manager.
