// Checks firestore.rules against the local emulator: npm run test:rules
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInAnonymously } from "firebase/auth";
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
  updateDoc(r(host), { [`members.${guest.uid}.paid`]: true }),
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
await expect("host locks bill", true, () => updateDoc(r(host), { status: "locked" }));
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
