/**
 * Checks firestore.rules against the Firestore emulator: who can read and write what.
 * Not part of `npm run verify` (the emulator needs Java and firebase-tools, which the site doesn't depend on).
 * To run it, in a scratch folder:
 *   npm i firebase-tools @firebase/rules-unit-testing firebase
 *   npx firebase emulators:exec --only firestore --project demo-mls "node <repo>/tests/rules/rules-test.mjs <repo>/firestore.rules"
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// the packages live where the command was started (the scratch folder), not in this repo
const need = createRequire(path.join(process.cwd(), "x.js"));
const { initializeTestEnvironment, assertFails, assertSucceeds } = need("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, collection, query, where, getDocs, addDoc } = need("firebase/firestore");

const env = await initializeTestEnvironment({
  projectId: "demo-mls",
  firestore: { rules: fs.readFileSync(process.argv[2], "utf8"), host: "127.0.0.1", port: 8080 },
});

const as = (uid, email) => env.authenticatedContext(uid, { email }).firestore();
const ravi = as("u1", "ravi@example.com");
const sita = as("u2", "Sita@Example.com"); // an email with capitals still matches lower-case requests
const anon = env.unauthenticatedContext().firestore();

let failed = 0;
async function check(name, p) {
  try {
    await p;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${e.message?.split("\n")[0]}`);
  }
}

// data written past the rules
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  for (const [uid, name] of [["u1", "Ravi"], ["u2", "Sita"], ["u3", "Gita"]]) {
    await setDoc(doc(db, "profiles", uid), { name, completed: 1 });
    await setDoc(doc(db, "presence", uid), { uid, name, at: 1 });
    await setDoc(doc(db, "progress", uid), { data: {} });
  }
  await setDoc(doc(db, "config", "site"), { key: "k" });
  await setDoc(doc(db, "mcqs", "q1"), { author: "u2", q: "?" });
});

console.log("strangers");
await check("signed out: nothing", assertFails(getDoc(doc(anon, "profiles", "u1"))));
await check("you read your own profile and presence", Promise.all([assertSucceeds(getDoc(doc(ravi, "profiles", "u1"))), assertSucceeds(getDoc(doc(ravi, "presence", "u1")))]));
await check("a stranger's profile is hidden", assertFails(getDoc(doc(ravi, "profiles", "u2"))));
await check("a stranger's presence is hidden", assertFails(getDoc(doc(ravi, "presence", "u2"))));
await check("nobody can list every profile", assertFails(getDocs(collection(ravi, "profiles"))));
await check("nobody can list every presence", assertFails(getDocs(collection(ravi, "presence"))));
await check("someone else's progress is hidden", assertFails(getDoc(doc(ravi, "progress", "u2"))));
await check("you can't write someone else's profile", assertFails(setDoc(doc(ravi, "profiles", "u2"), { name: "x" })));
await check("no invite to a stranger", assertFails(addDoc(collection(ravi, "invites"), { from: "u1", to: "u2", status: "pending" })));
await check("you can't make yourself friends without a request", assertFails(setDoc(doc(ravi, "friendships", "u1_u2"), { members: ["u1", "u2"] })));

console.log("a friend request");
const req = { from: "u1", fromName: "Ravi", fromEmail: "ravi@example.com", toEmail: "sita@example.com", created: 1, status: "pending" };
await check("you can't send a request pretending to be someone else", assertFails(setDoc(doc(sita, "friendRequests", "u1_sita@example.com"), req)));
await check("you can't send one to yourself", assertFails(setDoc(doc(ravi, "friendRequests", "u1_ravi@example.com"), { ...req, toEmail: "ravi@example.com" })));
await check("the id must match sender and email", assertFails(setDoc(doc(ravi, "friendRequests", "u1_gita@example.com"), req)));
await check("Ravi sends a request to sita@example.com", assertSucceeds(setDoc(doc(ravi, "friendRequests", "u1_sita@example.com"), req)));
await check("Ravi sees his sent requests", assertSucceeds(getDocs(query(collection(ravi, "friendRequests"), where("from", "==", "u1")))));
await check("Sita sees requests to her email", assertSucceeds(getDocs(query(collection(sita, "friendRequests"), where("toEmail", "==", "sita@example.com")))));
const gita = as("u3", "gita@example.com");
await check("someone else can't read it", assertFails(getDoc(doc(gita, "friendRequests", "u1_sita@example.com"))));
await check("someone else can't accept it", assertFails(setDoc(doc(gita, "friendships", "u1_u3"), { members: ["u1", "u3"] })));
await check("the sender can't accept his own request", assertFails(setDoc(doc(ravi, "friendships", "u1_u2"), { members: ["u1", "u2"] })));
await check("members must be sorted and match the id", assertFails(setDoc(doc(sita, "friendships", "u2_u1"), { members: ["u2", "u1"] })));

console.log("declining and asking again");
await check("Sita declines (status only)", assertSucceeds(updateDoc(doc(sita, "friendRequests", "u1_sita@example.com"), { status: "declined" })));
await check("a declined request can't be accepted", assertFails(setDoc(doc(sita, "friendships", "u1_u2"), { members: ["u1", "u2"] })));
await check("Sita can't change anything else", assertFails(updateDoc(doc(sita, "friendRequests", "u1_sita@example.com"), { fromName: "x" })));
await check("Ravi asks again", assertSucceeds(setDoc(doc(ravi, "friendRequests", "u1_sita@example.com"), req)));

console.log("accepting");
const b = writeBatch(sita);
b.set(doc(sita, "friendships", "u1_u2"), { members: ["u1", "u2"], names: { u1: "Ravi", u2: "Sita" }, created: 2 });
b.delete(doc(sita, "friendRequests", "u1_sita@example.com"));
await check("Sita accepts: the friendship is made and the request removed in one write", assertSucceeds(b.commit()));
await check("Ravi sees his friendships", assertSucceeds(getDocs(query(collection(ravi, "friendships"), where("members", "array-contains", "u1")))));
await check("Gita can't see theirs", assertFails(getDoc(doc(gita, "friendships", "u1_u2"))));
await check("now Ravi reads Sita's profile", assertSucceeds(getDoc(doc(ravi, "profiles", "u2"))));
await check("and Sita reads Ravi's presence", assertSucceeds(getDoc(doc(sita, "presence", "u1"))));
await check("but still not Gita's", assertFails(getDoc(doc(ravi, "profiles", "u3"))));
await check("nor Sita's progress", assertFails(getDoc(doc(ravi, "progress", "u2"))));
await check("a friendship can't be edited", assertFails(updateDoc(doc(ravi, "friendships", "u1_u2"), { members: ["u1", "u3"] })));

console.log("watch-together invites");
const inv = await addDoc(collection(ravi, "invites"), { from: "u1", to: "u2", status: "pending" }).then((r) => r, () => null);
await check("Ravi invites his friend Sita", inv ? Promise.resolve() : Promise.reject(new Error("refused")));
if (inv) {
  await check("Sita sees invites to her", assertSucceeds(getDocs(query(collection(sita, "invites"), where("to", "==", "u2")))));
  await check("Gita can't read it", assertFails(getDoc(doc(gita, "invites", inv.id))));
  await check("Sita answers (status only)", assertSucceeds(updateDoc(doc(sita, "invites", inv.id), { status: "accepted" })));
  await check("Ravi can't answer his own invite", assertFails(updateDoc(doc(ravi, "invites", inv.id), { status: "accepted" })));
  await check("Ravi deletes it", assertSucceeds(deleteDoc(doc(ravi, "invites", inv.id))));
}
await check("no invite in someone else's name", assertFails(addDoc(collection(gita, "invites"), { from: "u1", to: "u2", status: "pending" })));

console.log("removing a friend");
await check("Gita can't remove their friendship", assertFails(deleteDoc(doc(gita, "friendships", "u1_u2"))));
await check("Sita removes Ravi", assertSucceeds(deleteDoc(doc(sita, "friendships", "u1_u2"))));
await check("and they can't see each other again", assertFails(getDoc(doc(ravi, "profiles", "u2"))));
await check("nor recreate it without a new request", assertFails(setDoc(doc(sita, "friendships", "u1_u2"), { members: ["u1", "u2"] })));

console.log("everything else still works");
await check("any member reads the site key", assertSucceeds(getDoc(doc(ravi, "config", "site"))));
await check("nobody writes the site key", assertFails(setDoc(doc(ravi, "config", "site"), { key: "x" })));
await check("everyone reads the question bank", assertSucceeds(getDocs(collection(ravi, "mcqs"))));
await check("you add your own question", assertSucceeds(setDoc(doc(ravi, "mcqs", "q2"), { author: "u1", q: "?" })));
await check("you can't edit someone else's", assertFails(updateDoc(doc(ravi, "mcqs", "q1"), { q: "x" })));
await check("you can't delete someone else's", assertFails(deleteDoc(doc(ravi, "mcqs", "q1"))));
await check("you write your own progress", assertSucceeds(setDoc(doc(ravi, "progress", "u1"), { data: {} })));

await env.cleanup();
console.log(failed ? `\n${failed} FAILED` : "\nall rules checks passed");
process.exit(failed ? 1 : 0);
