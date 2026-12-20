# Interview Part 1 Super steps: résumé, cover letter and the three opening answers

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

This session was résumé work and Q&A. Nothing was built in Studio, so there is no screen to find your way around. What was on screen: the instructor's **MuleSoft Interview Preparation** folder (the sample résumé opened in Word, the cover letter, and the prep text files and decks). Below are the templates to fill in with your own details, in your own word processor.

## 1. Résumé: the order of sections

1. **Header** (the very top of page 1): full name, mobile, email, and [certifications at the top](#tip "A recruiter spends 1 to 2 minutes on a résumé. A certification they have to search for is one they never see.") (MuleSoft Certified Developer badge). Only relevant certifications.
2. **Objective** (one line, says 'enterprise integration', not only 'MuleSoft'):

   ```text
   I am keenly interested in challenging assignments, which will enable me to sharpen my skills
   and make me competent enough to excel in Enterprise Integration Application design and development.
   ```

3. **Profile summary** (section 2 below).
4. **Technical skills** table (section 3).
5. **Achievements:** 2–3 points, [with numbers](#tip "40% reduction reads better than 'improved'. Keep only points you can explain in detail.").
6. **Professional experience** and **Education**.
7. **Projects:** at least two MuleSoft projects (section 4).
8. **Declaration** and place.

## 2. Profile summary: points to pick from

Keep at least 70–80% of these. [Only list what you can answer](#tip "Every connector, component or policy you list steers the interviewer's questions. Have at least 50 to 60% knowledge of each.").

```text
- <N>+ years of total experience in the Software industry, with <N>+ years as a Mule ESB developer
  and <N> years as a <other technology> developer.
- Worked extensively on the MuleSoft platform including Anypoint Studio, Design Center, Exchange,
  API Manager, Runtime Manager, and Anypoint Monitoring.
- Solid understanding of REST and SOAP web services architecture.
- Actively involved in each phase of the API life cycle i.e., Gather Requirements, Design,
  Implementation, Test, Secure, Deploy, and Monitor.
- Proficient in designing, developing, and managing REST APIs and integrations following best
  practices using the MuleSoft Anypoint Platform.
- Deployed Mule applications using CloudHub, On-premises, and Hybrid deployment strategies.
- Hands-on experience in designing and implementing System, Process, and Experience layer APIs
  using API-led architecture.
- Strong understanding of RESTful API design principles; clear and concise API specifications using RAML.
- Experience with data formats such as JSON, XML, and CSV.
- Hands-on experience with Mule Connectors such as HTTP, Database, JMS, VM, FTP, File, SFTP,
  Salesforce, Web Service Consumer, etc.
- Hands-on experience with Mule components such as APIkit Router, Choice Router, Batch Processing,
  Scatter-Gather, For Each, Parallel For Each, Cache, Validation Module, Error handlers,
  Object Store, and Scheduler.
- Proficient in DataWeave for data manipulation and transformation within Mule applications.
- Proficient in error handling using Try scope, On Error Continue/Propagate, and custom error handlers.
- Strong hands-on experience in recording and writing unit tests using MUnit.
- Proficient in creating and applying API policies: OAuth 2.0, Basic Auth, Client ID Enforcement,
  Rate Limiting, HTTP Caching.
- Proficient in implementing one-way and two-way SSL (mutual TLS) in MuleSoft applications.
- Hands-on experience using CI/CD tools such as Jenkins, Bitbucket, GitHub.
- Excellent problem-solving and debugging skills.
- Created and maintained documentation for MuleSoft applications in Confluence.
- Extensively interacted with managers, leads, architects, business analysts, QA teams and clients
  to understand technical and functional requirements.
- Strong communication skills; work collaboratively in an Agile team environment.
```

Use [both keywords](#tip "Job sites search for 'Mule ESB developer' and 'MuleSoft developer'. Vary the wording elsewhere too: web services, REST APIs, RESTful API.") across the résumé.

If you have not built a CI/CD pipeline yourself, give the class's [honest answer](#tip "I have used the pipeline and debugged my app when it failed there. A separate DevOps team built it. I am ready to learn it.") for the follow-up.

## 3. Technical skills table

| Category | Skills |
|---|---|
| ESB Skills | Mule ESB, Design Center, Exchange, Runtime Manager, Anypoint Studio, API Manager, Anypoint Monitoring, RAML |
| Programming Skills | DataWeave Language |
| Web Services | REST, SOAP |
| RDBMS | Oracle, MySQL |
| Data Formats | JSON, XML, CSV |
| CI/CD Tools | Jenkins, Bitbucket, GitHub, Jira |
| Documentation | Confluence |

RAML goes under ESB skills, [not programming](#tip "RAML is a modeling language, not a programming language.").

## 4. One project entry

```text
Project #<n>
Client:        <client>
Duration:      <Mon YYYY> – <Mon YYYY or Date>
Domain:        <e.g. Banking and Financial Services>
Role:          MuleSoft Developer
Environments:  Dev, SIT, UAT, Prod, DR
Team Size:     <n>
Description:   <3–5 lines: what the integration does, for whom>
Responsibilities:
- <5–6 points, worded differently from your other project>
```

- [Dates must match](#tip "Project dates that differ from your experience dates show a lack of care.") the professional experience section.
- Add [DR](#tip "Disaster Recovery. The class added it for a banking project, where DR is critical. Be ready to explain it.") only if you can explain it.
- Don't claim mentoring juniors in your first project.

## 5. Cover letter

Email it to the recruiter with the résumé attached (the letter itself says the résumé is attached). Subject: `Application for MuleSoft Developer – <your name>`.

```text
Hi <recruiter's name>,

I am writing to express my interest in the MuleSoft Developer position currently available with
<company>. With over <N>+ years of overall experience, including <N>+ years in MuleSoft development,
I believe I would be an ideal candidate for this role.

I have developed and implemented a variety of MuleSoft integrations and APIs for different clients
across the <domain> and <domain> industries. My API design, development, testing, and deployment
skills have helped me create efficient and reliable solutions. I am proficient in MuleSoft Anypoint
Studio, API Manager, Runtime Manager and Anypoint Monitoring, and have experience with Mule 4.x.

I have collaborated with cross-functional teams, including business analysts, architects, and
project managers, to ensure successful project delivery.

Please find my resume attached for your review. I look forward to discussing my qualifications
further and learning more about this exciting opportunity.

Sincerely,
<your name>
```

[Change the name every time](#tip "Sending 'Hi Shobha' to someone else was the class's warning example.").

## 6. "Tell me about yourself" (2–5 minutes)

Greet by the [interviewer's time of day](#tip "An interviewer in the USA in their morning gets 'good morning', even if it is evening for you."). Then, in this order:

```text
Hi <interviewer>, I am <your name>. I have a total of <N> years of experience in the IT industry
and <N>+ years on Mule ESB. I am a certified MCD Level 1 developer. I worked on <n> end-to-end
implementations on MuleSoft, one is <client 1> and the other one is <client 2>.
I am currently working on Mule runtime <version> and Anypoint Studio <version>.
I have worked on connectors such as HTTP, File, FTP, SFTP, DB, VM and JMS.
I have good experience in components such as For Each, Batch, Scatter-Gather, Object Store,
Async scope, Cache scope, Validation Module, etc.
I follow API-led architecture: designing RAML in Design Center, implementing in Anypoint Studio,
and writing MUnits. For deployment we follow CI/CD, and I worked on CloudHub, on-premises and
hybrid deployments. I use Postman for API testing, Bitbucket for the code repository and
Jenkins for CI/CD.
```

Say ['end-to-end implementations'](#tip "In MuleSoft a single API is also called a project, so 'two projects' sounds small.") rather than 'projects'.

## 7. "Explain your project"

```text
Coming to the recent project, I developed <project name>. The purpose is <one line>.
<Trigger: e.g. a scheduler every midnight / a request from the front end> → <what it fetches>
→ <what it calls> → <where it writes>.
API-led architecture is followed with Experience, Process and System APIs.
<n> APIs and <n> integrations were designed and implemented.
Security: <e.g. two-way SSL and OAuth 2.0 on the Experience API; HTTPS and Client ID
Enforcement between internal APIs>.
<n>% MUnit coverage is followed.
```

Have the source and target systems ready; [every component you name](#tip "Mention batch and the next question is 'explain where you used batch'.") becomes a follow-up.

## 8. "Your roles and responsibilities"

Say 5–6 of these, in order:

1. A Jira story is assigned → read the functional and technical design docs → clear queries with the lead, architects, BAs.
2. Design the API spec in RAML in Design Center → take business feedback.
3. Import the spec into Anypoint Studio → APIkit generates the flows → implement.
4. Test locally → MUnit with 80% coverage → peer review and architect review → deploy to **Dev**.
5. **SIT**: QA tests, I fix bugs, QA signs off.
6. **UAT**: business users test and sign off.
7. Performance testing → business approval → **Production**.
8. Production support during [hypercare](#tip "The support period right after go-live, 15 to 30 days depending on the organization.").
9. Enhancements follow the same process.
10. Knowledge transfer to QA, new members and production support.
11. Documentation in Confluence.

## 9. Quick reference for the Q&A part

| | Query parameter | URI parameter |
|---|---|---|
| Used to | filter, sort, paginate | identify one resource |
| Where | after `?` | inside the path, `{ }` |
| Example | `/accounts?status=active` | `/employees/{empId}` → `/employees/100` |

URI = Uniform Resource Identifier (the class said 'Unique'; Uniform is correct).

| Method | Use |
|---|---|
| GET | fetch (200) |
| POST | create new (201) |
| PUT | replace completely, or create if missing |
| PATCH | update partially |
| DELETE | delete |

The RAML question list was answered in Part 2.
