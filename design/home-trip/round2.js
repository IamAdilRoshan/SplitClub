const W = +(q.get("w") || 360);
document.documentElement.style.setProperty("--w", W + "px");
const IC = {
  Home: I('<path d="M4 11 12 4l8 7M6 10v9h12v-9"/>'),
  Bills: I('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'),
  Trips: I('<path d="M4 8h16v12H4zM9 8V5h6v3M9 8v12M15 8v12"/>'),
  People: I('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 6a3 3 0 0 1 0 6M18 15c2 1 3 3 3 5"/>'),
  Money: I('<path d="M5 20V11M12 20V4M19 20v-7"/>'),
};
const bar = (names, on, dot = true) => {
  const t = (n) => `<span class="tab ${n === on ? "on" : ""}"><span class="ic">${IC[n]}${n === "Trips" && dot ? '<i class="dot"></i>' : ""}</span>${n}</span>`;
  return `<div class="fade"></div><div class="bar">${names.slice(0, 2).map(t).join("")}<span class="plus">${plus}</span>${names.slice(2).map(t).join("")}</div>`;
};
const N1 = ["Home", "Bills", "Trips", "People", "Money"], N2 = ["Home", "Bills", "Trips", "People"];
const bell = (n) => `<div class="bell">${I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>')}${n ? `<em>${n}</em>` : ""}</div>`;
const hHead = (b) => `<div class="row"><div class="grow"><h1>Hello, Adil</h1><div class="mut">Saturday, 5 December</div></div>${b}<div class="av">A</div></div>`;
// Home totals include the trip: ₹352 + ₹980 and ₹168 + ₹140.
const totals = money.replace("₹352", "₹1,332").replace("₹168", "₹308");
const ringGo = ring.replace("₹4,295 left to spend", "₹4,295 left · See spending ›");
const homeN = (names, r, b = "") => hHead(b) + r + actA + totals + trip + needs + bar(names, "Home");

const room2 = room.replace("<span class=\"pill dk\">View</span>", '<span class="pill dk">View</span>').replace('<div class="row" style="gap:0">', bell(0) + '<div class="row" style="gap:0;display:none">');
const add2 = `<h1>Add expense</h1><div class="mut">Kochi trip · paid by you</div><div class="field"><div class="mut">What was it?</div><b>Auto to Marine Drive</b></div><div class="field"><div class="mut">Amount</div><div class="big">₹180</div></div>
 <div class="row" style="margin:18px 4px 10px"><span class="grow mut" style="font-weight:500">Who shares it?</span><span class="mut">Everyone</span></div>
 <div style="display:flex;justify-content:space-between">${people([["You",1],["Arjun",1],["Anu",1],["Nihal",0],["Fathi",0]])}</div>
 <div class="pop lav gap" style="text-align:center"><div class="small">3 people</div><div class="big">₹60 each</div></div><div class="dock"><div class="btn solid">Add and tell them</div></div>`;
const tripRow = (t, s, p, dot) => `<div class="card row" style="margin-bottom:8px;padding:16px 14px"><div class="grow"><b style="font-size:15px">${t}</b>${dot ? ' <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff7ac8"></span>' : ""}<div class="mut">${s}</div></div>${p}</div>`;
const trips = `<div class="row"><div class="grow"><h1>Trips</h1></div>${bell(3)}</div><div class="two gap"><div class="btn solid">${plus}New trip</div><div class="btn quiet">${hash}Join</div></div>
 <h2>Going on</h2>${tripRow("Kochi trip", "5 people · 4 expenses", '<span class="pill lime" style="color:#101014">+₹840</span>', true)}<h2>Settled</h2>${tripRow("Munnar weekend", "4 people", '<span class="mut">All clear</span>')}` + bar(N2, "Trips", true);
const note = (who, t, s, btn) => `<div class="card row" style="margin-bottom:8px;align-items:flex-start"><span class="av s" style="width:36px;height:36px">${who}</span><div class="grow"><b>${t}</b><div class="mut">${s}</div>${btn ? '<span class="no">I wasn\'t there</span>' : ""}</div></div>`;
const news = `<div class="row"><div class="grow"><h1>Notifications</h1></div><div class="bell">✕</div></div><h2>Kochi trip</h2>
 ${note("A", "Arjun added you", "Uber to Fort Kochi · your share ₹120", 1)}${note("N", "Nihal added you", "Bus back · your share ₹20", 1)}${note("F", "Fathima hasn't picked", "Lunch bill · 4 of 5 done")}
 <h2>Earlier</h2>${note("A", "4 friends joined", "Kochi trip")}`;
const done = settle.replace("After everyone has picked", "Once Fathima picks too").replace("4 payments settle the whole trip", "₹1,270 to get − ₹140 you owe · 4 payments");

const qr = `<div class="bell">${I('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>')}</div>`;
const arrow = `<div style="position:absolute;left:12px;top:12px;width:38px;height:38px;border-radius:50%;background:#101014;color:#fff;display:grid;place-items:center">${I('<path d="M7 17 17 7M9 7h8v8"/>')}</div>`;
const header = `<div class="row" style="gap:8px"><div class="grow"><h1>Hello, Adil</h1><div class="mut" style="white-space:nowrap">Saturday, 5 December</div></div>${qr}${bell(3)}<div class="av">A</div></div>`;
const home3 = (r) => header + r + actA + totals + trip + needs + bar(N2, "Home");
const ringArrow = ring.replace('<div class="ring">', arrow + '<div class="ring">');
document.head.insertAdjacentHTML("beforeend", "<style>@keyframes bob{0%,70%,100%{translate:0 0}80%{translate:0 -7px}90%{translate:0 0}95%{translate:0 -3px}} .bob{animation:bob 3.5s ease-in-out infinite} @media(prefers-reduced-motion:reduce){.bob{animation:none}}</style>");
const arrowBR = arrow.replace("left:12px;top:12px;width:38px;height:38px", "right:12px;bottom:12px;width:44px;height:44px");
const ringBR = ring.replace('<img class="art"', '<img class="art bob"').replace('<div class="ring">', arrowBR + '<div class="ring">');
const header2 = header.replace(qr, "");
const home4 = header2 + ringBR + actA + totals + trip + needs + bar(N2, "Home");
const screens = q.get("s") === "home4"
  ? [["M3. Arrow by your thumb","Wallet hops now and then; card taps too", home4]]
  : q.get("s") === "home3"
  ? [["M1. Arrow button (my pick)","No extra words; opens Money", home3(ringArrow)], ["M2. Nothing shown","Tap card opens Money", home3(ring)]]
  : q.get("s") === "flow"
  ? [["1. Trips tab","Dot on tab, count on bell", trips], ["2. Tap the bell","One list, grouped by trip", news], ["3. Add expense","No 'who paid': you did", add2], ["4. Trip room","Same as before, plus bell", room2], ["5. End of trip","Sum now shown", done]]
  : [["N1. Your way: 5 tabs","Money stays; + not in middle", homeN(N1, ring)], ["N2. 4 tabs (my pick)","+ centred; tap ring for Money", homeN(N2, ringGo)], ["N2 with bell on Home","If bell holds everything", homeN(N2, ringGo, bell(3))]];
document.body.innerHTML = screens.map(([t, s, h]) => `<figure><figcaption>${t}<span>${s}</span></figcaption><div class="phone">${h}</div></figure>`).join("");
