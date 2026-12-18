const home=$('#home'), editor=$('#editor'), play=$('#play')
let db, boards=[]
function escapeText(str){
  const span=document.createElement('span')
  span.textContent=str
  return span.innerHTML.replaceAll('"','&quot;')
}
function photo(i,b=state){
  return b.photos[i] ? `<img src="${b.photos[i]}" alt="">` : ''
}
function storeBoard(b){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('boards','readwrite')
    tx.objectStore('boards').put(b)
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error)
  })
}
async function init(){
  updateSound()
  let fresh=false
  db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('kuji-library',1)
    req.onupgradeneeded=()=>{fresh=true;req.result.createObjectStore('boards',{keyPath:'id'})}
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  boards=await new Promise((resolve,reject)=>{
    const req=db.transaction('boards').objectStore('boards').getAll()
    req.onsuccess=()=>resolve(req.result.reverse())
    req.onerror=()=>reject(req.error)
  })
  const defaultTitle='야스다 유나 쿠지'
  if(fresh && !boards.length){
    let old
    try{old=JSON.parse(localStorage.getItem('kuji-club-v1'))}catch{}
    const settings=old?.settings||defaults
    const sample={id:1,title:defaultTitle,settings,deck:old?.deck||shuffle(settings.counts),
      opened:old?.opened||[],photos:[],items:[...catalog.slice(0,settings.counts.length),bonus].map(p=>p[2])}
    await storeBoard(sample)
    boards.push(sample)
  }
  for(const b of boards){
    if(b.id===1)b.title=defaultTitle
    try{b.opened=JSON.parse(localStorage.getItem('opened-'+b.id))||b.opened}catch{}
  }
  $('#admin').onclick=()=>edit()
  $('#back').onclick=listBoards
  listBoards()
}
function page(target){
  for(const el of [home,editor,play])el.hidden=el!==target
  $('#admin').hidden=target!==home
  window.scrollTo(0,0)
}
function listBoards(){
  page(home)
  editor.replaceChildren()
  $('#number').textContent=boards.length+'개'
  $('#cards').replaceChildren()
  if(!boards.length)$('#cards').innerHTML='<p>아직 판이 없어요. 관리자 설정에서 새 판을 만들어 보세요.</p>'
  boards.forEach(b=>{
    const card=document.createElement('button')
    const left=b.deck.length-b.opened.length
    card.className='boardCard'
    card.innerHTML=`${b.cover ? `<div class="coverArt"><img src="${b.cover}" alt=""></div>` : ""}
      <span class="badge">${left?b.opened.length?"진행 중":"새 판":"완료"}</span>
      <div class="info"><h2>${escapeText(b.title)}</h2>
      <p>${b.settings.cols} × ${b.settings.rows}칸 · ${b.settings.counts.length}개 등급</p>
      <div class="meter"><i style="width:${left/b.deck.length*100}%"></i></div>
      <div class="remaining">남은 복권 <b>${left} / ${b.deck.length}</b> <em>→</em></div></div>`
    card.onclick=()=>{
      state=b
      $('#play h1').textContent=b.title
      page(play)
      render()
    }
    $('#cards').append(card)
  })
}
async function shrink(file){
  const image=new Image()
  const url=URL.createObjectURL(file)
  try{
    image.src=url
    await image.decode()
    const scale=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',.86)
  }finally{URL.revokeObjectURL(url)}
}
function edit(){
  page(editor)
  editor.innerHTML=`<section class="top"><h1>관리자 설정</h1><button id="cancel">← 목록</button></section>
  <section id="manage"></section>
  <form id="creator">
    <section class="config"><label>판 이름<input id="title" maxlength="60" placeholder="예시 · 겨울 한정 쿠지" required></label>
    <label>가로 칸<input id="cols" type="number" inputmode="numeric" min="1" max="16" value="8" required></label>
    <label>세로 칸<input id="rows" type="number" inputmode="numeric" min="1" max="16" value="6" required></label>
    <label>등급 수<input id="levels" type="number" inputmode="numeric" min="1" max="26" value="7" required></label></section>
    <section class="coverField"><div class="upload" id="coverUpload"><label><input aria-label="대표 이미지" type="file" accept="image/*"><span>＋ 사진</span></label><button type="button" hidden aria-label="대표 이미지 삭제">×</button></div><div><b>대표 이미지 <small>선택</small></b><p>목록에만 표시돼요. 등록하지 않으면 판 정보만 보여요.</p></div></section>
    <section class="coverField"><div class="upload" id="ticketUpload"><label><input aria-label="복권 배경 사진" type="file" accept="image/*"><span>＋ 사진</span></label><button type="button" hidden aria-label="복권 배경 사진 삭제">×</button></div><div><b>복권 배경 사진 <small>선택</small></b><p>복권을 뜯기 전 보이는 사진이에요. 사진을 선택하지 않으면 기본 사진을 사용해요.</p></div></section>
    <div class="heading"><h2>경품 설정</h2><button type="button" id="balance">자동 배분</button></div>
    <div id="entries"></div>
    <footer><div><b id="status" role="status"></b><small>라스트원은 마지막 복권에 추가로 지급돼요.</small></div>
    <button class="primary" id="create">판 만들기</button></footer>
  </form>`
  manageBoards()
  $('#cancel').onclick=listBoards
  const form=$('#creator'),entries=$('#entries'),levels=$('#levels')
  const size=()=>$('#cols').valueAsNumber*$('#rows').valueAsNumber
  let pending=0,saving=false
  function bindUpload(row){
    const file=row.querySelector('[type=file]'),preview=row.querySelector('span'),remove=row.querySelector('button')
    row.photo=''
    remove.onclick=()=>{row.photo='';preview.textContent='＋ 사진';remove.hidden=true}
    file.onchange=async()=>{
      if(!file.files.length)return
      const picked=file.files[0]
      pending++;file.disabled=remove.disabled=true;check()
      try{
        row.photo=await shrink(picked)
        preview.innerHTML=`<img src="${row.photo}" alt="사진 미리보기">`
        remove.hidden=false
      }catch{alert('사진을 불러올 수 없어요. JPG나 PNG 파일을 선택해 주세요.')}
      finally{pending--;file.value='';file.disabled=remove.disabled=false;check()}
    }
  }
  const cover=$("#coverUpload")
  bindUpload(cover)
  const ticketUpload=$("#ticketUpload")
  bindUpload(ticketUpload)
  function entry(p,last=false){
    const [grade,n,item,,color]=p
    const row=document.createElement('div')
    row.className='entry'
    row.style.setProperty('--color',color)
    row.innerHTML=`<div class="upload"><label><input aria-label="${grade} 사진" type="file" accept="image/*"><span>＋ 사진</span></label><button type="button" hidden aria-label="${grade} 사진 삭제">×</button></div>
      <div class="fields"><div><b>${grade}</b>${last?'<small>보너스 1개</small>':`<label><input type="number" aria-label="${grade} 수량" min="1" max="256" required inputmode="numeric" value="${n}"> 개</label>`}</div>
      <input type="text" maxlength="60" aria-label="${grade} 상품명" placeholder="상품명" value="${item}" required></div>`
    bindUpload(row)
    return row
  }
  const rows=catalog.map(p=>entry(p)),last=entry(bonus,true)
  function draw(){entries.replaceChildren(...rows.slice(0,levels.valueAsNumber),last)}
  const quantities=()=>[...entries.querySelectorAll('[type=number]')]
  const names=()=>[...entries.querySelectorAll('[type=text]')].map(el=>el.value.trim())
  function check(){
    const total=size(),diff=total-quantities().reduce((sum,el)=>sum+el.valueAsNumber,0)
    const bad=form.querySelector('.config input[type=number]:invalid')||levels.valueAsNumber>total
    $('#balance').disabled=!!bad
    const valid=!bad&&!entries.querySelector('input:invalid')&&diff===0&&!pending
    $('#status').textContent=pending?'사진 처리 중…':bad?'판 크기와 등급 수를 확인해 주세요':!Number.isFinite(diff)||entries.querySelector('[type=number]:invalid')?'수량은 1개 이상 입력해 주세요':diff?'총 '+total+'장 · '+Math.abs(diff)+(diff>0?'개 부족':'개 초과'):'총 '+total+'장 · 수량 일치'
    $('#status').classList.toggle('ready',valid)
    $('#create').disabled=saving||!valid||!$('#title').value.trim()||names().includes('')
  }
  form.oninput=e=>{
    if(e.target===levels&&levels.validity.valid)draw()
    check()
  }
  $('#balance').onclick=()=>{
    const inputs=quantities(),weights=inputs.map(el=>el.validity.valid?el.valueAsNumber:1)
    const sum=weights.reduce((a,b)=>a+b,0)
    let acc=0,assigned=0
    inputs.forEach((el,i)=>{
      acc+=weights[i]
      const next=Math.round((size()-inputs.length)*acc/sum)
      el.value=1+next-assigned
      assigned=next
    })
    check()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    check()
    if($('#create').disabled)return
    const counts=quantities().map(el=>el.valueAsNumber)
    const b={id:Date.now(),cover:cover.photo,ticketPhoto:ticketUpload.photo,title:$('#title').value.trim(),items:names(),photos:[...entries.children].map(row=>row.photo),
      settings:{cols:$('#cols').valueAsNumber,rows:$('#rows').valueAsNumber,counts},opened:[],deck:shuffle(counts)}
    saving=true;check();$('#cancel').disabled=true
    try{await storeBoard(b)}
    catch{saving=false;check();$('#cancel').disabled=false;alert('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');return}
    boards.unshift(b)
    listBoards()
  }
  draw();check()
}
init().catch(()=>{$('#cards').textContent='판을 불러올 수 없어요. 브라우저의 사이트 데이터 저장 권한을 확인해 주세요.'})

