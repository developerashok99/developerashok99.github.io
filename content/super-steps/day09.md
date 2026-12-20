# Day 9 Super steps: Anypoint Studio menus, projects and workspaces

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are in Studio

Every step below says which part of the window to look at. The Studio window has five parts:

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│ File  Edit  Navigate  Search  Project  Run  Window  Help              (menu bar)  │
├───────────────────┬────────────────────────────────────────┬──────────────────────┤
│ PROJECT EXPLORER  │ [weather-app x] [dev.yaml] <- files    │ MULE PALETTE         │
│ (left)            │                                        │ [Search in palette]  │
│  your projects    │  CANVAS: your flow                     │ Favorites | Logger   │
│  > src/main/mule  │  Listener -> Logger -> Request         │ Core <--  | ...      │
│                   │                                        │ HTTP      |          │
│                   │  v Error handling  <- drop handlers    │ (left:    | (right:  │
│                   │                                        │ groups)   |  items)  │
│                   │ [Message Flow] [Global Elements]       │                      │
│                   │ [Configuration XML]  <- tabs UNDER     │                      │
│                   ├────────────────────────────────────────┤                      │
│                   │ BOTTOM PANEL: [Mule Properties]        │                      │
│                   │ [Console] [Problems] [Mule Debugger]   │                      │
│                   │ settings of the component you click    │                      │
└───────────────────┴────────────────────────────────────────┴──────────────────────┘
```

- **Click a component on the canvas** → its settings open in the **Mule Properties** tab of the bottom panel. The settings have their own tabs (General, Responses, Advanced…) down the **left edge** of that panel.
- A field with a small **fx** button on its left takes DataWeave: click **fx** so it turns on, and the field shows `#[ ]`. Type inside it.

The class's Studio (7.12) called the left panel **Package Explorer**; on newer Studios it is **Project Explorer**. It is the same panel.

## 1. Know the layout

| Area | Where | Use |
|---|---|---|
| Project Explorer (Package Explorer in class) | left | All projects in this workspace, A to Z |
| Canvas | centre | Message Flow, Global Elements, Configuration XML (tabs under it) |
| Mule Palette | right | Components, connectors, **Add Modules** |
| Mule Properties | bottom | Settings of the clicked component |
| Console, Problems, Search, Mule Debugger, MUnit Coverage, MUnit Errors | bottom tabs | Logs, problems, search results, debugging, tests |

