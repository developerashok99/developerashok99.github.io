# Day 18 Super steps: deploying to CloudHub 2.0 from Runtime Manager

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are

Today uses two windows: Studio (to prepare and export the app) and Runtime Manager in the browser (to deploy it).

- **Studio:** the same window as every day. **Project Explorer** on the left lists your projects; right-clicking a project opens the menu with **Run As**, **Export** and **Show in System Explorer**. The **Console** tab is in the bottom panel.
- **Anypoint Platform:** the **menu (☰)** at the top left opens the list of products; **Runtime Manager** is in it (also as a tile on the home page).
- **Runtime Manager:** the **environment** (Design or Sandbox on the trial account) is chosen in the top bar. A **left menu** has **Applications** and **Load Balancers**. The **Applications** page lists your apps, with a **Deploy application** button.
- **Postman:** method dropdown left of the address bar, **Send** (blue button) to its right, **Body** tab under it, the response in the lower half.

## 1. Sizes and scaling: reference only

The first half of the class was slides, nothing to click. Values to remember:

| Worker size (CloudHub 1.0) | Heap memory |
|---|---|
| 0.1 vCore (minimum) | 500 MB |
| 0.2 vCore | 1 GB |
| 1 vCore | 2 GB (the slide said 1.5 GB, older figure) |

| | Horizontal scaling | Vertical scaling |
|---|---|---|
| What changes | Number of workers | vCore size of each worker |
| When | More requests, same payload size | Bigger payloads |
| Limit | 1 to 8 workers per app | Same size for all workers of the app |

