# Day 57 Deep dive: Amazon S3 and the S3 connector, understood

> **How this page differs from the other notes.** The super-detailed notes record the class: the AWS console screens, the access key and the three demo flows. This page explains the topic: how S3 really names and stores things, how AWS decides whether your app may touch them, why Get Object gave back a string, and how to handle access keys safely. It also corrects a few things from class, lists the failures you'll meet with their fixes, and shows how real projects set it up. For the exact screens from class, follow the links to the [super-detailed notes](../super-detailed-notes/day57.md).

## 1. The problem in one minute

The FTP job from Day 54 works. Now the business wants every file kept for seven years, readable by the analytics team, and not lost if the FTP server dies. The answer in most companies is **cloud object storage**: S3 on AWS, Blob Storage on Azure, Cloud Storage on GCP. The Mule part is small: one Put Object after the FTP Read.

What goes wrong is not the Mule part. A developer creates an access key on the company's **root** account to get going, pastes it into the connector configuration, and pushes the project to a public GitHub repository. Automated scanners look for AWS keys in public repositories all the time; within hours someone is using the key to run servers on the company's bill, or to download every bucket. With a root key there is no limit to what they can do.

So this lesson has two halves: how S3 works (small), and how your app proves who it is and what it is allowed to do (the part that matters in real work).

## 2. The idea that makes everything else make sense

**S3 is not a file system. It is a huge map from names to bytes.** A bucket is a named map that lives in one AWS region. Inside it, every object has one **key** (its full name) and a value (the bytes plus some metadata). There are no real folders: `inbound/2026/12/employees.json` is a single key that happens to contain slashes. The console *shows* slashes as folders to help you, but S3 itself only knows keys.

And **every request is checked**. Your app signs each call with its credentials; AWS looks at the policies attached to that identity (and to the bucket) and allows or refuses the action on that exact bucket and key.

```mermaid
flowchart TD
  App[Mule app] --> Sign[Sign request with key]
  Sign --> IAM{Policy allows it?}
  IAM -->|No| Deny[AccessDenied]
  IAM -->|Yes| Bucket[Bucket in its region]
  Bucket --> Obj["Key inbound/emp.json"]
  Obj --> Bytes[Bytes plus metadata]
```

What follows from it:

- **Same key means replace.** The class said saving a second file with the same name "doesn't work". More precisely, S3 **overwrites it silently**: a Put Object to an existing key replaces the old object, with no error. (With **versioning** turned on for the bucket, the old one is kept as an earlier version.) So a daily job that always writes `employee.json` keeps only the last day. Put the date in the key.
- **"Folders" are just key prefixes.** You don't create a folder before writing `inbound/2026/12/emp.json`; you just write it. Listing "a folder" means List Objects with **Prefix** `inbound/2026/12/`; the connector's List Objects has Prefix and Delimiter fields for exactly this.
- **Bucket names are global.** Two AWS accounts anywhere in the world can't both have a bucket called `mulesamplebucket`. Names are 3–63 characters of lowercase letters, numbers, dots and hyphens. Companies add their own prefix (`acme-hr-dev-inbound`).
- **A bucket lives in one region**, and the connector configuration's region must match it.
- **Permissions can be as narrow as one prefix.** A policy can say "this app may write under `inbound/` in this one bucket, and nothing else". That is what least privilege looks like in S3.

## 3. Build it, with a check after each step

