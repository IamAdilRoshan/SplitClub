# Builds round2.html (nav, Trips tab, bell, expense) from the first mockup.
s = open('mock.html', encoding='utf-8').read()
def sub(a, b):
    global s
    assert s.count(a) == 1, a[:50]
    s = s.replace(a, b)

css = """
  .btn { white-space:nowrap }
  .phone { width:var(--w,360px) } figure { width:var(--w,360px) }
  .bar { position:absolute; left:12px; right:12px; bottom:12px; height:72px; background:#fff; color:#15131c; border-radius:99px; display:flex; padding:0 8px; box-shadow:0 8px 30px rgb(0 0 0/.35) }
  .tab { flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; font-size:10px; position:relative }
  .tab .ic { position:relative; display:flex }
  .tab.on { font-weight:600; justify-content:flex-end; padding-bottom:9px }
  .tab.on .ic { position:absolute; top:-20px; width:52px; height:52px; border-radius:50%; background:#fff; border:5px solid var(--bg); align-items:center; justify-content:center }
  .plus { width:50px; height:50px; border-radius:50%; background:#d3f564; display:grid; place-items:center; align-self:center; flex:none; margin:0 2px }
  .dot { position:absolute; right:-3px; top:-2px; width:10px; height:10px; border-radius:50%; background:#ff7ac8 }
  .on .dot { right:9px; top:9px }
  .bell { width:44px; height:44px; border-radius:50%; background:var(--card); display:grid; place-items:center; position:relative; box-shadow:var(--lift); flex:none }
  .bell em { position:absolute; right:-2px; top:-2px; min-width:19px; height:19px; border-radius:99px; background:#ff7ac8; color:#101014; font:600 11px/19px Poppins; text-align:center }
  .no { display:inline-block; margin-top:8px; border:1px solid var(--line); border-radius:99px; padding:6px 12px; font-size:12px; font-weight:600 }
</style>"""
sub("</style>", css)

start = s.index("const head = ")
js = open('round2.js', encoding='utf-8').read()
keep_from = s.index("const trip = ")
end = s.index("</script>")
body = s[start:end]
body = body[:body.index("const screens =")]
body = body[:body.index("const people =")] + body[body.index("const people ="):]
s = s[:start] + body + js + s[end:]
open('round2.html', 'w', encoding='utf-8').write(s)