- One worker runs [one application](#tip "A worker is a dedicated Mule instance. A second app needs its own worker.").
- 1 vCore at 0.1 each = 10 apps.

## 2. Prepare the app in Studio

1. **Project Explorer** (left) → your project → `src/main/resources` → double-click the property file. It opens as a tab on top of the canvas. Set the listener port to `8081` ([why 8081](#tip "On CloudHub 1.0 the shared load balancer forwards to 8081 (HTTPS 8082). A dedicated load balancer uses 8091 or 8092.")) → **Ctrl+S**.
2. After changing a property file → **Stop** the app (red stop button in the **Console** tab) → **Run** again: right-click the project → **Run As** → **Mule Application** → wait for `DEPLOYED` in the **Console** ([no auto-redeploy](#tip "Studio redeploys by itself only for code changes, not property file changes.")).
3. Test locally in Postman first: method dropdown → **GET**, address bar `http://localhost:8081/weather/city`, **Body** → **raw** → **JSON**:

   ```json
   { "city": "Mumbai" }
   ```

   **Send** → the weather JSON appears in the lower half, **200 OK** at its top right.

4. Export the JAR: **Project Explorer** → right-click the project → **Export**. A window opens with a list of export types: under **Mule**, pick the **Mule Deployable Archive** option → **Next**. Location: `Downloads` → **Finish**. The JAR file appears in your Downloads folder.
   Or: right-click the project → **Show in System Explorer** → your file manager opens at the project folder → open the **target** folder, where the JAR is.

The JAR name starts with the [artifactId](#tip "From pom.xml. Usually the same as the project name, so built JARs are easy to find in repositories.").

## 3. Open Runtime Manager

1. Anypoint Platform (browser) → **menu (☰)**, top left → **Runtime Manager**. Tip: right-click the link → **Open in new tab**, to keep API Manager open beside it.
2. Top bar → environment: **Sandbox** (the trial account has **Design** and **Sandbox**).
3. Left menu → **Applications**. The page lists the apps in Sandbox (empty the first time).

**Load Balancers** is in the same left menu. Shown, not used: admins or DevOps manage it.

## 4. Fill the Deploy Application form

**Applications** page → **Deploy application** button. A form opens; fill it top to bottom:

| Field | Value |
|---|---|
| Application name | `<your-app-name>` (wait for the green tick) |
| Deployment target | **CloudHub 2.0** → **Shared Space** → region **US East (Ohio)** |
| Application file | Choose file → the exported JAR |
| Runtime version | `4.8.1` |
| Java version | 8 or 17 |
| Replica size | `0.1 vCore` is enough for this app |
| Replica count | `1` for practice |

- **Application name**: as you type, a green tick shows beside the box when the name is valid and free. Name [rules](#tip "Lowercase letters, numbers and dashes only. Not starting with a number or a dash. 3 to 42 characters, and not already taken."): use short forms like `conn`, `svc` ([why short](#tip "In the instructor's project a 47 to 48 character name made the pipeline deployment fail.")).
- **Deployment target**: a dropdown. CloudHub 1.0 was [not in the list](#tip "New trial accounts no longer offer CloudHub 1.0. Region comes from Access Management, which is an admin task.") on this account.
- **Application file**: **Choose file** opens your computer's file picker → Downloads → the JAR. Its file name then shows in the form.

| CloudHub 1.0 word | CloudHub 2.0 word |
|---|---|
| Worker | Replica |
| Worker size | Replica size |
| Number of workers | Replica count (up to 8 shown) |

## 5. Add the properties

Still in the form → **Properties** tab → add the same keys as Studio's Run Configuration, one row per key:

| Key | Value |
|---|---|
| `mule.env` | `prod` |
| `secure.key` | `<your-secure-key>` |

1. On the `secure.key` row → **Protect** ([one-way](#tip "A protected value can never be viewed again by any user, and protecting cannot be undone. To change it, type a new value.")). The value is hidden from then on.
2. Key names must match the ones in the app [exactly](#tip "A different spelling or case means the app cannot find the property and fails to start.").

In real projects the [CI/CD pipeline](#tip "DevOps usually builds it. It passes these properties during deployment, so nobody types them by hand.") supplies these.

## 6. Deploy

1. Bottom of the form → **Deploy Application**.
2. Expected: the message "Uploaded successfully", then the logs start.
3. Wait for the status beside the app name to turn green (**Running**). A cloud deployment takes a while; keep the page open.

## 7. Read the logs

1. Left menu → **Applications** → environment **Sandbox** (top bar) → click your app's name in the list → **Logs**.
2. Expected first lines: replica created, running, then the application started.
3. Copy the app's URL from its details (CloudHub 2.0 also lists it on the **Applications** page).
4. Filters, above the log lines: **errors only** and a **time range**.
5. To follow one request: search by its [correlation ID](#tip "A unique ID for one request, sent in the headers. Every log line of that request carries it.").

Retention: up to 30 days or 100 MB, [whichever first](#tip "Older logs are lost. Teams that need more send logs to a separate paid logging system.").

## 8. Test the deployed app

1. Postman → same request, with the app's CloudHub URL (copied in section 7) in the address bar instead of `localhost:8081` → **Send**.
2. What the class got: a failure. The logs showed a Mule expression error at `payload.city`; the payload arrived as binary.
3. Logs: the first Logger printed, the next did not, which [locates the failure](#tip "Logger lines at the start and end of each step show the last step that worked.").

This was not fixed in this class ([still open](#tip "The app was built for 4.4 and ran on 4.8.1. Day 19 upgraded the HTTP connector, but that did not fix it either.")). Test locally first: a cloud deployment takes 15 to 20 minutes.

## 9. Upgrade the runtime version (shown, not done)

Explained only. Rule: built for a lower version runs on a higher runtime; built for a higher version does not deploy on a lower one. Both files are at the root of the project in **Project Explorer**; double-click to open.

1. `pom.xml` → runtime version:

   ```xml
   <app.runtime>4.8.1</app.runtime>
   ```

2. `mule-artifact.json` → minimum version:

   ```json
   "minMuleVersion": "4.8.1"
   ```

3. Test every connector. If one is not compatible (for example HTTP connector 1.6.0 on 4.8.1), raise its `<version>` in `pom.xml` (for example 1.8.x). **Ctrl+S**: Studio downloads it.

Version parts: `4.8.1` = major.minor.patch. Release channels: **Edge** (frequent, short support) and **LTS** (long-term support).
