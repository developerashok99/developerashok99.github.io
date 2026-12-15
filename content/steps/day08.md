# Day 8 Steps: project folders, pom.xml and flows

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

The class used the Day 7 project `hello-world-demo-app`.

## 1. See the project on disk

1. Package Explorer → right-click `hello-world-demo-app` → **Show In** → **System Explorer**.
2. The [workspace](#tip "The folder where Studio keeps all your projects.") folder opens. Open the project folder and look inside `src/main/mule`.

What you should find:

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

## 2. Add a second configuration file

1. Right-click `src/main/mule` → **New** → **Mule Configuration File**.
2. Project: `hello-world-demo-app`, Name: `test` → **Finish**.
3. `test.xml` appears in `src/main/mule`, empty.

## 3. Create flows two ways

1. Drag any component (e.g. a **Logger**) onto the empty canvas → a flow is created around it, named `testFlow`.
2. Mule Palette → search `flow` (or **Core** → **Scopes** → **Flow**) → drag **Flow** onto the canvas → `testFlow1`. Repeat → `testFlow2`, `testFlow3`.

## 4. Call another flow with Flow Reference

1. In `testFlow`, after the Logger → drag **Flow Reference**.
2. **Flow name** dropdown → it lists [every flow in the project](#tip "Flow Reference works across XML files of the same project, so hello-world-demo-appFlow from the other file is listed too.") → pick one, e.g. `testFlow1`.
3. Flows called by reference need [no Listener](#tip "Only the main flow needs a source. A called flow starts from the Flow Reference.").

## 5. Watch Message Flow and Configuration XML stay in step

1. In `test.xml` → **Message Flow** tab → select `testFlow2` → delete it → **Ctrl+S**.
2. **Configuration XML** tab → `testFlow2` is gone there too ([same code](#tip "Configuration XML is the project code. Message Flow is only a picture of it.")).
3. **Global Elements** tab → the configs made with **+** (Listener, Database) are here, [usable anywhere](#tip "A Listener in test.xml can reuse the HTTP_Listener_config created in the main XML.") in the project.

`test.xml` after the demo (`doc:id` values left out):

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

Every flow has three parts: **Source**, **Process**, **Error handling**.

1. Drag the **HTTP Listener** into **Process** → [not allowed](#tip "The Listener is a source. It only goes in Source.").
2. Drag **HTTP Request** into **Source** → not allowed (it is a processor).

## 7. Remove and add modules, watch pom.xml

1. Open `pom.xml` (project root) → look at `<dependencies>`.
2. Mule Palette → right-click **Sockets** → **Remove module** → its `<dependency>` [disappears](#tip "Adding or removing a module in the palette edits pom.xml for you.") from pom.xml.
3. Mule Palette → **Add Modules** → drag **Sockets** back (choose the version → **OK**) → the dependency comes back and Studio downloads the JARs.
4. Remove **Database** the same way → its dependency is gone.
5. Drag a **Database** operation into a flow → the dependency is added again first, then the JARs download.
6. Remove **HTTP** → the Listener in the flow stops working. Add it back with **Add Modules**.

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

Identity, as on screen:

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

Properties and how one is used:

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

Build plugins: `maven-clean-plugin` 3.0.0 ([the class called it](#tip "The instructor said 'mule clean plugin'; the screen shows Maven's standard maven-clean-plugin.") the mule clean plugin) and `mule-maven-plugin`. Repositories: `anypoint-exchange-v3` and `mulesoft-releases`. Leave them as they are.

## 9. mule-artifact.json

```json
{
  "minMuleVersion": "4.4.0"
}
```

This is the [oldest runtime](#tip "minMuleVersion is a minimum. The app also runs on newer 4.x runtimes; older ones refuse it.") the app accepts. Studio 7.12 came with runtime 4.4.0; "Mule 4.x developer" means the runtime, not Studio.
