# Day 9 Deep dive: Studio, workspaces and your projects on disk, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: every menu, dialog and the delete-and-recreate demo. This page explains **how Studio keeps track of your projects**, so you can predict what each option does to the files on disk, **what to do when it goes wrong**, and how teams share projects for real. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day09.md).

## 1. The problem in one minute

Three things happen to almost every new Mule developer in their first month:

- You delete a test project, try to create a new one with the same name, and Studio says a folder with that name already exists. The project is gone from Studio, so where is the folder?
- You change a flow, run the app, and the old behaviour comes back. You change it again. Same result. Something is running, but not what you just saved.
- A colleague emails you a JAR of their project. You both change it for a week, and now there are two different versions and nobody knows which one is right.

None of these are Mule problems. They come from **Studio's model of workspaces and projects**, which Studio inherited from Eclipse. Once you know that model, every menu option in the class tour does something predictable.

## 2. The idea that makes everything else make sense

A **workspace** is a folder with two kinds of content: **your project folders**, and a hidden **`.metadata` folder that is Studio's memory**. Studio's memory holds the list of projects it knows about, your Run Configurations, your window layout and your preferences. **Package Explorer shows Studio's list, not the folder.**

```mermaid
flowchart TD
  WS[Workspace folder] --> Meta[".metadata: Studio's memory"]
  WS --> Proj[Project folders]
  Meta --> List[List of known projects]
  Meta --> Runs[Run Configurations]
  Meta --> Layout[Layout and preferences]
  List --> PE[Package Explorer shows]
  Proj --> Files["src, pom.xml, ..."]
```

What follows from it:

- **Delete without "Delete project contents on disk" only removes the project from Studio's list.** The folder stays. A new project with the same name needs a folder with the same name, so Studio refuses. That's the class's demo ([super-detailed §3.6](../super-detailed-notes/day09.md#36-delete--the-contents-on-disk-trap)), and the reason is now obvious.
- **A folder copied into the workspace doesn't appear by itself.** Studio only shows projects in its list. You have to **import** it to add it.
- **Switching workspace means switching memory.** A new workspace has empty `.metadata`: no projects, no Run Configurations, default layout, default preferences. Switching back brings everything back because the old `.metadata` is untouched.
- **A corrupted workspace usually means corrupted `.metadata`, not corrupted projects.** The project folders are plain files. Make a new workspace and import the projects into it; you lose only layout and launch settings.
- **Close Project** keeps the project in the list but marks it closed, so Studio stops building and validating it. Useful when you have many projects and Studio feels slow.

## 3. Daily operations, with a check after each step

