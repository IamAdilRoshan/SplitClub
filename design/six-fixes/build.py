# Writes index.html: options for the paid moment, People and the number font. Run: python build.py
LIME, OR, BLUE, LAV = "#c6e55f", "#ecae54", "#8799ee", "#b79bef"
def av(t, c, s=44): return f'<i class="av" style="background:{c};width:{s}px;height:{s}px;font-size:{s*.36:.0f}px">{t}</i>'
F = [("FA","#93dcff","Farhan Ali",-168,"168"),("SR","#5fe0cf","Sneha Reddy",1,"69"),("RK","#ff8fd0","Ravi Kumar",1,"63.79"),("AN","#c6a6ff","Arjun Nair",1,"41.01")]
seal = lambda n, c="", s="": f'<img class="{c}" style="{s}" src="../../public/seal/{n}.webp" alt="">'
def opt(k, name, note, body, rec=False, cls=""):
    return f'<figure><figcaption><b>{k}</b> {name}{" <em>My pick</em>" if rec else ""}<small>{note}</small></figcaption><div class="ph {cls}">{body}</div></figure>'
row = lambda a, t, s, r: f'<div class="row">{a}<p><b>{t}</b><small>{s}</small></p>{r}</div>'

bill = '<h3>Paradise</h3><small>Farhan Ali’s bill · Code SEED25</small>'
ticket = lambda extra="": f'<div class="tk"><small>Bill total</small><strong>₹945</strong><hr><small>5 people · 4 items</small>{extra}</div>'
items = "".join(f'<div class="row on"><p><b>{n}</b><small>{s}</small></p><i class="ck">✓</i></div>' for n, s in [("Double ka meetha","₹60 each"),("Chicken 65","₹100 each")])
p1 = bill + ticket() + items + f'<div class="bar turn">{seal("happy","pop1","position:absolute;right:14px;top:-92px;width:116px;z-index:-1")}<p><small>Your share</small><strong>₹168</strong></p><span class="done">✓ Paid</span></div>'
p2 = bill + ticket('<span class="stamp">PAID</span>') + items + f'<div class="bar turn"><p><small>Your share</small><strong>₹168</strong></p><span class="done">✓ Paid</span></div>'
p3 = f'<div class="full">{seal("happy","pop1","width:210px")}<strong>₹168 paid</strong><p>You and Farhan are all clear.</p><span class="btn">Done</span></div>'

slim = '<div class="slim"><span><i style="background:%s"></i>Get back <b>₹173.80</b></span><span><i style="background:%s"></i>You owe <b>₹168</b></span></div>' % (LIME, OR)
head = '<div class="hd"><h3>People</h3><span class="btn2">Add friend</span></div>'
def pill(n, a): return f'<span class="pill" style="background:{OR if n<0 else LIME}">{"Pay" if n<0 else "+"}{" " if n<0 else ""}₹{a}</span>'
q1 = head + slim + '<small class="lb">Not settled</small>' + "".join(row(av(i,c), n, "you owe" if d<0 else "owes you", pill(d,a)) for i,c,n,d,a in F)
i,c,n,d,a = F[0]
q2 = head + slim + '<small class="lb">Pay first</small>' + f'<div class="hero">{av(i,"#fff",56)}<p><small>You owe {n.split()[0]}</small><strong>₹{a}</strong></p><span class="btn">Pay</span></div><small class="lb">They owe you</small>' + "".join(row(av(i,c), n, "owes you", pill(d,a)) for i,c,n,d,a in F[1:])
q3 = head + slim + '<small class="lb">Not settled</small><div class="grid">' + "".join(f'<div class="cd">{av(i,c,56)}<b>{n}</b><small>{"you owe" if d<0 else "owes you"}</small><strong style="color:{OR if d<0 else LIME}">₹{a}</strong><span class="btn2">{"Pay" if d<0 else "Remind"}</span></div>' for i,c,n,d,a in F) + '</div>'

rows = [("Auto","51"),("Paradise","1,117.41"),("Groceries","8,649"),("Chai","28"),("Petrol","1,311.10")]
num = lambda f: f'<div style="--n:\'{f}\'"><div class="sp"><small>Spent this month</small><strong>₹5,507.83</strong><small>of ₹6,000</small></div>' + "".join(f'<div class="ln"><b>{a}</b><span>₹{b if "." in b else b + ".00"}</span></div>' for a, b in rows) + '</div>'

