# Day 55 Deep dive: CI/CD with Jenkins, Git and Maven, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the slides, the downloads, the environment variables and the new GitHub repository. This page explains the topic: what a pipeline really does with your Mule project, why Maven sits in the middle of it, where passwords must live, and what to check when a build fails. It also corrects one version problem from class, adds the Linux setup, and shows how real teams run it. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day55.md).

## 1. The problem in one minute

Until now, deploying meant: export a jar from Studio on your laptop, open Runtime Manager, upload it. That works for one developer. Now picture a team of five.

Ravi exports a jar from his laptop on Friday evening and deploys it to prod. Nobody else has his exact code: he had a small fix that was never pushed. On Monday Sita deploys from her laptop, and Ravi's fix disappears from prod. Nobody knows which version is running, nobody ran the tests, and the prod Anypoint password is saved in five Studio installations.

A pipeline fixes this by changing one rule: **nobody deploys from a laptop.** Code goes into a shared repository, and a server builds, tests and deploys it from there, the same way every time. What runs in prod is then always something you can find in the repository, with a name, a date and an author.

## 2. The idea that makes everything else make sense

**Jenkins doesn't know anything about Mule.** It is a program that runs commands on a machine when something happens. The command that does the real work is **Maven**, the same build tool Studio runs inside itself when you press Run. Your project's `pom.xml` tells Maven what to build, which plugins to use and where to deploy. So the pipeline is, at heart, "fetch the code, run `mvn`, report the result".

```mermaid
flowchart TD
  Push[Developer pushes code] --> Repo[GitHub repository]
  Repo --> Job[Jenkins job starts]
  Job --> Build["mvn clean package"]
  Build --> Test[MUnit tests run]
  Test --> Deploy["mvn deploy -DmuleDeploy"]
  Creds[Jenkins credentials store] -.-> Deploy
  Deploy --> Live[App running on CloudHub]
```

What follows from it:

- **If it doesn't build with `mvn` on the command line, it won't build in Jenkins.** Before blaming Jenkins, run `mvn clean package` in your project folder. That is also the fastest way to debug a red build.
- **The build machine needs everything Maven needs:** the right Java, Maven itself, network access to MuleSoft's Maven repositories, and credentials for any private ones. That is why the class installed Java and Maven before Jenkins. Studio has its own copies inside; Jenkins can't use them.
- **The pom is code too.** The deploy target (CloudHub, the environment, the worker size) is written in the pom's Mule Maven plugin section, so it is reviewed and versioned like the flows.
- **Each stage only runs if the one before it passed.** A failed MUnit test stops the deploy. That is the whole point: a broken build never reaches any environment.

### What is in the repository, and what isn't

