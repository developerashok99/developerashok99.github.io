# Day 9 Steps: Anypoint Studio menus, projects and workspaces

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Know the layout

| Area | Where | Use |
|---|---|---|
| Package Explorer | left | All projects in this workspace, A to Z |
| Canvas | centre | Message Flow, Global Elements, Configuration XML |
| Mule Palette | right | Components, connectors, **Add Modules** |
| Properties | bottom | Settings of the clicked component |
| Console, Problems, Search, Mule Debugger, MUnit Coverage, MUnit Errors | bottom tabs | Logs, problems, search results, debugging, tests |

- Tabs can be dragged anywhere. Double-click a tab to maximise it.
- Connector missing? Mule Palette → **Add Modules** → else [search Exchange](#tip "Shown in the next class. A custom connector is the last resort.").

## 2. Open and close projects

1. Double-click a project (or expand it with the arrow) to open its files.
2. Close a file's tab: the project is [still open](#tip "Closing a tab is not closing the project.").
3. Right-click a project → **Close Project** → its tabs close too.
4. Right-click the project you want → **Close Unrelated Projects** → all others [close](#tip "Closed, not deleted. Faster than closing many projects one by one.").

## 3. Delete a project: the trap

1. **File** → **New** → **Mule Project** → name `dummy` → **Finish**.
2. Right-click `dummy` → **Show In** → **System Explorer** → its folder is in the workspace (class: `D:\WS APS\dummy`).
3. Right-click `dummy` → **Delete** → leave **Delete project contents on disk (cannot be undone)** unticked → **OK**.
4. Refresh the workspace folder: `dummy` is [still there](#tip "Without the tick, Studio only forgets the project. The folder stays on disk.").
5. Create a new project named `dummy` again. Expected error: a folder named dummy already exists under the specified project location.
6. Fix: delete the `dummy` folder from the workspace by hand → now the project can be created.
7. Right-click `dummy` → **Delete** → **tick** Delete project contents on disk → **OK** → gone from Studio and from disk.

## 4. Export a project as a JAR

1. Right-click the project → **Export** (or **File** → **Export**).
2. **Mule** → **Anypoint Studio Project to Mule Deployable Archive (includes Studio metadata)** → **Next**.
3. Settings as in class:

| Field | Value |
|---|---|
| JAR file | a folder of your choice + the project name (class: `C:\Users\<user>\activemq-demo`) |
| Attach project sources | ticked |
| Only export project sources | unticked |
| Include project modules and dependencies | ticked |

4. **Finish** → "Project exported successfully at …". The class exported `activemq-demo.jar`.

Keep [Include project modules and dependencies](#tip "The dialog says a lightweight package without them won't deploy to CloudHub, though Studio can still import it.") ticked. Share the JAR through Teams, SharePoint or a shared drive.

## 5. Import a JAR

1. **File** → **Import**.
2. Expand **Anypoint Studio** → **Packaged mule application (.jar)** → **Next**.
3. File: browse to the JAR. Project Name: a new name.
4. **Finish** → the project shows in Package Explorer.

If the name is taken, **Finish** [stays disabled](#tip "The class saw: A project with name activemq-demo already exists in D:\WS APS. Changing the name fixed it; it was imported as activemq-demo-1.").

## 6. Menu options to try

| Menu | Option | What it does |
|---|---|---|
| File | New → Mule Project / Mule Configuration File | New project / new XML |
| File | Restart | Closes and reopens Studio |
| Edit | Cut, Copy, Paste, Select All | Same as Ctrl+X, C, V, A |
| Source | Format | Tidies the XML (right-click in the XML) |
| Search | Search | Results in the **Search** tab with file and line |
| Project | Build Automatically | On by default |
| Project | Clean | Deletes the build output |
| Run | Run / Debug Configurations | Run with your own settings (Day 14) |
| Run | Run History / Debug History | Run an earlier launch again |
| Window | Show View | Bring back a closed tab |
| Window | Perspective → Reset Perspective | Default layout back |
| Help | About Anypoint Studio | Studio version |

- Search example from class: `Q.test` found `destination="Q.test"` in `src/main/mule/activemq-demo.xml`, line 39.
- [Build Automatically](#tip "Saving rebuilds and redeploys the running app. With it off, you stop and redeploy yourself.") on, plus [Clean](#tip "Old build output can make the app act like an older version. Clean, then run again.") when changes don't show.
- Help → About showed Version **7.12.0**, Build Id 202203291742.

## 7. Bring back a closed tab

1. Close the **Console** → **Window** → **Show View** → **Console**.
2. Close the **Mule Palette** → **Window** → **Show View** → **Mule Palette**.
3. Close the **Mule Debugger** → **Window** → **Show View** → **Other…** → **Mule Debugger** ([not in the short list](#tip "The short Show View list may not include it, so look under Other.")).
4. Layout messed up → **Window** → **Perspective** → **Reset Perspective**.

## 8. Save and Save All

1. Change two XML files: both tabs show a `*`.
2. **Ctrl+S** on one → only that tab loses the `*`.
3. **Ctrl+Shift+S** (Save All) → both saved.

## 9. Design and Debug mode

Top right of Studio: **Mule Design** for building, **Mule Debug** for stepping through. The class dragged the **Mule Debugger** to the bottom for a bigger view.

## 10. Switch workspace

1. Make a new empty folder (class: `D:\WS Dummy`).
2. **File** → **Switch Workspace** → **Other…**.
3. Anypoint Studio Launcher → Workspace: the new folder → **Launch**.
4. Studio restarts → welcome pop-up → **Continue to Studio**.
5. Package Explorer is empty. The new folder holds only [`.metadata`](#tip "Studio's own settings and plugin information. Projects appear only after you create or import them.").
6. Back: **File** → **Switch Workspace** → pick the old workspace (class: `D:\WS APS`) → all projects are back.

Use a new workspace when a workspace or project gets [corrupted](#tip "Same Studio, fresh folder: a quick way out of a broken workspace.").