sec = lambda t, d, o: f'<section><h2>{t}</h2><p class="d">{d}</p><div class="os">{"".join(o)}</div></section>'
html = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SplitClub: three choices</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&family=Outfit:wght@500;700&family=Plus+Jakarta+Sans:wght@500;700&family=Space+Grotesk:wght@500;700&display=swap">
<style>*{{box-sizing:border-box;margin:0}}body{{background:#2a2a31;color:#fff;font:14px/1.4 Poppins,sans-serif;padding:24px}}section{{margin-bottom:44px}}h2{{font-size:24px}}.d{{color:#c4c4cc;margin:2px 0 16px}}
.os{{display:flex;flex-wrap:wrap;gap:24px}}figure{{width:320px}}figcaption{{min-height:74px;font-size:15px;font-weight:600}}figcaption>b{{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#fff;color:#101014;margin-right:6px}}em{{font:600 11px Poppins;background:{LAV};color:#101014;border-radius:9px;padding:2px 8px}}small{{display:block;font-size:12px;font-weight:400;color:#a3a3ad}}
.ph{{position:relative;height:560px;overflow:hidden;background:#0b0b0d;border-radius:30px;padding:22px 16px;isolation:isolate}}.ph.sm{{height:400px}}h3{{font-size:24px;letter-spacing:-.03em}}.hd{{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}}strong{{display:block;font-size:26px;line-height:1.2}}
.tk{{position:relative;background:{BLUE};color:#101014;border-radius:22px;padding:14px 16px;margin:12px 0}}.tk small,.bar small,.hero small{{color:#2c2836}}hr{{border:0;border-top:2px dashed #10101455;margin:10px 0}}
.row{{display:flex;align-items:center;gap:12px;background:#17171b;border-radius:22px;padding:12px;margin-bottom:8px}}.row p{{flex:1}}.row b{{font-weight:600;font-size:15px}}.on{{background:{LAV};color:#101014}}.on small{{color:#2c2836}}.ck{{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#101014;color:#fff;font-style:normal}}
.av{{display:grid;place-items:center;flex:none;border-radius:50%;color:#101014;font-weight:600;font-style:normal}}.pill{{color:#101014;font-weight:600;border-radius:99px;padding:8px 13px;font-size:13px}}
.bar{{position:absolute;left:12px;right:12px;bottom:14px;display:flex;justify-content:space-between;align-items:center;background:{LIME};color:#101014;border-radius:24px;padding:14px 16px}}.done{{background:#10101418;border-radius:99px;padding:10px 16px;font-weight:600}}
.btn{{background:#101014;color:#fff;border-radius:99px;padding:12px 24px;font-weight:600}}.btn2{{display:block;text-align:center;border:1px solid #ffffff40;border-radius:99px;padding:8px 14px;font-weight:600;font-size:13px}}
.stamp{{position:absolute;right:20px;top:20px;border:4px solid #101014;border-radius:10px;font-weight:700;font-size:28px;letter-spacing:.06em;padding:0 10px;transform:rotate(-12deg)}}
.full{{position:absolute;inset:0;background:{LIME};color:#101014;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}}.full strong{{font-size:36px}}.full .btn{{margin-top:22px;padding:14px 60px}}
.slim{{display:flex;justify-content:space-between;background:#17171b;border-radius:18px;padding:12px 14px;font-size:13px}}.slim i{{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}}.lb{{margin:16px 4px 8px;font-size:13px}}
.hero{{display:flex;align-items:center;gap:12px;background:{OR};color:#101014;border-radius:24px;padding:16px}}.hero p{{flex:1}}.hero .btn{{padding:12px 20px}}.grid{{display:grid;grid-template-columns:1fr 1fr;gap:8px}}.cd{{display:flex;flex-direction:column;align-items:center;background:#17171b;border-radius:22px;padding:12px;font-size:14px}}.cd strong{{font-size:20px}}.cd .btn2{{width:100%;margin-top:6px}}
.sp{{background:{LAV};color:#101014;border-radius:22px;padding:14px;text-align:center;margin-bottom:8px}}.sp small{{color:#2c2836}}.sp strong{{font-size:34px}}.ph [style*="--n"] strong,.ph [style*="--n"] span{{font-family:var(--n);font-variant-numeric:tabular-nums}}.ln{{display:flex;justify-content:space-between;border-bottom:1px solid #ffffff1a;padding:9px 2px;font-size:16px}}.ln b{{font-weight:600}}.ln span{{font-weight:500;font-size:18px}}
@media (prefers-reduced-motion:no-preference){{.go .turn{{animation:t .3s both .2s}}.go .pop1{{animation:u .42s cubic-bezier(.2,.7,.2,1) both .35s}}.go .stamp{{animation:s .26s cubic-bezier(.2,.7,.2,1) both .4s}}.go .full{{animation:f .25s both}}}}@keyframes t{{from{{background:{OR}}}}}@keyframes u{{from{{translate:0 60px;opacity:0}}}}@keyframes s{{from{{scale:1.5;opacity:0}}}}@keyframes f{{from{{opacity:0}}}}</style>
{sec("1. When a bill is paid","Tap a screen to play it. On Android the phone also gives one short buzz.",[
opt("A","Seal pops up on the bar","Quick and never in your way. You stay on the bill.",p1,True,"play"),opt("B","PAID stamp on the receipt","Stays there, so old bills show it too. Less seal.",p2,cls="play"),opt("C","Full lime screen","The biggest moment, but one more tap every time.",p3,cls="play")])}
{sec("2. A calmer People screen","In all three, the two big tiles become one slim line here and on Bills. Home keeps the big ones.",[
opt("A","Simple list","Calmest, and fits the most friends. Matches Bills.",q1),opt("B","One loud card, then a list","What you must pay stands out. The rest is quiet.",q2,True),opt("C","Same grid, dark cards","Closest to today. Colour only on the amount.",q3)])}
{sec("3. Font for amounts","All words stay in Poppins. See how the digits now line up on the right.",[
opt("A","Outfit","Closest to Poppins. Most people won’t notice a change.",num("Outfit"),True,"sm"),opt("B","Plus Jakarta Sans","A little softer and wider.",num("Plus Jakarta Sans"),cls="sm"),opt("C","Space Grotesk","More character, looks more techy.",num("Space Grotesk"),cls="sm")])}
<script>document.querySelectorAll(".play").forEach(p=>{{p.style.cursor="pointer";p.onclick=()=>{{p.classList.remove("go");void p.offsetWidth;p.classList.add("go")}}}})</script></html>'''
open(__file__.replace("build.py", "index.html"), "w", encoding="utf8").write(html)
