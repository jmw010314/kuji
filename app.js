const $ = s => document.querySelector(s)
const board = $('#board'), popup = $('#popup'), content = $('#content')
const original = [
  ['A상',1,'별빛 대형 피규어','🌟','#ffca52'],
  ['B상',2,'달토끼 인형','🐰','#ff91be'],
  ['C상',4,'우주선 아크릴 스탠드','🚀','#b598ff'],
  ['D상',6,'행성 머그컵','☕','#76baff'],
  ['E상',9,'별똥별 키링','💫','#66e1d3'],
  ['F상',12,'은하수 포스터','🌌','#c1cbee'],
  ['G상',14,'우주 스티커 팩','🪐','#ddd9e6'],
  ['라스트원',1,'한정판 우주인 피규어','🧑‍🚀','#ffae62']
]
const bonus=original.at(-1)
const catalog=Array.from({length:26},(_,i)=>i<7 ? original[i] : [
  String.fromCharCode(65+i)+'상',1,'우주 굿즈 '+String.fromCharCode(65+i),'🛸',original[i%7][4]
])
const defaults={cols:8,rows:6,counts:original.slice(0,-1).map(p=>p[1])}
function shuffle(counts){
  const a = counts.flatMap((n,i)=>Array(n).fill(i))
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
let state,prizes
function save(){
  try{localStorage.setItem('opened-'+state.id,JSON.stringify(state.opened))}
  catch{alert('이 브라우저에서 진행 상황을 저장할 수 없어요.')}
}
function face(i){
  if(!state.ticketPhoto)return `<div class="face printed">
    <svg viewBox="0 0 218 100" aria-hidden="true">
      <path d="M12 29L34 7H184L206 29V71L184 93H34L12 71Z" fill="none" stroke="white" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 3"/>
    </svg>
    <div class="ticketBrand"><span>🩷</span><b>니니쿠지</b><span>🩷</span></div>
    <i class="code"></i><span class="tab">→</span>
  </div>`
  return `<div class="face custom"><img class="paperPhoto" src="${state.ticketPhoto}" alt="" draggable="false"><svg viewBox="0 0 178 100"><path d="M9 31L30 7H148L169 31V69L148 93H30L9 69Z" fill="none" stroke="#ffefc5" opacity=".78" stroke-dasharray="3 2"/></svg><i class="code"></i><span class="num">${String(i+1).padStart(2,'0')}</span><span class="tab">→</span></div>`
}
function inside(k){
  return `<div class="inside" style="--color:${prizes[k][4]}"><span><b>${prizes[k][0][0]}</b> 상</span></div>`
}
let sound=true
function updateSound(){
  $('#audio').innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3z '+(sound?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6')+'"/></svg>'
  $('#audio').setAttribute('aria-pressed',sound)
}
function render(){
  const {opened,deck}=state
  const {cols,counts}=state.settings
  prizes=counts.map((n,i)=>[catalog[i][0],n,state.items[i],...catalog[i].slice(3)])
  board.style.setProperty('--cols',cols)
  $('.count strong').textContent=deck.length-opened.length
  $('#total').textContent=deck.length
  board.innerHTML=deck.map((k,i)=>`<button class="ticket" aria-label="${i+1}번 ${opened.includes(i)?prizes[k][0]:'복권'}" ${opened.includes(i)?'disabled':''}>${opened.includes(i)?inside(k):face(i)}</button>`).join('')
  $('#grades').innerHTML=[...prizes,[bonus[0],1,state.items.at(-1),...bonus.slice(3)]].map(([name,n,item,,color],k)=>{
    const left=k===prizes.length?Number(opened.length<deck.length):n-opened.filter(i=>deck[i]===k).length
    return `<div class="grade" title="${escapeText(item)}" style="--color:${color}">${photo(k)}<b>${name}</b>${left}/${n}</div>`
  }).join('')
  const complete=opened.length===deck.length
  $('#replay').hidden=!complete
  $('#replay').onclick=()=>{effects.enable();result(prizes.length)}
  save()
}
function show(html){
  content.innerHTML=html
  if(!popup.open)popup.showModal()
  content.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>popup.close())
  content.querySelector('button')?.focus({preventScroll:true})
}
function select(i){
  if(state.opened.includes(i)||popup.open)return
  const k=state.deck[i]
  show(`<h2>${i+1}번 복권</h2><p>왼쪽 화살표를 잡고 오른쪽으로 밀어주세요</p>
    <div class="ticket big">${inside(k)}<div class="cover">${face(i)}</div><div class="fold"></div></div>
    <div class="actions"><button data-close>돌아가기</button><button class="primary" id="instant">바로 열기</button></div>`)
  effects.enable()
  const card=$('.big')
  let pointer,start,x=0,done=false
  const tear=effects.beginTear()
  let revealAt=0
  function move(v){
    x=Math.max(0,Math.min(1,v))
    card.style.setProperty('--x',x*100+'%')
    card.style.setProperty('--width',Math.min(x*48,12,(1-x)*40)+'%')
    // Once any prize can be seen, this ticket is committed.
    if(x>.1)revealAt=performance.now()+tear(x)+70
    if(x>.1 && !done){
      done=true
      state.opened.push(i)
      render()
      $('[data-close]').disabled=true
    }
  }
  function finish(){
    if(!card.isConnected)return
    pointer=null
    $('#instant').disabled=true
    move(1)
    setTimeout(()=>{if(card.isConnected&&popup.open)result(k)},Math.max(340,revealAt-performance.now()))
  }
  card.onpointerdown=e=>{
    if(pointer!=null || done || e.button!==0)return
    const rect=card.getBoundingClientRect()
    if(e.clientX-rect.left>rect.width*.3)return
    pointer=e.pointerId;start=e.clientX;card.setPointerCapture(pointer)
  }
  card.onpointermove=e=>{
    if(e.pointerId!==pointer)return
    const v=(e.clientX-start)/(card.offsetWidth*.83)
    move(v)
    if(x===1)finish()
  }
  card.onlostpointercapture=card.onpointerup=card.onpointercancel=e=>{
    if(e.pointerId!==pointer)return
    pointer=null
    if(done)finish();else move(0)
  }
  $('#instant').onclick=finish
  popup.oncancel=e=>{if(done&&card.isConnected)e.preventDefault()}
}
function result(k){
  const isBonus=k===prizes.length
  const follows=!isBonus && state.opened.length===state.deck.length
  const [name,,item,art,color]=isBonus
    ? [bonus[0],1,state.items.at(-1),bonus[3],bonus[4]]
    : prizes[k]
  const message=isBonus?'마지막 복권을 뽑아 특별 경품을 받았어요!':
    follows?`<span class="previewBonus">${photo(prizes.length)||bonus[3]} <b>라스트원</b> ${escapeText(state.items.at(-1))}</span>`:'당첨을 축하해요!'
  const action=follows?'<button id="nextPrize" class="primary">라스트원 크게 보기</button>':
    '<button data-close class="primary">보드로 돌아가기</button>'
  popup.oncancel=null
  show(`<div class="result" aria-live="polite" style="--color:${color}"><strong>${name}</strong><div class="art">${photo(k)||art}</div><h2>${escapeText(item)}</h2><p>${message}</p><div class="actions">${action}</div></div>`)
  if(follows){
    content.querySelector(".result").classList.add("finalTicket")
    const next=$('#nextPrize')
    const revealBonus=()=>{
      clearTimeout(timer)
      if(popup.open && next.isConnected)result(prizes.length)
    }
    const timer=setTimeout(revealBonus,1200)
    next.onclick=revealBonus
    popup.oncancel=e=>{e.preventDefault();revealBonus()}
  }
  const special=k<3||isBonus
  effects.reveal(special)
  for(let j=0;j<(special?115:32);j++){
    const bit=document.createElement('i'),a=Math.random()*Math.PI*2,r=140+Math.random()*430
    bit.className='spark'
    bit.style.cssText=`--dx:${Math.cos(a)*r}px;--dy:${Math.sin(a)*r}px;--color:${[color,'#ff6534','#ffca59','#fff'][j%4]}`
    content.append(bit)
  }
}
board.onclick=e=>{
  const btn=e.target.closest('button')
  if(btn)select([...board.children].indexOf(btn))
}
$('#audio').onclick=()=>{sound=!sound;updateSound();if(sound)effects.enable();else effects.mute()}
