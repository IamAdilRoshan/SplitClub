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
  arrayRemove,
  arrayUnion,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  writeBatch,
  disableNetwork,
  enableNetwork,
  getDocFromCache,
  getDocFromServer,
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
// Hosting a bill needs a real account; guests only join.
const host = await member("host"),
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
const mine = (data) => updateDoc(r(guest), data);
await expect("guest can't claim a negative piece", false, () =>
  mine({ [`members.${guest.uid}.claims.i1`]: -0.9 }),
);
await expect("guest can't claim half a piece", false, () =>
  mine({ [`members.${guest.uid}.claims.i1`]: 0.5 }),
);
await expect("guest can't stuff junk into their entry", false, () =>
  mine({ [`members.${guest.uid}.junk`]: "x".repeat(900000) }),
);
await expect("guest can't give a giant UPI ID while open", false, () =>
  mine({ [`members.${guest.uid}.upi`]: "x".repeat(900000) }),
);
await expect("guest can't store a number as UPI ID", false, () =>
  mine({ [`members.${guest.uid}.upi`]: 5 }),
);
await expect("guest can't name strangers in money received", false, () =>
  mine({ [`members.${guest.uid}.got.nobody`]: 5 }),
);
await expect("guest can't list someone twice", false, () =>
  mine({ memberIds: [host.uid, guest.uid, host.uid] }),
);
await expect("host can't turn items into text", false, () => updateDoc(r(host), { items: "boom" }));
await expect("host can't turn members into a number", false, () =>
  updateDoc(r(host), { members: 5 }),
);
await expect("host can't add unknown bill fields", false, () => updateDoc(r(host), { blob: "x" }));
await expect("can't create a bill with extra fields", false, () =>
  setDoc(doc(host.db, "bills", "XTR234"), { ...bill, code: "XTR234", blob: "x" }),
);
await expect("can't create a bill with other people already on it", false, () =>
  setDoc(doc(host.db, "bills", "XTR235"), {
    ...bill,
    code: "XTR235",
    members: { ...bill.members, [stranger.uid]: { name: "S", joinedAt: 1 } },
  }),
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
await expect("host can't drop a stranger's account onto a bill", false, () =>
  updateDoc(r(host), {
    [`members.${stranger.uid}`]: { name: "Friend", joinedAt: 4, claims: {} },
    memberIds: arrayUnion(stranger.uid),
  }),
);
await setDoc(doc(stranger.db, "users", stranger.uid), {
  displayName: "S",
  upi: "",
  monthlyBudget: 1,
  friends: { [host.uid]: { name: "Host" } },
});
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
await expect("guest adds where to pay them on a locked bill", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.upi`]: "guest@upi" }),
);
await expect("someone who didn't pay can't take a debt on with 'Got it'", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.got.${host.uid}`]: 50 }),
);
await expect("the host marks money received for them", true, () =>
  updateDoc(r(host), { [`members.${guest.uid}.got.${host.uid}`]: 50 }),
);
await expect("they can't then raise it", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.got.${host.uid}`]: 500 }),
);
await expect("they can take it back", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.got.${host.uid}`]: deleteField() }),
);
await expect("guest says they sent money", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.sent.${host.uid}`]: 50 }),
);
await expect("guest can't confirm for someone else", false, () =>
  updateDoc(r(guest), { [`members.${host.uid}.got.${guest.uid}`]: 50 }),
);
await expect("guest can't set someone else's UPI", false, () =>
  updateDoc(r(guest), { [`members.${host.uid}.upi`]: "thief@upi" }),
);
await expect("guest can't give a giant UPI ID", false, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.upi`]: "x".repeat(61) }),
);
await expect("guest can't say who paid", false, () =>
  updateDoc(r(guest), { payments: { [guest.uid]: 200 } }),
);
await expect("guest can't make themselves the payer", false, () =>
  updateDoc(r(guest), { paidBy: guest.uid }),
);
await expect("host says who paid", true, () =>
  updateDoc(r(host), { payments: { [host.uid]: 100, [guest.uid]: 100 } }),
);
await expect("someone who paid says money arrived", true, () =>
  updateDoc(r(guest), { [`members.${guest.uid}.got.${host.uid}`]: 50 }),
);
await expect("and so does a single payer who isn't the host", true, async () => {
  await updateDoc(r(host), { payments: deleteField(), paidBy: guest.uid });
  await updateDoc(r(guest), { [`members.${guest.uid}.got.${host.uid}`]: 60 });
});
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
const spent = doc(host.db, "users", host.uid, "expenses", `petrol${Date.now()}`);
await setDoc(spent, { amount: 300, note: "Petrol", createdAt: 1 });
await expect("user moves an expense to another category", true, () =>
  updateDoc(spent, { category: "fun" }),
);
await expect("can't move it to a made-up category", false, () =>
  updateDoc(spent, { category: "bribes" }),
);
await expect("can't change the date while moving it", false, () =>
  updateDoc(spent, { category: "fuel", createdAt: 9 }),
);
await expect("can take the category off, back to the guess", true, () =>
  updateDoc(spent, { category: deleteField() }),
);
await expect("user fixes an expense added wrong", true, () =>
  updateDoc(spent, { amount: 250, note: "Petrol, half" }),
);
await expect("can't change when it was spent", false, () => updateDoc(spent, { createdAt: 5 }));
await expect("can't fix it to nothing", false, () => updateDoc(spent, { amount: 0 }));
await expect("can't fix the note past 80 letters", false, () =>
  updateDoc(spent, { note: "x".repeat(81) }),
);
await expect("someone else can't fix my expense", false, () =>
  updateDoc(doc(guest.db, "users", host.uid, "expenses", spent.id), { amount: 1 }),
);
await expect("user hides a trip from their list", true, () =>
  setDoc(doc(host.db, "users", host.uid), { hiddenTrips: { ABC234: true } }, { merge: true }),
);
await expect("hidden trips must be a list of codes", false, () =>
  setDoc(doc(host.db, "users", host.uid), { hiddenTrips: "all" }, { merge: true }),
);
await expect("someone else can't move my expense", false, () =>
  updateDoc(doc(guest.db, "users", host.uid, "expenses", spent.id), { category: "food" }),
);
await expect("Undo puts back a moved expense with its category", true, () =>
  setDoc(doc(host.db, "users", host.uid, "expenses", `back${Date.now()}`), {
    amount: 300,
    note: "Petrol",
    createdAt: 1,
    category: "fun",
  }),
);
await expect("can't add one with a made-up category", false, () =>
  addDoc(collection(host.db, "users", host.uid, "expenses"), {
    amount: 20,
    note: "x",
    createdAt: 1,
    category: "bribes",
  }),
);

