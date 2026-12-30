import asyncio, edge_tts
TEXTS=[
"Ecclesia Hub: community communications with a real database. Announcements feed, member registry, a working SQL query console, and a full audit log, running entirely in the browser with no server.",
"The app opens on the announcements feed. Fourteen members, eight posts, one audit row. And in the top right, twenty-six out of twenty-six self-checks pass on every load.",
"Publishing an announcement is one form: title, message, channel. This one goes to the youth channel, and the counters update instantly.",
"One click pins it to the top of the feed, so nobody scrolls past it. Every write lands in the audit log.",
"The member registry adds a new elder through the same form. Search filters live as you type.",
"The query console is not a mock. It is a real SQL parser: tokenizer, parser, evaluator. Click a chip for a one-click query, or type your own SQL and run it.",
"The audit log records every action with a timestamp. Who published, who pinned, who joined, all of it.",
"Run self-check lists all twenty-six checks: store integrity, the seed registry, the full query engine, and feed ordering. Twenty-six out of twenty-six.",
"One click exports the registry as a CSV file. Your data is never locked in.",
"Ecclesia Hub. Live at alonefounder dot github dot io slash ecclesia dash hub, with the source on GitHub under alonefounder. Built for the Evensonarisnord hackathon, on the themes of communication and databases.",
]
async def main():
    for i,t in enumerate(TEXTS,1):
        await edge_tts.Communicate(t,"en-US-AndrewNeural").save(f"video2/n{i:02d}.mp3")
        print(i,"ok")
asyncio.run(main())
