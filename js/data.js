/* ===== 模擬資料。正式版改由 Google Sheets 提供 ===== */
/* 示意插圖：僅為占位圖，可由上傳圖片取代 */
function art(kind){
  const svg = b => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">'+b+'</svg>');
  const bg = c => '<rect width="320" height="200" fill="'+c+'"/>';
  const cup = (x,y,s) => '<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 0h80l-6 70q-34 14-68 0z" fill="#D9B48C"/><ellipse cx="40" cy="0" rx="40" ry="9" fill="#A97F5B"/><path d="M80 14q28 4 4 38" fill="none" stroke="#D9B48C" stroke-width="10"/></g>';
  const leaf = (x,y,c) => '<path d="M'+x+' '+y+'q4 40 0 70" stroke="#6F7F55" stroke-width="3" fill="none"/>' + [0,72,144,216,288].map(a=>'<ellipse cx="'+x+'" cy="'+(y-13)+'" rx="7" ry="13" fill="'+c+'" transform="rotate('+a+' '+x+' '+y+')"/>').join('');
  return svg({
    pottery: bg('#8E6A52') + '<rect y="150" width="320" height="50" fill="#6E4F3D"/>' + cup(60,70,1.15) + cup(186,100,.85),
    paint: bg('#F4EFE4') + '<g fill="none" stroke-linecap="round" stroke-width="30" opacity=".75"><path d="M10 80Q90 20 190 50" stroke="#6E9BD1"/><path d="M40 140Q130 90 250 110" stroke="#E89A80"/><path d="M120 185q80-30 180-10" stroke="#E3C066"/></g><path d="M150 140L285 25" stroke="#6B4A33" stroke-width="12" stroke-linecap="round"/><path d="M150 140l-30 24" stroke="#205A96" stroke-width="16" stroke-linecap="round"/>',
    collage: bg('#B99E7C') + '<path d="M28 34h128v140H28z" fill="#F4ECDB" transform="rotate(-3 90 100)"/><path d="M162 30h128v140H162z" fill="#EFE5D0" transform="rotate(3 220 100)"/>' + leaf(75,80,'#E3A24F') + leaf(118,105,'#8D7BB0') + leaf(228,85,'#C9695A'),
    monster: bg('#9C7760') + '<ellipse cx="160" cy="178" rx="90" ry="12" fill="#7A5A46"/><path d="M110 176q-6-92 50-96 56 4 50 96z" fill="#DBC0A2"/><path d="M92 90q10-50 68-50t68 50q-68 22-136 0z" fill="#CBAB8B"/><circle cx="142" cy="112" r="6" fill="#3A2A20"/><circle cx="178" cy="112" r="6" fill="#3A2A20"/><path d="M152 128h16" stroke="#3A2A20" stroke-width="4"/>',
    sky: bg('#7E93C4') + '<rect y="100" width="320" height="100" fill="#C79BA8"/><rect y="150" width="320" height="50" fill="#EDB48C"/><g fill="#F7D9C4" opacity=".85"><ellipse cx="90" cy="112" rx="80" ry="18"/><ellipse cx="130" cy="94" rx="42" ry="22"/><ellipse cx="240" cy="70" rx="58" ry="12"/></g>'
  }[kind]);
}

function seed(){
  const T = (id,aid,start,end,dur,title,content,who,notes='') => ({id,aid,start,end,dur,title,content,who,notes,images:[],links:[]});
  const A = (id,title,summary,proposer,extra) => ({id,title,summary,proposer,year:2027,ice:'',iceImages:[],iceLinks:[],main:'',images:[],mainLinks:[],refNotes:'',refImages:[],links:[],cover:'',planned:false,held:false,order:0,month:'',date:'',location:'',...extra});
  return {
    me:'cc', year:2027,
    members:[{id:'ariel',name:'Ariel'},{id:'cc',name:'CC'},{id:'yv',name:'Yvette'}],
    dbs:[{year:2027,name:'2027 電卡索活動資料庫',sid:'示範-2027',active:true}],
    acts:[
      A('a1','陶藝','用陶土創作屬於自己的作品','cc',{planned:true,order:1,month:6,location:'示範陶藝教室',ice:'用一分鐘捏出「今天的心情」，讓旁邊的人猜。',main:'從手捏開始認識陶土。\n每個人做一件日常會用到的器物，最後在表面刻上自己的記號。',images:[art('pottery')],links:[{label:'參考：手捏陶基本技法（示範連結）',url:'https://example.com/pottery'}]}),
      A('a2','畫畫','一起完成一幅共同的畫作','yv',{planned:true,order:2,month:8,main:'每人先畫一小塊，再拼成一幅大畫。\n拼起來之後，一起決定要補上什麼。',images:[art('paint')]}),
      A('a3','書籍拼貼','用紙張與文字拼貼故事','ariel',{planned:true,order:3,main:'從舊書、雜誌裡挑出打動自己的句子和圖像，拼成一本小冊子。',images:[art('collage')]}),
      A('a4','陶土小怪獸','捏出一隻屬於自己的守護小怪獸','ariel',{ice:'替你的怪獸取名字，並說出牠最怕什麼。',main:'先畫草圖，再用陶土捏出立體的小怪獸。\n完成後替牠寫一張角色卡。',images:[art('monster'),art('pottery')]}),
      A('a5','交換畫布','在同一張畫布上接力創作','cc',{main:'每十分鐘換一次位置，接著前一個人的畫繼續畫。',images:[art('paint')]}),
      A('a6','','用顏色記錄當下的情緒','yv',{main:'挑三個顏色代表今天，調出屬於自己的色票。',images:[art('sky')]}),
      A('a7','夜間觀星速寫','看著天空，畫下想像中的星座','cc',{main:'在戶外速寫夜空，再替自己發現的星座命名。'})
    ],
    interests:{a1:{ariel:true},a2:{ariel:true,cc:true},a4:{cc:true},a5:{ariel:true,yv:true}},
    flow:[
      T('t1','a1','13:30','13:50',20,'入場與互動','簽到、換圍裙、自由聊天',['ariel']),
      T('t2','a1','13:50','14:00',10,'主持人開場','介紹今天的流程',['cc']),
      T('t3','a1','14:00','14:30',30,'破冰遊戲','心情捏捏猜',['yv'],'每人一小塊練習土'),
      T('t4','a1','14:30','15:30',60,'主活動','手捏器物',['ariel']),
      T('t5','a1','15:30','16:30',60,'交流與分享','輪流介紹作品',['ariel','cc','yv']),
      T('t6','a1','16:30','17:00',30,'收尾與大合照','',[]),
      T('u1','a2','','','','入場與互動','',[]),
      T('u2','a2','','',20,'破冰遊戲','',['yv']),
      T('u3','a2','','',90,'共同作畫','',['ariel','cc']),
      T('u4','a2','','','','作品分享','',[]),
      T('u5','a2','','',10,'大合照','',[])
    ],
    materials:[
      {id:'m1',aid:'a1',name:'陶土',qty:10,unit:'公斤',who:['ariel'],cost:1200,ready:false,notes:''},
      {id:'m2',aid:'a1',name:'圍裙',qty:12,unit:'件',who:['cc'],cost:600,ready:true,notes:'可向場地借用'},
      {id:'m3',aid:'a1',name:'雕塑工具組',qty:6,unit:'組',who:['yv'],cost:900,ready:false,notes:''}
    ]
  };
}
