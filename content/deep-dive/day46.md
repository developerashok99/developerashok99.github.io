# Day 46 Deep dive: talking to Salesforce from Mule, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the trial org sign-up, the Object Manager screens, the connector configuration and the query error. This page explains the topic: what really happens when the connector logs in, why the security token exists, why SOQL behaves differently from SQL, and what to ask the Salesforce team before you write a single flow. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day46.md).

## 1. The problem in one minute

Your company's sales team lives in Salesforce. Every new customer, every deal and every support case is a record there. Meanwhile the order system, the billing database and the data warehouse all need the same customers. Somebody has to move the data, and in a MuleSoft shop that somebody is you.

You could call Salesforce's web APIs by hand: build a login request, keep the session alive, write the query, page through results, map the XML or JSON that comes back. The **Salesforce connector** does all of that behind one configuration and a handful of operations (Query, Create, Update, Upsert, Delete, plus sources that fire on changes). Your job shrinks to three things:

1. **Connect** with credentials the Salesforce team gives you.
2. **Name the right object and fields** in their language, not yours.
3. **Shape the data** going in and out with DataWeave.

Most problems on a Salesforce integration come from points 1 and 2, not from Mule. This page is about getting them right.

## 2. The idea that makes everything else make sense

Salesforce is **a database you can only reach through an API, run by another team, with rules you don't control**. Keep that sentence in mind:

- *A database:* objects are tables, fields are columns, records are rows. You query and insert as you would with the Database connector.
- *Only through an API:* every login, query and insert is a web call. Each call counts against a **daily allowance** for the whole org (§6), and every call needs a valid **session**.
- *Run by another team:* they decide which fields exist, which are mandatory, and which ones your integration user may see. When something "doesn't exist", it is often a permission on their side.

Here is what the connector does for you when a request reaches the Query operation with Basic Authentication:

```mermaid
sequenceDiagram
  participant App as Mule app
  participant SF as Salesforce
  App->>SF: Log in: username, password + token
  SF-->>App: Session id and instance URL
  App->>SF: SOQL query with the session
  SF-->>App: Matching records as a list
```

What follows from it:

- **Login happens once, then the session is reused.** The connector keeps the session (and, with pooling, ready connections), so a query doesn't pay for a new login each time. That is the practical meaning of the connection pooling the class described for Salesforce.
- **Test Connection only proves the first arrow.** A green Test Connection means the username, password and token are right. It says nothing about whether your user can see the Account object or the `AccountNumber` field. Day 47 shows how misleading this can be.
- **Results always come back as a list.** Zero matches is an empty list, one match is a list of one. Write your DataWeave for a list every time, and check `isEmpty(payload)` before you assume a record exists.

## 3. Build it, with a check after each step

