from PIL import Image, ImageDraw, ImageFont
W,H=1280,800
BG=(240,236,226); FG=(27,50,42); ACC=(178,108,60); DIM=(110,105,95)
def font(sz,bold=False):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSerif%s.ttf" % ("-Bold" if bold else ""),
              "/usr/share/fonts/truetype/liberation/LiberationSerif%s.ttf" % ("-Bold" if bold else "-Regular"),
              "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")):
        try: return ImageFont.truetype(p,sz)
        except Exception: pass
    return ImageFont.load_default()
# title
im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
d.rectangle([0,0,W,10],fill=(31,64,52))
d.text((90,240),"Ecclesia Hub",font=font(96,True),fill=FG)
d.text((92,360),"Community communications with a real database",font=font(40),fill=ACC)
d.text((92,470),"Announcements feed with pinning  ·  member registry  ·  a working SQL query console",font=font(26),fill=DIM)
d.text((92,512),"full audit log  ·  26 self-checks  ·  CSV + JSON export  ·  IndexedDB persistence",font=font(26),fill=DIM)
d.text((92,690),"Evensonarisnord hackathon  ·  themes: Communication + Databases",font=font(24),fill=DIM)
im.save("video2/s01.png")
# outro
im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
d.rectangle([0,0,10,H],fill=(31,64,52))
d.text((90,180),"Try it",font=font(80,True),fill=FG)
d.text((90,300),"Live app",font=font(36,True),fill=ACC); d.text((330,306),"alonefounder.github.io/ecclesia-hub",font=font(36),fill=FG)
d.text((90,380),"Source",font=font(36,True),fill=ACC); d.text((330,386),"github.com/alonefounder/ecclesia-hub",font=font(36),fill=FG)
d.text((90,540),"Every write is audited. Every query is real.",font=font(30),fill=DIM)
d.text((90,690),"Evensonarisnord  ·  Ecclesia Hub",font=font(24),fill=DIM)
im.save("video2/s10.png")
# seg6 composite: 04 over 05
a=Image.open("shots/04-query-chip.png").resize((W,500)); b=Image.open("shots/05-query-sql.png").resize((W,500))
comp=Image.new("RGB",(W,H),BG); comp.paste(a,(0,0)); comp.paste(b,(0,300))
d=ImageDraw.Draw(comp); d.text((20,760),"query console: chip view (top) and typed SQL (bottom)",font=font(22),fill=DIM)
comp.save("video2/s06.png")
print("slides done")
