# Day 8 Deep dive: the project on disk, pom.xml and the parts of a flow, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every folder, the full pom.xml and the add-and-remove-a-module demo. This page explains **why the project looks the way it does**, **what each file turns into when the app is built**, and **what breaks when something is in the wrong place**. It also covers what the class didn't: Maven on the command line, Linux, and how real teams organise a project. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day08.md).

## 1. The problem in one minute

You join a team. A colleague sends you the name of a Git repository and says "pull it and run it". You open it and see thirty files and folders you never created yourself. Which ones matter? Which ones can you delete? Where do you put a new property file so the app actually finds it?

A week later the build server fails on your change with "could not resolve dependency", although the app runs fine in your Studio. Your Studio had downloaded a connector months ago; the build server only knows what `pom.xml` tells it.

Both problems have the same cause: **not knowing that a Mule project is just a Maven project, and that Studio is only an editor on top of it.** Once you see the project the way Maven sees it, every folder has an obvious job and every build error points somewhere specific.

## 2. The idea that makes everything else make sense

**The files on disk are the app. Studio is a window onto them, and Maven turns them into one deployable JAR.** Nothing you click in Studio exists unless it lands in a file: a flow is XML in `src/main/mule`, a connector is a `<dependency>` in `pom.xml`, a property file is a file in `src/main/resources`.

```mermaid
flowchart TD
  Src[Files in src/main] --> Pom[Maven reads pom.xml]
  Pom --> Repo[Download dependencies]
  Repo --> Cache["Cache in ~/.m2"]
  Cache --> Plugin[Mule Maven plugin packages]
  Src --> Plugin
  Plugin --> Jar["target/...-mule-application.jar"]
  Jar --> Runtime[Mule runtime deploys it]
```

What follows from it:

- **Studio and the build server must agree, because both read the same pom.xml.** If a connector is only on your laptop and not in `pom.xml`, the build server can't know about it. Adding a module through the palette works because Studio writes the dependency into `pom.xml` for you, which the class proved by watching the file change ([super-detailed §5.6](../super-detailed-notes/day08.md#56-dependencies--demonstrated-live)).
- **Folder names are not decoration.** Maven packages `src/main/...` into the JAR and leaves `src/test/...` out. A property file saved in `src/test/resources` is invisible to the deployed app, however correct its content.
- **Message Flow and Configuration XML can never disagree.** They are two views of one file. Edit either and the other follows, because there is only one thing underneath.
- **You can build without Studio.** On a build server, `mvn clean package` does what Studio's export does. That is how real teams build (§7).

### Where Eclipse, Spring and Java fit in

The class summed it up as "MuleSoft reused existing tools". More precisely:

- **Anypoint Studio is built on Eclipse**, the open-source Java IDE. That is why it has a *workspace*, *perspectives*, *views* and *Run Configurations*: they are Eclipse features (Day 9 tours them).
- **Maven** is the build tool. Studio carries its own copy, so you don't need to install Maven to use Studio.
- **The Mule runtime is a Java program.** Internally it uses well-known Java libraries, including Spring and Log4j2. You never write Spring code to build a Mule app; you only meet these names in file names (`log4j2.xml`) and stack traces. The class's "MuleSoft is built on Spring" is a fair simplification of this.

## 3. Look inside, with a check after each step