- Tabs can be dragged anywhere: press on a tab's name and drag it to another part of the window. Double-click a tab's name to maximise it; double-click again to put it back.
- Connector missing? **Mule Palette** → left column → **Add Modules** → else [search Exchange](#tip "Shown in the next class. A custom connector is the last resort.") (**Search in Exchange**, at the top of the same column).

## 2. Open and close projects

1. **Project Explorer** (left) → double-click a project (or click the **>** arrow beside it) → its folders open under it. Double-click an XML file under `src/main/mule` → it opens as a tab along the top of the canvas.
2. Close that file's tab (the **x** on the tab): the project is [still open](#tip "Closing a tab is not closing the project.") in Project Explorer.
3. **Project Explorer** → right-click a project → **Close Project** → its tabs on the canvas close too, and the project shows as closed (it can no longer be expanded).
4. Right-click the project you want → **Close Unrelated Projects** → all others [close](#tip "Closed, not deleted. Faster than closing many projects one by one.").

## 3. Delete a project: the trap

1. Menu bar → **File** → **New** → **Mule Project** → a window opens → Project Name `dummy` → **Finish** (bottom right). `dummy` appears in **Project Explorer**.
2. Right-click `dummy` → **Show In** → **System Explorer** → a Windows file window opens: its folder is in the workspace (class: `D:\WS APS\dummy`). Keep that window open.
3. Right-click `dummy` → **Delete** → a **Delete Resources** window opens, asking to remove project 'dummy' from the workspace, with a checkbox **Delete project contents on disk (cannot be undone)** and the project location under it. Leave the box unticked → **OK**. `dummy` disappears from Project Explorer.
4. Refresh the file window: `dummy` is [still there](#tip "Without the tick, Studio only forgets the project. The folder stays on disk.").
5. **File** → **New** → **Mule Project** → name `dummy` again. Expected error, shown in the New Mule Project window: a folder named dummy already exists under the specified project location.
6. Fix: delete the `dummy` folder in the file window by hand → back in Studio the project can now be created.
7. Right-click `dummy` → **Delete** → **tick** Delete project contents on disk → **OK** → gone from Studio and from the file window.

## 4. Export a project as a JAR

1. **Project Explorer** → right-click the project → **Export** (or menu bar → **File** → **Export**). A window opens with a list of folders.
2. Expand **Mule** → **Anypoint Studio Project to Mule Deployable Archive (includes Studio metadata)** → **Next**.
3. The **Export Mule Project** page opens ("Export a Mule project as a deployable archive"). Settings as in class:

| Field | Value |
|---|---|
| JAR file | a folder of your choice + the project name (class: `C:\Users\<user>\activemq-demo`) |
| Attach project sources | ticked |
| Only export project sources | unticked |
| Include project modules and dependencies | ticked |

4. **Finish** → a message: "Project exported successfully at …". The class exported `activemq-demo.jar`; it appeared in `C:\Users\<user>\`.

Keep [Include project modules and dependencies](#tip "The dialog says a lightweight package without them won't deploy to CloudHub, though Studio can still import it.") ticked. Share the JAR through Teams, SharePoint or a shared drive.

## 5. Import a JAR

1. Menu bar → **File** → **Import**. A window opens with a list of folders.
2. Expand **Anypoint Studio** → **Packaged mule application (.jar)** → **Next**.
3. The **Mule Import from Deployable Archive** page opens. File: click the browse button and pick the JAR. Project Name: a new name.
4. **Finish** → a progress bar runs to 100% → the project shows in **Project Explorer**.

If the name is taken, a message shows at the top of that page and **Finish** [stays disabled](#tip "The class saw: A project with name activemq-demo already exists in D:\WS APS. Changing the name fixed it; it was imported as activemq-demo-1.").

## 6. Menu options to try

All in the menu bar along the top of the window.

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

- **Source** → **Format**: open the **Configuration XML** tab under the canvas, right-click inside the XML → **Source** → **Format**.
- Search example from class: `Q.test` found `destination="Q.test"` in `src/main/mule/activemq-demo.xml`, line 39. The result shows in the **Search** tab of the bottom panel; double-click it to open the file at that line.
- [Build Automatically](#tip "Saving rebuilds and redeploys the running app. With it off, you stop and redeploy yourself.") on (a tick beside it in the **Project** menu), plus [Clean](#tip "Old build output can make the app act like an older version. Clean, then run again.") when changes don't show.
- **Help** → **About Anypoint Studio** opened a window showing Version **7.12.0**, Build Id 202203291742.

## 7. Bring back a closed tab

1. Close the **Console** (the **x** on its tab in the bottom panel) → menu bar → **Window** → **Show View** → **Console** → the tab is back at the bottom.
2. Close the **Mule Palette** (the **x** on its tab, right side) → **Window** → **Show View** → **Mule Palette** → it is back on the right.
3. Close the **Mule Debugger** → **Window** → **Show View** → **Other…** → a window with a list of views opens → **Mule Debugger** → **Open** ([not in the short list](#tip "The short Show View list may not include it, so look under Other.")).
4. Layout messed up → **Window** → **Perspective** → **Reset Perspective** → every panel goes back to its default place.

## 8. Save and Save All

1. Change two XML files: both tabs along the top of the canvas show a `*` before the name.
2. Click one tab → **Ctrl+S** → only that tab loses the `*`.
3. **Ctrl+Shift+S** (Save All) → both saved; no `*` left.

## 9. Design and Debug mode

Top right corner of Studio, at the end of the toolbar: **Mule Design** for building, **Mule Debug** for stepping through. Clicking Mule Debug rearranges the panels for the debugger. The class dragged the **Mule Debugger** tab to the bottom for a bigger view.

## 10. Switch workspace

1. In Windows, make a new empty folder (class: `D:\WS Dummy`).
2. Menu bar → **File** → **Switch Workspace** → **Other…**.
3. The **Anypoint Studio Launcher** window opens ("Select a directory as workspace"). Workspace: the new folder → **Launch**.
4. Studio closes and restarts → a welcome pop-up → **Continue to Studio**.
5. **Project Explorer** is empty. The new folder holds only [`.metadata`](#tip "Studio's own settings and plugin information. Projects appear only after you create or import them.").
6. Back: **File** → **Switch Workspace** → pick the old workspace from the list (class: `D:\WS APS`) → Studio restarts and all projects are back in Project Explorer.

Use a new workspace when a workspace or project gets [corrupted](#tip "Same Studio, fresh folder: a quick way out of a broken workspace.").
