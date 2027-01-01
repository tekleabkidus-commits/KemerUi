#!/bin/bash
set -e
R=repos/tekleabkidus-commits/kemerui; S=$1
for n in $(seq 1 60); do id=$(gh api "$R/actions/runs?head_sha=$S" -q '.workflow_runs[0].id // empty'); st=$(gh api "$R/actions/runs?head_sha=$S" -q '.workflow_runs[0].status // empty'); [ "$st" = completed ] && break; sleep 6; done
j=$(gh api "$R/actions/runs/$id/jobs" -q '.jobs[0].id'); O=/home/user/look/out; mkdir -p $O; gh api "$R/actions/jobs/$j/logs" > /home/user/look/log.txt
python3 -I - <<P
import re,base64
name=None;buf=[]
for l in open("/home/user/look/log.txt",encoding="utf-8",errors="replace"):
    l=re.sub(r"^\S+Z ","",l.rstrip("\n"))
    if l.startswith("FILE "): name=l[5:];buf=[]
    elif l=="END" and name: open("/home/user/look/out/"+name.replace("/","_"),"wb").write(base64.b64decode("".join(buf)));name=None
    elif name: buf.append(l)
    elif re.match(r"(ERR|FAILED|WIDE|HEIGHTS|MOVED|INFO)",l) or "Error" in l: print(l[:400])
P
ls $O