A Studio project is a folder of text files: the flow XML in `src/main/mule`, DataWeave and properties in `src/main/resources`, tests in `src/test/munit`, and `pom.xml` plus `mule-artifact.json` at the top ([super-detailed §4.3](../super-detailed-notes/day55.md#43-whats-in-a-project-folder)). That is all Git needs. What it must **not** contain:

- `target/`: build output, recreated by every build.
- Studio's local folders and files, such as `.mule/`; many teams also leave out Eclipse's `.settings/` and `.classpath`.
- Any password, key or token, even in a "private" repository.

That is what `.gitignore` is for. The class skipped it when creating the repository; add one before the first commit:

```text
target/
.mule/
.settings/
.classpath
*.log
```

## 3. Build it, with a check after each step

The class installed the software and created the repository ([super-detailed §7–10](../super-detailed-notes/day55.md#7-installing-java-11)). Here is the same setup, with the check that proves each piece works, and the reason for each one.

### Step 1: Java, in a version your Jenkins accepts

Jenkins is a Java program, so it runs on whatever `java` it finds. **The class installed Java 11 and downloaded Jenkins 2.479.3 LTS. These don't go together.** The Jenkins Java support policy says the last releases that ran on Java 11 were 2.462.3 (LTS) and 2.462 (weekly); from LTS 2.479.1 Jenkins needs Java 17 or 21. Java 17 support has since ended as well (the last were LTS 2.541.3 and weekly 2.544), so a Jenkins you download today needs **Java 21** (or 25).

So pick the Java version from the Jenkins version, not the other way round, and check the policy page when you install.

**You should see:** `java -version` prints the version you expect. If you have several installed, this is the one Jenkins will use unless told otherwise.

**The Java for Jenkins and the Java for your Mule build can differ.** Jenkins itself may run on Java 21 while your Mule 4 project needs Java 17 (or 8/11 for older runtimes) to build. Jenkins lets you register several JDKs (Manage Jenkins → Tools) and choose one per job.

### Step 2: Maven

Download the binary archive, unpack it, and put its `bin` folder on `PATH` so `mvn` works from any folder. The class used Maven 3.8.6. Use the version your team uses; the Mule Maven plugin page lists what it needs.

**You should see:** `mvn -v` prints Maven's version **and the Java it will use**. Read that second line: if it shows a different Java than you expected, `JAVA_HOME` points somewhere else.

Then the real test, before Jenkins exists: in your Mule project folder, run

```bash
mvn clean package
```

**You should see:** `BUILD SUCCESS` and a jar in `target/` ending in `-mule-application.jar`. The first run downloads many files into `~/.m2/repository`; later runs are faster. If this fails, fix it here: Jenkins will fail the same way.

### Step 3: Jenkins

`java -jar jenkins.war` starts Jenkins on port 8080; `--httpPort=8899` changes the port. On first start Jenkins prints an **initial admin password** in its console (and saves it in a file under its home folder). Open `http://localhost:8080`, paste it, install the suggested plugins, and create your admin user.

**You should see:** the Jenkins dashboard. If the browser can't connect, check the console: a "port already in use" message means another program has 8080 (often another Java app), so start with `--httpPort`.

**Where Jenkins keeps its data:** started with `java -jar`, Jenkins uses a `.jenkins` folder in your home directory. Jobs, credentials and plugins live there. Back it up; delete it and Jenkins starts from zero.

### Step 4: Git and the repository

Git is the command-line tool that copies code between your machine and GitHub. Create the repository on GitHub (private, with a README, as in class), then clone it:

```bash
git clone https://github.com/<you>/cicd-app-7303.git
cd cicd-app-7303
git switch develop
```

**You should see:** a folder with `README.md`, and `git branch` shows `* develop`.

When Git asks for a password over HTTPS, your GitHub **account password won't work**: GitHub stopped accepting it for Git operations in 2021. Use a **personal access token** in its place, or set up an SSH key (see On Linux).

### Step 5: the Mule Maven plugin in the pom

This is what makes `mvn deploy` mean "deploy to CloudHub". The class's notes showed a `cloudHubDeployment` block with the Anypoint username and password as `${...}` placeholders. Keep them as placeholders: the real values come from Jenkins at run time, never from the file.

For CloudHub 2.0 the block is `cloudhub2Deployment`; MuleSoft's *Deploy Applications to CloudHub 2.0 Using the Mule Maven Plugin* page shows it with the environment, target (the private or shared space), replicas, vCores and properties. It lists three ways to log in, use only one:

- a `<server>` id pointing at credentials in Maven's `settings.xml`;
- `<username>` and `<password>`;
- a **connected app**: `<connectedAppClientId>`, `<connectedAppClientSecret>` and `<connectedAppGrantType>client_credentials</connectedAppGrantType>`.

Prefer the connected app. It is a separate identity with only the permissions the pipeline needs, it isn't tied to a person who might leave, and it doesn't break when someone turns on multi-factor login. For CloudHub 2.0, the same page says the application must already be published in **Exchange**, which is an extra step in the pipeline.

**You should see:** `mvn clean deploy -DmuleDeploy` from your own terminal, with the values passed as `-D` arguments, deploys the app. Run it once by hand before automating it.

### Step 6: the first pipeline

A pipeline is usually written as a `Jenkinsfile` in the repository, so it is versioned with the code:

```groovy
pipeline {
  agent any
  stages {
    stage('Build and test') {
      steps { sh 'mvn -B clean package' }
    }
    stage('Deploy to dev') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'anypoint-dev',
            usernameVariable: 'AP_USER', passwordVariable: 'AP_PASS')]) {
          sh 'mvn -B deploy -DmuleDeploy -Danypoint.username="$AP_USER" -Danypoint.password="$AP_PASS"'
        }
      }
    }
  }
}
```

Why each piece is there:

- `-B` (batch mode) keeps Maven's log plain and never waits for input.
- `withCredentials` takes the secret from **Jenkins' credentials store** (Manage Jenkins → Credentials), puts it in an environment variable for that one step, and masks it as `****` if it appears in the log.
- The `sh` command is in **single quotes**, so the shell, not Groovy, fills in `$AP_PASS`. Jenkins' own documentation warns that double quotes put the secret into the Groovy string, where it can leak.

**You should see:** the job's stage view shows each stage turning green, and the app appears in Runtime Manager. Break an MUnit test on purpose: the build stage turns red and no deploy happens.

## 4. The doubts you will have

### 4.1 Continuous delivery or continuous deployment?

The class used "CD" for continuous deployment. The letters are used for both, and the difference matters in interviews:

- **Continuous delivery**: every change that passes the pipeline is *ready* to release; a person presses the button for production.
- **Continuous deployment**: every change that passes goes to production with no human step.

Most Mule teams do delivery: automatic to dev (and often SIT), with an approval for UAT and prod.

### 4.2 Where do the credentials live?

In the pipeline tool's secret store, and nowhere else. Concretely:

- **Anypoint credentials** (connected app id and secret) in Jenkins credentials, passed to Maven as `-D` arguments or written into a temporary `settings.xml` for the run.
- **Maven repository passwords** in `settings.xml` on the build machine (for a Jenkins service on Linux, `/var/lib/jenkins/.m2/settings.xml`), or supplied by Jenkins' Config File Provider plugin.
- **The secure-properties key** for each environment ([Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it)) in Jenkins credentials, passed to the app as a secure deployment property.

Never in `pom.xml`, never in the Jenkinsfile, never in the repository. Git keeps history forever: a password committed and then deleted is still in the history, and must be treated as leaked and changed.

### 4.3 What is `settings.xml` and how does it relate to the pom?

The pom says *what* to build and *which repositories* exist (each with an `<id>`). `settings.xml` belongs to the machine or user and says *who you are* for each repository: a `<server>` entry whose `<id>` matches the id in the pom.

```xml
<settings>
  <servers>
    <server>
      <id>anypoint-exchange-v3</id>
      <username>${env.EXCHANGE_USER}</username>
      <password>${env.EXCHANGE_PASS}</password>
    </server>
  </servers>
</settings>
```

Maven looks for it at `~/.m2/settings.xml` (per user), and at `conf/settings.xml` inside the Maven folder (for everyone). The `<id>` here must be the id your pom uses for that repository; `anypoint-exchange-v3` is the one Studio-generated poms usually use for Exchange. Maven fills in `${env.NAME}` from environment variables, so even this file needn't hold the secret.

### 4.4 Why must the Java and Maven versions match Jenkins?

Two separate rules:

- **Jenkins itself** runs only on the Java versions its support policy lists (§3 Step 1). On the wrong one it refuses to start.
- **Your build** needs a Java that your Mule runtime version and Mule Maven plugin support. That is set per job.

Getting the first wrong breaks Jenkins; getting the second wrong breaks every build. Keep them apart in your head.

### 4.5 Why did Maven need a restart on Windows and Java didn't?

New environment variables only reach programs started after the change. A command prompt opened before you set `MAVEN_HOME` and `Path` still has the old values. Opening a **new** command prompt is enough; a full restart is the heavy way of doing the same. (The Java installer may have updated `Path` before you opened the prompt, which is why Java seemed to "just work".)

### 4.6 GitHub webhooks: does GitHub call my Jenkins?

It can: a webhook makes GitHub send a message to Jenkins on every push, so the build starts at once. But GitHub must be able to **reach** your Jenkins over the internet. A Jenkins on `localhost:8080` can't receive it. For practice, use **Poll SCM** in the job (Jenkins asks GitHub every few minutes whether anything changed). In companies, Jenkins sits on a server GitHub can reach, or the company uses an internal Git server.

### 4.7 One branch per environment: is that the only way?

No. The class showed `develop` → dev, `qa` → SIT, `main` → prod, which some companies use. Another common model is **build once, promote**: every merge to `main` builds one jar, which is deployed to dev, then the *same jar* to SIT, UAT and prod with different properties. Its advantage is that prod runs exactly the bytes that were tested. Ask which model a team uses; both work.

### 4.8 What does SonarQube add?

Static analysis reads the code without running it and scores it against rules (naming, complexity, duplicated code, known risky patterns). The pipeline fails if the score is below the agreed threshold. For Mule XML it needs a Mule-specific rule set; MuleSoft tooling and community plugins exist, and teams choose differently. In interviews, knowing **why** it is a stage (catch problems before anyone deploys) matters more than a product name.

## 5. When it breaks

**Jenkins won't start, and the console complains about the Java version**
- *Why:* The Java on `PATH` is older than this Jenkins needs (the class's Java 11 with Jenkins 2.479 is exactly this)
- *Fix:* Install the Java the support policy lists for your Jenkins (21 today) and start Jenkins with it

**`mvn` is not recognised (Windows) or `mvn: command not found` (Linux)**
- *Why:* Maven's `bin` is not on `PATH` in this terminal
- *Fix:* Fix `PATH`, then open a new terminal

**The build fails while downloading Mule dependencies, with 401 Unauthorized**
- *Why:* The pom uses a private repository (your org's Exchange) and `settings.xml` has no matching `<server>` id, or the credentials are wrong
- *Fix:* Add a `<server>` whose `<id>` is exactly the repository id in the pom

**The build works in Studio but fails in Jenkins**
- *Why:* Different Java version, a file that exists on your laptop but was never committed, or a `.gitignore` rule hiding a needed file
- *Fix:* Clone the repository into a fresh folder and run `mvn clean package` there; that's what Jenkins sees

**Deploy fails with an authentication error**
- *Why:* Wrong or expired Anypoint credentials, or a connected app without the scopes for this environment
- *Fix:* Check the connected app's scopes for the target environment; test the same command by hand

**Deploy fails because the application name is taken**
- *Why:* CloudHub 1.0 app names are global across all customers, so a name like `cicd-app` is likely already in use
- *Fix:* Use a unique name, often with the environment as a suffix (`hr-employees-sys-api-dev`)

**`git push` asks for a password and rejects yours**
- *Why:* GitHub doesn't accept account passwords for Git
- *Fix:* A personal access token, or an SSH key

**Port 8080 is already in use**
- *Why:* Another program (another Jenkins, a Mule app, Tomcat) listens there
- *Fix:* `--httpPort=8899`, or stop the other program

## 6. How real projects do it

### Who does what

DevOps (or a platform team) builds and owns Jenkins, the agents and the shared pipeline library. Developers own the pom, the MUnit tests and a short `Jenkinsfile` that calls the shared library. The class is right that you don't need to be a Jenkins expert; you do need to read a failed build log and fix your side of it.

### The usual stages

1. Checkout from Git.
2. Build and run MUnit tests (`mvn clean package` runs them when the MUnit Maven plugin is in the pom), with a coverage threshold.
3. Static analysis (SonarQube or similar).
4. Publish the jar to Exchange or an artifact repository.
5. Deploy to dev automatically; to SIT, UAT and prod after approval.
6. A smoke test against the deployed API.

### Deployment targets

- **CloudHub 1.0**: Mule Maven plugin, `cloudHubDeployment` block; app name, worker size and count, region.
- **CloudHub 2.0**: `cloudhub2Deployment`; target space, replicas, vCores; app published to Exchange first.
- **Runtime Fabric**: `runtimeFabricDeployment`, similar to CloudHub 2.0.
- **Your own servers**: the plugin's Runtime Manager (ARM) deployment for servers registered in Runtime Manager, or copying the jar to the runtime's `apps/` folder ([Day 19 §9](../super-detailed-notes/day19.md#9-live-deployment-and-errors) shows the server side).

### Security

- A connected app per environment, with only the scopes it needs.
- Jenkins credentials scoped to the folder or job that uses them.
- Prod deploys need an approval step and are logged.
- Branch protection on `main`: changes only through reviewed pull requests.

### Alternatives you'll hear about

GitHub Actions, GitLab CI, Azure DevOps Pipelines, Bitbucket Pipelines and Bamboo all do the same job. The steps (checkout, `mvn`, credentials from a secret store) are the same; only the file format changes.

## 7. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **What does the Mule Maven plugin do?** It packages the Mule app and, with `-DmuleDeploy`, deploys it to CloudHub 1.0, CloudHub 2.0, Runtime Fabric or a registered server, using the deployment block in the pom.
2. **How do you keep Anypoint credentials out of the repository?** Placeholders in the pom; real values from the CI tool's secret store at run time (Jenkins `withCredentials`), preferably for a connected app.
3. **Continuous delivery vs continuous deployment?** Delivery: always releasable, a person approves prod. Deployment: every passing change goes to prod automatically.
4. **A build works locally but fails in Jenkins. What do you check?** Java and Maven versions on the agent, uncommitted or ignored files, `settings.xml` server ids, and network access to the Maven repositories.
5. **Why a connected app instead of a username and password?** It isn't tied to a person, has only the scopes it needs, can be rotated without affecting a person's login, and works with multi-factor login switched on.
6. **Branch per environment or build once and promote?** Branch per environment is simple to explain; build once and promote guarantees prod runs the exact jar that passed testing.
7. **How do MUnit tests fit in?** They run in Maven's test phase; a failed test fails the build, and the deploy stage never runs.
8. **What is `settings.xml` for?** Machine- or user-level Maven settings, mainly credentials for repositories, matched to the pom by `<id>`.

## 8. Try it yourself

1. **Build without Studio.** In your project folder run `mvn clean package`. *Expected:* `BUILD SUCCESS` and a `*-mule-application.jar` in `target/`. Delete `target/` and run again: same result, which proves `target/` doesn't belong in Git.
2. **First pipeline with no deploy.** In Jenkins create a Pipeline job pointing at your repository's `develop` branch, with only the "Build and test" stage and Poll SCM every 5 minutes (`H/5 * * * *`). Push a change. *Expected:* within 5 minutes a build starts by itself and goes green.
3. **Watch a secret get masked.** Add a Jenkins "Secret text" credential and, inside `withCredentials`, run `sh 'echo "$MY_SECRET"'`. *Expected:* the log shows `****`, not the value.

## 9. Where to read more

- Why a repository, and what's in the project folder: [super-detailed §4.2–4.3](../super-detailed-notes/day55.md#42-why-a-code-repository).
- The pipeline stages and static analysis from class: [super-detailed §4.4](../super-detailed-notes/day55.md#44-commit-build-test-stage-deploy) and [§4.6](../super-detailed-notes/day55.md#46-static-code-analysis).
- The software list and the pom snippet: [super-detailed §6](../super-detailed-notes/day55.md#6-software-required).
- Branches per environment: [super-detailed §10.4](../super-detailed-notes/day55.md#104-branches).
- Where secrets and environment values come from at deploy time: [Day 14 Deep dive §4.2](../deep-dive/day14.md#42-the-same-key-is-in-the-file-and-also-passed-at-start-up-which-wins) and [§8](../deep-dive/day14.md#8-how-real-projects-do-it).

## On Linux

The class was taught on Windows. On Linux, these are the only things that change for this lesson:

- **Java:** `sudo apt install fontconfig openjdk-21-jre` for Jenkins (the Jenkins Linux install page lists this), plus `openjdk-17-jdk` if your Mule builds need 17. Switch the default with `sudo update-alternatives --config java`; `java -version` confirms.
- **Maven:** `sudo apt install maven` gives your distribution's version; for an exact version, unpack the archive into `/opt` and add `export PATH=/opt/apache-maven-3.8.6/bin:$PATH` to `~/.profile`. Then open a new terminal (no restart needed) and run `mvn -v`.
- **Jenkins as a service:** add the Jenkins LTS apt repository and key exactly as the *Installing Jenkins → Linux* page shows (the key file name changes over time, so copy it from there), then `sudo apt install jenkins`, `sudo systemctl enable --now jenkins`, `systemctl status jenkins`. The first password is in `sudo cat /var/lib/jenkins/secrets/initialAdminPassword`.
- **Port 8080:** check with `ss -ltnp | grep 8080`. To change it for the service, `sudo systemctl edit jenkins`, add `[Service]` and `Environment="JENKINS_PORT=8899"`, then `sudo systemctl restart jenkins`. If a firewall is on: `sudo ufw allow 8080/tcp`.
- **Or with Docker:** `docker run -d -p 8080:8080 -p 50000:50000 -v jenkins_home:/var/jenkins_home jenkins/jenkins:lts`. The image has Java but not Maven: add Maven under Manage Jenkins → Tools (it can install it automatically). The first password is in `/var/jenkins_home/secrets/initialAdminPassword` inside the container.
- **Maven settings for Jenkins:** the service runs as the `jenkins` user, whose home is `/var/lib/jenkins`, so its file is `/var/lib/jenkins/.m2/settings.xml`, not yours. Yours is `~/.m2/settings.xml`. Protect both: `chmod 600`.
- **Git and GitHub:** `sudo apt install git`; for SSH login, `ssh-keygen -t ed25519`, add `~/.ssh/id_ed25519.pub` to GitHub (Settings → SSH keys), test with `ssh -T git@github.com`, and clone with the `git@github.com:...` address. Git Bash is not needed; the normal terminal is already a bash shell.
- **The shell steps:** Jenkins on Linux runs `sh '...'`; `bat '...'` steps from Windows examples won't work there.
