# Day 57 Super steps: Amazon S3 bucket, access key and the S3 connector (Create Bucket, Put Object, Get Object)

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

Today you also use the **AWS console** in your browser:

- A dark bar along the top with a **search bar** (type a service name, such as S3), the **region** name, and your **account name** at the top right (its menu has **Security credentials**).
- The **S3** page: a list of **General purpose buckets** with a **Create bucket** button above it. Click a bucket's name to open it: its **Objects** list has an **Upload** button above it.

## 1. Create an AWS account and sign in

1. Browser → AWS → **Create an AWS account** → enter your email address and an account name → **Verify email address**.
2. AWS emails you a code → enter it → set a strong password.
3. Enter card details ([a small test charge](#tip "In class it charged Rs. 2 and gave it back. Check the current free-tier terms when you sign up.")) → finish.
4. Sign in: choose **Root user** → email → **Next** → password → **Sign in**. The console home page opens.
5. Console → search bar (top) → type **S3** → click **S3** in the results (or **All services** → **Storage** → **S3**). The S3 page opens with an empty **General purpose buckets** list.

## 2. Create a bucket and upload a file in the S3 console

1. Click **Create bucket** (above the bucket list). The Create bucket page opens.
2. Region (class: **Europe (Stockholm) eu-north-1**) → Bucket type **General purpose** → Bucket name: [`mulesamplebucket`](#tip "Bucket names are global across all AWS accounts. If the class's name is taken, add something of your own, e.g. mulesamplebucket-yourname.").
3. Scroll past the other settings (Object Ownership, Block Public Access, Bucket Versioning, default encryption) and leave them as they are → **Create bucket** (bottom of the page).

   Expected: a green banner "Successfully created bucket mulesamplebucket", and the bucket in the list, empty.

4. Make `employee.json` on your computer (in Notepad), an array of employees (for practice):

   ```json
   [
     { "empid": 100, "empSalary": 50000, "empDesignation": "software engineer", "empName": "mahesh" },
     { "empid": 101, "empSalary": 60000, "empDesignation": "senior software engineer", "empName": "rajes" }
   ]
   ```

5. In the bucket list, click `mulesamplebucket` → **Objects** tab → **Upload** → **Add files** → pick `employee.json` → **Upload** (bottom of the page).

   Expected: "Upload succeeded", and back in the bucket the object `employee.json` (json, **Standard** storage class) in the **Objects** list. Tick it to **Download** or open it (buttons above the list).

## 3. Create an access key and secret key

1. Click your account name (top right of the dark bar) → **Security credentials**. The Security credentials page opens.
2. Scroll down to the **Access keys** section → **Create access key**.
3. If you already have two keys: [only two are allowed](#tip "Each user can have at most two access keys. In class an old one was deactivated first, then deleted.") → in the Access keys list pick the old key → **Actions** → **Deactivate** → **Delete**.
4. Tick the acknowledgement box → create.
5. The next page says this is the only time the secret access key can be viewed or downloaded. Copy both values (the secret is hidden until you click **Show**), or **Download .csv** → **Done**. The secret is [shown only once](#tip "After Done, only the access key ID is visible. There is no way to get the secret back; delete the key and create a new one.").

The class did this on the [root user](#tip "AWS advises never to create access keys for the root user. Real projects use an IAM user or role with only the S3 permissions the app needs. See the Deep dive tab.").

## 4. Add the Amazon S3 connector in Studio

1. Studio menu bar → **File** → **New** → **Mule Project** → name `amazons3-demo` → **Finish**. The project appears in **Project Explorer** (left) and its empty canvas opens in the middle.
2. **Mule Palette** (right) → left column → **Add Modules** → find **Amazon S3** in the right column (class: v6.3.2) → drag it into the project (onto the canvas). A new **Amazon S3** group appears in the palette's left column. If it is not listed, use **Search in Exchange** (top of the left column) to find it and add it.

## 5. The connector configuration

Under the canvas, click the **Global Elements** tab → **Create** → type `S3` in the filter of the window that opens → **Amazon S3 Configuration** → **OK**. Fill in the window:

| Field | Value |
|---|---|
| Name | `Amazon_S3_Configuration` |
| Try Default AWSCredentials Provider Chain | False (Default) |
| Role | None |
| Access Key | `<your-access-key-id>` |
| Secret Key | `<your-secret-access-key>` |
| Region Endpoint | your bucket's region (class: eu-north-1) |

1. Click **Test Connection** (bottom of the window). Expected: a small window says it connected successfully → **OK** → **OK**.
2. The [region must match the bucket](#tip "Each bucket lives in one region. Ask which region the bucket is in; the default is often US East 1."). The region shows next to the bucket name in the S3 bucket list.
3. Never commit the real keys: [keep them out of the XML](#tip "Studio writes what you type into the XML, which goes into Git. Put the keys in a secure property file, as on Day 14.").

## 6. Flow 1: Create Bucket

Flow: **Listener** → **Logger** (Start) → **Create Bucket** → **Logger** (End).

1. Click the **Message Flow** tab (under the canvas). **Mule Palette** → **HTTP** → drag **Listener** onto the canvas: a new flow box appears with it in the Source area. Then, left to right: **Core** → **Logger**, **Amazon S3** → **Create Bucket**, **Core** → **Logger**. Click each one and fill in **Mule Properties**:

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/createbucket` |
| Start Logger | Message | `#[attributes.queryParams.bucketName]` |
| Create Bucket | Connector configuration | `Amazon_S3_Configuration` |
| Create Bucket | Bucket name | `#[attributes.queryParams.bucketName]` |

2. **Ctrl+S**. Right-click **Create Bucket** on the canvas → **Add breakpoint** (a red dot appears). **Project Explorer** → right-click the project → **Debug As** → **Mule Application**. Wait for `DEPLOYED` in the **Console**.
3. Postman: method **GET** → address bar `http://localhost:8081/createbucket?bucketName=mulesamplebucket1` → **Send**. Studio stops at Create Bucket.
4. Step through (**Mule Debugger** tab in the bottom panel shows the values). The **Console** shows the Logger printing `mulesamplebucket1`.
5. Refresh the S3 page in the browser. Expected: the new bucket `mulesamplebucket1` in the **General purpose buckets** list.
6. Repeat with `bucketName=mulesamplebucket2` if you like.

## 7. Flow 2: Put Object (upload a file)

1. Under the canvas, click the **Configuration XML** tab → copy the first flow's Start and End Loggers into a new flow ([quicker in XML](#tip "The class copy-pasted the loggers in the XML view to build the new flow fast.")). Back on **Message Flow**, the new flow box shows the two Loggers.
2. Flow: **Listener** → Start Logger → **Put Object** → End Logger. Drag **HTTP** → **Listener** into the new flow's Source area, and **Amazon S3** → **Put Object** between the Loggers. Fill in:

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/uploadobject` |
| Put Object | Connector configuration | `Amazon_S3_Configuration` |
| Put Object | Bucket name | `mulesamplebucket1` (hardcoded here; can be dynamic) |
| Put Object | Object key | `#[attributes.queryParams.fileName]` |
| Put Object | Content | `#[payload]` |

The [object key](#tip "The object key is the file name the object gets in the bucket.") comes from the `fileName` query parameter.

3. Postman: method **POST** → `http://localhost:8081/uploadobject?fileName=employee.json` → under the address bar, **Body** tab → **raw** → **JSON** (dropdown at the right end of that row) → paste the employee array from section 2 → **Send**.
4. In the **Mule Debugger** tab, after Put Object, the response shows `eTag`, `versionId` and `serverSideEncryption` `AES256`.
5. In the browser, open `mulesamplebucket1` (or refresh it). Expected: its **Objects** list now contains `employee.json`.

The response payload is a [Java object](#tip "Put Object returns a Java object. The class said to add a Transform Message after it to send a proper JSON response."); add a Transform Message if you want JSON back.

[Same key again](#tip "A Put Object to an existing key overwrites the old object with no error. With bucket versioning on, the old one is kept as an earlier version.") replaces the file.

## 8. Flow 3: Get Object

Flow: **Listener** → Start Logger → **Get Object** → **Transform Message** → End Logger. Build it the same way: **Amazon S3** → **Get Object**, then **Core** → **Transform Message** after it.

| Component | Field | Value |
|---|---|---|
| Listener | Path | `/getobject` |
| Get Object | Connector configuration | `Amazon_S3_Configuration` |
| Get Object | Bucket name | `#[attributes.queryParams.bucketName]` |
| Get Object | Object key | `#[attributes.queryParams.fileName]` |

[Check the path](#tip "In class the path still said uploadobject after copying the flow; a student caught it.") after copying the Listener: click the Listener and read **Path** in **Mule Properties**.

1. Click the Transform Message → script on the right of the bottom panel, first try:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   payload
   ```

2. **Ctrl+S**. Postman: **GET** `http://localhost:8081/getobject?fileName=employee.json&bucketName=mulesamplebucket1` → **Send**.
3. Result in Postman's response area: one big string, with a double quote at each end and the JSON inside. Get Object returns [`application/octet-stream`](#tip "Binary: 'some bytes, format unknown'. Writing it as JSON wraps it as one string.").
4. Fix the Transform Message script with `read`:

   ```dataweave
   %dw 2.0
   output application/json
   ---
   read(payload, 'application/json')
   ```

5. **Ctrl+S**, **Send** again. Expected: the employee array as proper JSON in the response area.

For practice (not done in class): after Get Object, insert the employees into a database, once with **Bulk insert** and once with **For Each**, as in the earlier FTP → DB use case.

## 9. On New Object (source)

Shown in class, not run.

1. **Mule Palette** → **Amazon S3** → drag **On New Object** onto an empty part of the canvas, so it lands in a new flow's **Source** section.
2. Click it → **Mule Properties** → Bucket name: `mulesamplebucket1` → Scheduling strategy: **Fixed frequency**, `1000` ms.

It works [through an SQS queue](#tip "The bucket sends an event notification for each new object to an Amazon SQS queue, and the source polls that queue, not the bucket. The identity needs SQS permissions too."). **On Deleted Object** is the same for deleted objects (next to it in the Amazon S3 group).

## 10. The three flows at a glance

```text
GET  /createbucket?bucketName=…           → Create Bucket (bucket from query param)
POST /uploadobject?fileName=…  body=JSON  → Put Object   (bucket mulesamplebucket1, key = fileName, content = payload)
GET  /getobject?fileName=…&bucketName=…   → Get Object   → read(payload, 'application/json')
```
