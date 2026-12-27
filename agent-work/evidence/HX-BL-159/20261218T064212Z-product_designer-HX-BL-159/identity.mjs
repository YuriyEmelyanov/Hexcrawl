import {setup} from '../critic/setup.mjs'
let {page:p,close}=await setup(390,844)
try{
await p.locator('[data-vtt-tab=chat]').click()
let f=p.locator('.vtt-chat [name=name]')
await f.waitFor({timeout:5000})
console.log('chat',await f.inputValue(),await f.getAttribute('placeholder'))
await p.locator('[data-vtt-tab=characters]').click()
console.log('cards',await p.locator('#hero-player-name').textContent())
}finally{await close()}