The class walked the folders top to bottom ([super-detailed §3](../super-detailed-notes/day08.md#3-the-project-structure)). Here the same project is opened the way you would on your first day, with what you should see at each step.

### Step 1: find the project on disk

Right-click the project → **Show In → System Explorer**. This opens the project's folder inside your **workspace**.

**You should see:** `src/`, `pom.xml`, `mule-artifact.json`, and some files Studio needs that the Package Explorer hides: `.project`, `.classpath` and a `.settings/` folder (names starting with a dot are hidden in most file managers). These belong to Eclipse, not to Mule. A build server ignores them.

### Step 2: read pom.xml from the top

Open `pom.xml` and read it in four blocks.

1. **Who am I:** `groupId`, `artifactId`, `version`, `packaging`. Together, `groupId:artifactId:version` is the app's unique address in any Maven repository, the same way `org.mule.connectors:mule-http-connector:1.6.0` is the HTTP connector's address. `packaging` is `mule-application`, which tells Maven to hand the build to the Mule Maven plugin.
2. **Settings:** `<properties>`, values defined once and reused with `${...}`. Note `app.runtime`: the runtime version used when this app is deployed by the plugin.
3. **How to build me:** `<build><plugins>`. The `maven-clean-plugin` is Apache Maven's standard plugin that empties `target/`; it is not a Mule tool (the class called it the "mule clean plugin"). The `mule-maven-plugin` is MuleSoft's; it knows how to package and deploy a Mule app. Its `<extensions>true</extensions>` line is required: without it, Maven doesn't understand the `mule-application` packaging.
4. **What I need:** `<dependencies>`, one per connector or module, each with `<classifier>mule-plugin</classifier>`. Then `<repositories>`: where to download them from.

**You should see:** one dependency for every module listed in the Mule Palette. If the palette shows Database but `pom.xml` doesn't, something was edited by hand and the two have drifted.

### Step 3: watch Studio edit pom.xml

Keep `pom.xml` open in one tab. In the Mule Palette, add a module (for example **File**) through **Add Modules**. Switch back to the pom tab.

**You should see:** a new `<dependency>` block for the File connector, and after a short download, its JARs under the project's libraries in Package Explorer. Remove the module again and the block disappears. This is the whole mechanism: **the palette is a friendly editor for the dependencies section.**

### Step 4: read mule-artifact.json

```json
{
  "minMuleVersion": "4.4.0"
}
```

**`minMuleVersion` is the oldest runtime the app needs**, not the runtime it will run on. An app that says `4.4.0` can be deployed to a 4.6 runtime; deploying it to a 4.3 runtime is refused. The class described this file as "the runtime version the project targets"; "the minimum runtime version" is the precise meaning.

Studio writes and maintains this file. MuleSoft's *mule-artifact.json* reference lists more fields (`secureProperties`, `supportedJavaVersions`, `redeploymentEnabled` and others); the build fills in the ones it needs for the copy that goes into the JAR. You usually touch it by hand for one reason only: on CloudHub 1.0, `secureProperties` lists the property names Runtime Manager should hide ([Day 14 Deep dive §8](../deep-dive/day14.md#cloudhub-10)).

### Step 5 (optional, but worth doing once): build it yourself

If Maven is installed (see the Linux section), run this in the project folder:

```bash
mvn clean package -DskipTests
```

**You should see:** Maven download the plugins and connectors (the first time only), then `BUILD SUCCESS`, and a file in `target/` named after your project and version, ending in `-mule-application.jar`. That file is exactly what Runtime Manager, CloudHub or a standalone runtime deploys.

List what is inside:

```bash
unzip -l target/*-mule-application.jar | less
```

**You should see:** your XML files and everything from `src/main/resources` near the top, `META-INF/mule-artifact/mule-artifact.json`, and a `repository/` folder with every connector JAR the app needs. Nothing from `src/test`. That is the proof of §2: what is in the right folder goes in, what isn't stays out.

## 4. Flows: what a flow really is

A flow is **a named list of steps that a Mule event passes through**. The class's three parts (Source, Process, Error handling) are worth looking at one by one, because each answers a different question ([super-detailed §8](../super-detailed-notes/day08.md#8-flow-anatomy--source-process-error-handling)).

- **Source: who starts this flow?** An HTTP Listener (a request arrived), a Scheduler (a timer fired), a JMS or File listener (a message or file appeared). There can be at most one source per flow.
- **Process: what happens to the event?** Every step receives the event, may change it, and passes it on.
- **Error handling: what if a step fails?** If you leave it empty, Mule still handles the error with its default behaviour (Days 15 and 16 go deep on this).

### The source is optional

A flow **with no source** is perfectly valid. It never starts by itself; it runs only when something calls it, usually a **Flow Reference**. Teams often call these "private flows". That is how a big flow is split into readable pieces: one flow with a Listener receives the request, then calls `validate-request`, `get-employee`, `build-response`, each in its own small flow.

That's why Studio refuses a Listener in the Process area and an HTTP Request in the Source area ([super-detailed §8](../super-detailed-notes/day08.md#studio-enforces-placement)): a source waits for something to happen, a processor acts on an event that already exists. They are different kinds of component, and the XML schema allows each only in its own place.

### Flow Reference: a call, not a jump

When a Flow Reference calls another flow, **the same event** (payload, attributes, variables) goes into the called flow, and whatever that flow leaves behind comes back. It works like calling a function, and control returns to the next step after the Flow Reference. Because it's the same event, a variable set in the called flow is visible afterwards in the caller. Day 7 covered that lifetime ([Day 7 §6.4](../super-detailed-notes/day07.md#64-accessing-and-lifetime)).

Flow Reference finds flows **by name across the whole app**, not per file. That has two consequences:

- You can split flows across as many XML files as you like.
- **Flow names must be unique in the whole app.** Two files each with a flow called `mainFlow` make the app fail to deploy.

There is also the **Sub Flow** the class mentioned. In short: a sub flow has no source and no error handling section of its own; errors in it are handled by the flow that called it. Later days compare the two.

### Global elements: configured once, used everywhere

A connector configuration (HTTP Listener config, Database config) is **a global element**: it sits outside every flow in the XML, and any flow in any file can point at it by name. One database configuration, used by twenty operations, means one place to change the host. Many teams keep all global elements in one file, commonly named `global.xml`, so nobody hunts for them.

## 5. The doubts you will have

### 5.1 I have Studio 7.12; am I a "Mule 4" developer?

Yes, because your apps run on a 4.x **runtime**. Studio's version is the IDE's version. Each Studio release ships with one embedded runtime (7.12 came with 4.4.0), and you can install other runtimes into Studio. Job postings, support tickets and documentation talk about the runtime version.

### 5.2 What does `1.0.0-SNAPSHOT` mean?

`SNAPSHOT` is Maven's word for "still in development". Each build of a SNAPSHOT version may replace the previous one. When the app is released, the version becomes a plain number like `1.0.0`, which should never be rebuilt with different content. Teams usually remove `-SNAPSHOT` as part of their release process.

### 5.3 Can I edit pom.xml by hand?

Yes, and in real projects you will (to change a connector version, add a plugin setting, or set deployment details). Save it and Studio reloads the dependencies. Keep the palette and the pom in step: if you delete a dependency by hand, the components that need it go red.

### 5.4 Where do the downloaded JARs actually go?

Into your **local Maven repository**, by default `~/.m2/repository` (on Windows, `C:\Users\<you>\.m2\repository`), in folders named after groupId, artifactId and version, like the class's diagram of a remote repository ([super-detailed §5.7](../super-detailed-notes/day08.md#57-repositories)). Every project on your machine shares that cache, so the second project using the HTTP connector 1.6.0 downloads nothing.

### 5.5 Why two repositories, and why does `anypoint-exchange-v3` matter?

The **MuleSoft releases** repository holds MuleSoft's public connectors and plugins. The **Anypoint Exchange** Maven repository serves assets published to Exchange, including your own organisation's private ones (shared libraries, API specifications). Private assets need your Anypoint credentials, which go in Maven's `settings.xml`, never in `pom.xml`.

### 5.6 What groupId should I use?

The class's advice (reverse domain, `com.mycompany`) is the general Maven convention. MuleSoft adds one rule: **to publish an asset to Exchange with Maven, its groupId must be your Anypoint organisation ID.** Many teams therefore use the organisation ID as groupId for every app from day one.

### 5.7 Do I ever need `src/main/java`?

Rarely, as the class said. When you do, the options are a few Java classes called through the Java module, or a custom connector written with MuleSoft's Java SDK. Both are normal Java code compiled by Maven during the same build. Most integration work is done with connectors and DataWeave.

### 5.8 One big XML file or many?

Many. A common split: `global.xml` for configurations, one file per API resource or business process, and a `common.xml` for shared error handling. When you generate a project from RAML (Day 26 onward), APIkit creates its own split: the router flow in one file and one flow per method and resource.

### 5.9 Is `application-types.xml` safe to delete?

Leave it. Studio stores the custom data types you define for DataSense (the metadata that shows input and output fields in Transform Message) there. It doesn't affect the runtime, but deleting it loses those definitions.

## 6. When it breaks

**Components turn red with an "unknown element" or missing schema message after you removed a module**
- *Why:* The XML still uses the module's elements, but its dependency is gone from `pom.xml`
- *Fix:* Add the module back through Add Modules, or delete the components that use it

**The build can't resolve a dependency ("could not resolve" in the Maven output)**
- *Why:* No internet or a company proxy, a version that doesn't exist, or a private Exchange asset without credentials in `settings.xml`
- *Fix:* Check the exact groupId:artifactId:version in the message, check network and proxy settings, and add the Exchange credentials to `~/.m2/settings.xml`

**Maven says the packaging `mule-application` is unknown**
- *Why:* The `mule-maven-plugin` is missing, or its `<extensions>true</extensions>` line was deleted
- *Fix:* Restore the plugin block exactly as Studio generated it

**The app fails to deploy, naming a flow that can't be found**
- *Why:* A Flow Reference points at a flow that was renamed or deleted
- *Fix:* Open the Flow Reference and pick the flow again from the drop-down; Studio lists every flow in the project

**The app fails to deploy because two flows share a name**
- *Why:* Flow names are global to the app, and you copied a file or flow without renaming it
- *Fix:* Rename one of them, then update any Flow Reference that pointed at it

**The deployed app can't find a property file, certificate or `.dwl` file that works in Studio tests**
- *Why:* The file is in `src/test/resources` or outside `src/main/resources`, so it was never packaged
- *Fix:* Move it under `src/main/resources` and check the JAR with `unzip -l`

**The runtime refuses the app because of its version**
- *Why:* `minMuleVersion` is newer than the runtime you deploy to (common when a project made in a new Studio is deployed to an old server)
- *Fix:* Deploy to a runtime at least that version, or build the app against the older runtime in an older Studio

**Studio shows the project with errors after you moved or renamed `pom.xml`**
- *Why:* Maven only looks for `pom.xml` in the project root
- *Fix:* Put it back in the root, then right-click the project → Maven → Update Project, if your Studio offers it, or restart Studio

## 7. How real projects do it

### Naming

- **artifactId** follows a pattern that says the layer and system: `hr-employees-sapi`, `orders-papi`, `mobile-eapi`. The project folder, the artifactId and the Runtime Manager application name usually match, so anyone can go from an alert to the code.
- **groupId** is the organisation ID when assets are published to Exchange (§5.6).
- **Flows** have meaningful names (`get-employee-by-id`, not `testFlow1`), because the name appears in logs and error messages.

### A parent POM

Large teams keep plugin versions, repositories and common settings in one **parent POM**, published to Exchange or a company repository. Each app's `pom.xml` points to the parent and stays short. Upgrading the Mule Maven plugin then means changing one file, not fifty.

### Building and deploying from a pipeline

- The CI server (Jenkins, GitHub Actions, Azure DevOps, GitLab) runs `mvn clean package` on every change. MUnit tests in `src/test/munit` run as part of that build if the MUnit plugin is configured, so a failing test stops a bad build.
- Deployment is the same plugin: `mvn deploy -DmuleDeploy` with the target (CloudHub 1.0, CloudHub 2.0, Runtime Fabric or a standalone server) described in the plugin's configuration in `pom.xml`. Day 14's Deep dive shows how secrets reach it ([§8](../deep-dive/day14.md#cicd-pipeline-maven-deploy)).
- Credentials for Exchange and Anypoint live in the CI server's secret store and are written into `settings.xml` at build time.

### What goes into Git

- `src/`, `pom.xml`, `mule-artifact.json`: always.
- `target/`: never; it is rebuilt every time. Add it to `.gitignore`.
- Eclipse files (`.project`, `.classpath`, `.settings/`): teams differ. Committing them makes "import into Studio" smoother; leaving them out keeps the repository clean. Pick one rule for the team.

### Logging

`src/main/resources/log4j2.xml` decides where logs go and at which level. On a laptop it writes to the console and a file. On CloudHub, the platform collects logs; teams that send logs to Splunk or ELK change this file to add an appender. One file, edited once, works in every environment.

## 8. Interview corner

These questions go beyond the ten in the super-detailed notes:

1. **What does `minMuleVersion` in `mule-artifact.json` mean?** The oldest runtime version the app needs. The app can run on that version or any later compatible one.
2. **What file does a Mule build produce, and where?** A JAR in `target/`, named from artifactId and version with the `mule-application` classifier. It contains the app's configuration, resources and every dependency it needs.
3. **Where does Maven keep downloaded dependencies, and why does it matter?** In the local repository, `~/.m2/repository` by default. It is a shared cache; a corrupt or half-downloaded entry there causes odd build errors, and deleting that one folder forces a fresh download.
4. **Can a flow have no source?** Yes. It then runs only when called, usually by a Flow Reference. A flow has at most one source.
5. **Flow names: unique per file or per app?** Per app. Flow Reference resolves names across all XML files.
6. **What is the role of `<extensions>true</extensions>` on the Mule Maven plugin?** It lets Maven understand the `mule-application` packaging type. Without it the build doesn't know how to package the app.
7. **What groupId must you use to publish to Exchange with Maven?** Your Anypoint organisation ID.
8. **How do you build and deploy a Mule app without Studio?** `mvn clean package` to build, and `mvn deploy -DmuleDeploy` with the deployment target configured in the Mule Maven plugin.

## 9. Try it yourself

1. **Prove the palette edits the pom.** Open `pom.xml` in one tab. Add the **File** module through Add Modules, then remove it. *Expected:* a `mule-file-connector` dependency appears and then disappears, with no other change to the file.
2. **See what gets packaged.** Put an empty file `marker.txt` in `src/main/resources` and another `test-marker.txt` in `src/test/resources`. Build (`mvn clean package -DskipTests`, or File → Export as in Day 9) and list the JAR. *Expected:* `marker.txt` is inside; `test-marker.txt` is not.
3. **Split a flow.** Take the Hello World flow, move the Set Payload into a new flow with no source in a second XML file, and call it with a Flow Reference. *Expected:* the response is unchanged, and the Configuration XML of the second file shows a `<flow>` with no listener in it.

## 10. Where to read more

- The full pom.xml from class: [super-detailed §5.2](../super-detailed-notes/day08.md#52-the-pomxml-shown-in-class).
- The add-and-remove-module demo: [super-detailed §5.6](../super-detailed-notes/day08.md#56-dependencies--demonstrated-live).
- Flow Reference across files: [super-detailed §6.3](../super-detailed-notes/day08.md#63-flow-reference).
- Why the folder map looks like this: [detailed notes §1](../detailed-notes/day08.md#1-why-does-this-structure-exist-at-all).
- The Studio around these files (workspaces, export, Build Automatically): [Day 9 Deep dive](../deep-dive/day09.md).
- Property files in `src/main/resources`, in practice: [Day 14 Deep dive](../deep-dive/day14.md).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** run `./AnypointStudio` from the folder you extracted it to. It brings its own Java, so you don't need one installed to use Studio.
- **Show In → System Explorer** opens your desktop's file manager. Press Ctrl+H there to see hidden files such as `.project` and `.settings/`.
- **The Maven cache** is `~/.m2/repository`, and its settings file is `~/.m2/settings.xml`.
- **Maven on the command line** is not part of Studio's install: `sudo apt install maven` (Ubuntu/Debian) and a JDK (`sudo apt install openjdk-17-jdk`, or the Java version your runtime needs). Check with `mvn -v`.
- **Paths are case-sensitive:** `src/main/resources/Config/dev.yaml` and `config/dev.yaml` are different folders, and an app that works on Windows can fail to find its file on a Linux server.
- **Listing the built JAR:** `unzip -l target/*-mule-application.jar` (install `unzip` with apt if it is missing).
