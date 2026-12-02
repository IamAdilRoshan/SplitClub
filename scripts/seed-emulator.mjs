// Fills the LOCAL Firebase emulators with ~5 months of realistic test data for one account:
// bills they hosted, bills friends hosted, and daily personal expenses.
//
//   npm run emulators            (in another terminal)
//   npm run seed -- host@test.local
//
// Only talks to 127.0.0.1 emulator ports with the emulator's "owner" token, so it can never
// touch the real project. Re-running overwrites the same SEED* bills and seed-* expenses.

const PROJECT = "demo-splitclub";
const AUTH = "http://127.0.0.1:9099";
const DB = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };

const email = process.argv[2];
if (!email) {
  console.error("Usage: npm run seed -- <email of an account you signed in with on the emulator>");
  process.exit(1);
}

// Same numbers every run.
let s = 20261201;
const rand = () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = (a) => a[Math.floor(rand() * a.length)];
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

/** JS value → Firestore REST value. */
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number")
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}

async function put(path, data) {
  const res = await fetch(`${DB}/${path}`, {
    method: "PATCH",
    headers: OWNER,
    body: JSON.stringify({ fields: enc(data).mapValue.fields }),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

async function findUser(mail) {
  const res = await fetch(
    `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`,
    { method: "POST", headers: OWNER, body: "{}" },
  ).catch(() => null);
  if (!res?.ok) throw new Error("Auth emulator not reachable on 9099. Run `npm run emulators` first.");
  const { userInfo = [] } = await res.json();
  const u = userInfo.find((x) => x.email?.toLowerCase() === mail.toLowerCase());
  if (!u) throw new Error(`No emulator account for ${mail}. Sign in once in the app first.`);
  return u.localId;
}

const FRIENDS = [
  "Ravi Kumar", "Meera Iyer", "Arjun Nair", "Priya Menon",
  "Kabir Shah", "Sneha Reddy", "Farhan Ali", "Ananya Das",
].map((name, i) => ({ uid: `seed-friend-${i + 1}`, name }));

const PLACES = [
  ["Meghana Foods", [["Chicken biryani", 340], ["Paneer biryani", 290], ["Chilli chicken", 260], ["Lime soda", 80]]],
  ["Arabian Mandi House", [["Chicken mandi (full)", 1200, 4], ["Mutton mandi (half)", 900, 2], ["Hummus", 180], ["Mint lemonade", 90]]],
  ["Toit", [["Margherita pizza", 450], ["Fries", 220], ["Tintin toit", 380], ["Nachos", 320]]],
  ["Third Wave Coffee", [["Cappuccino", 220], ["Cold brew", 240], ["Croissant", 180], ["Banana bread", 160]]],
  ["Burma Burma", [["Khow suey", 420], ["Tea leaf salad", 340], ["Samosa soup", 280], ["Avocado ice cream", 260]]],
  ["Empire Restaurant", [["Ghee rice", 160], ["Chicken kebab", 280], ["Parotta", 40], ["Butter chicken", 320]]],
  ["CTR", [["Benne masala dosa", 90], ["Mangalore bajji", 60], ["Filter coffee", 30], ["Kesari bath", 50]]],
  ["Paradise", [["Mutton biryani", 420], ["Double ka meetha", 120], ["Chicken 65", 300], ["Coke", 60]]],
];

const EXPENSES = [
  ["Auto", 40, 120], ["Chai", 15, 30], ["Lunch", 120, 220], ["Metro", 30, 60],
  ["Groceries", 300, 900], ["Movie", 220, 450], ["Snacks", 40, 120], ["Petrol", 300, 600],
];

const DAY = 86_400_000;

function makeBill(n, hostUid, hostName, meUid, at, people, settled) {
  const [restaurant, menu] = pick(PLACES);
  const chosen = menu.filter(() => rand() > 0.15);
  const items = (chosen.length >= 2 ? chosen : menu).map(([name, price, portions = 1], i) => ({
    id: `i${i}`,
    name,
    price,
    portions,
  }));
  if (rand() > 0.7) items.push({ id: "iw", name: "Water bottles", price: 120, portions: 1, wholeTable: true });

  const everyone = [{ uid: hostUid, name: hostName }, ...people];
  const members = {};
  everyone.forEach((p, i) => {
    members[p.uid] = {
      name: p.name,
      joinedAt: at + i * 90_000,
      claims: {},
      ...(p.uid !== hostUid && { paid: settled || rand() > 0.6 }),
    };
  });
  // Each item is claimed by 1–3 people; portioned items hand out their portions.
  for (const item of items) {
    if (item.wholeTable) continue;
    if (item.portions > 1) {
      for (let k = 0; k < item.portions; k++) {
        const c = members[pick(everyone).uid].claims;
        c[item.id] = (c[item.id] ?? 0) + 1;
      }
    } else {
      const takers = [...everyone].sort(() => rand() - 0.5).slice(0, between(1, Math.min(3, everyone.length)));
      for (const p of takers) members[p.uid].claims[item.id] = 1;
    }
  }
  // Make sure "me" ate something.
  if (Object.keys(members[meUid].claims).length === 0) members[meUid].claims[items[0].id] = 1;

  const food = items.reduce((t, i) => t + i.price, 0);
  return {
    code: `SEED${String(n).padStart(2, "0")}`,
    restaurant,
    upi: `${hostName.split(" ")[0].toLowerCase()}@okhdfcbank`,
    hostId: hostUid,
    hostName,
    createdAt: at,
    status: settled ? "closed" : rand() > 0.5 ? "locked" : "open",
    taxAmount: Math.round(food * 0.05),
    serviceCharge: rand() > 0.6 ? Math.round(food * 0.1) : 0,
    tip: rand() > 0.7 ? pick([50, 100, 150]) : 0,
    items,
    members,
    memberIds: everyone.map((p) => p.uid),
  };
}

async function main() {
  const me = await findUser(email);
  const profile = await fetch(`${DB}/users/${me}`, { headers: OWNER }).then((r) => r.json());
  const myName = profile.fields?.displayName?.stringValue || email.split("@")[0];

  const now = Date.now();
  const start = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1).getTime();
  const span = now - start;

  // ~26 bills spread over the period, evenings; the last 2 weeks stay unsettled.
  const bills = [];
  for (let n = 1; n <= 26; n++) {
    const day = start + Math.floor((span - DAY) * (n / 26));
    const at = new Date(day).setHours(between(19, 22), between(0, 59), 0, 0);
    const settled = now - at > 14 * DAY;
    const crew = [...FRIENDS].sort(() => rand() - 0.5).slice(0, between(2, 4));
    const iHost = rand() > 0.45;
    bills.push(
      iHost
        ? makeBill(n, me, myName, me, at, crew, settled)
        : makeBill(n, crew[0].uid, crew[0].name, me, at, [{ uid: me, name: myName }, ...crew.slice(1)], settled),
    );
  }

  // ~3 personal expenses a week.
  const expenses = [];
  for (let t = start, i = 0; t < now; t += between(1, 4) * DAY / 2) {
    const [note, lo, hi] = pick(EXPENSES);
    const at = new Date(t).setHours(between(8, 21), between(0, 59), 0, 0);
    if (at < now) expenses.push({ id: `seed-${++i}`, note, amount: between(lo, hi), createdAt: at });
  }

  for (const b of bills) await put(`bills/${b.code}`, b);
  for (const e of expenses) {
    const { id, ...data } = e;
    await put(`users/${me}/expenses/${id}`, data);
  }
  const hosted = bills.filter((b) => b.hostId === me).length;
  console.log(
    `Seeded ${email}: ${bills.length} bills (${hosted} hosted, ${bills.length - hosted} joined), ` +
      `${expenses.length} expenses, ${FRIENDS.length} friends.`,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
