# Day 17 Deep dive: where Mule apps run, and who looks after them, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the whiteboard, the bank and e-commerce stories, the port table. This page explains the topic. It gives you one question that sorts every deployment model, shows what each model really asks of your team, separates high availability from capacity (the class mixed them in one example), and says where the class's picture has changed since it was recorded. For the exact whiteboard, follow the links to the [super-detailed notes](../super-detailed-notes/day17.md).

## 1. The problem in one minute

Your weather app works. It runs inside Studio on your laptop, answers on `localhost:8081`, and stops the moment you close the lid. Nobody else can call it, and nobody is watching it.

To make it a real service, someone has to answer a set of boring but serious questions:

- Which machine runs it at 3 a.m. on a Sunday, and who gets woken up when that machine dies?
- Who installs the Mule runtime and Java on that machine, and who patches them when a security fix comes out?
- Where do the logs go, and which country are they stored in?
- From which screen do you deploy a new version, stop the app, or read its logs?

Every "deployment strategy" is just a different split of those jobs between your company and MuleSoft. Once you see it that way, the names stop being vocabulary to memorise.

## 2. The one idea: two questions, asked separately

Split everything around a running Mule app into two halves:

- **The control plane** is everything you use to *manage* apps: Runtime Manager (deploy, start, stop, logs), API Manager (policies), Exchange (shared assets), plus monitoring and access management. It's the Anypoint Platform website and the services behind it.
- **The runtime plane** is everything that *runs* apps: the Mule runtime engine, the JVM under it, your connectors while they execute, and the logs they write.

Now ask two questions, one per half: *who runs the control plane?* and *who runs the runtimes?*

```mermaid
flowchart TD
  Q1{"Who runs the control plane?"} -->|You| OP["On-premises"]
  Q1 -->|MuleSoft| Q2{"Who runs the runtimes?"}
  Q2 -->|MuleSoft| CH["CloudHub 1.0 or 2.0"]
  Q2 -->|"You, on plain servers"| HY["Hybrid"]
  Q2 -->|"You, on Kubernetes"| RTF["Runtime Fabric"]
```

What follows from it:

- **The hardware doesn't decide the model; the owner does.** A bank that runs Mule runtimes on its *own* AWS account and manages them from Runtime Manager is **hybrid**, not CloudHub. CloudHub means MuleSoft runs the runtime for you; "it's in the cloud" is not enough.
- **Most "on-premises" teams are really hybrid.** A fully self-run control plane is a separate product, **Anypoint Platform Private Cloud Edition (PCE)**. If your team logs into `anypoint.mulesoft.com` to see its servers, it is hybrid, however much the servers sit in your own building.
- **The control plane is for managing, not for traffic.** Requests from consumers go to the runtime, not through Anypoint Platform. So the runtime plane is where your data, your payloads and your logs live, and that is the half that regulators care about.
- **The split also decides who is to blame.** In CloudHub, a dead worker is MuleSoft's job to replace. In hybrid, a dead server is your infrastructure team's ticket.

## 3. The models side by side

### CloudHub (both halves: MuleSoft)