console.log("Usernames");
const run = Date.now().toString(36); // fresh handles each run, so re-runs against a live emulator work
const h1 = `ravi_${run}`,
  h2 = `ravi2_${run}`;
const a = await member("a"),
  b = await member("b");
const claim = (p, handle, old, extra = {}) => {
  const batch = writeBatch(p.db);
  if (old) batch.delete(doc(p.db, "usernames", old));
  batch.set(doc(p.db, "usernames", handle), { uid: p.uid });
  batch.set(
    doc(p.db, "users", p.uid),
    { displayName: "X", username: handle, ...extra },
    { merge: true },
  );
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
  batch.set(
    doc(b.db, "users", b.uid),
    { displayName: "Bee", username: `bee_${run}` },
    { merge: true },
  );
  return batch.commit();
});
await expect("anyone signed in can look up a username", true, () =>
  getDoc(doc(a.db, "usernames", `bee_${run}`)),
);
await expect("profile saves added friends", true, () =>
  setDoc(
    doc(a.db, "users", a.uid),
    { friends: { [b.uid]: { name: "Bee", uid: b.uid } } },
    { merge: true },
  ),
);
await expect("friends must be a map", false, () =>
  setDoc(doc(a.db, "users", a.uid), { friends: "x" }, { merge: true }),
);
await expect("normal profile edits still work with a username", true, () =>
  setDoc(doc(a.db, "users", a.uid), { upi: "a@upi" }, { merge: true }),
);
const nowUtc = new Date();
const counted = {
  handleMonth: nowUtc.getUTCFullYear() * 100 + nowUtc.getUTCMonth() + 1,
  handleCount: 1,
};
await expect("member renames (old one released)", true, () => claim(a, h2, h1, counted));
await expect("released username can be claimed by someone else", true, () =>
  claim(b, h1, `bee_${run}`, counted),
);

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

