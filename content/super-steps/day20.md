# Day 20 Super steps: registering a hybrid server in Runtime Manager

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are

Today uses Runtime Manager in the browser and a Command Prompt on the machine with the runtime. Studio is not used.

- **Runtime Manager:** opened from Anypoint Platform's **menu (☰)** at the top left. The **environment** (Design or Sandbox on the trial account) is in the top bar. The **left menu** has **Applications**, **Servers** and **Load Balancers**. The **Servers** page has the **Add server** button and lists your servers with their status.
- **Command Prompt:** opened in the runtime's `bin` folder (the Day 19 folder, e.g. `mule-4.4.0\bin`). The registration command prints its progress there.
- **File Explorer:** the runtime folder, for `conf` (agent files) and `logs`.

## 1. Add the server in Runtime Manager

Use the standalone runtime from Day 19 (the class used the instructor's local runtime).

1. Anypoint Platform → **menu (☰)** → **Runtime Manager** → check the [environment](#tip "A server registers into the environment you are in when you click Add Server.") in the top bar.
2. Left menu → **Servers** → **Add server** button.
3. A box asks for the server name: `mule4`.
4. Runtime Manager shows a command with a [registration token](#tip "Treat it like a password: it lets a machine join your environment. The class token is not reproduced here.") → copy it (select it all, **Ctrl+C**).

## 2. Run the command in the runtime's bin folder

1. Open a Command Prompt in the runtime's `bin` folder:

   ```bat
   cd <mule-runtime-folder>\bin
   ```

2. Paste the copied command (right-click in the window, or **Ctrl+V**), but [remove the leading `./`](#tip "The copied command is written for Linux and macOS. Windows Command Prompt does not understand ./ so the class had to drop it.") before pressing **Enter**:

   ```bat
   amc_setup <rest of the command exactly as copied, with your <registration-token>>
   ```

   On Linux, run it as copied (from the deep dive):

   ```bash
   cd "$MULE_HOME/bin"
   ./amc_setup …        # the rest exactly as copied
   ```

3. Lines scroll in the window as it installs the [Runtime Agent](#tip "The piece inside the Mule runtime that connects it to the control plane, using two-way SSL.") in the runtime.

## 3. Start the runtime

1. In the same `bin` folder, start the runtime as on Day 19:

   ```bat
   mule.bat
   ```

   The runtime's start-up lines print in the window; leave it open.

2. Expected when it works: Runtime Manager → left menu **Servers** → `mule4` shows **Running**, with start / stop / restart options.

## 4. What happened in class: the certificate error

The registration command printed, in the Command Prompt:

```text
… going to create a keystore and request …
The certificate provided by the Anypoint Management Center is not valid.
Probably you are a victim of a man-in-the-middle attack. Contact support.
```

The screen also showed `java.security.SignatureException: Signature does not match`.

In Runtime Manager → **Servers**, the server showed [**Created**](#tip "The server was created but the agent never connected, so only Delete was offered, no start or stop."), with only a **Delete** option.

## 5. What the class tried (in order)

1. Runtime Manager → **Servers** → click the server → **Delete** → **Add server** again → copy and run the new command again.
2. A retry hit [`Unable to delete file … being used by another process`](#tip "A running runtime holds its files open and Windows will not delete open files. Stop the runtime before registering again.") in the Command Prompt.
3. Used a fresh runtime folder (unpacked the ZIP again) → registered again.
4. Downloaded the latest runtime **4.8.1** (the class had 4.4.0) → server created, same error.
5. MuleSoft docs (browser) → Java compatibility for Mule 4.8 → supports **Java 8, 11 and 17**. The machine had Java 11 (`java -version`), so [not the cause](#tip "Checking the docs ruled Java out instead of guessing.").

The error was not solved in this session.

## 6. Retry checklist (from the deep dive, not done in class)

The deep dive points at the [network path](#tip "The message says the certificate that reached the agent is not the one Anypoint sent. A proxy, antivirus HTTPS scanning or a VPN that opens HTTPS can cause this.") as the first suspect. Before registering again:

1. Runtime Manager → **Servers** → the server → **Delete**.
2. Stop the runtime (**Ctrl+C** in its window, or `mule stop`).
3. **File Explorer** → the runtime's `conf` folder → delete the agent's files `mule-agent.yml` and `mule-agent.jks` ([why](#tip "Leftovers from a failed attempt can make the next one fail in new ways.")).
4. **Add server** again → run the new command → start the runtime.

On Linux, the deep dive gives these checks:

```bash
$MULE_HOME/bin/mule stop
rm $MULE_HOME/conf/mule-agent.yml $MULE_HOME/conf/mule-agent.jks

curl -sI https://runtime-manager.anypoint.mulesoft.com | head -1
openssl s_client -connect runtime-manager.anypoint.mulesoft.com:443 \
  -servername runtime-manager.anypoint.mulesoft.com </dev/null 2>/dev/null \
  | openssl x509 -noout -issuer

tail -f $MULE_HOME/logs/mule_agent.log
```

Expected: the [issuer](#tip "If it names your antivirus, proxy or company instead of a public certificate authority, something on the path re-signs HTTPS.") is a public certificate authority.

## 7. Deploy to the hybrid server (explained, not done)

The server never reached Running, so this was only explained:

1. Runtime Manager → left menu **Applications** → **Deploy application** button (the same form as Day 18).
2. **Deployment target** dropdown → **Hybrid** → pick the registered server (instead of CloudHub 2.0).
3. Upload the JAR → properties → **Deploy**.
4. Expected: the application list shows the hybrid server name as the target, and the status.
5. Click the app: **Logs**, and **Stop / Start / Restart / Delete** from Runtime Manager.

Who gets these options: [depends on the environment](#tip "Developers often get them in Dev, Test and sometimes UAT. In Prod and DR only the responsible teams, such as production support.").

## 8. Community and troubleshooting

Shown and explained, nothing to build:

1. **MuleSoft Meetup groups** (browser) → by region and city (Asia → India → Ahmedabad, Bangalore, Goa, …) → join, register and attend are [free](#tip "Online and offline events; experienced people attend and ask good questions.").
2. MuleSoft **Help Center** → search box → type the error text (example: `port binding error`) → read the answers, or post your own question.

The troubleshooting order from class:

```text
1. Read the error properly; check what it's connected to.
2. If not solved: copy the error and search Google / MuleSoft documentation / Help Center.
3. Apply the steps suggested in the answers.
4. If still not solved: post your question in the community.
5. Then ask colleagues who may have faced it.
```

Ask a colleague [last](#tip "Going to a colleague before trying yourself keeps increasing your dependency.").
