import subprocess, os, glob, json
FF = glob.glob("/workspace/.local/lib/python3.11/site-packages/imageio_ffmpeg/binaries/ffmpeg-linux*")[0]
def dur(p):
    r = subprocess.run([FF,"-i",p],capture_output=True,text=True)
    for line in r.stderr.splitlines():
        if "Duration:" in line:
            h,m,s=line.split("Duration:")[1].split(",")[0].strip().split(":")
            return int(h)*3600+int(m)*60+float(s)
    raise RuntimeError("no dur")
SEGS=[("video2/s01.png","video2/n01.mp3"),
      ("shots/01-landing.png","video2/n02.mp3"),
      ("shots/02-post.png","video2/n03.mp3"),
      ("shots/02b-pinned.png","video2/n04.mp3"),
      ("shots/03-member-search.png","video2/n05.mp3"),
      ("video2/s06.png","video2/n06.mp3"),
      ("shots/06-audit.png","video2/n07.mp3"),
      ("shots/07-selfcheck.png","video2/n08.mp3"),
      ("shots/08-export.png","video2/n09.mp3"),
      ("video2/s10.png","video2/n10.mp3")]
parts=[]
for i,(img,aud) in enumerate(SEGS,1):
    out=f"video2/part{i:02d}.mp4"
    d=dur(aud)+0.9
    subprocess.run([FF,"-y","-loop","1","-i",img,"-i",aud,"-af","apad=pad_dur=1.0","-t",f"{d:.2f}",
                    "-c:v","libx264","-tune","stillimage","-pix_fmt","yuv420p","-r","24",
                    "-c:a","aac","-b:a","128k","-ar","44100","-shortest",out],
                   capture_output=True,text=True)
    if not os.path.exists(out): raise RuntimeError(subprocess.run([FF,"-y","-loop","1","-i",img,"-i",aud],capture_output=True,text=True).stderr[-800:])
    parts.append(out); print("part",i,"ok",round(d,1),"s")
with open("video2/concat.txt","w") as f:
    for p in parts: f.write(f"file '{os.path.abspath(p)}'\n")
r=subprocess.run([FF,"-y","-f","concat","-safe","0","-i","video2/concat.txt","-c","copy","video2/demo-ecclesia-hub.mp4"],capture_output=True,text=True)
print("concat rc",r.returncode)
print("final size",os.path.getsize("video2/demo-ecclesia-hub.mp4"))