console.log("Deleting an account");
const gone = await member("gone");
const goneName = `gone_${Date.now() % 1_000_000}`;
await expect("(setup) a profile with username, expense and avatar", true, async () => {
  const batch = writeBatch(gone.db);
  batch.set(doc(gone.db, "usernames", goneName), { uid: gone.uid, name: "Gone" });
  batch.set(doc(gone.db, "users", gone.uid), { displayName: "Gone", username: goneName });
  await batch.commit();
  await addDoc(collection(gone.db, "users", gone.uid, "expenses"), {
    amount: 1,
    note: "x",
    createdAt: 1,
  });
  await setDoc(doc(gone.db, "avatars", gone.uid), { look: "top=bun" });
});
await expect("can't drop only the username lock", false, () =>
  deleteDoc(doc(gone.db, "usernames", goneName)),
);
await expect("expenses and avatar are removed", true, async () => {
  const list = await getDocs(collection(gone.db, "users", gone.uid, "expenses"));
  for (const e of list.docs) await deleteDoc(e.ref);
  await deleteDoc(doc(gone.db, "avatars", gone.uid));
});
await expect("profile and username go together", true, () => {
  const batch = writeBatch(gone.db);
  batch.delete(doc(gone.db, "usernames", goneName));
  batch.delete(doc(gone.db, "users", gone.uid));
  return batch.commit();
});
await expect("nobody else can delete a profile", false, () => deleteDoc(doc(b.db, "users", a.uid)));

console.log("Avatars");
await expect("someone shares their avatar", true, () =>
  setDoc(doc(a.db, "avatars", a.uid), { look: "top=bun&skinColor=d08b5b" }),
);
await expect("anyone signed in can see it", true, async () => {
  const s = await getDoc(doc(b.db, "avatars", a.uid));
  if (!s.exists()) throw new Error("missing");
});
await expect("avatars can't be listed", false, () => getDocs(collection(b.db, "avatars")));
await expect("can't set someone else's avatar", false, () =>
  setDoc(doc(b.db, "avatars", a.uid), { look: "x" }),
);
await expect("can't remove someone else's avatar", false, () =>
  deleteDoc(doc(b.db, "avatars", a.uid)),
);
await expect("only a look can be stored", false, () =>
  setDoc(doc(a.db, "avatars", a.uid), { look: "x", photo: "data:" }),
);
await expect("a look must be short", false, () =>
  setDoc(doc(a.db, "avatars", a.uid), { look: "x".repeat(601) }),
);
await expect("shares a photo with the look", true, () =>
  setDoc(doc(a.db, "avatars", a.uid), { look: "x", photo: "data:image/jpeg;base64,AAAA" }),
);
await expect("a photo can't be a web address", false, () =>
  setDoc(doc(a.db, "avatars", a.uid), { photo: "https://evil.example/x.jpg" }),
);
await expect("a photo must be small", false, () =>
  setDoc(doc(a.db, "avatars", a.uid), { photo: "data:image/jpeg;base64," + "A".repeat(100001) }),
);
await expect("nobody else sets my photo", false, () =>
  setDoc(doc(b.db, "avatars", a.uid), { photo: "data:image/png;base64,AAAA" }),
);
await expect("owner takes it down", true, () => deleteDoc(doc(a.db, "avatars", a.uid)));

console.log("Friend requests");
const fa = await member("fa"),
  fb = await member("fb"),
  fc = await member("fc");
const ask = (p, id = `${fa.uid}_${fb.uid}`) => doc(p.db, "friendRequests", id);
const req = { from: fa.uid, to: fb.uid, fromName: "A", createdAt: 1 };
await expect("can't send a request in someone else's name", false, () => setDoc(ask(fc), req));
await expect("can't send under another id", false, () => setDoc(ask(fa, "x_y"), req));
await expect("can't send it already accepted", false, () =>
  setDoc(ask(fa), { ...req, status: "accepted" }),
);
await expect("a huge name on a request is refused", false, () =>
  setDoc(ask(fa), { ...req, toName: "x".repeat(41) }),
);
await expect("sends a request", true, () => setDoc(ask(fa), { ...req, toName: "B" }));
await expect("sender can't accept for them", false, () =>
  updateDoc(ask(fa), { status: "accepted", toName: "B" }),
);
await expect("outsider can't read it", false, () => getDoc(ask(fc)));
await expect("receiver lists requests to them", true, () =>
  getDocs(query(collection(fb.db, "friendRequests"), where("to", "==", fb.uid))),
);
await expect("outsider can't list them", false, () =>
  getDocs(query(collection(fc.db, "friendRequests"), where("to", "==", fb.uid))),
);
await expect("receiver can't rewrite who sent it", false, () =>
  updateDoc(ask(fb), { fromName: "Z" }),
);
await expect("receiver accepts", true, () =>
  updateDoc(ask(fb), { status: "accepted", toName: "B" }),
);
await expect("sender clears it", true, () => deleteDoc(ask(fa)));

