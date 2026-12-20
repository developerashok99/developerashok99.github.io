# Day 17 Super steps: deployment strategies, load balancers and scaling

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 1. What the class did

This session was taught on the whiteboard only. Nothing was built in Studio, Postman or Runtime Manager, so there are no clicks today. The first real deployment, with every screen, is on Day 18.

Below are the short reference lists the class drew, so you can check yourself. Where a value shows up on a screen later, the list says where.

## 2. The CloudHub deployment path (drawn, not done)

```text
1. Develop and test the app locally in Studio
2. Export the JAR
3. Anypoint Platform → Runtime Manager → app name, JAR, region, settings → Deploy
4. MuleSoft sets up a worker in that region
5. The app runs there → test it
```

- [JAR](#tip "The packaged Mule app. Runtime Manager takes this file, not the Studio project.") is what you upload. On Day 18 you make it in Studio's **Project Explorer** (right-click the project → **Export**).
- [Region](#tip "Where MuleSoft runs your app, for example US or Europe. Your data and logs stay in that region.") is chosen at deploy time, in Runtime Manager's **Deploy application** form.
- [Worker](#tip "A mini server in CloudHub that runs your app. Day 18 covers sizes.") is created for you by MuleSoft. You see it start in the app's **Logs** in Runtime Manager.

## 3. Which strategy is which

Sort any setup by two questions: who runs the [control plane](#tip "The management tools: Runtime Manager, API Manager, Exchange.") and who runs the [runtime plane](#tip "Where the app runs: the Mule runtime, the connectors while they execute, and the logs.").

| Strategy | Control plane | Runtime plane |
|---|---|---|
| CloudHub | MuleSoft | MuleSoft |
| Hybrid | MuleSoft | Your own servers or your own cloud account |
| On-premises | Your own | Your own |
| Runtime Fabric | MuleSoft | Your own, in containers |

- Your own AWS or Azure account, managed from Runtime Manager, is still [hybrid](#tip "MuleSoft does not run that cloud runtime; you do. Only MuleSoft-run runtimes count as CloudHub.").
- A self-hosted control plane is [Private Cloud Edition](#tip "MuleSoft's product for running Anypoint Platform inside your own walls. Most teams that say 'on-premises' are really hybrid.").
- On Day 18 the **Deployment target** dropdown of the Deploy application form lists these choices (CloudHub, CloudHub 2.0, Hybrid on that account).

## 4. Listener ports per load balancer (CloudHub 1.0)

| Load balancer | HTTP port | HTTPS port |
|---|---|---|
| Shared (SLB) | 8081 | 8082 |
| Dedicated (DLB) | 8091 | 8092 |

- The [wrong port](#tip "The load balancer forwards only to these ports, so a listener on any other port is never reached.") means the app cannot be reached through that load balancer.
- That is why the Listener port sits in the property file (Day 14), not in the flow. In Studio's **Project Explorer** it is the property file under `src/main/resources`:

```yaml
http:
  listener:
    port: "8081"
```

On the canvas, click the **Listener** → **Mule Properties** (bottom panel) → open its connector configuration → **Port**: `${http.listener.port}`.

- [CloudHub 2.0](#tip "No shared or dedicated choice there. The app listens on 8081 and callers use HTTPS on 443 through the ingress.") does not use this table.

## 5. Workers and scaling (the class example)

| Situation | Traffic per day | Workers (about 5,000 a day each) |
|---|---|---|
| Normal | up to 8,000 | 2 |
| Festive week | 20,000 | 5 (scale up) |
| After the festival | back to normal | 2 to 3 (scale down) |

- Use [at least two workers](#tip "If one worker goes down, the load balancer sends all traffic to the other. Two workers give availability, not faster requests.") for an important app.
- The load balancer sends requests in [round robin](#tip "Request 1 to worker 1, request 2 to worker 2, then back to worker 1.") order.
- A trial account deploys on [one worker](#tip "Trial accounts allow a single worker, so you cannot try high availability there.") only.
- Without [auto-scaling](#tip "A premium feature that adds and removes workers as traffic rises and falls."), you change the worker count by hand in **Runtime Manager** (on CloudHub 2.0 it is called **Replica count**, Day 18).
