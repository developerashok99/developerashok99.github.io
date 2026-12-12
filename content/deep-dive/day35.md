# Day 35 Deep dive: API instances, Autodiscovery and CloudHub 2.0, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every screen, and a deployment that never finished. This page explains how an app and API Manager find each other, **what you see when the pairing works**, and **what to check when it doesn't**. Day 36 found the causes of the hang; this page lists them as checks, so you can read the two days together. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day35.md).

## 1. The problem in one minute

You applied a Basic Authentication policy in API Manager. You call the API without a password, and it answers 200 as if nothing happened. Nobody is protecting it.

That is what happens when API Manager and the running app don't know about each other. A policy is a rule stored **in API Manager**. It does nothing until a running Mule app downloads it and starts enforcing it. For that, the app needs to answer two questions on start-up:

1. **Which API am I?** API Manager may hold hundreds of APIs. The app must say which one it is.
2. **Am I allowed to ask?** API Manager will not hand policies to any program that knocks. The app must prove it belongs to your organization.

The **API instance ID** in the Autodiscovery element answers the first question. The **`anypoint.platform.client_id` / `client_secret`** properties answer the second. Miss either one and the app either fails to start, waits forever, or runs with no policies at all. The rest of this lesson is about getting those two right.

## 2. The idea that makes everything else make sense

**The app goes to API Manager; API Manager never comes to the app.** On start-up, the runtime calls out to the Anypoint control plane, identifies itself, names its API, and pulls the policies. After that it keeps checking for changes, which is why a policy you add later shows up in the logs a minute or two later without a redeploy.

```mermaid
flowchart TD
  Start[App starts on CloudHub] --> Creds["Signs in with client_id/secret"]
  Creds --> Ask["Asks for API instance ID"]
  Ask --> Pull[Downloads its policies]
  Pull --> Gate["Gatekeeper opens the listener"]
  Gate --> Active["API Manager shows Active"]
  Active --> Req[Requests pass through policies]
```

What follows from it:

- **"Unregistered" in API Manager is not an error.** It only means no running app has claimed that instance ID yet. It turns **Active** when one does.
- **Credentials are about the runtime, not about your API's consumers.** The client ID and secret in the Properties tab belong to your **organization** (or environment). The client IDs that consumers use with Client ID Enforcement (Day 36) are a different thing that only shares the name.
- **The app protects itself while it waits.** Mule's *Gatekeeper* feature blocks the listener of a tracked API until its policies are downloaded and applied. Callers get **503 Service Unavailable** in that window, not an unprotected 200. Since Mule 4.1 the default level is *Flexible*: if the control plane can't be reached later, the runtime uses its cached copy of the policies.
- **Policies are enforced inside the same runtime as your flow.** On CloudHub there is no separate gateway box. The "gateway" is a layer inside your app's Mule runtime that runs before the flow. That is why a rejected request never shows up in your loggers (Day 36).

## 3. Build it, with a check after each step