console.log("Display names");
const fh = `fa_${Date.now().toString(36)}`;
await expect("claims a username with a name", true, () => {
  const batch = writeBatch(fa.db);
  batch.set(doc(fa.db, "usernames", fh), { uid: fa.uid, name: "A" });
  batch.set(doc(fa.db, "users", fa.uid), {
    displayName: "A",
    upi: "",
    monthlyBudget: 1,
    username: fh,
  });
  return batch.commit();
});
await expect("owner corrects the name", true, () =>
  updateDoc(doc(fa.db, "usernames", fh), { name: "Anu" }),
);
await expect("others can't rename them", false, () =>
  updateDoc(doc(fb.db, "usernames", fh), { name: "x" }),
);
await expect("owner can't hand the username over", false, () =>
  updateDoc(doc(fa.db, "usernames", fh), { uid: fb.uid }),
);

console.log("Trips");
const ta = await member("tripa"),
  tb = await member("tripb"),
  tc = await member("tripc");
const tcode = `T${Date.now().toString(36).slice(-5)}`.toUpperCase();
const trip = (p) => doc(p.db, "trips", tcode);
const who = (name) => ({ name, joinedAt: 1 });
const fresh = (p) => ({
  code: tcode,
  name: "Kochi",
  hostId: p.uid,
  createdAt: 1,
  members: { [p.uid]: who("A") },
  memberIds: [p.uid],
});
await expect("a guest can't start a trip", false, () => setDoc(trip(guest), fresh(guest)));
await expect("member starts a trip", true, () => setDoc(trip(ta), fresh(ta)));
await expect("can't add someone else", false, () =>
  updateDoc(trip(tb), { [`members.${tc.uid}`]: who("C"), memberIds: arrayUnion(tc.uid) }),
);
await expect("friend joins as themselves", true, () =>
  updateDoc(trip(tb), { [`members.${tb.uid}`]: who("B"), memberIds: arrayUnion(tb.uid) }),
);
await expect("lists my trips", true, () =>
  getDocs(query(collection(tb.db, "trips"), where("memberIds", "array-contains", tb.uid))),
);
const td = await member("tripd");
const put = (by, who_, extra = {}) =>
  updateDoc(trip(by), {
    [`members.${who_.uid}`]: { name: "D", joinedAt: 2, addedBy: by.uid, ...extra },
    memberIds: arrayUnion(who_.uid),
  });
await expect("can't add someone who isn't a friend", false, () => put(tb, td));
await setDoc(
  doc(td.db, "users", td.uid),
  { displayName: "D", upi: "", monthlyBudget: 1, friends: { [tb.uid]: { name: "B" } } },
  { merge: true },
);
await expect("an outsider can't add anyone", false, () => put(tc, td));
await expect("can't add a friend with money notes filled in", false, () =>
  put(tb, td, { got: { [tb.uid]: 500 } }),
);
await expect("can't add under another's name", false, () => put(tb, td, { addedBy: ta.uid }));
await expect("member adds a friend", true, () => put(tb, td));
await expect("the added friend saves their UPI ID", true, () =>
  updateDoc(trip(td), { [`members.${td.uid}.upi`]: "d@upi" }),
);
await expect("can't change who added you", false, () =>
  updateDoc(trip(td), { [`members.${td.uid}.addedBy`]: ta.uid }),
);
await expect("can't rewrite someone already on the trip", false, () => put(tb, td));
await expect("can't mark money received for another", false, () =>
  updateDoc(trip(tb), { [`members.${ta.uid}.got.${tb.uid}`]: 100 }),
);
await expect("receiver records money received", true, () =>
  updateDoc(trip(ta), { [`members.${ta.uid}.got.${tb.uid}`]: 100 }),
);
await expect("sender can't undo the receiver's record", false, () =>
  updateDoc(trip(tb), { [`members.${ta.uid}.got.${tb.uid}`]: deleteField() }),
);
await expect("receiver undoes it", true, () =>
  updateDoc(trip(ta), { [`members.${ta.uid}.got.${tb.uid}`]: deleteField() }),
);
await expect("sender says they paid", true, () =>
  updateDoc(trip(tb), { [`members.${tb.uid}.sent.${ta.uid}`]: 100 }),
);
await expect("member can't rename the trip", false, () => updateDoc(trip(tb), { name: "x" }));
await expect("can't delete a trip others are on", false, () => deleteDoc(trip(ta)));
const leave = (by, who_) =>
  updateDoc(trip(by), { [`members.${who_.uid}`]: deleteField(), memberIds: arrayRemove(who_.uid) });
