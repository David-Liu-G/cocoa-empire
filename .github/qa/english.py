"""Build static English pages. No runtime translation requests, no changes to save keys."""
from pathlib import Path
import re,json,sys
here=Path(__file__).resolve().parent
root=here.parents[1]
words=json.loads((here/'en.json').read_text())
pattern=re.compile(r'[一-龥][一-龥，。、；：？！（）「」“”…《》％～！＋／×·—～]*')
def english(s,extras=None):
 d={**words,**(extras or {})}
 pairs=[
 ('语言 · Language','Language'),
 ('可可帝国 · Cocoa Empire','Cocoa Empire'),
 ('<h1>可可帝国</h1><span>COCOA EMPIRE</span>','<h1>Cocoa Empire</h1><span>BAHIA · BRAZIL</span>'),
 ('通过 Apple 登录，同步岛屿进度','Sign in with Apple to sync your island'),
 ('退出 Apple 登录','Sign out of Apple'),('通过 Apple 登录','Sign in with Apple'),
 ('请在 Apple 窗口完成登录…','Finish signing in with Apple…'),
 ('使用原 iCloud 存档','Use original iCloud save'),('返回 Apple 跨平台登录','Use Apple cross-platform sign-in'),
 ('商 会 日 志','Guild log'),('帝 国 账 本','Ledger'),

 ('进度自动保存在本机，离线按','Saved on device. Offline progress runs at'),
 ('建物流办公室。配送车会自动收料、送厂、运货和收木材。升级工厂后出现铁路。','on a logistics office. Carts collect wood and move goods. Upgrade the factory for trains.'),

 ('引导已收起，点「指南 · 图鉴」恢复','Tips hidden. Open Guide to restore.'),
 ('指南 · 图鉴','Guide & collections'),
 ('存档不受影响。此操作无法撤销。','save is safe. This cannot be undone.'),
 ('</h1><span>COCOA EMPIRE','</h1><span>BAHIA · BRAZIL'),
 ('zh-CN','en-US'),('zh_CN','en_US'),
 ('href="./en.html" lang="en">English','href="./" lang="zh">简体中文'),
 ("'./?storage=icloud':'./'","'./en.html?storage=icloud':'./en.html'"),
 ("(amount/10000).toFixed(amount<100000?1:0)+'万'","Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(amount)"),
 ("'商会 · 完成第 ","'Guild · Completed chapter "),(" 章「"," · "),("+'」'"," +''"),
 ("'第'+","'Day '+"),
 ]
 # Keep errors thrown by account.js comparable across locales.
 s=s.replace("e.message==='账户已更换'", "e.message==='Account changed'||e.code==='account-changed'")
 for a,b in pairs:
  s=s.replace(a,b)
 def sub(m):
  t=d[m[0]]
  if not t:return t
  before=s[max(0,m.start()-2):m.start()]
  after=s[m.end():m.end()+2]
  if (before in ("+'", '+"') or re.search(r'[0-9a-zA-Z]$',before)) and t not in ('s','s.') and not t.startswith('s '): t=' '+t
  if after in ("'+", '"+') or re.match('[0-9a-zA-Z]',after):t+=' '
  return t
 # The switch itself is a language autonym.
 s=s.replace('>简体中文</a>','>__ZH__</a>')
 s=pattern.sub(sub,s)
 s=s.translate(str.maketrans({'。':'.','，':', ','：':' – ','、':', ','？':'?','」':'”','「':'“','（':' (','）':')','　':' '}))
 s=s.replace('>__ZH__</a>','>简体中文</a>').replace('Day 1 Chapter','Chapter 1')
 s=s.replace("Day '+(q.step+1)+' steps","Step '+(q.step+1)+'").replace("Day '+(1+rows.indexOf(me))+' place","Rank '+(1+rows.indexOf(me))+' ·")
 s=s.replace("Day '+(S.chapter+1)", "Chapter '+(S.chapter+1)").replace("Day '+(i+1)+' Chapter", "Chapter '+(i+1)+'").replace("chapters.length+' Chapter","chapters.length+'")
 s=s.replace('Apple Sign in','Sign in with Apple').replace("Sign in with Apple session expired.","Apple session expired.")
 for old,new in [
  ('Beans · bags','Beans'),('Chocolate · boxes','Boxes'),('Wood · logs','Wood'),
  ('logs and regrows in 36 s to regrow.', 'logs. Trees regrow in 36 seconds.'),
  ('Tap gold trees for wood','Tap gold markers'),
  ('To ›','Go ›'),('Apple . Sign','Apple. Sign'),('Chapter \'+(S.chapter+1)+\' Chapter','Chapter \'+(S.chapter+1)+\''),
  ('Sign in with Apple account iCloud','Sign in to iCloud with Apple'),
  ('boxes earned','boxes for'),('Chop trees for another 4 logs.', 'Chop a tree for 4 extra logs.'),
  ('Day \'+(S.chapter+1)','Chapter \'+(S.chapter+1)'),
  ('Each estate yields +1 bags','Each estate yields +1 bag'),('Factory adds 1 lines','Factory adds one line'),
  ('Chocolate voyages shorten by 6%, Chocolate prices rise by 6%','Voyages take 6% less time. Chocolate sells for 6% more.'),
  ('%.Repeat','%. Repeat'),
  ('./support.html','./support-en.html'),('./privacy.html','./privacy-en.html'),
  ("'Research '+(n+1)+' levels'", "'Research level '+(n+1)"),
  ("money(price(port,product))+' / boxes'", "money(price(port,product))+' / box'"),
  ("money(price(i,S.recipe))+' / boxes'", "money(price(i,S.recipe))+' / box'"),
  ("?'Upgrade':'Plant')+", "?'Upgrade ':'Plant ')+"),
  ("?'Upgrade':'Build')+", "?'Upgrade ':'Build ')+"),
  ("?'Upgrade to':'Build')+", "?'Upgrade to ':'Build ')+"),
  ("'Two branches must reach '+n+' levels'", "'Reach level '+n+' in two branches'"),
  ('bags/batches','bags/batch'),('Each bag of ','One bag of '),(', to produce ',' to make '),
  ('plus cacao makes 3 boxes ', 'plus cacao makes 3 boxes of '),('.Extra ships','. Extra ships'),
  ('Every 8 s per crop.', 'Harvest every 8 seconds.'),
  ('Every 8 s a crop ripens.', 'Beans ripen every 8 seconds.'),
  ('Every 12 s a batch of Classic uses 6 bags of beans.', 'Each batch of Classic takes 12 seconds and 6 bags of beans.'),
  ('Every 8 s yields 5 bags.', 'Harvest 5 bags every 8 seconds.'),
  ('1 slots per ship', '1 slot per ship'),('s until arrival 1 people', 's to next resident'),
  ("'Every '+moveInAt[S.roads]+' s per resident 1 people'", "'One new resident every '+moveInAt[S.roads]+' s'"),
  ("'Day '+(1+Math.floor((s.time+90)/288))+'  · Export '+s.sold+' boxes · Wood '+s.wood+' logs'", "'Day '+(1+Math.floor((s.time+90)/288))+' · Boxes sold '+s.sold+' · Wood '+s.wood"),
  ("money(price(S.market,j))+' / boxes'", "money(price(S.market,j))+' / box'"),
  ("money(value)+' / boxes", "money(value)+' / box"),
  ("retry.textContent='Reconnect to'", "retry.textContent='Retry'"),
  ("'.'+(S.logistics?", "'. '+(S.logistics?"),("'.'+(n?['Per harvest ", "'. '+(n?['Per harvest "),
  ('s/trips','s/trip'),(' / batches',' / batch'),
  ("'  · Export '+S.sold+' boxes · Wood '+S.wood+' logs'", "' · Boxes sold '+S.sold+' · Wood '+S.wood"),
  ('Available land','Not built'),('Pick wood','Collect wood'),
 ]:s=s.replace(old,new)
 return s.replace('</style>' ,(here/'english.css').read_text()+'\n</style>')
if __name__=='__main__':
 result=english((root/'index.html').read_text())
 # Keep embedded shader text intact except for end-of-line whitespace from the vendor bundle.
 result='\n'.join(line.rstrip(' \t') for line in result.split('\n'))
 if '--check' in sys.argv:
  if result!=(root/'en.html').read_text():sys.exit('Refresh en.html with python3 .github/qa/english.py')
 else:(root/'en.html').write_text(result)
