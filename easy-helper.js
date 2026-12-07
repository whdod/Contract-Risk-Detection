(()=>{'use strict';
const terms=[["등기부등본",["등기사항증명서"],"집의 주인이 누구인지, 집을 담보로 잡힌 권리나 압류 등이 있는지 확인할 수 있는 공식 기록이에요. 최신 기록을 확인하세요."],["근저당권",["근저당","담보권"],"집을 담보로 채무를 보장하기 위해 설정하는 권리예요. 집이 팔릴 때 다른 사람보다 먼저 돈을 받을 수 있는 경우가 있어요."],["채권최고액",[],"근저당권으로 담보하는 채권의 최고 금액이에요. 집주인이 현재 갚아야 할 실제 빚과는 다를 수 있어요."],["선순위",["선순위 권리","선순위 채권"],"집이 팔렸을 때 내 보증금보다 먼저 돈을 받을 수 있는 권리의 순서를 말해요. 실제 순위는 각 권리의 조건을 확인해야 해요."],["선순위 임차보증금",["선순위 보증금"],"나보다 우선하여 반환받을 권리가 있는 다른 세입자의 보증금이에요. 집의 종류와 실제 권리 순위를 함께 확인해야 해요."],["대항력",[],"집주인이 바뀌어도 임대차 관계를 새 주인에게 주장할 수 있는 힘을 말해요. 주택 인도와 주민등록 등 법에서 정한 요건이 중요해요."],["우선변제권",[],"집이 경매 등으로 팔릴 때 법에서 정한 요건과 순위에 따라 보증금을 다른 채권자보다 먼저 받을 수 있는 권리예요."],["확정일자",[],"계약서가 특정 날짜에 존재했다는 것을 확인받는 절차예요. 다른 요건과 함께 보증금 보호에 중요해요."],["전입신고",[],"이사한 주소를 주민등록에 반영하는 신고예요. 임차인의 권리 보호에도 중요한 절차예요."],["말소",["담보권 말소"],"등기부등본에 기록된 권리를 지우는 절차예요. 빚을 갚았다는 말과 실제 등기 말소는 구분해서 확인하세요."],["말소기준권리",[],"경매에서 어떤 권리가 남거나 없어지는지 판단할 때 기준으로 검토하는 권리예요. 실제 적용은 등기와 권리 관계에 따라 달라져요."],["압류",[],"채무를 받기 위해 재산의 처분 등을 제한하는 절차예요. 기록이 있다고 무조건 경매가 진행된다는 뜻은 아니에요."],["가압류",[],"나중에 돈을 받을 권리를 확보하기 위해 재산을 임시로 묶어 두는 절차예요."],["경매",["경매개시결정"],"채무를 갚기 위해 법원 절차 등을 통해 집을 팔 수 있는 과정이에요. 판매 대금은 정해진 순서에 따라 지급돼요."],["신탁",["신탁된 집"],"재산을 신탁회사 등 수탁자에게 맡겨 관리하거나 처분하도록 하는 관계예요. 누가 임대차 계약을 맺을 권한이 있는지 별도 확인해야 해요."],["공동소유",[],"집의 소유자가 여러 명인 상태예요. 계약 권한이 누구에게 있는지 확인해야 해요."],["위임장",[],"다른 사람에게 특정 일을 대신할 권한을 준다는 문서예요. 계약과 보증금 수령 권한까지 있는지 확인하세요."],["건축물대장",[],"건물의 용도, 면적, 위반건축물 표시 등을 확인할 수 있는 공식 기록이에요."],["위반건축물",["위반 건축물"],"허가나 관련 기준에 어긋난 건축 상태가 확인된 건물을 말해요. 주거·대출·보증에 미칠 영향을 확인하세요."],["반환보증",["전세보증금 반환보증","보증금 반환보증"],"집주인이 보증금을 반환하지 못할 때 보증 조건을 충족하면 보증기관의 도움을 받을 수 있는 제도예요."],["체납",["미납 세금","밀린 세금"],"정해진 납부일까지 세금을 내지 않은 상태예요. 세금의 종류와 시기에 따라 보증금 회수에 영향을 줄 수 있어요."],["납세증명서",[],"발급 시점의 세금 체납 상태를 확인하는 데 쓰이는 공식 서류예요. 확인 범위와 발급 조건은 기관에 문의하세요."],["실거래가",[],"실제로 거래되어 신고된 가격이에요. 광고에 올라온 희망 가격과는 다를 수 있어요."],["다가구주택",[],"한 건물에 여러 가구가 살 수 있는 주택 유형이에요. 다른 세입자의 보증금과 권리 순위를 함께 확인하는 것이 중요해요."],["전입세대",["전입세대 확인"],"해당 주소에 주민등록한 세대를 확인하는 자료와 관련된 표현이에요. 열람 요건은 주민센터에 문의하세요."],["보증금",[],"계약할 때 맡기는 돈이에요. 계약이 끝날 때 반환받되 미납금이나 정당한 공제 등을 두고 분쟁이 생길 수 있어요."],["계약금",[],"계약을 체결하면서 먼저 지급하는 돈이에요. 계약 종료 시 반환 여부는 합의와 적용 조건에 따라 달라져요."],["중도금",[],"계약금과 잔금 사이에 지급하는 돈이에요. 중도금이 없는 계약도 있어요."],["잔금",[],"이미 지급한 돈을 빼고 마지막으로 내는 금액이에요."],["임대인",["집주인"],"집을 빌려주는 사람을 말해요. 소유자와 계약 권한이 있는 사람이 반드시 같은 경우만 있는 것은 아니에요."],["임차인",["세입자"],"집을 빌려 사용하는 사람이에요."],["특약",["특약사항"],"기본 계약 내용에 당사자들이 추가로 약속한 조건이에요. 모든 특약이 법적으로 유효한 것은 아니에요."],["원상회복",["원상복구"],"집을 돌려줄 때 합의하거나 법적으로 부담해야 하는 범위에서 원래 상태로 복구하는 일이에요."],["자연 마모",["자연마모","자연 노후","노후화"],"시간이 지나거나 정상적으로 사용하면서 자연스럽게 낡는 현상이에요. 수리 책임은 실제 상황과 계약 조건에 따라 달라져요."],["귀책",["임차인 귀책"],"어떤 문제가 누구의 잘못이나 책임 때문에 발생했는지를 말해요."],["공제",[],"돌려줄 돈에서 일정 금액을 빼는 일이에요. 어떤 비용을 뺄 수 있는지와 증빙을 확인하세요."],["위약금",[],"계약을 어겼을 때 지급하기로 한 돈이에요. 실제 부담 여부는 계약 내용과 적용 법률에 따라 달라져요."],["중도 해지",["중도해지"],"약속한 계약기간이 끝나기 전에 계약을 종료하는 일이에요."],["계약 갱신",["갱신 요구","계약 연장"],"계약기간이 끝날 때 계약을 이어가는 일이에요. 갱신 요구권의 적용 요건과 예외가 있어요."],["일할 정산",[],"한 달 전체 금액을 실제 사용한 날짜 수에 맞춰 나누어 계산하는 방식이에요."],["하자",["기존 하자"],"집이나 시설에 이미 있는 고장, 손상 또는 문제가 있는 상태를 뜻해요."],["권리관계",[],"집의 소유권, 담보, 압류처럼 집에 관한 여러 사람의 권리와 순서를 뜻해요."],["개인정보 마스킹",["마스킹","가림 처리"],"이름·연락처 등 민감한 정보를 읽을 수 없도록 가리는 작업이에요. 자동 탐지는 놓치는 부분이 있을 수 있어요."],["OCR",["문서 인식"],"사진에 있는 글자를 컴퓨터가 편집할 수 있는 텍스트로 바꾸는 기술이에요. 글자가 흐리면 틀릴 수 있어요."],["교차 검증",[],"서로 관련된 값이 맞는지 비교하는 일이에요. 예를 들어 계약금과 잔금의 합계를 보증금과 비교해요."]];
const inlineTerms=terms.flatMap(([title,aliases,body])=>[title,...aliases].filter(word=>!new Set(["보증금","계약금","임차인","임대인","집주인","세입자","문서 인식","가림 처리","계약 연장","밀린 세금","잔금"]).has(word)).map(word=>({word,title,body}))).sort((a,b)=>b.word.length-a.word.length);
function splitTerms(value,entries){
 const out=[];let cursor=0;
 while(cursor<value.length){
  let best=null,pos=value.length;
  for(const entry of entries){const i=value.indexOf(entry.word,cursor);if(i!==-1&&(i<pos||(i===pos&&entry.word.length>(best?.word.length||0)))){best=entry;pos=i;}}
  if(!best){out.push({text:value.slice(cursor)});break;}
  if(pos>cursor)out.push({text:value.slice(cursor,pos)});
  out.push({text:best.word,entry:best});cursor=pos+best.word.length;
 }
 return out;
}

function placeTooltip(anchor,viewport,box){
 const gap=8,pad=12,minLeft=viewport.left+pad,maxLeft=Math.max(minLeft,viewport.left+viewport.width-pad-box.width),minTop=viewport.top+pad,maxTop=Math.max(minTop,viewport.top+viewport.height-pad-box.height);
 const left=Math.min(maxLeft,Math.max(minLeft,anchor.left+anchor.width/2-box.width/2));
 const below=anchor.bottom+gap,above=anchor.top-gap-box.height;
 const top=below+box.height<=viewport.top+viewport.height-pad?below:above>=minTop?above:Math.min(maxTop,Math.max(minTop,below));
 return {left,top};
}
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const popup=make('div','easy-help-popover');popup.id='easy-term-explanation';popup.hidden=true;popup.setAttribute('role','region');popup.setAttribute('aria-labelledby','easy-term-title');
const header=make('div','easy-help-header'),heading=make('h2',''),close=make('button','easy-help-close','×');heading.id='easy-term-title';close.type='button';close.setAttribute('aria-label','설명 닫기');header.append(heading,close);
const body=make('p','easy-help-text');body.setAttribute('aria-live','polite');popup.append(header,body);document.body.append(popup);
let anchor=null,frame=0;
function hide(restoreFocus=false){
 const old=anchor;anchor=null;popup.hidden=true;if(old){old.setAttribute('aria-expanded','false');if(restoreFocus&&old.isConnected&&old.getClientRects().length)old.focus({preventScroll:true});}
}
function reposition(){
 if(!anchor||popup.hidden)return;
 if(!anchor.isConnected||!anchor.getClientRects().length){hide();return;}
 const vv=window.visualViewport,v={left:vv?.offsetLeft||0,top:vv?.offsetTop||0,width:vv?.width||document.documentElement.clientWidth,height:vv?.height||window.innerHeight},r=anchor.getBoundingClientRect();
 if(r.bottom<v.top||r.top>v.top+v.height||r.right<v.left||r.left>v.left+v.width){hide();return;}
 popup.style.width=Math.min(320,Math.max(0,v.width-24))+'px';popup.style.maxHeight=Math.max(0,v.height-24)+'px';
 const rect=popup.getBoundingClientRect(),pos=placeTooltip(r,v,{width:rect.width,height:rect.height});popup.style.left=pos.left+'px';popup.style.top=pos.top+'px';
}
function schedulePosition(){if(frame||popup.hidden)return;frame=requestAnimationFrame(()=>{frame=0;reposition();});}
function show(entry,trigger,keyboard){
 if(anchor===trigger&&!popup.hidden){hide(keyboard);return;}
 if(anchor)anchor.setAttribute('aria-expanded','false');anchor=trigger;anchor.setAttribute('aria-expanded','true');heading.textContent=entry.title;body.textContent=entry.body;popup.hidden=false;reposition();if(keyboard&&!popup.hidden)close.focus({preventScroll:true});
}
close.onclick=()=>hide(true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!popup.hidden){e.preventDefault();hide(true);}});
window.addEventListener('scroll',schedulePosition,{passive:true,capture:true});window.addEventListener('resize',schedulePosition,{passive:true});window.visualViewport?.addEventListener('resize',schedulePosition,{passive:true});window.visualViewport?.addEventListener('scroll',schedulePosition,{passive:true});
const skipInline='button,a,input,textarea,select,option,label,[contenteditable],canvas,svg,script,style,code,pre,dialog,.easy-term,[role="button"],[role="link"],[aria-hidden="true"]';
function annotatePublic(root){
 if(!root.isConnected)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(node){const p=node.parentElement;return p&&node.nodeValue.trim()&&!p.closest(skipInline)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
 const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
 for(const node of nodes){const chunks=splitTerms(node.nodeValue,inlineTerms);if(!chunks.some(p=>p.entry))continue;const frag=document.createDocumentFragment();
  for(const chunk of chunks){if(!chunk.entry){frag.append(document.createTextNode(chunk.text));continue;}
   const btn=make('button','easy-term',chunk.text);btn.type='button';btn.setAttribute('aria-label',chunk.text+' 쉽게 설명');btn.setAttribute('aria-controls',popup.id);btn.setAttribute('aria-expanded','false');
   btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();show(chunk.entry,btn,e.detail===0);});frag.append(btn);}
  node.replaceWith(frag);
 }
}
for(const root of document.querySelectorAll('[data-easy-public]')){annotatePublic(root);const observer=new MutationObserver(records=>{if(records.some(r=>r.type==='characterData'||[...r.addedNodes].some(n=>n.nodeType===Node.TEXT_NODE||n.nodeType===Node.ELEMENT_NODE&&!n.matches('.easy-term'))))annotatePublic(root);if(anchor)schedulePosition();});observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});}
})();