The class used the root account and its keys ([super-detailed §9](../super-detailed-notes/day57.md#9-access-key-and-secret-key)). That works for a first try, but it is the one thing AWS tells everybody not to do. Here is the same demo set up the way a real team would, with a check after each step.

### Step 1: a bucket for practice

In the S3 console, Create bucket, pick the region nearest to you, give it a unique name, and **leave Block Public Access on** (new buckets have it on by default). Every new object is encrypted at rest by S3 automatically (SSE-S3), which is why the class saw `AES256` in the Put Object response.

**You should see:** the bucket in the list, with its region next to it. Write that region down; you need it in Step 4.

### Step 2: an IAM user for the app, not the root user

The **root user** is the email you signed up with. It can do everything, including closing the account, and no policy can limit it. AWS's advice is to lock it away with multi-factor login and never create access keys for it.

Instead, in **IAM → Users → Create user**, create `mule-s3-dev` with no console access, and attach a policy that allows only what the app does:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::acme-hr-dev/inbound/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::acme-hr-dev",
      "Condition": { "StringLike": { "s3:prefix": ["inbound/*"] } }
    }
  ]
}
```

Why two statements: object actions (`PutObject`, `GetObject`) apply to **object** names (`bucket/key`), while listing applies to the **bucket** itself. Notice what is missing: no `CreateBucket`, no `DeleteObject`, no other bucket. For the class's Create Bucket demo you would add `s3:CreateBucket` to a practice user, but an app in production almost never creates buckets: the AWS team does that.

**You should see:** the user with one policy attached, and no console password.

### Step 3: the access key, handled like a password

On the user's **Security credentials** tab, Create access key. As the class saw, the secret is shown **once**, and each user can have at most two keys. The two-key limit exists so you can **rotate**: create the second key, switch the app to it, check it works, then deactivate and delete the old one.

The key pair is a password. Put the values in your property file **encrypted** with Secure Properties ([Day 14 Deep dive](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt)), and reference them as `${secure::aws.accessKey}` and `${secure::aws.secretKey}`. Never paste them into the connector dialog as plain text, because Studio writes what you type into the XML, which goes into Git.

**You should see:** the key listed as Active, and in a week, "Last used" shows when your app used it. A key that is never used should be deleted.

### Step 4: the connector configuration

Global element **Amazon S3 Configuration**: Access Key, Secret Key from the secure properties, and **Region Endpoint** set to the bucket's region (the connector's default is `us-east-1`). Test Connection.

**You should see:** Test Connection succeeds. That proves the key is valid, not that the policy allows your actions. The first real Put Object is the actual test.

### Step 5: Put Object with a useful key and a content type

Set the Put Object fields like this:

- **Bucket name:** `${aws.bucket}`, from the property file, so dev and prod use different buckets.
- **Object key:** an expression that builds a dated key:

```dataweave
#['inbound/' ++ (now() as String {format: 'yyyy/MM/dd'}) ++ '/employees.json']
```

- **Content:** `#[payload]` (the default).
- **Content Type:** `application/json`.

Two improvements over the class's demo:

- **The key includes the date**, so each day's file is kept instead of replaced, and a person can find "the 3rd of December" by prefix.
- **Content Type is set.** Put Object has a Content Type field. The class left it empty, so the stored object had no proper type, which is the likely root of the Get Object "challenge" in Step 6.

**You should see:** the object in the console under `inbound/2026/12/13/`, and its **Type** in the object's properties shows `application/json`. The response payload has an `eTag` (a checksum of the content) and, with versioning on, a `versionId`.

### Step 6: Get Object, and why it came back as a string

