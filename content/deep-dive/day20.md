# Day 20 Deep dive: hybrid, your servers on MuleSoft's screens, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the drawing, the registration command, the certificate error that wasn't solved, and the advice on community and troubleshooting. This page explains the topic. It shows how a server you own gets connected to Runtime Manager and why it is safe, what you should see at each step, what the class's certificate error most likely points at, and how teams run hybrid servers for real. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day20.md).

## 1. The problem in one minute

Day 19 left you with a working standalone runtime. Now picture the real version: four environments, two servers each, thirty apps. Every deployment means logging in to a server through a remote desktop, copying a JAR, and reading log files. Every restart is a ticket. Nobody can see on one screen which version of which app runs where.

Hybrid keeps those servers exactly where they are, with the apps, payloads and logs still inside your network, and adds MuleSoft's management screens on top. You deploy, start, stop and watch apps on your own servers from the same Runtime Manager that CloudHub users use.

The only new piece is the connection between the two, and that is what this lesson is about.

## 2. The idea: the agent calls out, never in

The class's first doubt was the right one: the server is in your data centre and Runtime Manager is on the internet, so how do they talk, and why is that safe?

The answer is a small piece of software inside the Mule runtime, the **Runtime Manager agent**. Registration gives it a certificate, and from then on **the agent opens the connection outward** to Runtime Manager and keeps it open. Runtime Manager sends its commands back down that same connection.

```mermaid
sequenceDiagram
  participant You
  participant RM as Runtime Manager
  participant Ag as Agent on your server
  You->>RM: Add server, copy the command
  You->>Ag: Run amc_setup in bin/
  Ag->>RM: Ask to sign a new certificate
  RM-->>Ag: Signed certificate
  Ag->>RM: Open a lasting connection on 443
  RM->>Ag: Deploy, start, stop
  Ag-->>RM: Status of server and apps
```

What follows from it:

- **No inbound firewall hole.** MuleSoft documents that all agent connections are **outbound**: a long-lived WebSocket over HTTPS on port 443. Your firewall only has to let the server reach a few Runtime Manager hostnames. Nobody on the internet can connect *to* your Mule server through this.
- **Both sides prove who they are.** This is the "two-way SSL" from class, also called mutual TLS. The agent checks that it is really talking to Runtime Manager, and Runtime Manager checks the agent's certificate, which it signed at registration. A copy of the traffic is useless to anyone in between.
- **Anything that opens HTTPS in the middle breaks it.** Many companies run proxies or security tools that decrypt HTTPS to inspect it. To the agent, that looks exactly like an attacker, because it is technically a man in the middle. MuleSoft's docs say plainly not to enable TLS decryption or deep packet inspection for these connections.
- **The certificate has an expiry date.** The agent's key pair is valid for **two years**. When it expires, the server shows **Disconnected** and its apps show **Unknown** in Runtime Manager, although they keep running. MuleSoft provides a renewal tool, and the expiry date is shown on the server's dashboard.
- **The control plane is still not in the request path.** Consumers call your server directly, as on Day 19. If the connection to Runtime Manager drops, apps keep serving; you only lose remote control until it returns.

## 3. Build it, with a check after each step