- *What MuleSoft does:* gives you a ready Mule runtime in a region you pick, replaces failed instances, applies Mule patch updates, and keeps the platform running.
- *What you do:* upload the JAR, choose size and count, set properties, read logs.
- *Two generations:* **CloudHub 1.0** runs each app on **workers** (virtual machines). **CloudHub 2.0** runs each app as **replicas** (containers on Kubernetes that MuleSoft manages). Day 18 covers the differences that matter.
- *Underneath:* MuleSoft runs CloudHub on AWS infrastructure. (The class also mentioned Azure; MuleSoft's own CloudHub documentation describes AWS.)

### Hybrid (control plane: MuleSoft; runtimes: you)

- *What MuleSoft does:* hosts Runtime Manager, API Manager, Exchange and monitoring.
- *What you do:* buy or rent servers (physical, VMs, or your own cloud account), install Java and the Mule runtime, patch them, size them, put a load balancer in front, and register each runtime with Runtime Manager through a small **Runtime Manager agent** (Day 20).
- *What you gain:* the runtimes, payloads and logs stay in your network, and you still deploy from the same web screens as CloudHub users.

### Runtime Fabric (control plane: MuleSoft; runtimes: you, in containers)

- *What it is:* MuleSoft software that runs Mule apps as containers on a Kubernetes cluster **you** provide (for example Amazon EKS, Azure AKS, Google GKE or OpenShift).
- *What MuleSoft does:* the control plane, the Runtime Fabric agent and the Mule runtime images.
- *What you do:* own and operate the Kubernetes cluster and the machines under it.
- *A correction to the class:* the class described RTF as "MuleSoft applies patches automatically". MuleSoft's own comparison table says the Kubernetes cluster is **self-managed** on RTF, and a Mule patch update **requires a redeployment** of each app. So RTF takes much of the runtime install work off you, not the operations work.

### On-premises (both halves: you)

- *What it means in practice:* standalone Mule runtimes on your servers, with no Anypoint Platform involved. You log in to each server to deploy, read logs and restart (Day 19 is exactly this).
- *With a self-hosted control plane:* if you also want Runtime Manager and API Manager inside your walls, that is **PCE**, installed and run by your own platform team.
- *Who chooses it:* organisations that are not allowed (or don't want) any connection to an outside management service.

## 4. How a company actually chooses

Nobody picks a model because one is "more modern". They work through constraints, roughly in this order.

1. **Where must data and logs stay?** Banking, health and government data often must stay in the country. CloudHub keeps the runtime and its logs in the region you choose, so the question is whether a suitable region exists. The class said there was no CloudHub region in India, which pushed Indian banks to hybrid or on-premises. **This has changed:** MuleSoft now offers an **India Cloud** control plane with a CloudHub 2.0 region in Mumbai, aimed at exactly this data-residency need. Check the current *Regions* list in MuleSoft's documentation before you repeat the old answer in an interview.
2. **Does the app need to reach systems inside your network?** An app on CloudHub that must call a database in your data centre needs a private network link (a VPN or similar, set up on a VPC in CloudHub 1.0 or a private space in CloudHub 2.0). If almost everything it talks to is internal, hybrid can be simpler.
3. **Who will run it at night?** CloudHub needs no server team. Hybrid and on-premises need people for servers, networks, patches and load balancers, in three shifts, for **every environment** (Dev, SIT, UAT, Prod, DR).
4. **Does the app need a feature only one model has?** Shared **domain projects** work only on standalone runtimes (Day 19). CloudHub's **persistent queues** exist only on CloudHub 1.0. Some network features exist only in CloudHub 2.0 private spaces.
5. **How is it paid for?** CloudHub is licensed by capacity (vCores, or the newer usage-based packages). Your own servers are capital spending plus staff.

The answer is often "more than one": an organisation can run public-facing APIs on CloudHub and keep the core-banking integrations on hybrid runtimes, all visible in one Runtime Manager.

## 5. High availability and capacity are different jobs

The class put both ideas in one sentence. Pull them apart, because interviewers do.

- **High availability (HA)** answers: *if one instance dies, does the app keep answering?* You need **at least two** instances behind a load balancer. CloudHub spreads the workers (or replicas) of one app across two or more data centres, so even a data-centre outage leaves one running.
- **Capacity** answers: *can the instances that are left carry the traffic?* That's sizing and count.

They interact. The class example was: each worker handles about 5,000 requests a day, normal traffic is 8,000, so use 2 workers. That gives enough capacity while both are alive. But when one worker dies, the survivor gets all 8,000 requests, which is more than it can handle, and it may fall over too. **Two workers sized at exactly the normal load give capacity, not HA.** For real HA, the app must survive losing one instance: with 5,000 each and 8,000 of traffic, that means **three** workers (two can still carry 10,000 when one is down).

### What the load balancer actually does

- It spreads requests across healthy instances, on CloudHub in **round-robin** order (1, 2, 1, 2…).
- It stops sending to an instance that is down. That part is automatic; you don't write code for it.
- It does **not** make one request faster. A single request still runs on a single worker.

### What happens when a worker dies on CloudHub

MuleSoft documents two cases. If the **hardware** fails, the platform moves the app to a new worker. If the **app crashes**, CloudHub can restart it automatically, provided automatic restart is switched on for the app. Either way it takes minutes, not seconds (the instructor saw 5–10 minutes in practice). With one worker, that is your outage. With two or more, the others carry the load meanwhile.

### Load balancers and ports: a CloudHub 1.0 rule

The class's port table is a **CloudHub 1.0** rule:

- Behind the **shared load balancer**, the app listens on `8081` (HTTP) or `8082` (HTTPS), usually through the reserved `${http.port}` / `${https.port}` properties.
- Behind a **dedicated load balancer**, the mapping rule decides: `8091` for HTTP and `8092` for HTTPS.

**CloudHub 2.0 is different.** There is no shared/dedicated load balancer choice; each space has a managed **ingress**. The app must listen on host `0.0.0.0` and port `${http.port}`, whose value MuleSoft sets for you (8081). The ingress accepts HTTPS on 443 and forwards to the app over plain HTTP unless you turn on *last-mile security*. So on CloudHub 2.0, use `${http.port}` and don't hard-code 8091 or 8092. This is the best argument for Day 14's advice to keep the listener port in the property file.

## 6. Scaling, and why "requests per day" misleads

- **Scale out (horizontal):** more instances. Gives more throughput and, from two upwards, HA.
- **Scale up (vertical):** bigger instances. Gives more memory and CPU to each one, for big payloads or heavy transformations. Day 18 works through both.
- **Autoscaling** adds and removes instances for you. On CloudHub 1.0 it is policy-based: a policy watches CPU or memory and changes either the worker count or the worker size, and it needs an Enterprise License Agreement. On CloudHub 2.0 it is CPU-based horizontal autoscaling between a minimum and maximum replica count, available to customers on MuleSoft's newer usage-based packaging. Without it, you change the count by hand in Runtime Manager.

**Size for the peak minute, not the daily total.** 8,000 requests a day sounds like nothing (one every 11 seconds on average). But if 3,000 of them arrive between 9:00 and 9:15 when a branch opens, that's more than 3 a second, and the peak decides whether the app survives. Non-functional requirements should state the peak rate (per second or per minute) and the largest payload, not only the daily count. Performance testing then measures what one instance of a given size can take.

**Cloud scaling is fast; your own hardware is not.** In CloudHub, changing 2 workers to 5 is a setting and a few minutes. On your own servers it's a purchase order, installation, network changes and a load-balancer update. That difference, more than price, is why seasonal businesses like the cloud.

## 7. Common misconceptions

- **"Hybrid means half the apps are in the cloud."** No. Hybrid means the management is in MuleSoft's cloud and the runtimes are yours. All the apps can be on your servers.
- **"Our runtimes are in AWS, so we're on CloudHub."** Only if MuleSoft runs them. Your own AWS account is hybrid (or RTF on EKS).
- **"Two workers make the API twice as fast."** They double how many requests can be handled at once, not the speed of each request.
- **"If Anypoint Platform has an outage, all our APIs go down."** The control plane doesn't sit in the request path. You lose deploying, starting, stopping and the dashboards until it is back, but apps that are already running keep running. (MuleSoft's past incident reports describe exactly this; the risk is an app that happens to restart during the outage.)
- **"RTF is on-premises with automatic patching."** You still run the Kubernetes cluster, and patches arrive when you redeploy.
- **"CloudHub 2.0 is CloudHub 1.0 with new names."** The names did change (worker → replica), but the platform underneath is different: containers on Kubernetes, private spaces instead of VPCs, an ingress instead of shared and dedicated load balancers, smaller maximum replica size (4 vCores against 16), and no persistent queues.

## 8. The doubts you will have

### 8.1 Do I need to know all four models for a job?

No. Most developers work in one or two. You need to know **which model your project uses** and what that means for you: where you deploy from, where logs are, who restarts things, which port to listen on. Say honestly in an interview which ones you have used.

### 8.2 As a developer, does the model change my code?

Barely, and on purpose. The same JAR runs everywhere. What changes is configuration: the listener port (CloudHub 1.0 rules vs `${http.port}` on 2.0), how `mule.env` and keys reach the app ([Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it)), whether you can use a domain project, and whether persistent queues are available.

### 8.3 Where do my logs go in each model?

On CloudHub, to Runtime Manager's log viewer, kept in the app's region for a limited time (Day 18 gives the limits). On hybrid and on-premises, to files under the runtime's `logs/` folder on your servers, unless you choose to forward them somewhere. On RTF, to the containers' output in your cluster, which you forward to your own logging system.

### 8.4 Is CloudHub less secure than our own servers?

Not automatically. CloudHub isolates each app (its own worker VM in 1.0, its own container in 2.0) and MuleSoft patches the runtime. Own servers can be more secure, or much less, depending on the team. Regulated companies usually choose hybrid because of **where data is allowed to be** and **who may touch it**, not because the cloud is weaker.

### 8.5 Can one company mix models?

Yes, and large ones often do. Runtime Manager lists CloudHub apps, hybrid servers and Runtime Fabric deployments side by side, per environment.

### 8.6 What is a data centre, and does renting one make us "cloud"?

A data centre is a building full of servers with power, cooling and network. Renting space or servers in someone else's data centre (co-location) is still your infrastructure if **your** team runs the Mule runtimes there, so with MuleSoft's control plane it's hybrid.

### 8.7 Why does a trial account get only one worker?

Trials are for learning. One worker is enough to deploy and test, but it has no HA: if it restarts, the app is down for those minutes. Never treat a single-worker setup as production-ready.

## 9. How real projects do it

### Environments are separate deployments

Each environment (Dev, SIT, UAT, Prod, DR) is its own set of runtimes or its own CloudHub environment, with its own property values. Lower environments often use one small worker; Prod uses at least two.

### Deployments go through a pipeline

Developers rarely click "Deploy" in Prod. A CI/CD pipeline builds the JAR with Maven and deploys it to the target with the Mule Maven plugin, passing properties such as `mule.env` from its own secret store. The course builds one on [Day 55](../super-detailed-notes/day55.md).

### The platform team owns the model

Choosing between CloudHub, hybrid and RTF is an architect's and platform team's decision, written down with the reasons (residency, network, cost). Developers raise tickets for things like load-balancer mappings, firewall rules and access to servers.

### DR is planned, not hoped for

On CloudHub, HA across data centres comes with two or more workers, but a whole-region outage needs a deployment in a second region. On your own servers, DR means a second site with its own runtimes, kept in step with Prod.

## 10. Interview corner

These go beyond the ten questions in the super-detailed notes:

1. **A team runs Mule runtimes on its own servers and deploys from Runtime Manager. They call it on-premises. What is it?** Hybrid: the control plane is MuleSoft's. True on-premises with a self-hosted control plane is Private Cloud Edition.
2. **If the Anypoint control plane is unreachable, what happens to running APIs?** They keep serving traffic. You lose management actions and dashboards until it returns.
3. **Two workers at 0.1 vCore, each good for 50 requests a second, and a peak of 80 a second. Is that HA?** No. When one fails, the survivor gets 80 a second, more than it can take. You need a third worker, or bigger workers.
4. **Which listener port do you use on CloudHub 2.0?** `${http.port}` on host `0.0.0.0`; MuleSoft sets the value (8081). The 8091/8092 dedicated load balancer ports are a CloudHub 1.0 rule.
5. **What does RTF leave to you?** The Kubernetes cluster and its machines. Mule patch updates need a redeployment.
6. **Name one thing that works on CloudHub 1.0 but not on 2.0.** Persistent queues (also: worker sizes above 4 vCores).
7. **How do you decide the worker count?** From the peak request rate and payload size in the non-functional requirements, measured by a performance test, plus one extra instance so the app survives losing one.

## 11. Try it yourself

1. **Classify five setups.** (a) Runtimes on the company's Azure VMs, deployed from Runtime Manager. (b) Apps uploaded in Runtime Manager to the US East region. (c) Runtimes on servers in the company's basement, deployed by copying JARs, no Anypoint account. (d) Apps on the company's own EKS cluster, deployed from Runtime Manager. (e) A bank running Anypoint Platform itself inside its data centre. *Expected:* hybrid, CloudHub, on-premises, Runtime Fabric, on-premises with Private Cloud Edition.
2. **Do the HA arithmetic.** Each worker handles 30 requests a second; the peak is 70 a second. How many workers for capacity alone, and how many to survive one failure? *Expected:* 3 for capacity (90), 4 to survive a failure (3 left = 90).
3. **Find the port rule in your own app.** Open the weather app's property file and the HTTP Listener config. *Expected:* the port comes from a property, not a literal, so the same JAR can listen on 8081 locally, `${http.port}` on CloudHub 2.0, and 8091 behind a CloudHub 1.0 dedicated load balancer.

## 12. Where to read more

- The whiteboard matrix of models and planes: [super-detailed §5.3](../super-detailed-notes/day17.md#53-the-matrix).
- The class's load balancer and port tables: [super-detailed §9.4](../super-detailed-notes/day17.md#94-shared-vs-dedicated-load-balancer-cloudhub) and [§9.5](../super-detailed-notes/day17.md#95-ports-cloudhub-10).
- What on-premises asks of your company: [super-detailed §11](../super-detailed-notes/day17.md#11-on-premises-what-you-set-up-yourself).
- Workers, vCores and the first real CloudHub deployment: [Day 18 Deep dive](../deep-dive/day18.md).
- A standalone runtime, hands-on: [Day 19 Deep dive](../deep-dive/day19.md). Registering it with Runtime Manager (hybrid): [Day 20 Deep dive](../deep-dive/day20.md).
- How properties reach each kind of runtime: [Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it).