S3 stores bytes. When the connector reads them, Mule needs to know the format to parse them. In class it arrived as `application/octet-stream`, which means "some bytes, format unknown". A Transform with `output application/json` and `payload` then wrapped those bytes as one JSON **string**, which is the long quoted text the class saw ([super-detailed §12.1](../super-detailed-notes/day57.md#121-the-challenge--binary-payload)).

There are three fixes; pick one:

- **`read(payload, 'application/json')`** in DataWeave, as the class did: parse the bytes as JSON.
- **Set Output Mime Type on Get Object** to `application/json`. Recent connector versions have this field; Mule then treats the payload as JSON from the start, with no `read()` needed.
- **Store the right Content Type in Put Object** (Step 5), so the object describes itself. Whether the connector then picks the type up automatically depends on the version, so the first two fixes are the dependable ones.

**You should see:** `payload[0].empid` works in a Logger, and the HTTP response is a JSON array, not a quoted string.

### Step 7: triggering on new objects

The class described **On New Object** as polling the bucket every second. More precisely, MuleSoft's S3 documentation says the S3 sources work through **Amazon SQS**: the bucket sends an event notification for each new object into an SQS queue, and the source's scheduler polls that **queue**. The source can create the queue and the bucket's notification configuration for you, or use ones the AWS team made. Either way the identity needs SQS permissions as well as S3 ones (and permission to set up notifications if the source creates them).

**You should see:** after uploading a file, the flow starts with that object's bucket and key. If nothing happens, see §5.

## 4. The doubts you will have

### 4.1 Is a bucket a folder?

It's closer to a whole drive. A bucket has a global name, a region, its own settings (versioning, encryption, public access, lifecycle rules) and its own access policy. Inside it, "folders" are only key prefixes. Companies usually create a few buckets per system and environment, and organise inside them by prefix.

### 4.2 Why an access key and not a username and password?

The username and password are for people signing in to the console. Programs use an **access key ID** (public, like a username, starting `AKIA` for long-term keys) and a **secret access key** (the password) to sign each request. AWS never sees the secret itself; it checks the signature. Better still, programs running inside AWS can use a **role**, which hands out short-lived keys automatically (§6).

### 4.3 Is the access key ID itself a secret?

On its own it can't sign anything, so it's less dangerous than the secret. But it identifies your account, and it is half of the pair. Treat the pair as one secret and don't publish either. The super-detailed notes show the class's key ID and the start of its secret; that key should be considered spent.

### 4.4 Why must the region match?

Each bucket lives in one region, and requests are signed for a region. A client set to the wrong region either gets redirected or gets a signing error, depending on the client and the call. The connector's default region is `us-east-1`, which is why it "just worked" for one key in class and not for another. Always set the region explicitly, from the property file.

### 4.5 Can two flows write the same key at once?

Yes, and the last write wins. S3 has no locks. That is fine for "the latest snapshot" files, and a problem for anything else, which is one more reason to put a date or a unique id in the key. Since 2020, S3 gives **strong read-after-write consistency**: once Put Object succeeds, the next Get Object returns the new content.

### 4.6 How big can a file be?

A single Put Object is fine for ordinary integration files (up to 5 GB per S3's limits, though you shouldn't hold that much in memory). For large files S3 uses **multipart upload**, sending the file in parts; the connector has multipart operations for it. Mule streams the content, so avoid logging `#[payload]` or converting a huge file to Java before uploading.

### 4.7 Should the Mule app create buckets?

Almost never. Buckets are long-lived infrastructure, usually created by the AWS team with tools like CloudFormation or Terraform, together with their policies, encryption and lifecycle rules. The class showed Create Bucket because it exists; in a real interview, say the app gets a bucket name from configuration.

### 4.8 What does it cost?

S3 charges per GB stored per month, per request, and for data transferred out of AWS. For integration files the cost is small, but it's never zero, and a leaked key can run up a large bill fast. AWS changed its free offer for new accounts in 2025, so check the current terms when you sign up, and set a **budget alert** in Billing on day one.

### 4.9 How is this the same on Azure and GCP?

The ideas carry over: a container (Azure) or bucket (GCP), objects with names and metadata, prefixes instead of folders, an identity with narrow permissions. The connectors are different, and so are the credential types (Azure uses account keys, SAS tokens or Entra ID; GCP uses service accounts), so read the connector page for the provider.

## 5. When it breaks

These are the AWS error codes you'll see in the error description:

**`AccessDenied`**
- *Why:* The identity's policy doesn't allow this action on this bucket or key (or the bucket's own policy refuses it)
- *Fix:* Compare the action and the exact resource ARN with the policy; remember object actions need `bucket/key*`, listing needs the bucket ARN

**`AccessDenied` when reading a key that doesn't exist**
- *Why:* Without `s3:ListBucket`, S3 answers "access denied" instead of "no such key", so it doesn't reveal which keys exist
- *Fix:* Grant `s3:ListBucket` on the bucket (limited by prefix) if you need to tell "missing" from "forbidden"

**`NoSuchKey`**
- *Why:* The key is wrong: a missing prefix, a different date, a case difference (`Employee.json` vs `employee.json`)
- *Fix:* Log the exact key you built; compare it with the console's full key

**`NoSuchBucket`**
- *Why:* A typo in the bucket name, or a property file pointing at another environment's bucket
- *Fix:* Check `${aws.bucket}` for this environment

**`InvalidAccessKeyId` or `SignatureDoesNotMatch`**
- *Why:* The key was deleted or deactivated, the secret is wrong, or a space or newline was copied along with it
- *Fix:* Check the key's status in IAM; re-enter the secret carefully

**`BucketAlreadyExists` on Create Bucket**
- *Why:* The name is taken by some other AWS account in the world
- *Fix:* Choose a name with your company and environment in it

**Requests fail with a region or redirect message**
- *Why:* The connector's Region Endpoint differs from the bucket's region
- *Fix:* Set the region from the bucket's properties in the console

**The JSON arrives as one long quoted string**
- *Why:* The content came as `application/octet-stream`
- *Fix:* `read(payload, 'application/json')`, or Output Mime Type on Get Object (§3 Step 6)

**On New Object never fires**
- *Why:* No event notification on the bucket, no queue, a notification for the same event type and prefix already exists, or missing SQS permissions
- *Fix:* Check the bucket's Event notifications tab and the queue; give the identity the SQS permissions the connector page lists

## 6. How real projects do it

### Who owns what

The AWS team creates the buckets (by code, not by clicking), their policies, encryption, versioning and lifecycle rules. You ask for: the bucket name per environment, the region, the prefix you may use, and an identity with exactly the actions your flows need. The class described this conversation well ([super-detailed §9](../super-detailed-notes/day57.md#9-access-key-and-secret-key)); just ask for an **IAM user or role scoped to your prefix**, never the root.

### Credentials by deployment target

- **CloudHub 1.0 and on-premises servers outside AWS:** an IAM user's access key, stored encrypted in secure properties, with the key itself supplied at deploy time. Rotate it on a schedule using the two-key slot.
- **CloudHub 2.0, or Runtime Fabric on Amazon EKS:** the connector's **Try Default AWSCredentials Provider Chain** option lets the app take its identity from the environment, with no stored keys. MuleSoft's connector reference says this is supported for CloudHub 2.0 and for environments with an AWS IAM identity, such as IAM roles for service accounts on Kubernetes, and **not** for CloudHub 1.0 or on-premises machines without such an identity.
- **Cross-account access:** the connector's **Role** option lets the app assume an IAM role in the other account, so the other team keeps control of the permissions.

### Bucket settings you'll hear about

- **Block Public Access** on, always, unless the bucket hosts a public website.
- **Versioning** on, so an overwrite or delete can be undone.
- **Lifecycle rules**: move old objects to cheaper storage classes (Standard-IA, Glacier) and delete them after the retention period, for example 7 years.
- **Encryption**: SSE-S3 by default; SSE-KMS when the security team wants control and an audit trail of the key.

### Key naming

Agree a scheme with the consumers and keep to it, for example `<system>/<direction>/<yyyy>/<MM>/<dd>/<name>_<timestamp>.json`. Dates in the key make listing by day cheap, and timestamps make keys unique.

### Never commit keys

Keep keys out of the code, out of logs and out of screenshots. Many teams add a secret scanner (GitHub's secret scanning, or a pre-commit hook) so a key is caught before it is pushed. If a key does leak: deactivate it at once, create a new one, and check CloudTrail for what the old one was used for.

## 7. Interview corner

These go beyond the eight questions in the super-detailed notes:

1. **What happens if you Put Object to a key that already exists?** It's replaced silently; with versioning on, the old version is kept.
2. **Are there folders in S3?** No. Keys can contain `/`, and the console shows prefixes as folders. You list "a folder" with a prefix.
3. **How do you give a Mule app the least access it needs?** An IAM user or role whose policy allows only the needed actions (for example `s3:PutObject`) on one bucket and prefix; never the root user.
4. **Access keys or roles?** Roles when the runtime can assume one (CloudHub 2.0, EKS), because there's no long-lived key to leak; otherwise an IAM user's keys, stored encrypted and rotated.
5. **Why did Get Object return a string, and what are the fixes?** The bytes came as octet-stream; fix with `read(payload, 'application/json')`, Output Mime Type on Get Object, or by storing the right content type.
6. **How does the On New Object source know a file arrived?** Through an S3 event notification delivered to an SQS queue that the source polls.
7. **How do you keep 7 years of daily files cheaply?** Date-based keys, versioning, and lifecycle rules that move old objects to cheaper storage classes and expire them after 7 years.
8. **An access key was pushed to GitHub. What do you do?** Deactivate it immediately, issue a new one, update the app, check CloudTrail for misuse, and remove it from the history (treating it as leaked regardless).

## 8. Try it yourself

1. **See the overwrite.** Put Object twice to the same key with different content, then Get Object. *Expected:* only the second content comes back, with no error on the second write. Turn on versioning and repeat: the console's "Show versions" lists both.
2. **Least privilege in action.** Give your IAM user only `s3:PutObject` on `inbound/*`. Try to Put Object to `outbound/test.json`. *Expected:* `AccessDenied`. Then Put to `inbound/test.json`: it works.
3. **No `read()` needed.** Set Output Mime Type `application/json` on Get Object and remove `read()` from the transform. *Expected:* `payload[0]` works and the response is a proper JSON array.

## 9. Where to read more

- The console screens, the bucket and the upload: [super-detailed §6](../super-detailed-notes/day57.md#6-bucket-and-upload-in-the-s3-console).
- Access keys as created in class: [super-detailed §9](../super-detailed-notes/day57.md#9-access-key-and-secret-key).
- The three demo flows: [super-detailed §10](../super-detailed-notes/day57.md#10-demo-1--create-bucket) to [§12](../super-detailed-notes/day57.md#12-demo-3--get-object).
- The FTP side of the FTP-to-S3 use case: [Day 54 Deep dive](../deep-dive/day54.md#2-the-idea-that-makes-everything-else-make-sense).
- Encrypting the keys in property files: [Day 14 Deep dive §6](../deep-dive/day14.md#6-secrets-what-encryption-gives-you-and-what-it-doesnt).

## On Linux

The class used only the AWS console and Studio. On Linux, the useful addition is the **AWS CLI**, to check things without Mule:

- **Install:** AWS CLI version 2 from the *Installing or updating the AWS CLI* page (the Linux zip with `sudo ./aws/install`); `aws --version` confirms.
- **Store a practice key:** `aws configure --profile mule-dev` asks for the key, secret and region and saves them in `~/.aws/credentials` and `~/.aws/config`. Keep that file private: `chmod 600 ~/.aws/credentials`. Never copy it into a project folder.
- **Who am I?** `aws sts get-caller-identity --profile mule-dev` prints the account and the user the key belongs to. It proves the key works before you touch Studio.
- **List and copy:** `aws s3 ls s3://acme-hr-dev/inbound/ --profile mule-dev` lists by prefix; `aws s3 cp employee.json s3://acme-hr-dev/inbound/employee.json --profile mule-dev` uploads.
- **See the stored content type:** `aws s3api head-object --bucket acme-hr-dev --key inbound/employee.json --profile mule-dev` shows `ContentType`, which explains a Get Object that arrives as octet-stream.
- **Keep keys out of your history:** don't put the secret on the command line (`export AWS_SECRET_ACCESS_KEY=...` lands in `~/.bash_history`); use `aws configure`, or `read -rs` as on the [Day 14 page](../deep-dive/day14.md#7-encrypting-on-linux).
