# Day 55 Super steps: CI/CD setup (Java, Maven, Jenkins, Git, GitHub repository and branch)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

## 0. Where things are today

Today is mostly installing software, so you move between several windows:

- **Anypoint Studio**: only the **Project Explorer** on the left (section 2).
- **Command Prompt**: Windows search (taskbar) → type `cmd` → **Command Prompt**. A black window where you type a command and press **Enter**; the answer prints under it.
- **Environment Variables window**: opened from the System Properties window (section 5). It has two boxes, one under the other: **User variables** on top, **System variables** below, each with **New**, **Edit** and **Delete** buttons under it.
- **GitHub in the browser**: after you sign in, the **New** button for a repository is on your dashboard; inside a repository, the **branch dropdown** (it shows `main`) is at the top left, above the file list.

## 1. The software list

| Software | Why |
|---|---|
| Anypoint Platform, Anypoint Studio | Build and deploy the project |
| Java, Maven | Jenkins needs them installed on the system |
| GitHub | Remote code repository |
| Git | Moves code between your laptop and GitHub |
| Postman | Testing |
| Jenkins | The CI/CD tool |

Install Java and Maven [yourself](#tip "Studio has its own Java and Maven inside; Jenkins can't use those.").

Download links from the class notes:

```text
JAVA: https://www.techspot.com/downloads/5553-java-jdk.html
MAVEN: https://archive.apache.org/dist/maven/maven-3/3.8.6/binaries/
JENKINS: https://www.jenkins.io/download/
GIT: https://git-scm.com/downloads
```

## 2. Look inside a project folder

1. In Studio's **Project Explorer** (left), right-click any project → **Show In** → **System Explorer**. Windows File Explorer opens on the project folder.
2. What you see there:

| Item | Note |
|---|---|
| `pom.xml`, `mule-artifact.json` | Main files |
| `src/main/mule` | The flow XML files |
| `src/main/resources` | `log4j2.xml`, properties, generated DataWeave |
| `.classpath`, `.settings`, `target` | Can be ignored |

## 3. Install Java

1. Browser → the TechSpot link → Java SE JDK **11** → click the download button for the `.exe` ([why TechSpot](#tip "Oracle asks you to create an account before downloading; TechSpot has a direct link.")).
2. In your Downloads folder, double-click the `.exe` → the installer window opens → **Next** → **Next** → **Finish**. Not an admin? Right-click the `.exe` → **Run as administrator** (Windows asks for admin credentials).
3. Open **Command Prompt** and type:

```bat
java -version
```

The version prints under it. Class result: `java 11.0.21 LTS`.

[Correction](#tip "Jenkins 2.479.3 LTS, downloaded below, needs Java 17 or 21. Java 11 support ended with 2.479.1 LTS. A Jenkins downloaded today needs Java 21."): the class installed Java 11, but that doesn't run the Jenkins it downloaded. Install Java **21** for a current Jenkins.

To remove a Java version: **Control Panel** → **Programs and Features** → find Java in the list → right-click it → **Uninstall**.

## 4. Install Maven 3.8.6

1. Browser → the Apache archive link → `3.8.6/binaries/` (a plain list of file names) → click `apache-maven-3.8.6-bin.zip` to download it.
2. Right-click the zip in Downloads → extract. Move the `apache-maven-3.8.6` folder to a software folder (class: `D:\Softwares\apache-maven-3.8.6`). Inside it you see a `bin` folder; you need that path in the next step.

## 5. Set the environment variables

1. Windows search (taskbar) → type `environment` → click **Edit the system environment variables**. The System Properties window opens → click **Environment Variables** (bottom right). The Environment Variables window opens with its two boxes.
2. Use the [System variables](#tip "User variables work only for your Windows user. System variables work for every user.") box (the lower one), not User variables.
3. Under the System variables box click **New** → Variable name `MAVEN_HOME` → Variable value `D:\Softwares\apache-maven-3.8.6` → **OK**. `MAVEN_HOME` now shows in the list.
4. In the same box, click the **Path** row → **Edit**. A list of folders opens → **New** (on the right) → an empty line appears at the bottom → type `D:\Softwares\apache-maven-3.8.6\bin` → **OK** → **OK** (and **OK** on System Properties).
5. [Restart](#tip "In class Java worked without a restart; Maven needed one.") the computer.
6. Open a new **Command Prompt** and check:

```bat
mvn -v
```

Expected: a few lines with Maven 3.8.6 and the Java it uses.

## 6. Download Jenkins

1. Browser → jenkins.io → **Download**. The page lists LTS and weekly releases, each with packages (Generic Java package (.war), Docker, Windows …). Under LTS (class: **2.479.3**) click **Generic Java package (.war)** → it saves `jenkins.war` in Downloads.

Commands from the class notes, for the next session ([not run yet](#tip "Jenkins was only downloaded in this class. It is started in the following sessions.")):

```bat
java -jar jenkins.war
java -jar jenkins.war --httpPort=8899
```

The first starts Jenkins on port 8080; the second on another port.

## 7. Install Git

1. Browser → git-scm.com → **Downloads** → **Windows** (class: **2.48.1**) → run the `.exe` → **Next** … **Finish** (keep the defaults).
2. Check: right-click an empty spot on the Desktop → **Show more options** → **Git Bash** now appears in that menu ([only after installing Git](#tip "Git Bash is a command prompt for git commands.")).

## 8. Create a GitHub account

1. Browser → github.com → **Sign up** (top right) → the Create your free account page asks for email, password, username (your own).
2. If GitHub says the password is in a list of commonly used passwords, make it longer.
3. Solve the **Verify your account** puzzle → GitHub emails you a code → type it in.
4. Expected: the GitHub dashboard.

## 9. Create the repository

On the dashboard click **New** (next to your repositories list). The Create a new repository page opens:

| Field | Value |
|---|---|
| Repository name | `cicd-app-7303` |
| Description | `this is a demo application or project used to demonstrate cicd deployment` |
| Public / Private | **Private** |
| Add a README file | Ticked |
| Add .gitignore | Left out |
| License | Left as is |

Use your own [repository name](#tip "One repository per project, named like the API. In companies the DevOps team creates them so names follow the standard."); companies use [Private](#tip "Only people you allow can see it.").

→ **Create repository** (green button at the bottom). Expected: the repository page `cicd-app-7303`, with the branch dropdown showing **main** and one file, `README.md`, in the list.

[.gitignore](#tip "Lists files Git should not push, such as the target folder. The Deep dive tab suggests adding one before the first commit.") was skipped in class.

## 10. Create the develop branch

1. On the repository page, click the branch dropdown (top left, shows `main`) → at its bottom, **View all branches**. The Branches page opens → **New branch** (green button, top right).
2. A small window: Branch name `develop` → Source **main** → **Create new branch**.
3. Expected: the Branches page lists two branches; open the dropdown and pick `develop`: it has only the README.

Some companies use one [branch per environment](#tip "One common model. Others build once from main and promote the same jar through the environments."):

| Branch | Environment |
|---|---|
| `develop` | Dev |
| `qa` | SIT |
| `main` / `master` | Production |

## 11. The pom.xml plugin (shown in the notes, used next sessions)

Where it is: Studio **Project Explorer** → your project → double-click `pom.xml` → it opens in the middle as a new tab. Not changed in class yet. Keep the username and password as [placeholders](#tip "The real values come from Jenkins when the pipeline runs, never from the file in GitHub."):

```xml
<plugin>
  <groupId>org.mule.tools.maven</groupId>
  <artifactId>mule-maven-plugin</artifactId>
  <version>${mule.maven.plugin.version}</version>
  <extensions>true</extensions>
  <configuration>
    <cloudHubDeployment>
      <uri>https://anypoint.mulesoft.com</uri>
      <muleVersion>${mule.version}</muleVersion>
      <username>${anypoint.username}</username>
      <password>${anypoint.password}</password>
      <!-- the rest was cut off in the class notes -->
    </cloudHubDeployment>
  </configuration>
</plugin>
```

Next session: clone the repository with Git, push the Mule project, then build the Jenkins pipeline.
