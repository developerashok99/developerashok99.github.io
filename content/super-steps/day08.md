# Day 8 Super steps: project folders, pom.xml and flows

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

The class used the Day 7 project `hello-world-demo-app`. The class's Studio called the left panel **Package Explorer**; on newer Studios it is **Project Explorer**. It is the same panel.

## 1. See the project on disk

1. **Project Explorer** (left) → right-click `hello-world-demo-app` → **Show In** → **System Explorer**.
2. A Windows file window opens on the [workspace](#tip "The folder where Studio keeps all your projects.") folder, with one folder per project. Open the project folder, then `src/main/mule`: the flow XML files are there.

What you should find (the same folders show in **Project Explorer** when you click the **>** arrow beside the project):

```text
hello-world-demo-app/
├── src/main/mule/          flows (configuration XML files)
├── src/main/java/          custom Java (empty)
├── src/main/resources/     log4j2.xml, application-types.xml, api/
├── src/test/java/          JUnit (not used)
├── src/test/munit/         MUnit tests
├── src/test/resources/     files for MUnit tests
├── target/                 build output (JAR)
├── mule-artifact.json
└── pom.xml
```

Below the folders, **Project Explorer** also lists the libraries Studio added: **HTTP**, **Sockets**, **JRE System Library** and **Mule Server** (4.4.0 EE in class).

## 2. Add a second configuration file

1. **Project Explorer** → expand the project → right-click the `src/main/mule` folder → **New** → **Mule Configuration File**.
2. A small window opens. Project: `hello-world-demo-app`, Name: `test` → **Finish** (bottom right).
3. `test.xml` appears under `src/main/mule` in **Project Explorer**, and a new tab `test` opens along the top of the canvas. The canvas is empty.

## 3. Create flows two ways

1. **Mule Palette** (right) → left column → **Core** → right column, under **Components** → **Logger**. Drag it onto the empty canvas. A flow box with a blue title bar appears around it, named `testFlow`, with the Logger icon inside.
2. **Mule Palette** → type `flow` in **Search in palette** at the top (or **Core** → under the **Scopes** heading → **Flow**). Drag **Flow** onto empty canvas space below the first flow. A second, empty flow box appears: `testFlow1`. Repeat twice → `testFlow2`, `testFlow3`. The boxes stack one under another.

## 4. Call another flow with Flow Reference

1. **Mule Palette** → **Core** → under **Components** → **Flow Reference**. Drag it into `testFlow`, to the right of the Logger. An arrow joins them.
2. Click the Flow Reference → bottom panel → **Mule Properties** → **Flow name** dropdown. It lists [every flow in the project](#tip "Flow Reference works across XML files of the same project, so hello-world-demo-appFlow from the other file is listed too.") → pick one, e.g. `testFlow1`.
3. Flows called by reference need [no Listener](#tip "Only the main flow needs a source. A called flow starts from the Flow Reference."): `testFlow1` stays an empty box.

## 5. Watch Message Flow and Configuration XML stay in step

1. In the `test` tab, under the canvas → **Message Flow** tab (you are on it by default) → click the blue title bar of `testFlow2` → press **Delete**. The box disappears. **Ctrl+S**: the `*` before the tab name goes away.
2. Under the canvas → **Configuration XML** tab (next to Global Elements). The canvas turns into XML text: `testFlow2` is gone there too ([same code](#tip "Configuration XML is the project code. Message Flow is only a picture of it.")).
3. Under the canvas → **Global Elements** tab (between the other two). It lists the configs made with the **+** button (Listener, Database), [usable anywhere](#tip "A Listener in test.xml can reuse the HTTP_Listener_config created in the main XML.") in the project.

`test.xml` after the demo (`doc:id` values left out), as the **Configuration XML** tab shows it:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<mule xmlns="http://www.mulesoft.org/schema/mule/core" ...>
  <flow name="testFlow">
    <logger level="INFO" doc:name="Logger"/>
    <flow-ref doc:name="Flow Reference" name="testFlow1"/>
  </flow>
  <flow name="testFlow1"/>
  <flow name="testFlow3"/>
</mule>
```

The flow-ref's target name was not readable on screen; `testFlow1` is for practice.

## 6. Try the wrong section

Every flow box has three parts: **Source** (left part of the box), **Process** (the rest of the box) and **Error handling** (the folding section at the bottom of the box).

1. **Mule Palette** → left column → **HTTP** → right column → **Listener**. Drag it into the **Process** part of a flow → [not allowed](#tip "The Listener is a source. It only goes in Source."): Studio does not drop it there.
2. **Mule Palette** → **HTTP** → **Request**. Drag it into the **Source** part → not allowed either (it is a processor).

## 7. Remove and add modules, watch pom.xml

1. **Project Explorer** → double-click `pom.xml` (in the project root, under the folders). It opens as a new tab in the middle. Scroll to `<dependencies>`.
2. **Mule Palette** → left column → right-click **Sockets** → **Remove module**. Click back on the `pom.xml` tab: the Sockets `<dependency>` [disappears](#tip "Adding or removing a module in the palette edits pom.xml for you.").
3. **Mule Palette** → left column → **Add Modules**. The right column lists the modules you can add. Drag **Sockets** over to the left column. A small window asks for the version → choose it → **OK**. The dependency is back in pom.xml, and Studio downloads the JARs.
4. Remove **Database** the same way (right-click it in the left column → **Remove module**) → its dependency is gone from pom.xml.
5. Drag a **Database** operation into a flow → the dependency is added again first, then the JARs download and show in the libraries list in **Project Explorer**.
6. Remove **HTTP** → the Listener on the canvas stops working. Add it back with **Add Modules**.

New projects get [HTTP and Sockets](#tip "Added by default, so you never add HTTP yourself.") already.

The dependencies seen in class:

```xml
<dependency>
  <groupId>org.mule.connectors</groupId>
  <artifactId>mule-http-connector</artifactId>
  <version>1.6.0</version>
  <classifier>mule-plugin</classifier>
</dependency>
<dependency>
  <groupId>org.mule.connectors</groupId>
  <artifactId>mule-sockets-connector</artifactId>
  <version>1.2.2</version>
  <classifier>mule-plugin</classifier>
</dependency>
<dependency>
  <groupId>org.mule.connectors</groupId>
  <artifactId>mule-db-connector</artifactId>
  <version>1.12.1</version>
  <classifier>mule-plugin</classifier>
</dependency>
```

## 8. Read the rest of pom.xml

In the `pom.xml` tab, scroll to the top. Identity, as on screen:

```xml
<groupId>com.mycompany</groupId>
<artifactId>hello-world-demo-app</artifactId>
<version>1.0.0-SNAPSHOT</version>
<packaging>mule-application</packaging>
<name>hello-world-demo-app</name>
```

| Element | Meaning |
|---|---|
| groupId | Your organisation, as a reversed domain (`flipkart.com` → `com.flipkart`) |
| artifactId | Your project, usually the project name |
| version | `1.0.0`, `1.0.1` … |
| packaging | `mule-application` |

The artifactId must be [unique](#tip "Built JARs are stored by groupId, artifactId and version. Two projects with the same pair would overwrite each other.").

A little lower: the properties, and further down how one is used:

```xml
<properties>
  <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  <app.runtime>4.4.0-20220221</app.runtime>
  <mule.maven.plugin.version>3.5.4</mule.maven.plugin.version>
</properties>

<plugin>
  <groupId>org.mule.tools.maven</groupId>
  <artifactId>mule-maven-plugin</artifactId>
  <version>${mule.maven.plugin.version}</version>
  <extensions>true</extensions>
</plugin>
```

Build plugins: `maven-clean-plugin` 3.0.0 ([the class called it](#tip "The instructor said 'mule clean plugin'; the screen shows Maven's standard maven-clean-plugin.") the mule clean plugin) and `mule-maven-plugin`. Repositories (at the bottom of the file): `anypoint-exchange-v3` and `mulesoft-releases`. Leave them as they are.

## 9. mule-artifact.json

**Project Explorer** → double-click `mule-artifact.json` (project root, next to pom.xml). It opens as a tab:

```json
{
  "minMuleVersion": "4.4.0"
}
```

This is the [oldest runtime](#tip "minMuleVersion is a minimum. The app also runs on newer 4.x runtimes; older ones refuse it.") the app accepts. Studio 7.12 came with runtime 4.4.0; "Mule 4.x developer" means the runtime, not Studio.
