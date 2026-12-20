# Day 2 Super steps: software for practice and the course plan

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Nothing was built on Day 2. It was a talk about what a MuleSoft developer does, what to install and what the course covers. The installs themselves come in later sessions (the Anypoint account and Studio on Day 7). Below is what was listed, for reference.

## 1. Software to get (all free for practice)

| Software | Used for |
|---|---|
| Anypoint Platform account | Design Center, Exchange, deployment (free trial account) |
| Anypoint Studio | Building Mule apps (an IDE like Eclipse) |
| Mule Runtime (standalone) | Practising on-premises deployment |
| Postman (or Advanced REST Client) | Sending test requests to your APIs |
| Notepad++ | Editing text files |
| MySQL Database and MySQL Workbench | Database practice |
| FTP server | File, FTP and SFTP sessions |
| ActiveMQ | JMS (messaging) sessions |

- The Anypoint [trial account](#tip "The trial runs about a month. If it expires, make a new account with another email.") is created a few sessions later.
- The [standalone runtime](#tip "Studio has its own built-in runtime for local runs. The standalone runtime is the server you install yourself, as a company would on its own machines.") is for the deployment sessions.

## 2. System needed

| Item | Value (from the slide) |
|---|---|
| RAM | 8 GB or more (16 GB ideal) |
| Operating system | Windows 10 or later |
| Processor | 2 GHz |

On a lower-spec laptop, [try it first](#tip "If Studio installs and runs at a reasonable speed, it is fine. If it is slow, upgrade once, because a slow machine slows every practice session.").

## 3. Shown on screen

The Anypoint Platform home page (in the browser, after signing in), briefly. On it the instructor pointed to **Anypoint Code Builder**, **Design Center**, and under **Management Center**: **API Manager**, **API Governance**, **Runtime Manager**. Shown, not used. On Day 7 you open these yourself from the ☰ menu.

Anypoint Code Builder is MuleSoft's newer IDE. The class uses [Anypoint Studio](#tip "The instructor's advice: learn Code Builder later on the job if a project needs it.") instead.

## 4. Reference: the two things you will build

| | API | Scheduled integration |
|---|---|---|
| Starts on | A request from a caller | A Scheduler (for example every night) |
| Class example | Bank balance check: app → API → database | Salesforce → Transform → Database insert |
| Returns a response? | Yes | No caller is waiting |

On the Studio canvas the difference is the first icon in the flow: an HTTP **Listener** (Mule Palette → **HTTP**) for an API, a **Scheduler** (Mule Palette → **Core** → **Endpoints**) for a scheduled integration.

## 5. How to practise (the class advice)

1. Watch the class, then the recording again.
2. Repeat every demo yourself, [many times](#tip "The instructor said to repeat even the Day 1 database demo about 20 times. Each repeat teaches something new.").
3. Test with Postman in place of a front-end.