await expect("the maker renames the trip", true, () => updateDoc(trip(ta), { name: "Munnar" }));
await expect("the maker can't blank the name", false, () => updateDoc(trip(ta), { name: "" }));
await expect("a rename can't change who made it", false, () =>
  updateDoc(trip(ta), { name: "Wayanad", hostId: tb.uid }),
);
await expect("the maker can't leave while others are on it", false, () => leave(ta, ta));
await expect("can't take someone else off the trip", false, () => leave(tb, td));
await expect("can't leave but keep your entry", false, () =>
  updateDoc(trip(td), { memberIds: arrayRemove(td.uid) }),
);
await expect("can't leave and change the name with it", false, () =>
  updateDoc(trip(td), {
    [`members.${td.uid}`]: deleteField(),
    memberIds: arrayRemove(td.uid),
    name: "x",
  }),
);
await expect("a friend leaves the trip", true, () => leave(td, td));
await expect("they're off it", true, async () => {
  const t = (await getDoc(trip(ta))).data();
  if (t.memberIds.includes(td.uid) || t.members[td.uid]) throw new Error("still on it");
  if (t.memberIds.join() !== [ta.uid, tb.uid].join()) throw new Error("order changed");
});
await expect("someone who left can join again with the code", true, () =>
  updateDoc(trip(td), { [`members.${td.uid}`]: who("D"), memberIds: arrayUnion(td.uid) }),
);

const bcode = `B${Date.now().toString(36).slice(-5)}`.toUpperCase();
const tbill = (p) => ({
  ...bill,
  code: bcode,
  hostId: p.uid,
  hostName: "H",
  members: { [p.uid]: { name: "H", joinedAt: 1, claims: {} } },
  memberIds: [p.uid],
  status: "open",
  trip: tcode,
});
await expect("outsider can't file a bill under a trip", false, () =>
  setDoc(doc(tc.db, "bills", bcode), tbill(tc)),
);
await expect("member files a bill under the trip", true, () =>
  setDoc(doc(ta.db, "bills", bcode), tbill(ta)),
);
const onTripBills = (p) => getDocs(query(collection(p.db, "bills"), where("trip", "==", tcode)));
await expect("trip friend lists a bill they're not on", true, async () => {
  const found = await onTripBills(tb);
  if (found.size !== 1) throw new Error(`found ${found.size}`);
});
await expect("outsider can't list trip bills", false, () => onTripBills(tc));
await expect("my own bill list still works", true, () =>
  getDocs(query(collection(ta.db, "bills"), where("memberIds", "array-contains", ta.uid))),
);
const edit = (p, change) => updateDoc(doc(p.db, "bills", bcode), change);
await expect("host adds a discount and marks the edit", true, () =>
  edit(ta, { discount: 20, editedAt: 5 }),
);
await expect("discount can't be negative", false, () => edit(ta, { discount: -5 }));
await expect("discount must be a number", false, () => edit(ta, { discount: "5" }));
await expect("friend can't change someone else's expense", false, () => edit(tb, { discount: 1 }));
await expect("host can't move it out of the trip", false, () =>
  updateDoc(doc(ta.db, "bills", bcode), { trip: deleteField() }),
);