The class did these steps on a small `policies-demo-app` ([super-detailed §4–8](../super-detailed-notes/day35.md#4-create-new-api-without-exchange)). Here they are with what you should see, and with the fixes that Day 36 found already applied.

### Step 1: create the API instance

API Manager → **Add API** → Mule Gateway → **Create new API**, asset type **HTTP API**, when there is no spec in Exchange. If you have a RAML in Exchange, pick it instead; that gives you resource-level policies and an API that consumers can find and request access to.

**You should see:** an API Summary with an **API Instance ID** (a number like `20128624`) and status **Unregistered**.

**Why "HTTP API" works without a spec:** policies only look at the HTTP request (method, path, headers, IP). They don't need to know your resources. The spec matters later, when consumers browse Exchange or when you apply a policy to one resource only.

**The client provider** chosen here decides who issues consumer credentials for Client ID Enforcement: Anypoint itself by default, or an external identity provider (Okta, Auth0, and others) that an admin has connected in Access Management. It has nothing to do with the runtime credentials in Step 4.

### Step 2: the API Autodiscovery global element

Global Elements → **API Autodiscovery**: API ID = the instance ID, Flow = the **main flow** (the one with the HTTP Listener; with APIkit, the flow with the APIkit Router).

In the XML it is one line. Put the ID in a property, not in the XML:

```xml
<api-gateway:autodiscovery apiId="${api.id}" flowRef="policies-demo-api-main" />
```

```yaml
# config/dev.yaml
api:
  id: "20129892"
```

**Why a property?** Each environment has its **own** API instance in API Manager, with its own ID. Dev, UAT and prod instances of the same API all have different numbers. Hard-coding one means the prod build points at the dev API. A property also lets the pipeline or Runtime Manager override it without a new build (Day 14's precedence rules).

**Why the main flow?** The policies wrap the flow whose listener receives the request. Point Autodiscovery at a sub-flow or a private flow and the policies sit around something that HTTP traffic never enters.

**You should see:** nothing in Studio. Run it locally without platform credentials and it can't pair: the runtime has no way to sign in to API Manager, and the console complains that the client ID or secret was not provided. Test on CloudHub, or pass the credentials to your local run (see §4.6).

### Step 3: export and deploy to CloudHub 2.0

Runtime Manager → Deploy Application → upload the jar → target the **shared space** (a trial account has no private space).

Two CloudHub 2.0 rules to know before you press Deploy:

- **The app name can't match an Exchange asset's name.** MuleSoft's CloudHub 2.0 docs say an app cannot be deployed if it shares its name with an asset in Exchange. Creating an API in API Manager creates such an asset in the background (Day 36 hit exactly this).
- **The app name is fixed once deployed.** 3–42 letters, digits or dashes, starting with a letter. To rename, you delete the app and deploy again.

### Step 4: the runtime credentials

Properties tab:

```properties
anypoint.platform.client_id=<the client ID>
anypoint.platform.client_secret=<the client secret>
```

Underscores, all lower case. The class first typed `clientid`, and a search result on screen showed `clientId`; both are wrong. A misspelt key isn't rejected; the runtime just doesn't find the credentials it looks for.

**Where the values come from:** Access Management. The class used the **business group's** Client ID and Secret (Business Groups → the org → Settings). MuleSoft's docs also offer **environment** credentials (Access Management → Environments → the environment) and recommend them when your APIs live in one environment, because a leaked dev credential then can't touch prod. Use whichever your platform team gives you.

**Protect the secret.** Tick *Protect* on `client_secret`. On CloudHub 2.0 a protected value can't be read back afterwards; the menu only offers **Replace protected value**. Keep the original in your team's password vault.

### Step 5: deploy and watch

**You should see**, in this order:

1. The deployment moves to **Running** (green). On the shared space this takes a few minutes.
2. The app's logs show the autodiscovery lines for your instance ID: the runtime fetching the API and its policies.
3. API Manager shows the API as **Active**.
4. `GET https://<app>-<id>.<shard>.<region>.cloudhub.io/<path>` answers with your Transform's message.

If step 1 never finishes, go to §5.

## 4. The doubts you will have

### 4.1 Why can't the app find its API by name instead of a number?

Names aren't unique enough. The same API exists once per environment, and versions can sit side by side. The instance ID points at exactly one API, in one environment, at one version.

### 4.2 The class said "client ID and secret". Which client ID?

There are three different things with that name in this part of the course. Keep them apart:

- **Runtime credentials** (`anypoint.platform.client_id`): your org's or environment's. They let the runtime talk to API Manager. Consumers never see them.
- **Consumer credentials** (Day 36): one pair per consuming application, created by *Request access* in Exchange. Client ID Enforcement checks them.
- **Authorization server credentials** (Days 33–34, Day 38): the pair a consumer gives Auth0 or Okta to get a token.

### 4.3 Does every app need Autodiscovery?

Only apps you want API Manager to govern. An internal batch job or a scheduler-driven sync with no HTTP listener has nothing to protect with API policies. An app with Autodiscovery but no reachable API Manager doesn't run normally, so don't add it "just in case".

### 4.4 Can one app have two Autodiscovery elements?

Yes, one per API, each pointing at its own main flow and instance ID. It is rare; most teams keep one API per app.

### 4.5 Why HTTPS on CloudHub 2.0, when the listener is plain HTTP on 8081?

The app listens on `0.0.0.0` and `${http.port}` (8081) inside its replica. In front of it, CloudHub 2.0's **ingress** load balancer receives the public traffic and forwards it. On the shared space the ingress accepts HTTPS on 443 and not port 80, which is why the class's plain `http://` call got no answer ([super-detailed §10.1](../super-detailed-notes/day35.md#101-https-by-default)). So keep the listener as it is and call the `https://` URL that Runtime Manager shows.

### 4.6 How do I test Autodiscovery from Studio?

Pass the runtime credentials as arguments in your Run Configuration (Arguments tab):

```text
-M-Danypoint.platform.client_id=<id> -M-Danypoint.platform.client_secret=<secret>
```

Use a dev or sandbox instance ID, never prod's. The app then pairs from your laptop like a hybrid server. Many teams skip this and test policies only on the dev environment.

### 4.7 Shared space or private space for a real project?

A private space. It gives you your own network, your own ingress, custom domains, firewall rules and a VPN or transit gateway to your company's systems. The shared space is for trials and demos: your app is on the open internet with a `cloudhub.io` name and can't reach anything private.

### 4.8 What is the release channel?

How runtime versions are offered. **Edge** gets new features first and changes often; **Long Term Support** changes less often and is what most production teams pick. New apps default to Edge. **None** lets you pin a specific older version, but older 4.x lines reach end of support and apps on them are eventually stopped, so don't pin for long.

## 5. When it breaks

**The deployment never reaches Running, and the logs are empty or stop early**
- *Why:* On CloudHub 2.0 this was the name clash with an Exchange asset (Day 36). A wrong instance ID or wrong credential keys can also keep the app from starting cleanly.
- *Fix:* Check in this order: app name differs from every Exchange asset; instance ID copied fresh from API Manager; property keys spelled `anypoint.platform.client_id` / `client_secret`. Stop the deployment and redeploy after each change. [Day 36 §2](../super-detailed-notes/day36.md#2-why-the-deployment-hung-day-35-fix) shows the class's fix.

**The app runs, but API Manager still says Unregistered**
- *Why:* The instance ID in the jar is not the one you are looking at (another environment, a typo, or a stale jar), or the credentials belong to another org or environment.
- *Fix:* Search the app's logs for the instance ID. Compare it digit by digit with API Manager. Check that the credentials and the API are in the same business group and environment.

**Calls return 503 right after deploy**
- *Why:* Gatekeeper is holding the listener until policies are applied.
- *Fix:* Wait a minute. If it persists, the runtime can't download its policies: check the credentials and look for policy errors in the logs.

**The policy is applied in API Manager but requests aren't checked**
- *Why:* The app has no Autodiscovery, or Autodiscovery points at the wrong flow.
- *Fix:* Point `flowRef` at the flow with the listener, export again, redeploy.

**The app can't be deployed because of its name**
- *Why:* The name is taken in that target, or matches an Exchange asset, or breaks the naming rules (length, start with a letter, no trailing dash).
- *Fix:* Add a suffix (`-app`, `-dev`) and keep `artifactId` in step (Day 36 §3).

**`http://` calls time out; `https://` works**
- *Why:* The shared space's ingress doesn't accept port 80.
- *Fix:* Use the HTTPS URL from Runtime Manager.

## 6. How real projects do it

### Who creates what

- **Platform or DevOps team:** Access Management, environments, private spaces, runtime credentials, the CI/CD pipeline.
- **API owner or architect:** the API instance in API Manager for each environment, and its policies.
- **Developer:** the Autodiscovery element with `${api.id}`, and the property files with one `api.id` per environment.

### The pipeline does the deploy

The Mule Maven plugin deploys to CloudHub 2.0 from the pipeline. It passes `anypoint.platform.client_id` and `client_secret` from the pipeline's secret store as protected properties, together with `mule.env`, `secure.key` and the target, replicas, vCores and release channel. Nobody types them in Runtime Manager, which is why developers often don't know these keys by heart. Runtime Manager still shows them afterwards under the app's Properties, protected ones masked.

### Naming

A common pattern is `<system>-<layer>-<env>` for the deployed app (`hr-employees-sapi-dev`), with the API asset in Exchange named without the environment (`hr-employees-sapi`). That avoids the CloudHub 2.0 name clash by construction and makes it obvious which environment a Runtime Manager row belongs to.

### CloudHub 1.0 vs 2.0 vs on-prem, for this lesson

- **CloudHub 1.0:** same Autodiscovery element and the same two properties in the Properties tab. Plain HTTP on 8081 worked through the shared load balancer.
- **CloudHub 2.0:** same element and properties; HTTPS through the ingress; app names must not match Exchange assets; protected properties instead of `secureProperties` in `mule-artifact.json`.
- **Standalone server (hybrid):** registering the server with Runtime Manager writes the credentials into `conf/wrapper.conf` for you. Without registration you add them yourself as `wrapper.java.additional.<n>=-Danypoint.platform.client_id=…` lines, or pass `-M-D…` when starting.

## 7. Interview corner

These go beyond the four questions in the super-detailed notes:

1. **What happens to requests between deploy and the moment policies are applied?** Gatekeeper blocks the API's listener and callers get 503, so the API is never open without its policies. The default level since Mule 4.1 is Flexible.
2. **Why put the API ID in a property file?** Every environment has its own API instance with its own ID. One property per environment lets the same jar pair with the right instance everywhere.
3. **Organization credentials or environment credentials?** Both work. MuleSoft recommends environment credentials when all your APIs are in one environment; use the org's when one runtime serves APIs in several environments.
4. **Do policies need a redeploy?** No. The runtime polls API Manager and applies added, changed or removed policies while running. Changing the Autodiscovery ID does need a redeploy, because it is inside the jar.
5. **Where are policies enforced on CloudHub?** Inside the app's own Mule runtime, before the flow, not on a separate server. That's why rejected requests never reach your loggers.
6. **What does "Unregistered" mean, and "Active"?** Unregistered: no running app has claimed this instance ID. Active: an app has paired with it and is reporting to API Manager.
7. **What's special about naming apps on CloudHub 2.0?** The name can't be changed after deployment, must be unique in the target, and can't match the name of an Exchange asset.

## 8. Try it yourself

1. **See Unregistered turn Active.** Create an HTTP API instance, add Autodiscovery with `${api.id}` and the ID in `dev.yaml`, deploy with the two credential properties. *Expected:* Running in Runtime Manager, then Active in API Manager within a few minutes.
2. **Break the ID on purpose.** Add one digit to `api.id` and redeploy. *Expected:* the app doesn't pair and API Manager stays Unregistered; the app's logs show errors next to the wrong ID. Put it back.
3. **See Gatekeeper.** Apply any policy, then redeploy and call the URL repeatedly while it starts. *Expected:* a short window of 503 before normal answers.

## 9. Where to read more

- The exact screens: [super-detailed notes for Day 35](../super-detailed-notes/day35.md), especially [§8, the platform client ID and secret](../super-detailed-notes/day35.md#8-platform-client-id-and-secret).
- Why the deployment hung, and the fix: [Day 36 §2](../super-detailed-notes/day36.md#2-why-the-deployment-hung-day-35-fix) and the [Day 36 Deep dive](../deep-dive/day36.md#1-the-problem-in-one-minute).
- How property precedence lets Runtime Manager override `api.id`: [Day 14 Deep dive §4.2](../deep-dive/day14.md#42-the-same-key-is-in-the-file-and-also-passed-at-start-up-which-wins).
- The policies themselves: [Day 37 Deep dive](../deep-dive/day37.md#1-the-problem-in-one-minute) and [Day 38 Deep dive](../deep-dive/day38.md#1-the-problem-in-one-minute).