The class built `salesforce-demo` with one flow, `GET /sfquery` → Query → Transform → response ([super-detailed §9](../super-detailed-notes/day46.md#9-studio-query-and-connection)). Here are the steps again with what you should see.

### Step 1: get an org and an integration user

A Developer Edition or trial org is fine for practice. At work you never create this yourself; the Salesforce team gives you an **integration (service) user** for each environment.

**You should see:** a login page at your org's own address, like `https://<something>.my.salesforce.com`. Write that address down; it tells you which org you are in, and orgs are easy to mix up.

### Step 2: get the security token

Profile → Settings → **Reset My Security Token**. Salesforce emails it to the user's address.

**Why it exists:** Salesforce assumes that a login from an unknown network with only a password might be a stolen password. For API logins from outside the org's **trusted IP ranges**, it demands an extra secret: the token, appended to the password. In the connector you type it in its own field; the connector appends it for you.

**You should see:** an email with a long mixed-case string. Copy it whole; one wrong character gives a login failure (the class hit exactly this and had to copy it again).

### Step 3: the connector configuration

Add the Salesforce module, drop a Query, and create a Salesforce Config with **Basic Authentication**: Username, Password, Security Token. Put all three in your property files from the start, with the password and token encrypted ([Day 14 Deep dive](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)):

```yaml
salesforce:
  username: "mule.integration@yourcompany.com.dev"
  password: "![...encrypted...]"
  token: "![...encrypted...]"
```

```xml
<salesforce:sfdc-config name="Salesforce_Config">
  <salesforce:basic-connection
      username="${salesforce.username}"
      password="${secure::salesforce.password}"
      securityToken="${secure::salesforce.token}" />
</salesforce:sfdc-config>
```

**You should see:** Test Connection succeeds. If it fails, the cause is almost always the token, the password, or a sandbox user trying to log in at `login.salesforce.com` (see §5).

### Step 4: write the SOQL

```sql
SELECT Name, Website, Type FROM Account
```

Every name here is an **API name**: the object's API name after `FROM`, each field's API name in the list. Labels ("Account Name") are for screens only.

**You should see:** in the debugger, a Java list. Each element is a map with the fields you asked for, plus `Id` and `type`, which Salesforce adds on its own. That surprised the class, but it is normal: every record carries its Id and its object type.

### Step 5: convert to JSON

```dataweave
%dw 2.0
output application/json
---
payload
```

**You should see:** a JSON array in Postman. With a `WHERE` clause that matches nothing, an empty array `[]`, not an error and not `null`.

## 4. The doubts you will have

### 4.1 Why doesn't `SELECT *` work?

SOQL was designed for an API where every field costs bandwidth and some objects have hundreds of fields. So it makes you name them. Newer Salesforce API versions add `FIELDS(STANDARD)`, `FIELDS(CUSTOM)` and `FIELDS(ALL)` to a SELECT, but `FIELDS(ALL)` and `FIELDS(CUSTOM)` need a `LIMIT` of at most 200, so they are for exploring, not for integrations. In real flows, list the fields from the mapping sheet. It also documents exactly what your integration depends on.

### 4.2 How do I put a value from the request into the query?

The Query operation has a **Parameters** section, like the Database Select you know. MuleSoft's own example writes the placeholder inside single quotes, because SOQL text values are always quoted:

```sql
SELECT Id, Name FROM Account WHERE Name = ':name'
```

with the parameter `name` set to `attributes.queryParams.name`. That keeps the query readable and the value out of the query text in your XML. Two cautions:

- **Treat the value as untrusted.** A value with a quote in it, like `O'Brien`, can break the query or change its meaning. Validate what callers send (for example, allow only letters, digits and spaces for a name filter) and test a value with a quote in it before you go live.
- **`=` on text is not case-sensitive** in Salesforce, so `name=acme` also finds "Acme".

### 4.3 What else is different from SQL?

The parts you will meet first:

- **Relationships use dots, not joins.** From Contact, `SELECT Name, Account.Name FROM Contact` reads the parent account's name. There is no `JOIN` keyword.
- **Date shortcuts.** `WHERE CreatedDate = LAST_N_DAYS:7` or `= TODAY`. Handy for "what changed recently" queries.
- **No `INSERT` or `UPDATE` in SOQL.** SOQL only reads. Writing is done with the connector's Create, Update, Upsert and Delete operations (Day 47).

### 4.4 Why does Salesforce say "No such column" for a field I can see in Object Manager?

The class queried `AccountNumber`, saw it listed in Object Manager, and still got `SALESFORCE:INVALID_INPUT` with "No such column 'AccountNumber' on entity 'Account'". The class worked around it and said to ask the Salesforce team, which is the right instinct. The usual reason behind it: Salesforce answers "no such column" when the field **isn't visible to the user who is logged in**. Object Manager shows every field the object has. The API shows only the fields your user's profile or permission sets allow (**field-level security**). So when you see this error for a field that exists, ask the Salesforce team to check field-level security for the integration user on that field. A misspelled API name, or a custom field without its `__c`, gives the same message, so check those first.

### 4.5 Standard or custom: why do I care?

Because the name tells you how to write it. Standard objects and fields have plain names (`Account`, `AnnualRevenue`). Custom ones end in `__c` (`Invoice__c`, `Loyalty_Tier__c`). Relationships to a custom object end in `__r` when you follow them in a query (`Invoice__r.Name`). If the mapping sheet gives you "Loyalty Tier", the API name is not that; ask for the field's API name.

### 4.6 Which connection type should I use?

The one the Salesforce team sets up, so ask them first. As a rule of thumb:

- **Basic Authentication** (username, password, token) is quick to set up and good for learning. Its weak point: the password expires on the org's schedule, and changing it also **resets the token**, so the integration stops until someone updates the properties.
- **OAuth JWT** is what many companies choose for server-to-server integrations: no password at all, a certificate and a connected app instead.
- **OAuth Client Credentials** is a newer server-to-server option on recent connector versions.

Version note: MuleSoft's current connector reference says Basic Authentication works only with Salesforce API v64.0 and below, because Salesforce is retiring the login call it uses (the reference names the Summer '27 release). Learn it, but for a new production integration expect the Salesforce team to ask for an OAuth type. The class's list showed "OAuth Username Password"; newer connector versions list OAuth Client Credentials instead, so the drop-down depends on your connector version.

### 4.7 Our environments don't match theirs. Now what?

Normal. You may have dev, SIT, UAT and prod; they may have dev, QA and prod sandboxes. Agree on a written mapping (SIT and UAT may both point at their QA sandbox) and put it in the property files. Two details that bite:

- **Sandbox users log in at a different address.** Production and Developer Edition orgs log in through `login.salesforce.com`; sandboxes through `test.salesforce.com` (or the org's My Domain address). In the connector this is the **Authorization URL**, so make it a property too.
- **Sandbox usernames get a suffix**, like `mule.integration@yourcompany.com.qa`. Each environment's file has its own username.

### 4.8 Does pooling matter here?

Less than for the Database connector. The Salesforce connector keeps its session and reuses it, and HTTP connections are reused too. For the Database connector, MuleSoft's *Tuning Pooling Profiles* page says there is **no pooling unless you add a pooling profile**, so every statement opens and closes a connection. You'll see the cost of that on Day 49.

## 5. When it breaks

**Test Connection fails right after you pasted the credentials**
- *Why:* A wrong or old security token, a wrong password, or extra spaces copied with them
- *Fix:* Reset the token, copy it again, and check the property file for trailing spaces inside the quotes

**It worked yesterday and fails today on login**
- *Why:* The integration user's password expired or was changed; that also resets the token
- *Fix:* Ask the Salesforce team to set the password to never expire for the integration user, or move to OAuth JWT

**Login fails only in one environment**
- *Why:* A sandbox user is logging in through the production login address
- *Fix:* Put the Authorization URL in the property file per environment (`test.salesforce.com` or the sandbox's My Domain)

**`SALESFORCE:INVALID_INPUT` with "No such column"**
- *Why:* A label instead of an API name, a custom field without `__c`, or a field the integration user can't see
- *Fix:* Copy the API name from Object Manager; if it is right, ask the Salesforce team to check field-level security

**The query returns `[]` but you can see the record in the browser**
- *Why:* You are logged in to a different org or sandbox in the browser, or the integration user can't see that record (sharing rules)
- *Fix:* Compare the org address in the browser with the one in the property file, then ask about the user's access

**Salesforce refuses calls late in the day with an API limit error**
- *Why:* The org has used its daily API allowance (§6)
- *Fix:* Check usage with the Salesforce team; reduce calls (bigger batches, fewer polls)

## 6. How real projects do it

### The integration user

- One user per environment, **only for MuleSoft**, never a person's account. When a person leaves, their account is frozen, and the integration with it.
- Least privilege: a profile or permission set that can see and edit only the objects and fields in the mapping sheet.
- On Basic Authentication, ask for a password that doesn't expire for this user. Otherwise you get a production outage every 90 days.
- Ask for the API calls of this user to be tracked, so the Salesforce team can see your share of the daily allowance.

### API limits

Every org has a **daily API request allowance** shared by all integrations and tools. Salesforce's *API Request Limits and Allocations* page gives, for example, 15,000 calls per 24 hours for a Developer Edition org, and 100,000 plus 1,000 per user licence for Enterprise Edition. Every login, query, insert and poll counts. Design with it in mind:

- Read many records in one query instead of one query per record.
- Send up to 200 records in one Create instead of one each (Day 47).
- Don't poll every second when every five minutes is fine (Day 47).

### Secrets

The password and token go in the secure property file, encrypted, with a different key per environment. On CloudHub, the key goes in the app's Properties, marked as protected ([Day 14 Deep dive §8](../deep-dive/day14.md#8-how-real-projects-do-it)).

### Talking to the Salesforce team

Ask for these before you start:

1. The connection type and its details for each environment, including the login address.
2. The **mapping sheet**: object API names, field API names, data types, mandatory fields.
3. Field-level access for the integration user on every field in the sheet.
4. Their environment names, and which of yours maps to which of theirs.
5. Any automation on the object (validation rules, triggers, flows) that could reject or change your records.

## 7. Interview corner

These go beyond the seven questions in the super-detailed notes:

1. **What is the security token, and when can you skip it?** An extra secret appended to the password for API logins from outside the org's trusted IP ranges. If Mule's IP addresses are allowlisted in Salesforce, the token can be left out; MuleSoft's connector reference says so.
2. **Why might a query say "No such column" for a field that exists?** Field-level security: the integration user can't see the field. Or the API name is wrong (label used, `__c` missing).
3. **How do you count the records a query returned?** `sizeOf(payload)`; it is always a list, so an empty result is `0`, not `null`.
4. **What are Salesforce API limits, and how do they affect your design?** A daily allowance of API calls per org, shared by all integrations. You batch, filter in the query, and avoid tight polling.
5. **Basic auth vs OAuth JWT for a production integration?** JWT: no password to expire or leak, a certificate instead, and the connected app can be revoked on its own. Basic auth is simpler but tied to a password and token, and recent connector docs mark it as limited to older API versions.
6. **How do you read a parent field in SOQL?** With dot notation: `SELECT Name, Account.Name FROM Contact`. For a custom relationship, `Invoice__r.Name`.
7. **Where do the Salesforce credentials live in your project?** Per-environment property files, password and token encrypted with Secure Properties, the key supplied at deploy time.

## 8. Try it yourself

1. **See the empty list.** Add `WHERE Name = ':name'` with a parameter from `attributes.queryParams.name`. Call `/sfquery?name=Nobody`. *Expected:* `[]` with status 200. Then call it with a real account name. *Expected:* an array of one object, with `Id` and `type` included.
2. **Break the login on purpose.** Change one character of the token in your property file and press Test Connection. *Expected:* a login failure. Restore it. *Expected:* success again. Now you know what a bad token looks like before it happens at work.
3. **Follow a relationship.** Create a Contact under one of your accounts in the browser, then query `SELECT Name, Account.Name FROM Contact`. *Expected:* each contact with a nested `Account` object holding the name.

## 9. Where to read more

- The trial org, Object Manager and token screens: [super-detailed §6–8](../super-detailed-notes/day46.md#6-creating-a-trial-org).
- The connector configuration and connection types: [super-detailed §9](../super-detailed-notes/day46.md#9-studio-query-and-connection).
- The "No such column" error as it happened: [super-detailed §12.1](../super-detailed-notes/day46.md#121-the-error).
- Writing records and polling for changes: [Day 47 Deep dive](../deep-dive/day47.md#1-the-problem-in-one-minute).
- Keeping the password and token encrypted: [Day 14 Deep dive §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt).
