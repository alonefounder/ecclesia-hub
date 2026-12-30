import asyncio, edge_tts
TEXTS=open("video2/texts.txt").read().split("\n@@\n")
async def one(i,t):
    for v in ["en-US-AndrewNeural","en-US-AriaNeural","en-GB-SoniaNeural"]:
        for a in range(3):
            try:
                await edge_tts.Communicate(t,v).save(f"video2/n{i:02d}.mp3")
                return v
            except Exception as e:
                await asyncio.sleep(1.5)
    return None
async def main():
    ok=0
    for i,t in enumerate(TEXTS,1):
        v=await one(i,t.strip())
        print(i,v)
        if v: ok+=1
    print("done",ok,"/",len(TEXTS))
asyncio.run(main())
