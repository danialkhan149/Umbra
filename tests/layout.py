from playwright.sync_api import sync_playwright,expect
import os
base=os.getenv('BASE_URL','http://127.0.0.1:3000')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 t=b.new_page(viewport={'width':390,'height':844})
 t.goto(base)
 t.evaluate('document.fonts.ready')
 t.screenshot(path="evidence/login-phone.png",full_page=True)
 t.locator('input[type=password]').fill("director-local")
 t.locator("form button").click()
 t.wait_for_selector('.score')
 for k in ['plan','observe','review','publication']:
  t.goto(base+'/#/meridian/'+k)
  t.wait_for_selector('.'+k+' section')
  if k=='publication':t.wait_for_selector('.print-art')
  for w in [390,1366]:
   t.set_viewport_size({'width':w,'height':900})
   t.wait_for_timeout(450)
   print(k,w,t.evaluate('document.documentElement.scrollWidth'),flush=True)
   t.screenshot(path='evidence/'+k+'-'+str(w)+'.png',full_page=True)
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
 b.close()
