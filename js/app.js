
(function(){
  "use strict";

          var currentEngine = localStorage.getItem(ENGINE_KEY) || "bing";
  if(!ENGINES.some(function(e){ return e.id === currentEngine; })) currentEngine = "bing";

  // 版本：full 全能版（启用内置特效）/ simple 简约版（不调用特效 JS）
  var currentMode = localStorage.getItem(MODE_KEY) || "full";
  if(currentMode !== "full" && currentMode !== "simple") currentMode = "full";

    // ---------- 目录数据：小工具 / 博文 / 其他 ----------
        function uid(){ return "l_" + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
  DEFAULT_LINKS = DEFAULT_LINKS.map(function(x){ return { id:uid(), name:x.name, url:x.url }; });

  function load(){
    try{
      var raw = localStorage.getItem(STORAGE_KEY);
      if(!raw){ return DEFAULT_LINKS.slice(); }
      var arr = JSON.parse(raw);
      if(!Array.isArray(arr)) return DEFAULT_LINKS.slice();
      var clean = arr.filter(function(x){ return x && x.name && x.url; })
        .map(function(x){ return { id:x.id || uid(), name:String(x.name), url:normalizeUrl(String(x.url)), hidden:!!x.hidden }; });
      return clean.filter(function(x){ return !x.hidden; }).concat(clean.filter(function(x){ return x.hidden; }));
    }catch(e){ return DEFAULT_LINKS.slice(); }
  }
  function save(list){
    // 稳定规整：主页链接在前、折叠链接在后，保留各组内相对顺序
    var vis = list.filter(function(x){ return !x.hidden; });
    var hid = list.filter(function(x){ return x.hidden; });
    var norm = vis.concat(hid);
    links = norm;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(norm));
  }

  var links = load();

  var grid = document.getElementById("linksGrid");
  var hiddenGrid = document.getElementById("hiddenGrid");
  var mask = document.getElementById("modalMask");
  var manageMask = document.getElementById("manageMask");
  var modalTitle = document.getElementById("modalTitle");
  var nameInput = document.getElementById("linkName");
  var urlInput = document.getElementById("linkUrl");
  var hiddenInput = document.getElementById("linkHidden");
  var searchForm = document.getElementById("searchForm");
  var editingId = null;

  // ---------- 自定义确认弹窗 ----------
  var confirmMask = document.getElementById("confirmMask");
  var confirmTitle = document.getElementById("confirmTitle");
  var confirmMsg = document.getElementById("confirmMsg");
  var confirmOk = document.getElementById("confirmOk");
  var confirmCallback = null;

  function openConfirm(opts){
    confirmTitle.textContent = opts.title || "操作确认";
    confirmMsg.innerHTML = opts.msg || "";
    confirmOk.textContent = opts.okText || "确定";
    confirmCallback = opts.onOk || null;
    confirmMask.classList.add("show"); document.body.classList.add("modal-open");
  }
  function closeConfirm(){
    confirmMask.classList.remove("show");
    // 若主弹窗或管理弹窗仍打开，保留主页滚动锁定
    if(!mask.classList.contains("show") && !manageMask.classList.contains("show")){
      document.body.classList.remove("modal-open");
    }
    confirmCallback = null;
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  // 首字母徽标：按名称哈希派生暖色系渐变（锦鲤橙/金/棕）
    function badgeColor(name){
    var h = 0;
    for(var i=0;i<name.length;i++) h = (h*31 + name.charCodeAt(i)) >>> 0;
    return BADGE_PALETTE[h % BADGE_PALETTE.length];
  }
  function badgeChar(name){
    var ch = (name || "").trim().charAt(0) || "?";
    return ch.toUpperCase();
  }
  // ---------- 引擎 ----------
  function renderEngines(){
    var group = document.getElementById("engineGroup");
    group.innerHTML = "";
    ENGINES.forEach(function(eng){
      var label = document.createElement("label");
      label.className = "engine-option";
      label.innerHTML =
        '<input type="radio" name="engine" value="' + eng.id + '"' + (eng.id === currentEngine ? " checked" : "") + '>' +
        '<span class="engine-chip"><span class="dot"></span>' + escapeHtml(eng.name) + "</span>";
      group.appendChild(label);
    });
    applyEngine();
    group.addEventListener("change", function(e){
      var v = e.target.value; if(!v) return;
      currentEngine = v; localStorage.setItem(ENGINE_KEY, v); applyEngine();
    });
  }
  function applyEngine(){
    var eng = ENGINES.find(function(x){ return x.id === currentEngine; });
    if(eng) searchForm.action = eng.action;
  }

  // ---------- 版本切换 ----------
  // 外链特效脚本地址：这些脚本“一加载就自动运行”，本身没有开关函数。
  // 只有全能版会加载它们，简约版不加载。把你的外部 .js 链接填进下面数组即可，每行一个。
    var fxLoaded = false;

  // 按地址动态插入 <script> 标签，浏览器加载后脚本自动开始运行；去重，不重复加载
  function loadExternalFX(){
    if(fxLoaded) return;
    FX_URLS.forEach(function(src){
      var s = document.createElement("script");
      s.src = src; s.async = true;
      document.head.appendChild(s);
    });
    fxLoaded = true;
  }

  // 按当前版本落地：① 高亮对应按钮；② 全能版才加载外链特效，简约版不加载
  function applyMode(){
    var sw = document.getElementById("modeSwitch");
    if(sw){
      Array.prototype.forEach.call(sw.querySelectorAll(".mode-btn"), function(b){
        b.classList.toggle("active", b.dataset.mode === currentMode);
      });
    }
    if(currentMode === "full"){
      loadExternalFX();
    }
  }

  // 点按钮切换版本。外链脚本是“加载即自动跑”、运行中途停不掉，
  // 所以切换后刷新一次页面，刷新时再按版本决定要不要加载特效。
  function bindMode(){
    var sw = document.getElementById("modeSwitch");
    if(!sw) return;
    sw.addEventListener("click", function(e){
      var btn = e.target.closest(".mode-btn"); if(!btn) return;
      if(btn.dataset.mode === currentMode) return;
      currentMode = btn.dataset.mode;
      localStorage.setItem(MODE_KEY, currentMode);
      location.reload();
    });
  }

  // ---------- 卡片（仅名称） ----------
  function makeCard(link, idx){
    var card = document.createElement("a");
    card.className = "link-card";
    card.href = link.url; card.target = "_blank"; card.rel = "noopener noreferrer";
    card.dataset.id = link.id;
    card.style.animationDelay = (idx * 60) + "ms";

    var colors = badgeColor(link.name);
    card.innerHTML =
      '<span class="sheen"></span>' +
      '<div class="card-top">' +
        '<span class="card-badge" style="background:linear-gradient(135deg,' + colors[0] + ',' + colors[1] + ')">' + escapeHtml(badgeChar(link.name)) + "</span>" +
        '<span class="card-name">' + escapeHtml(link.name) + "</span>" +
      "</div>" +
      '<div class="card-ops">' +
        '<button class="icon-btn" data-act="edit" title="修改" type="button">' +
          '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>' +
        "</button>" +
        '<button class="icon-btn danger" data-act="del" title="删除" type="button">' +
          '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>' +
        "</button>" +
      "</div>";

    card.querySelectorAll(".icon-btn").forEach(function(btn){
      btn.addEventListener("click", function(e){
        e.preventDefault(); e.stopPropagation();
        var act = btn.dataset.act;
        if(act === "edit") openModal(link.id);
        if(act === "del") removeLink(link.id);
      });
    });

    bindDrag(card, link.id);
    return card;
  }

  function render(){
    grid.innerHTML = "";
    hiddenGrid.innerHTML = "";
    var visible = links.filter(function(x){ return !x.hidden; });
    var hidden  = links.filter(function(x){ return x.hidden; });

    if(visible.length === 0){
      var empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "暂无主页快捷链接，点击「新增链接」或在管理排序中调整分组。";
      grid.appendChild(empty);
    }
    visible.forEach(function(link, idx){ grid.appendChild(makeCard(link, idx)); });

    var add = document.createElement("button");
    add.className = "link-card add-card";
    add.type = "button";
    add.innerHTML = '<span class="plus">+</span><span>新增链接</span>';
    add.addEventListener("click", function(){ openModal(null); });
    grid.appendChild(add);

    hidden.forEach(function(link, idx){ hiddenGrid.appendChild(makeCard(link, idx)); });
  }

  // ---------- 拖拽（Pointer Events，鼠标 + 触屏，全局监听避免捕获遮挡落点） ----------
  var drag = { active:false, id:null, ghost:null, startX:0, startY:0, offsetX:0, offsetY:0, sourceCard:null, moved:false };

  function bindDrag(card, id){
    card.addEventListener("pointerdown", function(e){
      if(e.target.closest(".icon-btn")) return;
      drag.active = true; drag.id = id; drag.sourceCard = card;
      drag.startX = e.clientX; drag.startY = e.clientY; drag.moved = false;
      e.preventDefault();
    });
  }

  document.addEventListener("pointermove", function(e){
    if(!drag.active) return;
    var dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if(!drag.moved && Math.hypot(dx,dy) > 6){
      drag.moved = true; makeGhost(drag.sourceCard); drag.sourceCard.classList.add("dragging");
    }
    if(drag.moved && drag.ghost){
      drag.ghost.style.left = (e.clientX - drag.offsetX) + "px";
      drag.ghost.style.top  = (e.clientY - drag.offsetY) + "px";
      var target = cardUnderPointer(e.clientX, e.clientY, drag.sourceCard);
      grid.querySelectorAll(".drag-over").forEach(function(n){ n.classList.remove("drag-over"); });
      if(target && target.dataset.id && target.dataset.id !== drag.id) target.classList.add("drag-over");
    }
  });

  function endDrag(e){
    if(!drag.active) return;
    if(drag.moved){
      var target = cardUnderPointer(e.clientX, e.clientY, drag.sourceCard);
      if(target && target.dataset.id && target.dataset.id !== drag.id) reorder(drag.id, target.dataset.id);
      removeGhost();
    }
    if(drag.sourceCard) drag.sourceCard.classList.remove("dragging");
    grid.querySelectorAll(".drag-over").forEach(function(n){ n.classList.remove("drag-over"); });
    drag.active = false; drag.id = null; drag.sourceCard = null; drag.moved = false;
  }
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  function makeGhost(card){
    var rect = card.getBoundingClientRect();
    drag.ghost = card.cloneNode(true);
    drag.ghost.classList.add("drag-ghost");
    drag.ghost.style.width = rect.width + "px";
    drag.ghost.style.height = rect.height + "px";
    drag.ghost.style.left = rect.left + "px";
    drag.ghost.style.top = rect.top + "px";
    drag.offsetX = rect.width/2; drag.offsetY = rect.height/2;
    document.body.appendChild(drag.ghost);
  }
  function removeGhost(){ if(drag.ghost){ drag.ghost.remove(); drag.ghost = null; } }
  function cardUnderPointer(x, y, exclude){
    var el = document.elementFromPoint(x, y);
    if(!el) return null;
    var card = el.closest(".link-card");
    return (!card || card === exclude || card.classList.contains("add-card")) ? null : card;
  }
  function reorder(dragId, targetId){
    var from = links.findIndex(function(x){ return x.id === dragId; });
    var to = links.findIndex(function(x){ return x.id === targetId; });
    if(from < 0 || to < 0) return;
    var moved = links.splice(from,1)[0];
    links.splice(to,0,moved);
    save(links); render();
  }

  var modalReturn = null; // 弹窗保存后返回的来源："manage" 回到管理弹窗，否则回主页

  // ---------- 弹窗 ----------
  function openModal(id, fromManage){
    editingId = id;
    modalReturn = fromManage ? "manage" : null;
    if(id){
      var link = links.find(function(x){ return x.id === id; });
      modalTitle.textContent = "修改链接"; nameInput.value = link.name; urlInput.value = link.url;
      hiddenInput.checked = !!link.hidden;
    }else{
      modalTitle.textContent = "新增链接"; nameInput.value = ""; urlInput.value = "";
      hiddenInput.checked = false;
    }
    mask.classList.add("show"); document.body.classList.add("modal-open"); nameInput.focus();
  }
  function closeModal(){
    mask.classList.remove("show");
    if(!confirmMask.classList.contains("show") && !manageMask.classList.contains("show")){
      document.body.classList.remove("modal-open");
    }
    editingId = null;
  }
  // 链接规范化：保留已有协议（http/https/file/mailto/tel/ftp/sms 等）与站内相对路径，
  // 仅对“裸域名/裸地址”补 https，避免把 file:// 误改成 http://file:///
  function normalizeUrl(u){
    u = String(u == null ? "" : u).trim();
    if(!u) return "";
    if(/^(https?|file|mailto|tel|ftp|sms|data|blob|javascript):/i.test(u)) return u;
    if(u[0] === "/" || u[0] === "#" || u[0] === ".") return u; // 站内相对 / 锚点 / 相对目录
    if(/^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$|\?|#)/.test(u)) return "https://" + u; // 裸域名补 https
    return "https://" + u;
  }
  // 校验可打开的链接：允许 http/https/file/相对路径/锚点/邮件/电话等
  function isValidUrl(u){
    if(!u) return false;
    if(/^(https?|file|mailto|tel|ftp|sms|data|blob):/i.test(u)) return true;
    if(u[0] === "/" || u[0] === "#" || u[0] === ".") return true;
    return /^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$|\?|#)/.test(u);
  }
  function saveModal(){
    var name = nameInput.value.trim();
    var url = normalizeUrl(urlInput.value);
    if(!name){ toast("请填写名称"); return; }
    if(!url){ toast("请填写链接地址"); return; }
    if(!isValidUrl(url)){ toast("链接格式不正确"); return; }
    var hidden = hiddenInput.checked;
    if(editingId){
      links = links.map(function(x){ return x.id === editingId ? { id:editingId, name:name, url:url, hidden:hidden } : x; });
    }else{
      links.push({ id:uid(), name:name, url:url, hidden:hidden });
    }
    save(links); render(); closeModal();
    var back = modalReturn; modalReturn = null;
    if(back === "manage"){ openManage(); }
    toast(editingId ? "已保存修改" : "已添加链接");
  }
  function removeLink(id){
    var link = links.find(function(x){ return x.id === id; });
    if(!link) return;
    openConfirm({
      title: "删除链接",
      msg: '确定删除「<strong>' + escapeHtml(link.name) + '</strong>」吗？此操作不可恢复。',
      okText: "删除",
      onOk: function(){
        links = links.filter(function(x){ return x.id !== id; });
        save(links); render(); renderManage(); toast("已删除");
      }
    });
  }

  // ---------- 管理排序弹窗 ----------
  var manageList = document.getElementById("manageList");

  function openManage(){ renderManage(); manageMask.classList.add("show"); document.body.classList.add("modal-open"); }
  function closeManage(){
    manageMask.classList.remove("show");
    if(!mask.classList.contains("show") && !confirmMask.classList.contains("show")){
      document.body.classList.remove("modal-open");
    }
  }

  function moveLink(id, dir){
    var i = links.findIndex(function(x){ return x.id === id; });
    if(i < 0) return;
    var isHidden = !!links[i].hidden;
    // 在同组（主页/折叠）内取元素及其在扁平数组中的下标
    var group = [];
    links.forEach(function(x, idx){ if(!!x.hidden === isHidden) group.push({ idx:idx, link:x }); });
    var k = group.findIndex(function(o){ return o.link.id === id; });
    var nk = k + dir;
    if(k < 0 || nk < 0 || nk >= group.length) return;
    var a = group[k].idx, b = group[nk].idx;
    var tmp = links[a]; links[a] = links[b]; links[b] = tmp;
    save(links); render(); renderManage();
  }
  function toggleHidden(id){
    links = links.map(function(x){ return x.id === id ? { id:x.id, name:x.name, url:x.url, hidden:!x.hidden } : x; });
    save(links); render(); renderManage();
  }

  function renderManage(){
    manageList.innerHTML = "";
    var visible = links.filter(function(x){ return !x.hidden; });
    var hidden  = links.filter(function(x){ return x.hidden; });

    if(links.length === 0){
      var empty = document.createElement("div");
      empty.className = "manage-empty";
      empty.textContent = "还没有链接，点击下方「新增链接」添加。";
      manageList.appendChild(empty);
      return;
    }

    function section(title, list, offset){
      var head = document.createElement("div");
      head.className = "manage-section";
      head.textContent = title + "（" + list.length + "）";
      manageList.appendChild(head);
      if(list.length === 0){
        var none = document.createElement("div");
        none.className = "manage-none";
        none.textContent = "暂无";
        manageList.appendChild(none);
        return;
      }
      list.forEach(function(link, i){
        var row = document.createElement("div");
        row.className = "manage-row" + (link.hidden ? " is-hidden" : "");
        row.dataset.id = link.id;
        var colors = badgeColor(link.name);
        row.innerHTML =
          '<span class="drag-handle" title="拖拽排序" aria-hidden="true">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>' +
          "</span>" +
          '<span class="card-badge" style="background:linear-gradient(135deg,' + colors[0] + ',' + colors[1] + ')">' + escapeHtml(badgeChar(link.name)) + "</span>" +
          '<span class="manage-meta">' +
            '<span class="manage-name">' + escapeHtml(link.name) + "</span>" +
            '<span class="manage-url">' + escapeHtml(link.url) + "</span>" +
          "</span>" +
          '<span class="manage-ops">' +
            '<button class="mini-btn" data-act="up" title="上移" type="button" ' + (i === 0 ? "disabled" : "") + ">" +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>' +
            "</button>" +
            '<button class="mini-btn" data-act="down" title="下移" type="button" ' + (i === list.length - 1 ? "disabled" : "") + ">" +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
            "</button>" +
            '<button class="mini-btn" data-act="hide" title="' + (link.hidden ? "移出折叠组" : "移入折叠组") + '" type="button">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                (link.hidden
                  ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/>'
                  : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>') +
              "</svg>" +
            "</button>" +
            '<button class="mini-btn" data-act="edit" title="修改" type="button">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>' +
            "</button>" +
            '<button class="mini-btn danger" data-act="del" title="删除" type="button">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path></svg>' +
            "</button>" +
          "</span>";

      row.querySelectorAll(".mini-btn").forEach(function(btn){
        btn.addEventListener("click", function(){
          var act = btn.dataset.act;
          if(act === "up") moveLink(link.id, -1);
          else if(act === "down") moveLink(link.id, 1);
          else if(act === "hide") toggleHidden(link.id);
          else if(act === "edit"){ closeManage(); openModal(link.id, true); }
          else if(act === "del") removeLink(link.id);
        });
      });

      bindManageDrag(row, link.id);
      manageList.appendChild(row);
      });
    }

    section("主页快捷链接", visible, 0);
    section("折叠快捷链接", hidden, visible.length);
  }

  // 管理弹窗内拖拽排序（Pointer Events，鼠标 + 触屏）
  var mDrag = { active:false, id:null, moved:false, startY:0, row:null, placeholder:null };
  function bindManageDrag(row, id){
    row.addEventListener("pointerdown", function(e){
      if(e.target.closest(".mini-btn")) return;
      mDrag.active = true; mDrag.id = id; mDrag.row = row; mDrag.moved = false; mDrag.startY = e.clientY;
      row.setPointerCapture && e.pointerType === "mouse" && row.setPointerCapture(e.pointerId);
    });
  }
  manageList.addEventListener("pointermove", function(e){
    if(!mDrag.active) return;
    if(!mDrag.moved && Math.abs(e.clientY - mDrag.startY) > 6){
      mDrag.moved = true; mDrag.row.classList.add("dragging");
    }
    if(!mDrag.moved) return;
    var rows = Array.prototype.slice.call(manageList.querySelectorAll(".manage-row:not(.dragging)"));
    var sameGroup = rows.filter(function(r){
      return r.classList.contains("is-hidden") === mDrag.row.classList.contains("is-hidden");
    });
    var over = sameGroup.find(function(r){
      var b = r.getBoundingClientRect();
      return e.clientY < b.top + b.height / 2;
    });
    if(over){ manageList.insertBefore(mDrag.row, over); }
    else if(sameGroup.length){ manageList.appendChild(sameGroup[sameGroup.length - 1]); }
  });
  function endManageDrag(){
    if(!mDrag.active) return;
    if(mDrag.moved){
      // 分别读取两组在 DOM 中的当前顺序，再按 主页组 -> 折叠组 拼接，保证不跨组
      var visibleOrder = [], hiddenOrder = [];
      Array.prototype.forEach.call(manageList.querySelectorAll(".manage-row"), function(r){
        var it = links.find(function(x){ return x.id === r.dataset.id; });
        if(!it) return;
        (it.hidden ? hiddenOrder : visibleOrder).push(it);
      });
      var next = visibleOrder.concat(hiddenOrder);
      links.forEach(function(x){ if(next.indexOf(x) === -1) next.push(x); });
      links = next; save(links); render(); renderManage();
    }
    if(mDrag.row) mDrag.row.classList.remove("dragging");
    mDrag.active = false; mDrag.id = null; mDrag.row = null; mDrag.moved = false;
  }
  manageList.addEventListener("pointerup", endManageDrag);
  manageList.addEventListener("pointercancel", endManageDrag);

  // ---------- 导出 / 导入 ----------
  function exportJSON(){
    var data = { version:1, exportedAt:new Date().toISOString(), links:links };
    var blob = new Blob([JSON.stringify(data,null,2)], { type:"application/json" });
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    var d = new Date(), pad = function(n){ return String(n).padStart(2,"0"); };
    var stamp = String(d.getFullYear()).slice(2) + pad(d.getMonth()+1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    a.href = url;
    a.download = "锦鲤未离主页快捷链接_" + stamp + ".json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast("已导出 " + links.length + " 条链接");
  }
  var fileInput = document.getElementById("fileInput");
  function importJSON(){ fileInput.click(); }
  fileInput.addEventListener("change", function(){
    var file = fileInput.files[0]; if(!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      try{
        var obj = JSON.parse(reader.result);
        var arr = Array.isArray(obj) ? obj : obj.links;
        if(!Array.isArray(arr)) throw new Error("格式错误");
        var clean = arr.filter(function(x){ return x && x.name && x.url; })
          .map(function(x){ return { id:uid(), name:String(x.name), url:normalizeUrl(String(x.url)), hidden:!!x.hidden }; });
        if(clean.length === 0) throw new Error("无有效链接");
        var existing = links.map(function(x){ return x.url; });
        clean.forEach(function(x){ if(existing.indexOf(x.url) === -1){ links.push(x); existing.push(x.url); } });
        save(links); render();
        toast("成功导入 " + clean.length + " 条链接");
      }catch(e){ toast("导入失败：文件格式不正确"); }
      fileInput.value = "";
    };
    reader.readAsText(file, "UTF-8");
  });

  // ---------- toast ----------
  var toastEl = document.getElementById("toast");
  var toastTimer = null;
  function toast(msg){
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toastEl.classList.remove("show"); }, 2000);
  }

  // ---------- 事件绑定 ----------
  searchForm.addEventListener("submit", function(e){
    var q = document.getElementById("searchInput").value.trim();
    if(!q){ e.preventDefault(); toast("请输入搜索关键词"); }
  });
  document.getElementById("addBtn").addEventListener("click", function(){ openModal(null); });
  document.getElementById("modalCancel").addEventListener("click", closeModal);
  document.getElementById("modalSave").addEventListener("click", saveModal);
  document.getElementById("manageBtn").addEventListener("click", openManage);
  document.getElementById("manageDone").addEventListener("click", closeManage);
  document.getElementById("manageAdd").addEventListener("click", function(){ closeManage(); openModal(null, true); });
  mask.addEventListener("click", function(e){ if(e.target === mask) closeModal(); });
  manageMask.addEventListener("click", function(e){ if(e.target === manageMask) closeManage(); });

  confirmOk.addEventListener("click", function(){
    var cb = confirmCallback; closeConfirm();
    if(cb) cb();
  });
  document.getElementById("confirmCancel").addEventListener("click", closeConfirm);
  confirmMask.addEventListener("click", function(e){ if(e.target === confirmMask) closeConfirm(); });

  document.addEventListener("keydown", function(e){
    if(e.key === "Escape"){ closeModal(); closeConfirm(); closeManage(); }
  });
  document.getElementById("exportBtn").addEventListener("click", exportJSON);
  document.getElementById("importBtn").addEventListener("click", importJSON);

  // ---------- 目录渲染：小工具 / 博文 / 其他（数组驱动） ----------
    function renderCatalog(){
    var CATALOG = window.CATALOG || { tools: [], posts: [] };
    var toolsBox = document.getElementById("toolsContainer");
    toolsBox.innerHTML = "";
    var extraIdx = 0;
    (CATALOG.tools || []).forEach(function(t, i){
      var li = document.createElement("li");
      if(i >= TOOLS_VISIBLE){
        li.classList.add("tool-extra");
        var row = Math.floor(extraIdx / 3), col = extraIdx % 3;
        li.classList.add("ex-row" + (row + 1), "ex-col" + (col + 1));
        extraIdx++;
      }
      var a = document.createElement("a");
      a.className = "tool-card"; a.href = t.href;
      a.innerHTML = '<span class="sheen"></span><span>' + escapeHtml("『" + t.name + "』") + "</span>";
      li.appendChild(a); toolsBox.appendChild(li);
    });

    var postsBox = document.getElementById("postsContainer");
    postsBox.innerHTML = "";
    (CATALOG.posts || []).forEach(function(p){
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = p.href; a.textContent = "『" + p.name + "』";
      li.appendChild(a); postsBox.appendChild(li);
    });

    var othersBox = document.getElementById("othersContainer");
    if(othersBox) othersBox.innerHTML = "";
  }

  // ---------- 分区折叠：标题点击整体收起/展开（默认展开） ----------
  function bindPanelToggle(panelId, titleId){
    var panel = document.getElementById(panelId);
    var title = document.getElementById(titleId);
    if(!panel || !title) return;
    title.addEventListener("click", function(){ panel.classList.toggle("collapsed"); });
    title.addEventListener("keydown", function(e){
      if(e.key === "Enter" || e.key === " "){ e.preventDefault(); panel.classList.toggle("collapsed"); }
    });
  }
  bindPanelToggle("toolsPanel", "toolsToggle");
  bindPanelToggle("linksPanel", "linksToggle");
  bindPanelToggle("postsPanel", "postsToggle");
  bindPanelToggle("othersPanel", "othersToggle");
  bindPanelToggle("hiddenGroup", "hiddenToggle");

  // ---------- 小工具：右侧标签展开/收起更多（悬浮层） ----------
  var toolsPanel = document.getElementById("toolsPanel");
  var moreToggle = document.getElementById("moreToggle");
  var moreText = moreToggle.querySelector(".more-text");
  function toggleTools(e){
    if(e) e.stopPropagation();
    var expanded = toolsPanel.classList.toggle("expanded");
    moreText.textContent = expanded ? "收起" : "显示更多";
  }
  moreToggle.addEventListener("click", toggleTools);
  moreToggle.addEventListener("keydown", function(e){
    if(e.key === "Enter" || e.key === " "){ e.preventDefault(); toggleTools(e); }
  });

  // ---------- 文号复制按钮（并入主脚本，复用 toast） ----------
  document.querySelectorAll(".copyButton").forEach(function(button){
    button.addEventListener("click", function(){
      var targetId = this.getAttribute("data-target");
      var snippet = document.getElementById(targetId);
      if(!snippet) return;
      var text = snippet.innerText;
      var btn = this;
      var done = function(){
        btn.textContent = "已复制"; btn.classList.add("copied");
        setTimeout(function(){ btn.textContent = "复制"; btn.classList.remove("copied"); }, 2000);
      };
      var fail = function(){
        btn.textContent = "复制失败";
        setTimeout(function(){ btn.textContent = "复制"; }, 2000);
      };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(done).catch(fail);
      }else{
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try{ document.execCommand("copy"); done(); }catch(e){ fail(); }
        document.body.removeChild(ta);
      }
    });
  });

  // ---------- 标题逐字 ----------
  function splitTitle(){
    var h = document.getElementById("brandTitle");
    var text = h.textContent;
    h.innerHTML = "";
    Array.prototype.forEach.call(text, function(ch){
      var s = document.createElement("span");
      s.className = "ch"; s.textContent = ch;
      h.appendChild(s);
    });
  }

  renderEngines();
  splitTitle();
  renderCatalog();
  render();
  bindMode();
  applyMode();
})();
