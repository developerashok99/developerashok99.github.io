# Day 55 Steps: CI/CD setup (Java, Maven, Jenkins, Git, GitHub repository and branch)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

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

Right-click a project → **Show In** → **System Explorer**:

| Item | Note |
|---|---|
| `pom.xml`, `mule-artifact.json` | Main files |
| `src/main/mule` | The flow XML files |
| `src/main/resources` | `log4j2.xml`, properties, generated DataWeave |
| `.classpath`, `.settings`, `target` | Can be ignored |

## 3. Install Java

1. TechSpot link → Java SE JDK **11** → download the `.exe` ([why TechSpot](#tip "Oracle asks you to create an account before downloading; TechSpot has a direct link.")).
2. Double-click → **Next** → **Next** → **Finish**. Not an admin? Right-click → **Run as administrator**.
3. Check in Command Prompt:

```bat
java -version
```

Class result: `java 11.0.21 LTS`.

[Correction](#tip "Jenkins 2.479.3 LTS, downloaded below, needs Java 17 or 21. Java 11 support ended with 2.479.1 LTS. A Jenkins downloaded today needs Java 21."): the class installed Java 11, but that doesn't run the Jenkins it downloaded. Install Java **21** for a current Jenkins.

To remove a Java version: Control Panel → **Programs and Features** → find Java → right-click → **Uninstall**.

## 4. Install Maven 3.8.6

1. Apache archive → `3.8.6/binaries/` → download `apache-maven-3.8.6-bin.zip`.
2. Extract it. Move the `apache-maven-3.8.6` folder to a software folder (class: `D:\Softwares\apache-maven-3.8.6`).

## 5. Set the environment variables

1. Windows search → **Edit the system environment variables** → **Environment Variables**.
2. Use the [System variables](#tip "User variables work only for your Windows user. System variables work for every user.") box, not User variables.
3. **New** → Variable name `MAVEN_HOME` → value `D:\Softwares\apache-maven-3.8.6` → **OK**.
4. Select **Path** → **Edit** → **New** → `D:\Softwares\apache-maven-3.8.6\bin` → **OK** → **OK**.
5. [Restart](#tip "In class Java worked without a restart; Maven needed one.") the computer.
6. Check:

```bat
mvn -v
```

Expected: Maven 3.8.6 and the Java it uses.

## 6. Download Jenkins

1. jenkins.io → **Download** → LTS (class: **2.479.3**) → **Generic Java package (.war)** → saves `jenkins.war`.

Commands from the class notes, for the next session ([not run yet](#tip "Jenkins was only downloaded in this class. It is started in the following sessions.")):

```bat
java -jar jenkins.war
java -jar jenkins.war --httpPort=8899
```

The first starts Jenkins on port 8080; the second on another port.

## 7. Install Git

1. git-scm.com → **Downloads** → Windows (class: **2.48.1**) → run the `.exe` → **Next** … **Finish**.
2. Check: right-click on the Desktop → **Show more options** → **Git Bash** appears ([only after installing Git](#tip "Git Bash is a command prompt for git commands.")).

## 8. Create a GitHub account

1. github.com → **Sign up** → email, password, username (your own).
2. If GitHub says the password is in a list of commonly used passwords, make it longer.
3. Solve the **Verify your account** puzzle → enter the code sent to your email.
4. Expected: the GitHub dashboard.

## 9. Create the repository

**New** repository:

| Field | Value |
|---|---|
| Repository name | `cicd-app-7303` |
| Description | `this is a demo application or project used to demonstrate cicd deployment` |
| Public / Private | **Private** |
| Add a README file | Ticked |
| Add .gitignore | Left out |
| License | Left as is |

Use your own [repository name](#tip "One repository per project, named like the API. In companies the DevOps team creates them so names follow the standard."); companies use [Private](#tip "Only people you allow can see it.").

→ **Create repository**. Expected: `cicd-app-7303` with a **main** branch and `README.md`.

[.gitignore](#tip "Lists files Git should not push, such as the target folder. The Deep dive tab suggests adding one before the first commit.") was skipped in class.

## 10. Create the develop branch

1. Branch dropdown (shows `main`) → **View all branches** → **New branch**.
2. Branch name `develop` → Source **main** → **Create new branch**.
3. Expected: two branches; `develop` has only the README.

Some companies use one [branch per environment](#tip "One common model. Others build once from main and promote the same jar through the environments."):

| Branch | Environment |
|---|---|
| `develop` | Dev |
| `qa` | SIT |
| `main` / `master` | Production |

## 11. The pom.xml plugin (shown in the notes, used next sessions)

Not changed in class yet. Keep the username and password as [placeholders](#tip "The real values come from Jenkins when the pipeline runs, never from the file in GitHub."):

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
