from playwright.sync_api import sync_playwright
import time

URL="https://alonefounder.github.io/ecclesia-hub/"
OUT="/workspace/hackathons/ecclesia-hub/video"
SHOTS="/workspace/hackathons/ecclesia-hub/shots"

def pause(sec): time.sleep(sec)

with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox","--disable-dev-shm-usage","--mute-audio"])
    ctx=b.new_context(viewport={"width":1280,"height":800},record_video_dir=OUT,record_video_size={"width":1280,"height":800})
    pg=ctx.new_page()
    pg.goto(URL,wait_until="networkidle"); pause(6)
    pg.screenshot(path=f"{SHOTS}/01-landing.png")
    # feed: compose announcement
    pg.fill("#post-title","Youth camping trip: consent forms due Friday")
    pg.fill("#post-body","Parents, please sign the consent form for the 12 January camping trip and hand it to any youth leader by Friday evening. A printed copy is on the notice board.")
    pg.select_option("#post-channel","youth")
    pg.click("#post-form button[type=submit]")
    pause(4)
    pg.screenshot(path=f"{SHOTS}/02-post.png")
    # pin it
    pg.evaluate("""() => { const arts=[...document.querySelectorAll('#feed article')]; const a=arts.find(x=>x.textContent.includes('Youth camping trip')); if(a){a.querySelector('[data-unpin]').click();} } """)
    pause(3)
    pg.screenshot(path=f"{SHOTS}/02b-pinned.png")
    pause(3)
    # members tab: add member
    pg.click("#tabs button[data-tab='members']"); pause(3)
    pg.fill("#member-name","Anita D'Souza")
    pg.fill("#member-phone","+91 90000 11223")
    pg.select_option("#member-role","elder")
    pg.click("#member-form button[type=submit]"); pause(4)
    pg.fill("#member-search","anita"); pause(3)
    pg.screenshot(path=f"{SHOTS}/03-member-search.png")
    pg.fill("#member-search",""); pause(2)
    # query tab
    pg.click("#tabs button[data-tab='query']"); pause(3)
    chips=pg.query_selector_all("#q-chips button")
    if chips:
        chips[0].click(); pause(4)
        pg.screenshot(path=f"{SHOTS}/04-query-chip.png")
    pg.fill("#q-input","SELECT name, role FROM members WHERE role = 'elder' ORDER BY name LIMIT 5")
    pg.click("#q-run"); pause(4)
    pg.screenshot(path=f"{SHOTS}/05-query-sql.png")
    # audit tab
    pg.click("#tabs button[data-tab='audit']"); pause(4)
    pg.screenshot(path=f"{SHOTS}/06-audit.png")
    # self-check
    pg.click("#tabs button[data-tab='feed']"); pause(2)
    pg.click("#btn-selfcheck"); pause(5)
    pg.screenshot(path=f"{SHOTS}/07-selfcheck.png")
    # exports
    pg.click("#tabs button[data-tab='members']"); pause(2)
    pg.click("#btn-export-csv"); pause(4)
    pg.screenshot(path=f"{SHOTS}/08-export.png")
    ctx.close(); b.close()
print("recorded")
