set -e
FF=$(find /workspace/.local/lib/python3.11/site-packages/imageio_ffmpeg/binaries -name "ffmpeg-linux*" | head -1)
pair(){ # img audio out
  $FF -y -loop 1 -i "$1" -i "$2" -c:v libx264 -tune stillimage -pix_fmt yuv420p -r 24 -c:a aac -shortest -t 0.1 "$3" >/dev/null 2>&1 || true
  # actual: pad 0.8s after audio ends
  DUR=$($FF -i "$2" 2>&1 | grep Duration | sed 's/.*Duration: \([0-9:.]*\).*/\1/')
  python3 - "$DUR" <<PY
import sys
h,m,s=sys.argv[1].split(":"); t=float(s)+int(h)*3600+int(m)*60
print(f"{t+0.8:.2f}")
PY
}
echo helper-ready
