# Day 57 Steps: Amazon S3 bucket, access key and the S3 connector (Create Bucket, Put Object, Get Object)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

## 1. Create an AWS account and sign in

1. AWS → **Create an AWS account** → enter your email address and an account name → **Verify email address**.
2. Enter the code from the email → set a strong password.
3. Enter card details ([a small test charge](#tip "In class it charged Rs. 2 and gave it back. Check the current free-tier terms when you sign up.")) → finish.
4. Sign in: **Root user** → email → **Next** → password → **Sign in**.
5. Console → search bar → type **S3** (or **All services** → **Storage** → **S3**).

## 2. Create a bucket and upload a file in the S3 console

1. **Create bucket**.
2. Region (class: **Europe (Stockholm) eu-north-1**) → Bucket type **General purpose** → Bucket name: [`mulesamplebucket`](#tip "Bucket names are global across all AWS accounts. If the class's name is taken, add something of your own, e.g. mulesamplebucket-yourname.").
3. Leave the other settings as they are → **Create bucket**.

   Expected: "Successfully created bucket mulesamplebucket", empty.

4. Make `employee.json` on your computer, an array of employees (for practice):

   ```json
   [
     { "empid": 100, "empSalary": 50000, "empDesignation": "software engineer", "empName": "mahesh" },
     { "empid": 101, "empSalary": 60000, "empDesignation": "senior software engineer", "empName": "rajes" }
   ]
   ```

5. Open the bucket → **Upload** → **Add files** → pick `employee.json` → **Upload**.

   Expected: Upload succeeded, and the object `employee.json` (json, **Standard** storage class) in the list. Select it to **Download** or open it.

## 3. Create an access key and secret key

1. Click your account name (top right) → **Security credentials**.
2. Scroll to **Access keys** → **Create access key**.
3. If you already have two keys: [only two are allowed](#tip "Each user can have at most two access keys. In class an old one was deactivated first, then deleted.") → old key → **Actions** → **Deactivate** → **Delete**.
4. Accept the acknowledgement → create.
5. Copy both values, or **Download .csv** → **Done**. The secret is [shown only once](#tip "After Done, only the access key ID is visible. There is no way to get the secret back; delete the key and create a new one.").

The class did this on the [root user](#tip "AWS advises never to create access keys for the root user. Real projects use an IAM user or role with only the S3 permissions the app needs. See the Deep dive tab.").

## 4. Add the Amazon S3 connector in Studio

1. New Mule project: `amazons3-demo`.
2. Mule Palette → **Add Modules** → **Amazon S3** (class: v6.3.2) → drag it in. If it is not listed, search for it in **Exchange** and add it.

## 5. The connector configuration

Global Elements → **Create** → **Amazon S3 Configuration**:

| Field | Value |
|---|---|
| Name | `Amazon_S3_Configuration` |
| Try Default AWSCredentials Provider Chain | False (Default) |
| Role | None |
| Access Key | `<your-access-key-id>` |
| Secret Key | `<your-secret-access-key>` |
| Region Endpoint | your bucket's region (class: eu-north-1) |

1. Click **Test Connection**. Expected: connected successfully.
2. The [region must match the bucket](#tip "Each bucket lives in one region. Ask which region the bucket is in; the default is often US East 1.").
3. Never commit the real keys: [keep them out of the XML](#tip "Studio writes what you type into the XML, which goes into Git. Put the keys in a secure property file, as on Day 14.").

## 6. Flow 1: Create Bucket

Flow: **Listener** → **Logger** (Start) → **Create Bucket** → **Logger** (End).

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/createbucket` |
| Start Logger | Message | `#[attributes.queryParams.bucketName]` |
| Create Bucket | Connector configuration | `Amazon_S3_Configuration` |
| Create Bucket | Bucket name | `#[attributes.queryParams.bucketName]` |

1. Put a breakpoint on Create Bucket → right-click the project → **Debug project**.
2. Postman: **GET** `http://localhost:8081/createbucket?bucketName=mulesamplebucket1`
3. Step through. The Logger prints `mulesamplebucket1`.
4. Refresh the S3 console. Expected: the new bucket `mulesamplebucket1` in the list.
5. Repeat with `bucketName=mulesamplebucket2` if you like.

## 7. Flow 2: Put Object (upload a file)

1. Configuration XML tab → copy the first flow's Start and End Loggers into a new flow ([quicker in XML](#tip "The class copy-pasted the loggers in the XML view to build the new flow fast.")).
2. Flow: **Listener** → Start Logger → **Put Object** → End Logger.

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/uploadobject` |
| Put Object | Connector configuration | `Amazon_S3_Configuration` |
| Put Object | Bucket name | `mulesamplebucket1` (hardcoded here; can be dynamic) |
| Put Object | Object key | `#[attributes.queryParams.fileName]` |
| Put Object | Content | `#[payload]` |

The [object key](#tip "The object key is the file name the object gets in the bucket.") comes from the `fileName` query parameter.

3. Postman: **POST** `http://localhost:8081/uploadobject?fileName=employee.json` → **Body** → **raw** → **JSON** → paste the employee array from step 2.
4. In the debugger, the Put Object response has `eTag`, `versionId` and `serverSideEncryption` `AES256`.
5. Refresh the bucket. Expected: `mulesamplebucket1` now contains `employee.json`.

The response payload is a [Java object](#tip "Put Object returns a Java object. The class said to add a Transform Message after it to send a proper JSON response."); add a Transform Message if you want JSON back.

[Same key again](#tip "A Put Object to an existing key overwrites the old object with no error. With bucket versioning on, the old one is kept as an earlier version.") replaces the file.

## 8. Flow 3: Get Object

Flow: **Listener** → Start Logger → **Get Object** → **Transform Message** → End Logger.

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/getobject` |
| Get Object | Connector configuration | `Amazon_S3_Configuration` |
| Get Object | Bucket name | `#[attributes.queryParams.bucketName]` |
| Get Object | Object key | `#[attributes.queryParams.fileName]` |

[Check the path](#tip "In class the path still said uploadobject after copying the flow; a student caught it.") after copying the Listener.

1. Transform Message, first try:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   payload
   ```

2. Postman: **GET** `http://localhost:8081/getobject?fileName=employee.json&bucketName=mulesamplebucket1`
3. Result: one big string, with a double quote at each end and the JSON inside. Get Object returns [`application/octet-stream`](#tip "Binary: 'some bytes, format unknown'. Writing it as JSON wraps it as one string.").
4. Fix the Transform Message with `read`:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   read(payload, 'application/json')
   ```

5. Send again. Expected: the employee array as proper JSON.

For practice (not done in class): after Get Object, insert the employees into a database, once with **Bulk insert** and once with **For Each**, as in the earlier FTP → DB use case.

## 9. On New Object (source)

Shown in class, not run.

1. Mule Palette → **Amazon S3** → drag **On New Object** into a new flow's **Source** section.
2. Bucket name: `mulesamplebucket1` → Scheduling strategy: **Fixed frequency**, `1000` ms.

It works [through an SQS queue](#tip "The bucket sends an event notification for each new object to an Amazon SQS queue, and the source polls that queue, not the bucket. The identity needs SQS permissions too."). **On Deleted Object** is the same for deleted objects.

## 10. The three flows at a glance

```text
GET  /createbucket?bucketName=…           → Create Bucket (bucket from query param)
POST /uploadobject?fileName=…  body=JSON  → Put Object   (bucket mulesamplebucket1, key = fileName, content = payload)
GET  /getobject?fileName=…&bucketName=…   → Get Object   → read(payload, 'application/json')
```
