#!/bin/bash
# 双击启动星河圣诞树（Chrome 效果最好）
cd "$(dirname "$0")"
/usr/bin/python3 -u serve.py --no-open &
PID=$!
sleep 1
URL=$(lsof -nP -a -p $PID -iTCP -sTCP:LISTEN 2>/dev/null | awk 'NR>1{split($9,a,":");print "http://localhost:"a[2]"/";exit}')
[ -z "$URL" ] && URL="http://localhost:8765/"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -a "Google Chrome" "$URL"
else
  open "$URL"
fi
echo "🎄 星河圣诞树：$URL  （关掉这个窗口就停止）"
wait $PID