// A code made offline might already be someone else's bill: the write must change nothing.
await expect("a trip friend can't write their own bill over someone else's code", false, () =>
  setDoc(doc(tb.db, "bills", bcode), tbill(tb)),
);
await expect("an outsider can't either", false, () =>
  setDoc(doc(tc.db, "bills", bcode), tbill(tc)),
);
await expect("friend can't slip a discount onto someone else's bill", false, () =>
  edit(tb, { discount: 5, editedAt: 9 }),
);

// Added with no signal: the same two writes the app queues, sent in order once it's back.
const queue = async (p, code) => {
  const ref = doc(p.db, "bills", code);
  await disableNetwork(p.db);
  const made = setDoc(ref, { ...tbill(p), code });
  const filled = updateDoc(ref, {
    // A real account from the trip, as the app queues it.
    [`members.${tb.uid}`]: { name: "B", joinedAt: 2, claims: { i1: 1 } },
    memberIds: arrayUnion(tb.uid),
  });
  const both = Promise.all([made, filled]);
  both.catch(() => {});
  const here = await getDocFromCache(ref);
  if (!here.exists() || !here.metadata.hasPendingWrites) throw new Error("not on the phone");
  await enableNetwork(p.db);
  await both;
  const there = await getDocFromServer(ref);
  if (there.data().memberIds.length !== 2) throw new Error("sharers missing");
};
await expect("expense queued offline arrives with its sharers", true, () =>
  queue(ta, `Q${bcode.slice(1)}`),
);
await expect("an outsider's queued trip expense is still refused", false, () =>
  queue(tc, `R${bcode.slice(1)}`),
);

console.log("Attacks");
const anon = await person("anon"),
  evil = await member("evil"),
  victim = await member("victim");
const stamp = Date.now().toString(36).toUpperCase().slice(-4);
const own = (p, c, more = {}) => ({
  ...bill,
  code: c,
  hostId: p.uid,
  members: { [p.uid]: { name: "X", joinedAt: 1, claims: {} } },
  memberIds: [p.uid],
  ...more,
});
const handle = `v_${stamp.toLowerCase()}`;
const setup = writeBatch(victim.db);
setup.set(doc(victim.db, "usernames", handle), { uid: victim.uid, name: "Victim" });
setup.set(doc(victim.db, "users", victim.uid), {
  displayName: "Victim",
  upi: "",
  monthlyBudget: 1,
  username: handle,
});
await expect("victim sets up an account", true, () => setup.commit());
const vtrip = `VT${stamp}`;
await expect("victim makes a trip", true, () =>
  setDoc(doc(victim.db, "trips", vtrip), {
    code: vtrip,
    name: "Goa",
    hostId: victim.uid,
    createdAt: 1,
    members: { [victim.uid]: { name: "V", joinedAt: 1 } },
    memberIds: [victim.uid],
  }),
);
await expect("a throwaway guest can't create a bill (to drop it on someone)", false, () =>
  setDoc(doc(anon.db, "bills", `AN${stamp}`), own(anon, `AN${stamp}`)),
);
await expect("a throwaway guest can't turn a username into an account id", false, () =>
  getDoc(doc(anon.db, "usernames", handle)),
);
await expect("a member can still look up a username", true, () =>
  getDoc(doc(evil.db, "usernames", handle)),
);
await expect("a throwaway guest can't open a trip and read everyone's UPI", false, () =>
  getDoc(doc(anon.db, "trips", vtrip)),
);
await expect("a member with the code can still open a trip to join", true, () =>
  getDoc(doc(evil.db, "trips", vtrip)),
);
await expect("a bill can't carry a date that crashes screens", false, () =>
  setDoc(doc(evil.db, "bills", `DT${stamp}`), own(evil, `DT${stamp}`, { createdAt: "soon" })),
);
await expect("a bill can't be created with someone else already on it", false, () =>
  setDoc(
    doc(evil.db, "bills", `FR${stamp}`),
    own(evil, `FR${stamp}`, { memberIds: [evil.uid, victim.uid] }),
  ),
);
for (const name of [
  "bills",
  "trips",
  "usernames",
  "users",
  "avatars",
  "friendRequests",
  "reminders",
])
  await expect(`nobody can list every one of ${name}`, false, () =>
    getDocs(collection(evil.db, name)),
  );
