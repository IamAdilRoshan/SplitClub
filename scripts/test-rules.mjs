// Checks firestore.rules against the local emulator: npm run test:rules
import { initializeApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInAnonymously,
} from "firebase/auth";
import {
  initializeFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  arrayUnion,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  writeBatch,
} from "firebase/firestore";

const cfg = { apiKey: "demo-key", projectId: "demo-splitclub", appId: "demo" };
async function person(name) {
  const app = initializeApp(cfg, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const { user } = await signInAnonymously(auth);
  return { db, uid: user.uid };
}
/** A signed-up (non-anonymous) account. */
async function member(name) {
  const app = initializeApp(cfg, `m-${name}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const email = `${name}-${Date.now()}@test.local`;
  const { user } = await createUserWithEmailAndPassword(auth, email, "test-pass-123");
  return { db, uid: user.uid };
}
let pass = 0,
  fail = 0;
async function expect(label, shouldWork, fn) {
  let ok = true,
    err = "";
  try {
    await fn();
  } catch (e) {
    ok = false;
    err = e.code || e.message;
  }
  if (ok === shouldWork) {
    pass++;
    console.log(`  ✓ ${label}`);
  } else {
    fail++;
    console.log(
      `  ✗ ${label} (expected ${shouldWork ? "allow" : "deny"}, got ${ok ? "allow" : err})`,
    );
  }
}
const host = await person("host"),
  guest = await person("guest"),
  stranger = await person("stranger");
const code = "ABC234",
  r = (p) => doc(p.db, "bills", code);
const bill = {
  code,
  restaurant: "Empire",
  upi: "host@upi",
  hostId: host.uid,
  hostName: "Host",
  createdAt: 1,
  status: "open",
  taxAmount: 50,
  serviceCharge: 0,
  tip: 0,
  items: [{ id: "i1", name: "Mandi", price: 800, portions: 4 }],
  members: { [host.uid]: { name: "Host", joinedAt: 1, claims: {} } },
  memberIds: [host.uid],
};

console.log("Bills");
await expect("stranger can't create a bill pretending to be host", false, () =>
  setDoc(doc(stranger.db, "bills", "XYZ234"), { ...bill, code: "XYZ234" }),
);
await expect("host creates bill", true, () => setDoc(r(host), bill));
await expect("guest can open bill by code", true, () => getDoc(r(guest)));
await expect("guest joins", true, () =>
  updateDoc(r(guest), {
    [`members.${guest.uid}`]: { name: "Guest", joinedAt: 2, claims: {} },
    memberIds: arrayUnion(guest.uid),
  }),
);
await expect("guest claims 2 quarters", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.claims.i1`]: 2 }),
);
await expect("guest removes a claim", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.claims.i1`]: deleteField() }),
);
await expect("guest can't mark themselves paid", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.paid`]: true }),
);
await expect("guest can't edit host's claims", false, () =>
  updateDoc(r(guest), { [`members.${host.uid}.claims.i1`]: 1 }),
);
await expect("guest can't change prices", false, () =>
  updateDoc(r(guest), { items: [{ id: "i1", name: "Mandi", price: 1, portions: 4 }] }),
);
await expect("guest can't change host UPI", false, () => updateDoc(r(guest), { upi: "thief@upi" }));
await expect("guest can't lock the bill", false, () => updateDoc(r(guest), { status: "locked" }));
await expect("guest can't delete the bill", false, () => deleteDoc(r(guest)));
await expect("guest can't add a fake offline member", false, () =>
  updateDoc(r(guest), {
    [`members.offline_x`]: { name: "X", joinedAt: 1, offline: true },
    memberIds: arrayUnion("offline_x"),
  }),
);
await expect("host marks guest paid", true, () =>
  updateDoc(r(host), {
    [`members.${guest.uid}.paid`]: true,
    [`members.${guest.uid}.paidAmount`]: 200,
  }),
);
await expect("guest can't lower the amount they paid", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.paidAmount`]: 1 }),
);
await expect("host adds offline friend", true, () =>
  updateDoc(r(host), {
    [`members.offline_a`]: { name: "Ravi", joinedAt: 3, offline: true, claims: {} },
    memberIds: arrayUnion("offline_a"),
  }),
);
await expect("host can't hand the bill to someone else", false, () =>
  updateDoc(r(host), { hostId: stranger.uid }),
);
await expect("host adds a friend's account and closes (quick split)", true, () =>
  updateDoc(r(host), {
    [`members.${stranger.uid}`]: { name: "Friend", joinedAt: 4, claims: {} },
    memberIds: arrayUnion(stranger.uid),
    status: "closed",
  }),
);
await expect("host reopens", true, () => updateDoc(r(host), { status: "open" }));
await expect("host locks bill", true, () => updateDoc(r(host), { status: "locked" }));
await expect("guest says they paid on a locked bill", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.saidPaid`]: 200 }),
);
await expect("guest can't say someone else paid", false, () =>
  updateDoc(r(guest), { [`members.${host.uid}.saidPaid`]: 200 }),
);
await expect("guest can't slip a claim in with it", false, () =>
  updateDoc(r(guest), {
    [`members.${guest.uid}.saidPaid`]: 1,
    [`members.${guest.uid}.claims.i1`]: 1,
  }),
);
await expect("guest can't claim on a locked bill", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.claims.i1`]: 1 }),
);
await expect("stranger can't join a locked bill", false, () =>
  updateDoc(r(stranger), {
    [`members.${stranger.uid}`]: { name: "S", joinedAt: 2 },
    memberIds: arrayUnion(stranger.uid),
  }),
);
await expect("guest lists own bills", true, async () => {
  const s = await getDocs(
    query(collection(guest.db, "bills"), where("memberIds", "array-contains", guest.uid)),
  );
  if (s.size !== 1) throw new Error("expected 1 bill, got " + s.size);
});
await expect("stranger can't list everyone's bills", false, () =>
  getDocs(collection(stranger.db, "bills")),
);
await expect("host deletes bill", true, () => deleteDoc(r(host)));

console.log("Profiles");
await expect("user writes own profile", true, () =>
  setDoc(doc(host.db, "users", host.uid), { displayName: "H", upi: "h@upi", monthlyBudget: 5000 }),
);
await expect("user can't read someone else's profile", false, () =>
  getDoc(doc(guest.db, "users", host.uid)),
);
await expect("user can't write someone else's profile", false, () =>
  setDoc(doc(guest.db, "users", host.uid), { displayName: "pwned" }),
);
await expect("user adds own expense", true, () =>
  addDoc(collection(host.db, "users", host.uid, "expenses"), {
    amount: 20,
    note: "Chai",
    createdAt: 1,
  }),
);
await expect("user can't add to someone else's expenses", false, () =>
  addDoc(collection(guest.db, "users", host.uid, "expenses"), {
    amount: 20,
    note: "x",
    createdAt: 1,
  }),
);

console.log("Usernames");
const run = Date.now().toString(36); // fresh handles each run, so re-runs against a live emulator work
const h1 = `ravi_${run}`,
  h2 = `ravi2_${run}`;
const a = await member("a"),
  b = await member("b");
const claim = (p, handle, old) => {
  const batch = writeBatch(p.db);
  if (old) batch.delete(doc(p.db, "usernames", old));
  batch.set(doc(p.db, "usernames", handle), { uid: p.uid });
  batch.set(doc(p.db, "users", p.uid), { displayName: "X", username: handle }, { merge: true });
  return batch.commit();
};
await expect("member claims a free username", true, () => claim(a, h1));
await expect("someone else can't claim a taken username", false, () => claim(b, h1));
await expect("profile can't use a username it doesn't own", false, () =>
  setDoc(doc(b.db, "users", b.uid), { displayName: "B", username: h1 }),
);
await expect("can't reserve a username without using it", false, () =>
  setDoc(doc(b.db, "usernames", `spare_${run}`), { uid: b.uid }),
);
await expect("guests (anonymous) can't claim usernames", false, () =>
  claim(stranger, `guest_${run}`),
);
await expect("bad handle is refused", false, () => claim(b, `Ravi!${run}`));
await expect("others can't delete your username", false, () =>
  deleteDoc(doc(b.db, "usernames", h1)),
);
await expect("username lock can carry a display name", true, () => {
  const batch = writeBatch(b.db);
  batch.set(doc(b.db, "usernames", `bee_${run}`), { uid: b.uid, name: "Bee" });
  batch.set(doc(b.db, "users", b.uid), { displayName: "Bee", username: `bee_${run}` }, { merge: true });
  return batch.commit();
});
await expect("anyone signed in can look up a username", true, () => getDoc(doc(a.db, "usernames", `bee_${run}`)));
await expect("profile saves added friends", true, () =>
  setDoc(doc(a.db, "users", a.uid), { friends: { [b.uid]: { name: "Bee", uid: b.uid } } }, { merge: true }),
);
await expect("friends must be a map", false, () =>
  setDoc(doc(a.db, "users", a.uid), { friends: "x" }, { merge: true }),
);
await expect("normal profile edits still work with a username", true, () =>
  setDoc(doc(a.db, "users", a.uid), { upi: "a@upi" }, { merge: true }),
);
await expect("member renames (old one released)", true, () => claim(a, h2, h1));
await expect("released username can be claimed by someone else", true, () => claim(b, h1));

console.log("Nicknames");
await expect("user saves a private nickname", true, () =>
  setDoc(doc(a.db, "users", a.uid), { nicknames: { [b.uid]: "Bhai" } }, { merge: true }),
);
await expect("nicknames must be a map", false, () =>
  setDoc(doc(a.db, "users", a.uid), { nicknames: "Bhai" }, { merge: true }),
);
await expect("can't set nicknames on someone else's profile", false, () =>
  setDoc(doc(b.db, "users", a.uid), { nicknames: { x: "y" } }, { merge: true }),
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
