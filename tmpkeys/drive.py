import sys,os,time,subprocess
repo,home,out=sys.argv[1:4]; B='five made up backup words'; S='five made up "signing" & words %PATH%'
win=os.name=='nt'
def session(cmd,steps,limit=150):
    buf=''; i=0; end=time.time()+limit
    if win:
        from winpty import PtyProcess
        p=PtyProcess.spawn(cmd,dimensions=(50,250)); read=lambda: p.read(4096); write=lambda s:p.write(s)
    else:
        import pty,select
        pid,fd=pty.fork()
        if pid==0: os.execvp(cmd[0],cmd)
        read=lambda: os.read(fd,4096).decode(errors='replace'); write=lambda s: os.write(fd,s.encode())
    pos=0
    while time.time()<end:
        try: d=read()
        except (EOFError,OSError): break
        if not d and not win: break
        buf+=d
        while i<len(steps) and steps[i][0] in buf[pos:]:
            pos=buf.index(steps[i][0],pos)+len(steps[i][0]); time.sleep(.4); write(steps[i][1]+'\r'); i+=1
    return buf,i==len(steps)
new=[('on this computer?','yes'),('Make up the backup password','short'),('Make up the backup password',B),('Type the backup password once more',B),('Make up the signing password',S),('Type the signing password once more',S),('Press Enter when both are downloaded','later')]
buf,done=session(['node','driver.mjs',repo,home,out],new); print(buf); 
buf2,done2=session(['node','driver.mjs',repo,home,out],[('on this computer?','yes'),('Your backup password','wrong words here ok'),('Your backup password',B),('Your signing password',S),('Press Enter when both are downloaded',''),('Do you see both keys','yes'),('Your backup password',B),('Your signing password',S),('Delete the keys from this computer','yes')]); print(buf2); print('AGAIN',done2)
bad=[x for x in (B,S,'AGE-SECRET') if x in buf+buf2]
print('ALL ANSWERED',done,'LEAKED',bad)
left=os.listdir(home)+os.listdir(os.path.join(home,'Downloads')); print('LEFT HERE',left)
key=os.path.join(out,'drive','fhr-backup-key.txt.age')
rec=open(os.path.join(out,'BACKUP_AGE_RECIPIENTS')).read(); print('recipient length',len(rec))
open('plain.txt','w').write('made-up dump'); subprocess.run(['age','-r',rec,'-o','dump.age','plain.txt'],check=True)
if os.path.exists('restored.txt'): os.remove('restored.txt')
b3,d3=session(['age','-d','-i',key,'-o','restored.txt','dump.age'],[('Enter passphrase',B)],60)
ok=os.path.exists('restored.txt') and open('restored.txt').read()=='made-up dump'; print('RESTORE WITH THE COPY (docs/ops/RESTORE.md command)',ok, '' if ok else b3)
pw=open(os.path.join(out,'ANDROID_KEYSTORE_PASSWORD')).read(); print('password saved exactly',pw==S)
sys.exit(0 if done and done2 and ok and not bad and pw==S and 'DRIVER OK' in buf and 'DRIVER OK' in buf2 and left==['Downloads'] else 1)
