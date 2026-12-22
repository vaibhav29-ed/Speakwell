const fs=require('fs');
(async()=>{const b=await require('playwright').chromium.launch({executablePath:process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe'});try{const p=await b.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const js=await require('./bundle.cjs')('import Notebook from "../src/components/Notebook";import {createRoot} from "react-dom/client";createRoot(document.querySelector("main")).render(<Notebook/>)')
await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<main style="display:contents"></main>'}):r.fulfill({path:'public/mark.svg'}));
await p.goto('http://localhost/app');await p.addStyleTag({path:'../.next/static/css/87162243f14dd5d2.css'});await p.addStyleTag({content:'@font-face{font-family:G;src:url(data:font/woff2;base64,'+fs.readFileSync('public/Geist-Variable.woff2').toString('base64')+')} body{font-family:G}'});await p.addScriptTag({content:js});
async function snap(n){await p.waitForTimeout(650);await p.screenshot({path:'public/'+n+'.png'});console.log(n,(await p.innerText('body')).slice(-320))}
await snap('capture');await p.getByText('Write or paste').first().click({timeout:2000});await p.locator('textarea').fill("I need to finish the landing page tomorrow. What if we add offline support? We've decided to launch next week.");await p.getByText('Save memo').click();await snap('detail');
for(const n of ['Timeline','Calendar','To-dos','Projects','Search','Weekly digest']){await p.getByText(n,{exact:true}).first().click({timeout:2000});await snap(n.split(' ')[0])}
}finally{await b.close()}})()