The class showed where each option lives ([super-detailed §5](../super-detailed-notes/day09.md#5-menu-bar)). Here are the ones that matter, with what they do on disk and what you should see.

### Step 1: know where your workspace is

Right-click any project → **Show In → System Explorer**. Or **File → Switch Workspace → Other…**, which shows the current path without switching.

**You should see:** a folder with one subfolder per project, plus `.metadata` (hidden on most systems). Write the path down. When something is odd, you will look here.

### Step 2: delete a project properly, and recover from the trap

To delete for good: right-click → **Delete** → tick **Delete project contents on disk** → OK.

**You should see:** the project gone from Package Explorer and its folder gone from the workspace.

If you already deleted without the tick and Studio now refuses the name, you have two choices:

- **You don't want it:** delete the leftover folder in your file manager (or `rm -rf` it, see the Linux section). Then create the new project.
- **You wanted it back:** File → Import → **Anypoint Studio Project from File System** → point at the leftover folder. It returns to Package Explorer, files intact.

The checkbox is ticked off by default on purpose: deleting files is the one action here that **cannot be undone**. Close is always safe; Delete without the tick is safe; Delete with the tick is permanent.

### Step 3: run the right thing

There are three ways to start an app, and they are not the same:

- **Right-click → Run As → Mule Application.** Runs the project you clicked.
- **Run → Run Configurations…**: pick or create a named configuration, set its options (which projects, environment variables such as `mule.env`, arguments), then Run. This is the only place you **choose** settings.
- **The green Run button on the toolbar.** What it launches depends on a preference: Window → Preferences → Run/Debug → **Launching** → *Launch Operation*. It either relaunches the **previous** launch or launches the **selected** project. The small arrow beside it lists recent launches (the class's *Run History*) so you can pick one.

**You should see:** in the Console, the app name and finally **DEPLOYED**. If the name is not the project you expected, the toolbar button launched an older configuration. Day 14 depends on this: an environment variable set in one Run Configuration is not used by a launch that doesn't use that configuration ([Day 14 Deep dive, Step 4](../deep-dive/day14.md#step-4-tell-mule-which-environment-it-is)).

### Step 4: make sure your change is the one running

**Build Automatically** (Project menu, on by default) rebuilds a project whenever you save. With a running app, the class saw Studio redeploy it on save, so a saved change takes effect within seconds.

**Clean** (Project → Clean…) throws away everything the build produced for the chosen projects, so the next build starts from nothing. Use it when the app behaves as if an old version is still running.

**You should see:** after a save, the Console prints the app redeploying and **DEPLOYED** again. If nothing happens:

1. Check for a `*` on any tab. Ctrl+S saved only the active file; use **Save All** (Ctrl+Shift+S).
2. Check Build Automatically is ticked.
3. Stop the app (red square on the Console), run Project → Clean, then run it again.

### Step 5: export and import a JAR, knowing what is inside

Export: File → Export → **Anypoint Studio Project to Mule Deployable Archive** ([super-detailed §4.3](../super-detailed-notes/day09.md#43-export--steps)). Two checkboxes decide what you get:

- **Attach project sources** (on by default): adds what Studio needs to import the JAR back as an editable project. Without it, the JAR can be deployed but not opened in Studio as a project.
- **Include project modules and dependencies** (on by default): puts every connector JAR inside. Untick it and you get a **lightweight** package: small, fine for sending to another Studio (which downloads the dependencies on import), but it **can't be deployed** to a runtime.

**You should see:** a `.jar` at the path you chose. It's a zip file; listing it (`unzip -l`) shows your XML, `pom.xml`, `mule-artifact.json`, and with dependencies included, a `repository/` folder of connector JARs.

Import: File → Import → **Packaged Mule Application (.jar)** (in the Anypoint Studio group; some Studio versions call the group "Mule"). If the project name is taken, Studio won't overwrite it, as in class ([super-detailed §4.4](../super-detailed-notes/day09.md#44-import--steps)): give the import a new name.

### Step 6: get a lost view back

- A closed tab: **Window → Show View →** Console, Mule Palette, Problems, or **Other…** for Mule Debugger and MUnit views.
- A messy layout: **Window → Perspective → Reset Perspective**.

**You should see:** the default arrangement. Reset changes only the layout; it never touches projects or files.

## 4. The doubts you will have

### 4.1 Does closing a project or a tab stop a running app?

Don't rely on it. A running app is a **launch**, separate from the editor tabs. Stop it with the red square in the Console toolbar. If you start a second app on the same port while the first still runs, the second one fails to bind the port (§5).

### 4.2 Is the exported JAR the same file a build server makes?

Close, but not the same. Both are deployable archives produced from your project. The exported one can also carry Studio metadata (with *Attach project sources*). A build server runs `mvn clean package` and gets `target/<artifactId>-<version>-mule-application.jar` ([Day 8 Deep dive, Step 5](../deep-dive/day08.md#step-5-optional-but-worth-doing-once-build-it-yourself)). For deployments in real projects, the pipeline's JAR is the one that counts.

### 4.3 Why share projects through Git instead of JARs?

A JAR is a **copy**. The moment two people change two copies, there are two truths. Git keeps one history: who changed what, when, and why, with the ability to merge two people's work and go back to any earlier state. JAR export is fine for a one-off ("send me your project so I can look at your error"), never as the way a team works.

### 4.4 How do I open a project I cloned from Git?

Clone it anywhere (inside the workspace folder or outside it), then File → Import → **Anypoint Studio Project from File System** and point at the folder that contains `pom.xml`. Studio adds it to its list. The files stay where Git put them, so `git status` and `git pull` keep working on the same files Studio edits.

### 4.5 Can I use one workspace with two Studio versions?

Avoid it. MuleSoft's release notes say projects aren't fully compatible with workspaces from a different Studio version. When you upgrade Studio, give it a new workspace and import your projects.

### 4.6 Why does Studio say a workspace is in use?

A workspace can be open in only one Studio at a time; Studio locks it while it's open. Either close the other Studio window, or, if Studio crashed, it may have left the lock behind; restarting usually clears it.

### 4.7 When should I use Debug instead of Run?

When you need to see the event at a certain point: set a breakpoint, start with **Debug**, and the Mule Debugger stops there and shows payload, attributes and variables ([super-detailed §2.5](../super-detailed-notes/day09.md#25-bottom-tabs)). Run is for normal testing. Debug runs the app the same way, only it pauses at breakpoints. Studio switches to the Mule Debug perspective for this, which is why the panels move.

### 4.8 What's the fastest way to find something in a big project?

Search → **File…** searches text across files, and its results open at the exact line (the class found `Q.test` this way). Search for a flow name, a property key or a queue name, and you find every place that uses it.

## 5. When it breaks

**"a folder named dummy already exists under the specified project location"** (the class's wording of the error)
- *Why:* The project was deleted from Studio without deleting its folder
- *Fix:* Delete the folder from the workspace, or import it back if you still want it (§3, Step 2)

**"A project with name … already exists" on import, and Finish stays disabled**
- *Why:* A project of that name is already in the workspace
- *Fix:* Give the imported project a different name, or delete (with contents) the old one first

**The app starts, then fails because the port is already in use**
- *Why:* Another app, often the same one still running from an earlier launch, already listens on 8081
- *Fix:* Stop the old launch (red square in Console). If Studio lost track of it, find the process using the port (see the Linux section) and stop it

**Your change has no effect after saving**
- *Why:* The file wasn't saved, Build Automatically is off, or old build output is in the way
- *Fix:* Save All, check Project → Build Automatically, then Project → Clean and run again

**The toolbar Run button starts the wrong project or without your environment variables**
- *Why:* It relaunched the previous configuration, or launched the selected project without the configuration you edited
- *Fix:* Start from Run → Run Configurations once; afterwards pick it from the drop-down beside the Run button

**An imported project shows errors immediately**
- *Why:* It needs a Mule runtime version or connectors your Studio doesn't have yet, or it was a lightweight JAR still downloading dependencies
- *Fix:* Wait for downloads to finish, check the Problems tab for the exact cause, and install the required runtime if the project asks for one

**The Console, Palette or Debugger has disappeared**
- *Why:* A view was closed or dragged somewhere
- *Fix:* Window → Show View, or Window → Perspective → Reset Perspective

**Studio won't start with your workspace, or behaves strangely after a crash**
- *Why:* The workspace's `.metadata` is damaged or still locked
- *Fix:* Start Studio with a new workspace and import the projects from the old folder. Your project files are not affected

## 6. How real projects do it

### The code lives in Git

- Every project has its own repository (or one repository per API, with the three layers as separate repositories). Work happens on branches, changes are merged through pull requests, and the CI server builds from the repository, never from someone's laptop.
- `.gitignore` excludes `target/`. Teams decide once whether to commit Eclipse's `.project`, `.classpath` and `.settings/`.
- Exported JARs are for quick, one-off sharing only.

### Workspaces

- One workspace per Studio version, as MuleSoft recommends.
- Many developers keep one workspace per client or programme, so the Package Explorer only shows what they work on. **Close Unrelated Projects** does the same within one workspace.
- Because launch configurations live in `.metadata`, a workspace holds whatever you typed into them, including keys. Only dev values belong there ([Day 14 Deep dive §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)).

### Build and deploy

- Studio's Run is for development. Builds for UAT and prod are made by the pipeline with Maven, so the same JAR can be traced back to one commit.
- The Run Configuration's job on a laptop (`mule.env`, keys) is done in production by deployment properties in Runtime Manager or the pipeline.

### Debugging habits

- Reproduce with Debug and a breakpoint instead of adding ten Loggers.
- Keep the Problems tab visible: Studio often shows a configuration mistake there before you run anything.

## 7. Interview corner

These questions go beyond the eight in the super-detailed notes:

1. **What is in a workspace besides the projects?** A `.metadata` folder holding Studio's own state: the list of known projects, launch configurations, preferences and layout.
2. **How do you recover a project you removed from Studio without deleting it from disk?** File → Import → Anypoint Studio Project from File System, pointing at its folder.
3. **What does "Include project modules and dependencies" control on export?** Whether connector JARs go inside. Without them you get a lightweight package that can be imported into Studio but not deployed to a runtime.
4. **What does "Attach project sources" do?** Includes what Studio needs to import the JAR back as an editable project.
5. **Why prefer Git over exporting JARs?** One shared history with merges and rollback instead of diverging copies; and the CI server builds from it.
6. **What does the toolbar Run button launch?** Depending on the Launching preference, the previous launch or the selected project. The dependable way is to start from Run Configurations.
7. **Your change doesn't show after deploy. What do you check?** Unsaved files (Save All), Build Automatically, then Clean and redeploy; also that the running app is really the project you changed.
8. **Can two Studio versions share a workspace?** It isn't recommended; projects aren't fully compatible across Studio versions' workspaces. Use one workspace per version.

## 8. Try it yourself

1. **Walk into the trap and out again.** Create `dummy`, delete it without the tick, then import it back with *Anypoint Studio Project from File System*. *Expected:* it reappears in Package Explorer with its files unchanged. Then delete it with the tick. *Expected:* the folder is gone from the workspace.
2. **Compare two exports.** Export the same project twice, once as normal and once with *Include project modules and dependencies* unticked. List both. *Expected:* the full one is much larger and has a `repository/` folder of connector JARs; the lightweight one doesn't.
3. **See a workspace's memory.** Switch to a new, empty workspace. *Expected:* no projects and no Run Configurations (Run → Run Configurations shows none of yours). Switch back. *Expected:* everything returns.

## 9. Where to read more

- The full menu tour from class: [super-detailed §5](../super-detailed-notes/day09.md#5-menu-bar).
- The delete trap, step by step as demonstrated: [super-detailed §3.6](../super-detailed-notes/day09.md#36-delete--the-contents-on-disk-trap).
- Switching workspaces: [super-detailed §9.3](../super-detailed-notes/day09.md#93-switching--steps).
- What happens on disk for each operation: [detailed notes §2](../detailed-notes/day09.md#2-project-lifecycle-operations--what-actually-happens-on-disk).
- What is inside the project you are exporting: [Day 8 Deep dive](../deep-dive/day08.md).
- Run Configurations doing real work: [Day 14 Deep dive](../deep-dive/day14.md#step-4-tell-mule-which-environment-it-is).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Starting Studio:** extract the download (`tar -xzf anypoint-studio-*.tar.gz -C ~/anypoint-studio`) and run `./AnypointStudio` from that folder. MuleSoft's install page says GTK 3 must be installed for Studio's theme.
- **Workspace paths** look like `/home/you/AnypointStudio/...`, not `D:\WS APS`. MuleSoft's install page asks for an absolute path when you choose your own.
- **Hidden folders:** `.metadata` starts with a dot, so `ls` hides it; use `ls -a`, or Ctrl+H in the file manager.
- **Removing a leftover project folder:** `rm -rf ~/path/to/workspace/dummy`. Double-check the path first; there is no recycle bin.
- **Who holds port 8081:** `ss -ltnp | grep 8081` shows the process; stop it with `kill <pid>`.
- **Looking inside an exported JAR:** `unzip -l activemq-demo.jar`.
- **Shortcuts** (Ctrl+S, Ctrl+Shift+S, Ctrl+C/V) are the same.