The class used Day 19's runtime on the instructor's laptop ([super-detailed §4](../super-detailed-notes/day20.md#4-connecting-the-runtime-to-the-control-plane)). Here is the same path with what to check.

### Step 0: before you start

- **Enterprise runtime, current licence.** Registration needs Mule Enterprise Edition (not Mule Kernel) with a licence that hasn't expired.
- **Outbound HTTPS works, untouched.** From the server, `runtime-manager.anypoint.mulesoft.com` must be reachable on 443, with no TLS inspection in between (On Linux shows how to check both).
- **The right environment is selected** in Runtime Manager. A server registers into the environment you are in when you click Add Server. Register a Prod server while looking at Sandbox and it lands in Sandbox.
- **The server isn't registered anywhere else.** If it was, delete it in the other Runtime Manager first.

### Step 1: add the server

Runtime Manager → **Servers** → **Add Server**. Give it a name of up to 60 characters (letters, digits, periods, hyphens, underscores), unique in the environment. A name that says where it is helps later: `dev-mumbai-mule01`.

**You should see:** a command to copy, containing your server name and a **registration token**. Treat the token like a password: it lets a machine join your environment, which is why the class notes don't reproduce it.

### Step 2: run the command on the server

Open a terminal in the runtime's `bin/` folder and paste the command (it starts with `./amc_setup`; on Windows the class had to drop the `./`).

**You should see:** a line saying the agent was configured successfully. In Runtime Manager the server appears with status **Created**. The agent's keystore and settings now sit in the runtime's `conf/` folder.

### Step 3: start (or restart) the runtime

If the runtime was already running when you ran the command, restart it so the agent connects.

**You should see:** the server's status turns **Running**, and its page now offers start, stop and restart. Status **Created** that never changes means the agent registered but can't hold its connection (§4).

### Step 4: deploy to it

Deploy Application → target: your server (or a server group) → upload the JAR → properties such as `mule.env` and the key → Deploy. Runtime Manager sends the JAR down the agent's connection, the agent puts it into the runtime, and the runtime deploys it exactly as on Day 19.

**You should see:** in Runtime Manager the app with your server's name as its target and a green running status; on the server, the app's folder and its anchor file in `apps/`, and a new log in `logs/`.

### Step 5: operate it

Stop, start, restart and redeploy now work from Runtime Manager. The log files still live on the server under `logs/`; what Runtime Manager can show of them, and for how long, depends on your subscription and monitoring setup, so check before you rely on it.

## 4. The class's certificate error, read as a clue

The registration printed that the certificate provided by Anypoint was not valid and that you were "probably a victim of a man-in-the-middle attack", plus `java.security.SignatureException: Signature does not match` ([super-detailed §5](../super-detailed-notes/day20.md#5-live-attempt--certificate-error-unresolved)). The class tried deleting and re-adding the server, a fresh runtime folder, a newer runtime (4.8.1), and checked that Java 11 was supported. The error stayed, and the session ended without a cause.

That was a good method: change one thing, retry, check the docs. The one thing it didn't test was **the network path**. The message says, in plain words, that the certificate arriving at the agent was not the one Anypoint sent. The most common reason for that is something in between that re-signs HTTPS traffic:

- a company or home **proxy** that inspects HTTPS;
- **antivirus or "web protection"** software on the laptop that scans HTTPS (common on Windows machines);
- a VPN client with traffic inspection.

You can check this yourself: ask for Runtime Manager's certificate from the same machine and read who issued it. If the issuer is your antivirus or proxy rather than a public certificate authority, you've found it (the command is in On Linux). The fix is to exempt the Runtime Manager hostnames from inspection, or register from a machine without it.

We can't know what the instructor's laptop had, so treat this as the first thing to check, not a proven cause. Two other things matter when you retry:

- **Clean up before re-registering.** MuleSoft's procedure is: delete the server in Runtime Manager, then delete the agent's files from `conf/` (`mule-agent.yml` and `mule-agent.jks`), then run the new command. Leftovers from a failed attempt can make the next one fail in new ways.
- **Stop the runtime first.** The class's retry hit `Unable to delete file … being used by another process`. A running runtime holds its files open (Windows refuses to delete open files), so stop it, register, then start it.

## 5. The doubts you will have

### 5.1 Does hybrid send my payloads to MuleSoft?

No. Requests go from consumers to your server and to your backends; the agent's connection carries management commands, status and the JARs you deploy. Logs and metrics leave your network only if you set up a monitoring or log-forwarding feature that sends them. That is why regulated companies can use hybrid.

### 5.2 Is this the same as CloudHub, just on my hardware?

The screens are the same; the work isn't. You still install, patch, size and back up the servers, run the load balancer, and plan disaster recovery, as on Day 19. Hybrid removes the "log in to every server" part, not the "own the servers" part.

### 5.3 What are server groups and clusters?

Two ways to put several registered servers behind one deployment target:

- A **server group** is a set of servers that receive the same apps together. Deploy once, and every server in the group gets the app. Put a load balancer in front for HA.
- A **cluster** goes further: its runtimes also coordinate with each other at runtime, so things like a polling source or a scheduler run on only one node at a time instead of on every server.

### 5.4 Can I deploy a domain project from Runtime Manager?

No. MuleSoft states domain projects can't be installed through Runtime Manager. On a hybrid server you copy the domain into its `domains/` folder yourself, then deploy the apps from Runtime Manager ([Day 19 Deep dive §5](../deep-dive/day19.md#5-domain-projects-shared-configuration-and-its-price)).

### 5.5 Can I still copy JARs into `apps/` by hand on a registered server?

The runtime will deploy them, as on Day 19. But then two people (or a pipeline and a person) manage the same server in two ways, and nobody's picture is complete. Choose one way per server, and on hybrid servers that should be Runtime Manager or a pipeline that uses it.

### 5.6 Who does all this in a real company?

Registering servers, opening firewalls and renewing certificates is platform or DevOps work. Developers usually get start/stop/deploy rights in lower environments; production is limited to production support. If you get the chance to register a server yourself, take it: few developers have done it, and it shows in interviews.

## 6. When it breaks

**The certificate "is not valid … man-in-the-middle attack" during `amc_setup`**
- *Why:* Most often, something between the server and Anypoint inspects HTTPS and re-signs it
- *Fix:* Check the certificate's issuer from the server; exempt the Runtime Manager hosts from inspection or register from another network

**The server stays at Created and never shows Running**
- *Why:* The runtime wasn't restarted after registration, or the agent can't keep its outbound connection
- *Fix:* Restart the runtime; read `logs/mule_agent.log`; check outbound 443 and proxies

**The server was Running for months and is now Disconnected; apps show Unknown**
- *Why:* The connection dropped (network, proxy idle timeout) or the agent certificate expired after two years
- *Fix:* Check the certificate expiry date on the server's dashboard and renew it with MuleSoft's tool; ask the network team to disable idle timeouts for these hosts

**`Unable to delete file … being used by another process` while retrying**
- *Why:* The runtime is still running and holds the agent's files
- *Fix:* Stop the runtime, clean up, register, start

**The copied command fails at once with `'.' is not recognized…`**
- *Why:* The command was written for Linux and macOS; Windows' Command Prompt doesn't understand `./`
- *Fix:* Remove `./` on Windows; on Linux run it as copied

**The app deploys from Runtime Manager but fails with `Could not find configuration property value for key mule.env`**
- *Why:* The key is missing from the deployment's Properties and from the server's `wrapper.conf`
- *Fix:* Add it in the deployment's Properties, or on the server for every app there

## 7. How real projects do it

### Registration is part of building the server

The platform team's server build script (Ansible, Terraform or similar) unpacks the runtime, installs the licence, writes `wrapper.conf`, runs `amc_setup` with a token from a secret store, and starts the service. A rebuilt server rejoins without anyone copying commands.

### One environment per server

A server registers into one environment, so Dev, UAT and Prod servers stay apart in Runtime Manager just as CloudHub environments do. Each environment gets its own server group, and HA comes from two or more servers in the group behind a load balancer.

### Network rules written down

The firewall team allows outbound 443 to the Runtime Manager hostnames for your control plane (the docs list them per region), with TLS inspection off and idle timeouts disabled for them. If outbound traffic must go through a proxy, the agent's proxy settings go in `conf/mule-agent.yml` or `conf/wrapper.conf`.

### Certificates on a calendar

Two-year agent certificates expire quietly. Teams record the expiry date of every server and renew well before it, instead of finding out from a "Disconnected" alert.

### Deploying from the pipeline

The Mule Maven plugin can deploy to registered servers, server groups and clusters, so the same pipeline style used for CloudHub works for hybrid ([Day 55](../super-detailed-notes/day55.md)).

## 8. Getting unstuck: a habit to build

The class ended with advice on community and troubleshooting ([super-detailed §9](../super-detailed-notes/day20.md#9-how-to-troubleshoot)). The certificate error is a good example of how to practise it:

1. **Read the whole message, and take it literally.** "The certificate is not valid … man-in-the-middle" is a statement about the network, not about Java versions.
2. **Search the exact text in quotes**, and add your product and version: MuleSoft's documentation, the Help Center knowledge base, and community answers often name the cause in one line.
3. **List what you changed and what happened**, one change at a time. It stops you repeating attempts, and it is exactly what a colleague or a support case will ask for.
4. **Make the smallest test that fails.** For this error, that's one `openssl` command (On Linux), not a whole registration.

## 9. Interview corner

These go beyond the six questions in the super-detailed notes:

1. **Which side opens the connection between a hybrid server and Runtime Manager?** The agent, outbound, over WebSocket on HTTPS port 443. No inbound port has to be opened.
2. **Why must TLS inspection be turned off for the agent's traffic?** The connection is mutual TLS; a proxy that re-signs it looks like a man-in-the-middle, and the agent refuses it.
3. **A hybrid server shows Disconnected and its apps Unknown. Are the APIs down?** Not necessarily. The apps usually keep running; Runtime Manager just can't reach the agent. Check the network path and the agent certificate's expiry.
4. **How long is the agent certificate valid, and what then?** Two years. Then the connection ends and it must be renewed with MuleSoft's renewal tool.
5. **Server group vs cluster?** A group deploys the same apps to several servers; a cluster's runtimes also coordinate at runtime, for example so a scheduler runs on one node only.
6. **How do you re-register a server that was registered before?** Delete it in Runtime Manager, delete `mule-agent.yml` and `mule-agent.jks` from `conf/`, then run the new `amc_setup` command.
7. **Can you deploy a domain project to a hybrid server from Runtime Manager?** No; copy it to the server's `domains/` folder yourself.

## 10. Try it yourself

1. **Look for a man in the middle.** On your laptop, run the `openssl` command from On Linux against `runtime-manager.anypoint.mulesoft.com`. *Expected:* the issuer is a public certificate authority. If it names your antivirus, proxy or company, registration from that machine will likely fail the way it did in class.
2. **Register your Day 19 runtime.** In your trial account, select the Sandbox environment, add a server, run the command in `bin/` and restart the runtime. *Expected:* status goes from Created to Running, and stop/start options appear.
3. **Deploy and watch both ends.** Deploy the weather app to that server from Runtime Manager while running `tail -f` on its `mule_ee.log`. *Expected:* the log shows the deployment arriving although you copied nothing, and an anchor file appears in `apps/`.

## 11. Where to read more

- The class's hybrid drawing and the four steps: [super-detailed §3](../super-detailed-notes/day20.md#3-the-hybrid-model) and [§4](../super-detailed-notes/day20.md#4-connecting-the-runtime-to-the-control-plane).
- The certificate error exactly as it appeared: [super-detailed §5](../super-detailed-notes/day20.md#5-live-attempt--certificate-error-unresolved).
- Deploying to a registered server and who may stop apps: [super-detailed §6](../super-detailed-notes/day20.md#6-deploying-to-a-hybrid-server-once-registered).
- The runtime underneath, folders and `wrapper.conf`: [Day 19 Deep dive](../deep-dive/day19.md).
- Where hybrid sits among the models: [Day 17 Deep dive §3](../deep-dive/day17.md#3-the-models-side-by-side).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Running the registration command:** paste it as Runtime Manager gives it, from `$MULE_HOME/bin`; the leading `./` is correct on Linux. Run it as the user that owns the runtime, so the files it writes in `conf/` belong to that user:

  ```bash
  cd "$MULE_HOME/bin"
  sudo -u mule ./amc_setup …        # the rest exactly as copied
  sudo -u mule ./mule restart
  ```

- **Checking the network path:** test that the server reaches Runtime Manager (any `HTTP/…` status line means it does), then read who issued the certificate it receives:

  ```bash
  curl -sI https://runtime-manager.anypoint.mulesoft.com | head -1
  openssl s_client -connect runtime-manager.anypoint.mulesoft.com:443 \
    -servername runtime-manager.anypoint.mulesoft.com </dev/null 2>/dev/null \
    | openssl x509 -noout -issuer
  ```

- **Cleaning up for a new registration:** `$MULE_HOME/bin/mule stop`, then `rm $MULE_HOME/conf/mule-agent.yml $MULE_HOME/conf/mule-agent.jks` (after deleting the server in Runtime Manager), then register again.
- **Agent log:** `tail -f $MULE_HOME/logs/mule_agent.log` shows connection attempts and failures.
- **No "file in use" errors:** Linux lets you delete open files, so that Windows error doesn't appear, but stop the runtime anyway before re-registering, so the old agent isn't still running with its old certificate.