await expect("nobody can read someone's profile", false, () =>
  getDoc(doc(evil.db, "users", victim.uid)),
);
await expect("nobody can read someone's expenses", false, () =>
  getDocs(collection(evil.db, "users", victim.uid, "expenses")),
);
await expect("nobody can replace someone's avatar", false, () =>
  setDoc(doc(evil.db, "avatars", victim.uid), { look: "x" }),
);
await expect("nobody can delete someone's username", false, () =>
  deleteDoc(doc(evil.db, "usernames", handle)),
);
await expect("nobody can take over someone's trip", false, () =>
  updateDoc(doc(evil.db, "trips", vtrip), { hostId: evil.uid }),
);
await expect("nobody can send a friend request as someone else", false, () =>
  setDoc(doc(evil.db, "friendRequests", `${victim.uid}_${evil.uid}`), {
    from: victim.uid,
    to: evil.uid,
    fromName: "V",
    createdAt: 1,
  }),
);
await expect("nobody can nag a person who isn't their friend", false, () =>
  setDoc(doc(evil.db, "reminders", `${evil.uid}_${victim.uid}`), {
    from: evil.uid,
    to: victim.uid,
    fromName: "E",
    amount: 5,
    createdAt: 1,
  }),
);
const more = async (label, ok, bid, data, extra = {}) => {
  await setDoc(doc(evil.db, "bills", bid), own(evil, bid, extra));
  await expect(label, ok, () => updateDoc(doc(evil.db, "bills", bid), data));
};
const addAll = (ids) => ({
  ...Object.fromEntries(ids.map((id) => [`members.${id}`, { name: "N", joinedAt: 1, claims: {} }])),
  memberIds: arrayUnion(...ids),
});
const offline = Array.from({ length: 15 }, (_, i) => `offline_${i}`);
await more("any number of people without a phone", true, `OF${stamp}`, addAll(offline));
await more("not someone who isn't a friend", false, `NF${stamp}`, addAll([victim.uid]));
await more(
  "not a stranger hidden among names",
  false,
  `HD${stamp}`,
  addAll(["offline_a", victim.uid]),
);
await more(
  "not a stranger posing as a name",
  false,
  `PS${stamp}`,
  addAll([`x,offline_${victim.uid}`]),
);
const pals = [];
for (let i = 0; i < 9; i++) {
  const p = await member(`pal${i}`);
  await setDoc(doc(p.db, "users", p.uid), {
    displayName: "P",
    upi: "",
    monthlyBudget: 1,
    friends: { [evil.uid]: { name: "E" } },
  });
  pals.push(p.uid);
}
await more(
  "eight friends and a name at once",
  true,
  `P8${stamp}`,
  addAll([...pals.slice(0, 7), "offline_z", pals[7]].slice(0, 8)),
);
await more("nine accounts need two writes", false, `P9${stamp}`, addAll(pals));
await more(
  "a stranger in the eighth place is still caught",
  false,
  `P7${stamp}`,
  addAll([...pals.slice(0, 7), victim.uid]),
);

const etrip = `ET${stamp}`;
await setDoc(doc(evil.db, "trips", etrip), {
  code: etrip,
  name: "E",
  hostId: evil.uid,
  createdAt: 1,
  members: { [evil.uid]: { name: "E", joinedAt: 1 } },
  memberIds: [evil.uid],
});
await more("not someone outside the trip", false, `TO${stamp}`, addAll([victim.uid]), {
  trip: etrip,
});
await updateDoc(doc(victim.db, "trips", etrip), {
  [`members.${victim.uid}`]: { name: "V", joinedAt: 2 },
  memberIds: arrayUnion(victim.uid),
});
await more("someone who joined the trip", true, `TI${stamp}`, addAll([victim.uid]), {
  trip: etrip,
});

const asks = (extra) =>
  setDoc(doc(victim.db, "friendRequests", `${victim.uid}_${evil.uid}`), {
    from: victim.uid,
    to: evil.uid,
    fromName: "Mom",
    toName: "E",
    createdAt: 1,
    ...extra,
  });
await expect("a request can't borrow a username", false, () =>
  asks({ fromHandle: "someone_else" }),
);
await expect("an older app's request with no username", true, () => asks({}));
await deleteDoc(doc(victim.db, "friendRequests", `${victim.uid}_${evil.uid}`));
await expect("a request with my own username", true, () => asks({ fromHandle: handle }));

await expect("no made-up collections", false, () =>
  setDoc(doc(evil.db, "anything", "x"), { a: 1 }),
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