function manageBoards(){
  const section=$('#manage')
  section.innerHTML='<h2>만든 판 관리</h2>'
  if(!boards.length)section.innerHTML+='<p>저장된 판이 없어요.</p>'
  for(const b of boards){
    const row=document.createElement('div')
    row.className='managed'
    const info='남은 복권 '+(b.deck.length-b.opened.length)+' / '+b.deck.length+'장'
    row.innerHTML=`<div><b>${escapeText(b.title)}</b><small>${info}</small></div><button>삭제</button>`
    row.querySelector('button').onclick=()=>{
      show(`<div class="panel deletion"><h2>이 판을 삭제할까요?</h2>
        <p><b>${escapeText(b.title)}</b><br>${info}</p>
        <p>이 판의 사진과 뽑기 기록도 함께 삭제돼요.<br>삭제 후에는 복구할 수 없어요.</p>
        <div class="actions"><button data-close>취소</button><button id="removeBoard">판 삭제</button></div></div>`)
      $('#removeBoard').onclick=async()=>{
        const button=$('#removeBoard')
        button.disabled=true
        try{
          await new Promise((resolve,reject)=>{
            const tx=db.transaction('boards','readwrite')
            tx.objectStore('boards').delete(b.id)
            tx.oncomplete=resolve
            tx.onabort=()=>reject(tx.error)
          })
        }catch{
          button.disabled=false
          alert('판을 삭제하지 못했어요. 다시 시도해 주세요.')
          return
        }
        boards=boards.filter(other=>other.id!==b.id)
        try{
          localStorage.removeItem('opened-'+b.id)
          if(b.id===1)localStorage.removeItem('kuji-club-v1')
        }catch{}
        if(state===b){state=null;board.replaceChildren();$('#grades').replaceChildren()}
        popup.close()
        content.replaceChildren()
        manageBoards()
      }
    }
    section.append(row)
  }
  section.insertAdjacentHTML('beforeend','<h2>새 판 만들기</h2>')
}
