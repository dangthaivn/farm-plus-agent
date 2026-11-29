/* Farm Plus Agent — giao diện & tương tác.
 * 6 thẻ: Văn phòng · Tổng quan · Cơ hội · Chờ duyệt · Phòng ban · Cài đặt.
 * Mọi thay đổi đều ghi vào DB (Firestore khi đã nối, localStorage ở chế độ demo). */
const App = (() => {
  const APP_VERSION = "v7";
  // Cờ báo app đã khởi động xong — form đăng nhập được gắn sớm (tránh gửi
  // mặc định khi app chưa khởi động xong) nhưng chỉ cho đăng nhập khi cờ này bật.
  let bootReady = false;
  const AGENT_STYLE = {
    "tram-truong": { icon: "🎯", color: "#0e6247" },
    "quet-bai": { icon: "🔍", color: "#0284c7" },
    "cham-diem": { icon: "⭐", color: "#b45309" },
    "soan-tra-loi": { icon: "💬", color: "#7c3aed" },
    "dang-bai": { icon: "📣", color: "#db2777" },
    "y-tuong": { icon: "💡", color: "#ca8a04" },
    "kho-gia": { icon: "📦", color: "#475569" },
    "cham-soc-cu": { icon: "💚", color: "#059669" },
  };
  const VERDICT_LABEL = { opportunity: "Cơ hội", watch: "Theo dõi", drop: "Loại" };
  const VERDICT_BADGE = { opportunity: "badge-green", watch: "badge-amber", drop: "badge-grey" };
  const STATUS_LABEL = { active: "Đang chạy", paused: "Tạm dừng", setup: "Chờ thiết lập" };
  const DRAFT_STATUS = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã từ chối", sent: "Đã gửi / đăng" };

  let currentView = "office";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.hidden = true; }, 2600);
  }
  function todayCount(list) {
    const t = DB.todayStr();
    return (list || []).filter((x) => String(x.createdAt || "").slice(0, 10) === t).length;
  }
  function agentByKey(key) { return DB.get().agents.find((a) => a.key === key); }
  function agentName(key) { const a = agentByKey(key); return a ? a.name : "Trạm trưởng"; }
  function agentStyle(key) { return AGENT_STYLE[key] || { icon: "🤖", color: "#0e6247" }; }

  // ---------- Điều hướng ----------
  function switchView(view) {
    currentView = view;
    document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== "view-" + view; });
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    document.querySelectorAll(".bnav-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    renderView(view);
    window.scrollTo({ top: 0 });
  }
  function renderView(view) {
    const fn = { office: renderOffice, overview: renderOverview, leads: renderLeads, approval: renderApproval, team: renderTeam, settings: renderSettings }[view];
    if (fn) fn();
    updateBadges();
  }
  function renderAll() { renderView(currentView); updateBadges(); }
  function updateBadges() {
    const db = DB.get();
    const openOpp = db.leads.filter((l) => l.verdict === "opportunity" && (l.status === "new" || l.status === "pending")).length;
    const pending = db.drafts.filter((d) => d.status === "pending").length;
    [["navLeadBadge", openOpp], ["bnavLeadBadge", openOpp]].forEach(([id, n]) => { const el = $(id); if (el) { el.hidden = !n; el.textContent = n; } });
    [["navDraftBadge", pending], ["bnavDraftBadge", pending]].forEach(([id, n]) => { const el = $(id); if (el) { el.hidden = !n; el.textContent = n; } });
    const pill = $("roomPill");
    if (pill) {
      const on = !!db.settings.roomOn;
      pill.textContent = on ? "● Phòng đang mở" : "● Phòng đang tắt";
      pill.classList.toggle("off", !on);
    }
  }

  // ---------- Văn phòng ----------
  function renderOffice() {
    const db = DB.get();
    const on = !!db.settings.roomOn;
    const activeAgents = db.agents.filter((a) => a.status === "active");
    const idleAgents = db.agents.filter((a) => a.status !== "active");
    const activeGroups = db.groups.filter((g) => g.active).length;
    // Vị trí ngồi trong cảnh văn phòng 3D: bàn làm việc bên trái, góc cà phê bên phải.
    const deskSlots = [[10, 28], [24, 24], [38, 30], [52, 26], [12, 62], [26, 66], [40, 62], [54, 68]];
    const coffeeSlots = [[69, 46], [81, 46], [93, 46], [69, 66], [81, 66], [93, 66], [69, 86], [81, 86]];
    const chip = (a, slot) => {
      const st = agentStyle(a.key);
      const cls = a.status === "active" ? "working" : a.status === "paused" ? "paused" : "";
      const note = a.status === "active" ? "Đang làm việc" : a.status === "paused" ? "Tạm dừng" : "Chờ việc · ☕";
      return `<button type="button" class="scene-agent ${cls}" style="left:${slot[0]}%;top:${slot[1]}%" onclick="App.agentInfo('${a.key}')" title="${esc(a.name)} — ${esc(a.role)}">
        <span class="sa-ico">${st.icon}</span>${esc(a.name)}<span class="sa-dot"></span><small>${note}</small></button>`;
    };
    const h = new Date().getHours();
    const greet = h < 11 ? "Chào buổi sáng" : h < 13 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
    $("view-office").innerHTML = `
      <div class="master-bar">
        <div class="mb-text">
          <h2>${greet}, Sếp 👋</h2>
          <p>${on ? `Phòng đang mở — ${activeAgents.length}/${db.agents.length} agent đang chạy · ${activeGroups}/${db.groups.length} nhóm đang quét.` : "Phòng đang tắt — mọi agent đã dừng. Bật công tắc để phòng làm việc trở lại."}</p>
        </div>
        <label class="switch" title="Bật / tắt cả phòng">
          <input type="checkbox" ${on ? "checked" : ""} onchange="App.toggleRoom(this.checked)" aria-label="Bật tắt cả phòng">
          <span class="slider"></span>
        </label>
      </div>

      <div class="office-scene ${on ? "" : "off"}">
        <span class="scene-label desks">🪑 Khu làm việc — ${activeAgents.length} người</span>
        <span class="scene-label coffee">☕ Góc cà phê — ${idleAgents.length} người</span>
        ${activeAgents.map((a, i) => chip(a, deskSlots[i % deskSlots.length])).join("")}
        ${idleAgents.map((a, i) => chip(a, coffeeSlots[i % coffeeSlots.length])).join("")}
        ${on ? "" : `<div class="scene-off">🔒 Phòng đang tắt — mọi người đang nghỉ.<br>Bật công tắc tổng để cả phòng làm việc trở lại.</div>`}
      </div>

      <div class="card">
        <div class="card-head"><h3>👥 Ai đang trong phòng</h3><span class="muted">${activeAgents.length} đang chạy</span></div>
        <div class="staff-grid">
          ${db.agents.map((a) => {
            const st = agentStyle(a.key);
            const dotCls = a.status === "active" ? "on" : a.status === "paused" ? "paused" : "setup";
            return `<div class="staff-card">
              <div class="staff-top">
                <span class="avatar" style="background:${st.color}1f">${st.icon}</span>
                <div><b>${esc(a.name)}</b><div class="role">${esc(a.role)}</div></div>
              </div>
              <div class="staff-desc">${esc(a.description)}</div>
              <div class="staff-meta"><span>📅 ${esc(a.schedule)}</span><span>📡 ${esc(a.channels)}</span>${a.lastTask ? `<span>🕒 ${esc(a.lastTask)}</span>` : ""}</div>
              <div class="staff-foot">
                <span class="status-dot ${dotCls}"><i></i>${STATUS_LABEL[a.status] || a.status}</span>
                <label class="switch" title="Bật / tạm dừng ${esc(a.name)}">
                  <input type="checkbox" ${a.status === "active" ? "checked" : ""} onchange="App.toggleAgent('${a.key}', this.checked)" aria-label="Bật tạm dừng ${esc(a.name)}">
                  <span class="slider"></span>
                </label>
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><h3>🔔 Bảng thông báo</h3><span class="muted">Cập nhật ${esc(DB.fmtDate(new Date().toISOString()))}</span></div>
          <div class="notif-list">${notificationsHtml(db)}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>💬 Trao đổi với Trạm trưởng</h3></div>
          <div class="chat-box">
            <div class="chat-list" id="chatList">${messagesHtml(db.messages)}</div>
            <form class="chat-form" onsubmit="App.sendMessage(event)">
              <input id="chatInput" type="text" placeholder="Nhắn chỉ đạo cho Trạm trưởng…" autocomplete="off">
              <button class="btn btn-primary" type="submit">Gửi</button>
            </form>
            <p class="sub">Trạm trưởng trả lời ngay bằng bản tin nhanh từ dữ liệu trong app. Tin nhắn lưu trong app — Sen đọc khi kiểm tra.</p>
          </div>
        </div>
      </div>`;
    const cl = $("chatList");
    if (cl) cl.scrollTop = cl.scrollHeight;
  }
  function activityHtml(list) {
    if (!list.length) return `<div class="empty"><b>Chưa có hoạt động nào</b>Khi phòng bắt đầu làm việc, mọi việc sẽ hiện ở đây theo thời gian.</div>`;
    return `<div class="timeline">${list.map((a) => `
      <div class="tl-row"><span class="tl-dot"></span>
        <div class="tl-body"><div class="tl-msg"><b>${esc(agentName(a.agentKey))}</b> — ${esc(a.message)}</div>
        <div class="tl-time">${esc(DB.fmtDate(a.createdAt))}</div></div>
      </div>`).join("")}</div>`;
  }
  function messagesHtml(list) {
    if (!list.length) return `<div class="empty"><b>Chưa có tin nhắn nào</b>Sếp nhắn chỉ đạo ở đây, Trạm trưởng sẽ trả lời trong khung này.</div>`;
    return list.map((m) => `<div class="msg ${m.from === "boss" ? "boss" : "manager"}">${esc(m.text)}<span class="msg-time">${esc(DB.fmtDate(m.createdAt))}</span></div>`).join("");
  }

  // Bảng thông báo: mọi con số quan trọng của phòng, gom một chỗ.
  function notificationsHtml(db) {
    const on = !!db.settings.roomOn;
    const activeAgents = db.agents.filter((a) => a.status === "active").length;
    const activeGroups = db.groups.filter((g) => g.active).length;
    const newLeads = db.leads.filter((l) => l.status === "new").length;
    const opps = db.leads.filter((l) => l.verdict === "opportunity" && (l.status === "new" || l.status === "pending")).length;
    const pending = db.drafts.filter((d) => d.status === "pending").length;
    const todayAct = db.activity.filter((a) => String(a.createdAt || "").slice(0, 10) === DB.todayStr()).length;
    const setupCount = db.agents.filter((a) => a.status === "setup").length;
    const rows = [];
    rows.push({ icon: on ? "🟢" : "🔴", cls: "", html: `<b>Phòng ${on ? "đang mở" : "đang tắt"}</b> — ${activeAgents}/${db.agents.length} agent đang chạy · ${activeGroups}/${db.groups.length} nhóm đang quét.` });
    if (opps) rows.push({ icon: "🎯", cls: "alert", html: `<b>${opps} cơ hội mua hàng</b> đang chờ Sếp xem (${newLeads} bài mới).` });
    if (pending) rows.push({ icon: "✅", cls: "alert", html: `<b>${pending} bản nháp</b> đang chờ Sếp duyệt trước khi gửi/đăng.` });
    if (!activeGroups) rows.push({ icon: "👥", cls: "warn", html: `<b>Chưa bật nhóm quét nào</b> — vào Cài đặt bật nhóm để agent Quét bài bắt đầu tìm khách.` });
    if (setupCount) rows.push({ icon: "🛠️", cls: "warn", html: `<b>${setupCount} agent đang chờ thiết lập</b> — bật công tắc ở từng người để họ bắt đầu làm việc.` });
    if (db.settings.dailyReplyLimit == null) rows.push({ icon: "💬", cls: "", html: `Chưa đặt <b>giới hạn trả lời mỗi ngày</b> — vào Cài đặt để chốt.` });
    if (!db.settings.postSlots) rows.push({ icon: "🕒", cls: "", html: `Chưa đặt <b>khung giờ đăng bài</b> — vào Cài đặt để chốt.` });
    rows.push({ icon: "⚡", cls: "", html: `Hôm nay đã có <b>${todayAct} hoạt động</b> trong phòng.` });
    db.activity.slice(0, 3).forEach((a) => rows.push({ icon: "🗒️", cls: "", html: `<b>${esc(agentName(a.agentKey))}</b> — ${esc(a.message)} <span class="n-sub">${esc(DB.fmtDate(a.createdAt))}</span>` }));
    return rows.map((r) => `<div class="notif-row ${r.cls}"><span class="n-ico">${r.icon}</span><div>${r.html}</div></div>`).join("");
  }
  function agentInfo(key) {
    const a = agentByKey(key);
    if (!a) return;
    const st = a.status === "active" ? "đang làm việc" : a.status === "paused" ? "đang tạm dừng" : "đang chờ việc — ra góc cà phê ☕";
    toast(`${a.name} (${a.role}) ${st}. Lịch: ${a.schedule}.`);
  }
  async function toggleRoom(on) {
    const db = DB.get();
    db.settings.roomOn = on;
    await DB.put("settings", db.settings);
    for (const a of db.agents) {
      a.status = on ? "active" : "paused";
      await DB.put("agents", a);
    }
    DB.logActivity("tram-truong", on ? "Sếp bật công tắc tổng — cả phòng bắt đầu làm việc." : "Sếp tắt công tắc tổng — cả phòng tạm dừng.");
    toast(on ? "Đã bật cả phòng — các agent bắt đầu làm việc." : "Đã tắt cả phòng — mọi agent đã dừng.");
    renderAll();
  }
  async function toggleAgent(key, on) {
    const a = agentByKey(key);
    if (!a) return;
    a.status = on ? "active" : "paused";
    await DB.put("agents", a);
    DB.logActivity(key, on ? `Sếp bật agent ${a.name}.` : `Sếp tạm dừng agent ${a.name}.`);
    toast(on ? `Đã bật ${a.name}.` : `Đã tạm dừng ${a.name}.`);
    renderAll();
  }
  async function sendMessage(e) {
    e.preventDefault();
    const input = $("chatInput");
    const text = (input.value || "").trim();
    if (!text) return;
    await DB.put("messages", { id: DB.uid("msg"), from: "boss", text, createdAt: new Date().toISOString() });
    input.value = "";
    // Trạm trưởng trả lời ngay bằng bản tin nhanh từ dữ liệu thật trong app.
    const db = DB.get();
    const opps = db.leads.filter((l) => l.verdict === "opportunity" && (l.status === "new" || l.status === "pending")).length;
    const pending = db.drafts.filter((d) => d.status === "pending").length;
    const activeGroups = db.groups.filter((g) => g.active).length;
    const activeAgents = db.agents.filter((a) => a.status === "active").length;
    const reply = `Đã nhận chỉ đạo của Sếp. Báo cáo nhanh: ${activeAgents}/${db.agents.length} agent đang chạy, ${activeGroups}/${db.groups.length} nhóm đang quét, ${opps} cơ hội và ${pending} bản nháp đang chờ duyệt.`;
    await DB.put("messages", { id: DB.uid("msg"), from: "manager", text: reply, createdAt: new Date().toISOString() });
    renderOffice();
    toast("Đã gửi cho Trạm trưởng.");
  }

  // ---------- Tổng quan ----------
  function renderOverview() {
    const db = DB.get();
    const h = new Date().getHours();
    const greet = h < 11 ? "Chào buổi sáng" : h < 13 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
    const openOpp = db.leads.filter((l) => l.verdict === "opportunity" && (l.status === "new" || l.status === "pending"));
    const pending = db.drafts.filter((d) => d.status === "pending");
    const today = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
    const latestReport = db.reports.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    $("view-overview").innerHTML = `
      <div class="hero">
        <h2>${greet}, Sếp 👋</h2>
        <p>${today} · ${db.settings.roomOn ? "Phòng đang mở, các agent sẵn sàng làm việc." : "Phòng đang tắt — bật công tắc ở thẻ Văn phòng để bắt đầu."}</p>
        <div class="hero-status">
          <span class="chip">📍 ${esc(db.settings.storeAddress)}</span>
          <span class="chip">📞 ${esc(db.settings.storePhone)}</span>
          <span class="chip">🌐 ${esc(db.settings.storePage)}</span>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-card"><span class="stat-ico">🎯</span><b>${openOpp.length}</b><span>Cơ hội đang mở</span></div>
        <div class="stat-card"><span class="stat-ico">✅</span><b>${pending.length}</b><span>Bản nháp chờ duyệt</span></div>
        <div class="stat-card"><span class="stat-ico">🔍</span><b>${todayCount(db.leads)}</b><span>Bài đã gom hôm nay</span></div>
        <div class="stat-card"><span class="stat-ico">👥</span><b>${db.agents.filter((a) => a.status === "active").length}/${db.agents.length}</b><span>Agent đang chạy</span></div>
      </div>
      <div class="grid-2">
        <div class="card ${latestReport ? "report-card" : ""}">
          <div class="card-head"><h3>📋 Báo cáo ngày gần nhất</h3><button class="btn btn-sm" type="button" onclick="App.openReportModal()">Viết báo cáo hôm nay</button></div>
          ${latestReport ? `
            <p><b>Ngày ${esc(latestReport.date)}</b></p>
            <p class="sub" style="margin-top:6px">Đã quét <b>${latestReport.scanned || 0}</b> bài · <b>${latestReport.opportunities || 0}</b> cơ hội · đã trả lời <b>${latestReport.replied || 0}</b> tin/bài.</p>
            ${latestReport.note ? `<p style="margin-top:8px">${esc(latestReport.note)}</p>` : ""}`
            : `<div class="empty"><b>Chưa có báo cáo nào</b>Trạm trưởng sẽ gom báo cáo mỗi tối gửi Sếp.</div>`}
        </div>
        <div class="card">
          <div class="card-head"><h3>⚡ Nhật ký hoạt động</h3></div>
          ${activityHtml(db.activity.slice(0, 8))}
        </div>
      </div>`;
  }

  // ---------- Cơ hội ----------
  function scoreRing(total) {
    const pct = Math.max(0, Math.min(10, total)) / 10;
    const C = 2 * Math.PI * 30;
    const color = total >= 7 ? "#19875f" : total >= 4 ? "#f59e0b" : "#9ca3af";
    return `<svg class="score-ring" viewBox="0 0 74 74" role="img" aria-label="Điểm ${total}/10">
      <circle class="ring-bg" cx="37" cy="37" r="30"></circle>
      <circle class="ring-fg" cx="37" cy="37" r="30" stroke="${color}" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}"></circle>
      <text x="37" y="43" text-anchor="middle">${total}/10</text></svg>`;
  }
  function renderLeads() {
    const db = DB.get();
    const leads = db.leads.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    $("view-leads").innerHTML = `
      <div class="page-head"><div><h2>🎯 Cơ hội</h2><p>Bài quét được chấm 0–10 theo thang Farm Plus. Từ 7 điểm là cơ hội.</p></div></div>
      <div class="card">
        <h3>➕ Thêm bài quét tay</h3>
        <p class="sub">Dán bài thấy trong nhóm rồi chấm điểm — Sen và Sếp cùng dùng khi quét tay.</p>
        <form class="form-grid" style="margin-top:12px" onsubmit="App.addLead(event)">
          <div class="grid-2">
            <label>Nhóm / nguồn
              <select id="leadGroup">
                ${db.groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}
                <option value="">— Ngoài nhóm đã lưu —</option>
              </select>
            </label>
            <label>Người đăng <input id="leadAuthor" type="text" placeholder="Tên người đăng bài"></label>
          </div>
          <label>Link bài đăng <input id="leadUrl" type="text" placeholder="https://facebook.com/..." inputmode="url"></label>
          <label>Nội dung bài đăng <textarea id="leadContent" placeholder="Dán nội dung bài đăng vào đây…"></textarea></label>
          <div class="score-inputs">
            <label>Ý định mua (0–4)
              <select id="scoreIntent" onchange="App.previewScore()"><option value="0">0 — Chưa rõ</option><option value="1">1 — Hỏi thăm</option><option value="2">2 — Quan tâm</option><option value="3">3 — Muốn mua</option><option value="4">4 — Muốn mua ngay</option></select>
            </label>
            <label>Đúng mặt hàng (0–3)
              <select id="scoreProduct" onchange="App.previewScore()"><option value="0">0 — Không liên quan</option><option value="1">1 — Liên quan chung</option><option value="2">2 — Đúng nhóm hàng</option><option value="3">3 — Đúng trái cây / giỏ quà</option></select>
            </label>
            <label>Ở Huế / giao được (0–2)
              <select id="scoreLocation" onchange="App.previewScore()"><option value="0">0 — Không rõ / xa</option><option value="1">1 — Huế / lân cận</option><option value="2">2 — Ở Huế, giao được ngay</option></select>
            </label>
            <label>Có ngày cụ thể (0–1)
              <select id="scoreDate" onchange="App.previewScore()"><option value="0">0 — Không có ngày</option><option value="1">1 — Có ngày cần hàng</option></select>
            </label>
          </div>
          <div class="score-preview" id="scorePreview"></div>
          <button class="btn btn-primary" type="submit">Lưu bài &amp; chấm điểm</button>
        </form>
      </div>
      <div class="card">
        <div class="card-head"><h3>Danh sách bài đã gom (${leads.length})</h3></div>
        ${leads.length ? leads.map((l) => `
          <div class="lead-card" style="padding:14px 0;border-bottom:1px solid var(--line)">
            ${scoreRing(l.total)}
            <div>
              <div class="lead-title">${esc(l.author || "Bài đăng chưa rõ người đăng")}</div>
              <div class="lead-meta">${esc(l.groupName || "")} · ${esc(DB.fmtDate(l.createdAt))} · Ý định ${l.scoreIntent}/4 · Hàng ${l.scoreProduct}/3 · Huế ${l.scoreLocation}/2 · Ngày ${l.scoreDate}/1</div>
              <div><span class="badge ${VERDICT_BADGE[l.verdict]}">${VERDICT_LABEL[l.verdict] || l.verdict}</span> <span class="badge badge-grey">${l.status === "new" ? "Mới" : l.status === "pending" ? "Chờ duyệt" : l.status === "replied" ? "Đã trả lời" : l.status === "done" ? "Xong" : "Đã bỏ qua"}</span></div>
              <div class="lead-text">${esc(l.content)}</div>
              <div class="lead-actions">
                ${l.url ? `<a class="btn btn-sm" href="${esc(l.url)}" target="_blank" rel="noopener">Mở bài gốc ↗</a>` : ""}
                ${l.verdict === "opportunity" && (l.status === "new") ? `<button class="btn btn-primary btn-sm" type="button" onclick="App.openDraftModal('${l.id}')">✏️ Soạn nháp trả lời</button>` : ""}
                ${l.status === "new" ? `<button class="btn btn-sm" type="button" onclick="App.dismissLead('${l.id}')">Bỏ qua</button>` : ""}
                <button class="btn btn-danger btn-sm" type="button" onclick="App.deleteLead('${l.id}')">Xóa</button>
              </div>
            </div>
          </div>`).join("") : `<div class="empty"><b>Chưa có bài nào</b>Khi agent Quét bài làm việc, các bài có từ khóa sẽ hiện ở đây kèm điểm chấm.</div>`}
      </div>`;
    previewScore();
  }
  function previewScore() {
    const el = $("scorePreview");
    if (!el) return;
    const s = DB.scoreLead({
      intent: $("scoreIntent").value, product: $("scoreProduct").value,
      location: $("scoreLocation").value, date: $("scoreDate").value,
    });
    el.innerHTML = `${scoreRing(s.total)}<div><b>${s.total}/10 — ${VERDICT_LABEL[s.verdict]}</b><div class="sub">${s.verdict === "opportunity" ? "Đủ điểm làm cơ hội — nên trả lời sớm." : s.verdict === "watch" ? "Theo dõi thêm, chưa vội trả lời." : "Dưới 4 điểm — loại, không trả lời."}</div></div>`;
  }
  async function addLead(e) {
    e.preventDefault();
    const db = DB.get();
    const groupId = $("leadGroup").value;
    const group = db.groups.find((g) => g.id === groupId);
    const content = ($("leadContent").value || "").trim();
    if (!content) { toast("Nhập nội dung bài đăng trước đã."); return; }
    const s = DB.scoreLead({
      intent: $("scoreIntent").value, product: $("scoreProduct").value,
      location: $("scoreLocation").value, date: $("scoreDate").value,
    });
    const lead = {
      id: DB.uid("lead"), groupId: groupId || "", groupName: group ? group.name : "Ngoài nhóm đã lưu",
      author: ($("leadAuthor").value || "").trim(), url: ($("leadUrl").value || "").trim(),
      content, ...s, status: "new", createdAt: new Date().toISOString(),
    };
    await DB.put("leads", lead);
    DB.logActivity("quet-bai", `Gom 1 bài mới — chấm ${s.total}/10 (${VERDICT_LABEL[s.verdict]}).`);
    DB.logActivity("cham-diem", `Chấm bài của ${lead.author || "người đăng"}: ${s.total}/10.`);
    toast(`Đã lưu bài — ${s.total}/10, ${VERDICT_LABEL[s.verdict]}.`);
    renderLeads();
  }
  async function dismissLead(id) {
    const lead = DB.get().leads.find((l) => l.id === id);
    if (!lead) return;
    lead.status = "dismissed";
    await DB.put("leads", lead);
    renderLeads();
  }
  async function deleteLead(id) {
    if (!confirm("Xóa bài này khỏi danh sách?")) return;
    await DB.remove("leads", id);
    renderLeads();
  }

  // ---------- Chờ duyệt ----------
  function renderApproval() {
    const db = DB.get();
    const drafts = db.drafts.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const pending = drafts.filter((d) => d.status === "pending");
    $("view-approval").innerHTML = `
      <div class="page-head"><div><h2>✅ Chờ duyệt</h2><p>Không có câu trả lời hay bài đăng nào rời khỏi trạm khi chưa qua Sếp.</p></div><span class="badge ${pending.length ? "badge-amber" : "badge-green"}">${pending.length} đang chờ</span></div>
      ${drafts.length ? drafts.map((d) => `
        <div class="card">
          <div class="card-head"><h3>${esc(d.title || "Bản nháp")}</h3><span class="badge ${d.status === "pending" ? "badge-amber" : d.status === "approved" ? "badge-green" : d.status === "sent" ? "badge-green" : "badge-red"}">${DRAFT_STATUS[d.status] || d.status}</span></div>
          <p class="sub">Kênh: ${esc(d.channel || "—")} · ${esc(DB.fmtDate(d.createdAt))}${d.leadTitle ? ` · Trả lời: ${esc(d.leadTitle)}` : ""}</p>
          <div class="lead-text" style="margin-top:10px;white-space:pre-wrap">${esc(d.content)}</div>
          <div class="lead-actions">
            ${d.status === "pending" ? `
              <button class="btn btn-primary btn-sm" type="button" onclick="App.decideDraft('${d.id}','approved')">✔ Duyệt</button>
              <button class="btn btn-sm" type="button" onclick="App.openDraftModal('${d.leadId || ""}','${d.id}')">✏️ Sửa rồi duyệt</button>
              <button class="btn btn-danger btn-sm" type="button" onclick="App.decideDraft('${d.id}','rejected')">✖ Từ chối</button>` : ""}
            ${d.status === "approved" ? `<button class="btn btn-amber btn-sm" type="button" onclick="App.decideDraft('${d.id}','sent')">📤 Đánh dấu đã gửi / đăng</button>` : ""}
            <button class="btn btn-ghost btn-sm" type="button" onclick="App.deleteDraft('${d.id}')">Xóa</button>
          </div>
        </div>`).join("") : `<div class="card"><div class="empty"><b>Chưa có bản nháp nào</b>Khi agent Soạn &amp; Tư vấn viết xong câu trả lời, bản nháp sẽ chờ Sếp duyệt ở đây.</div></div>`}`;
  }
  async function decideDraft(id, status) {
    const db = DB.get();
    const d = db.drafts.find((x) => x.id === id);
    if (!d) return;
    d.status = status;
    await DB.put("drafts", d);
    if (status === "approved") DB.logActivity("soan-tra-loi", `Sếp đã duyệt 1 bản nháp (${d.channel || "chưa rõ kênh"}).`);
    if (status === "rejected") DB.logActivity("soan-tra-loi", "Sếp đã từ chối 1 bản nháp.");
    if (status === "sent") {
      DB.logActivity("dang-bai", "Sếp xác nhận 1 nội dung đã gửi / đăng.");
      if (d.leadId) {
        const lead = db.leads.find((l) => l.id === d.leadId);
        if (lead) { lead.status = "replied"; await DB.put("leads", lead); }
      }
    }
    toast(status === "approved" ? "Đã duyệt." : status === "rejected" ? "Đã từ chối." : "Đã đánh dấu đã gửi.");
    renderApproval();
  }
  async function deleteDraft(id) {
    if (!confirm("Xóa bản nháp này?")) return;
    await DB.remove("drafts", id);
    renderApproval();
  }

  // ---------- Phòng ban ----------
  function renderTeam() {
    const db = DB.get();
    $("view-team").innerHTML = `
      <div class="page-head"><div><h2>👥 Phòng ban</h2><p>Trạm trưởng + 7 agent — bật / tạm dừng từng người bằng công tắc.</p></div>
      <div><button class="btn btn-sm" type="button" onclick="App.bulkAgents(true)">Bật tất cả</button>
      <button class="btn btn-sm" type="button" onclick="App.bulkAgents(false)">Tạm dừng tất cả</button></div></div>
      <div class="staff-grid">
        ${db.agents.map((a) => {
          const st = agentStyle(a.key);
          const dotCls = a.status === "active" ? "on" : a.status === "paused" ? "paused" : "setup";
          return `<div class="staff-card">
            <div class="staff-top">
              <span class="avatar" style="background:${st.color}1f">${st.icon}</span>
              <div><b>${esc(a.name)}</b><div class="role">${esc(a.role)}</div></div>
            </div>
            <div class="staff-desc">${esc(a.description)}</div>
            <div class="staff-meta"><span>📅 ${esc(a.schedule)}</span><span>📡 ${esc(a.channels)}</span></div>
            <div class="staff-foot">
              <span class="status-dot ${dotCls}"><i></i>${STATUS_LABEL[a.status] || a.status}</span>
              <label class="switch" title="Bật / tạm dừng ${esc(a.name)}">
                <input type="checkbox" ${a.status === "active" ? "checked" : ""} onchange="App.toggleAgent('${a.key}', this.checked)" aria-label="Bật tạm dừng ${esc(a.name)}">
                <span class="slider"></span>
              </label>
            </div>
          </div>`;
        }).join("")}
      </div>
      <div class="card">
        <h3>📏 Thang chấm điểm Farm Plus</h3>
        <p class="sub">Ý định mua 0–4 · Đúng mặt hàng 0–3 · Ở Huế / giao được 0–2 · Có ngày cụ thể 0–1. Từ 7 điểm là cơ hội, 4–6 theo dõi, dưới 4 loại.</p>
      </div>`;
  }
  async function bulkAgents(on) {
    const db = DB.get();
    for (const a of db.agents) { a.status = on ? "active" : "paused"; await DB.put("agents", a); }
    DB.logActivity("tram-truong", on ? "Sếp bật tất cả agent." : "Sếp tạm dừng tất cả agent.");
    toast(on ? "Đã bật tất cả agent." : "Đã tạm dừng tất cả agent.");
    renderAll();
  }

  // ---------- Cài đặt ----------
  function renderSettings() {
    const db = DB.get();
    const s = db.settings;
    $("view-settings").innerHTML = `
      <div class="page-head"><div><h2>⚙️ Cài đặt</h2><p>Nhóm quét, giới hạn trả lời, khung giờ đăng bài và thông tin cửa hàng.</p></div></div>

      <div class="card">
        <h3>📡 Kênh đã kết nối</h3>
        <p class="sub">Các kênh này đang nối qua Sen — Sen dùng chúng để quét bài và trả lời, kết quả hiện trong app. App không tự đăng nhập hay giữ mật khẩu các kênh này.</p>
        <div style="margin-top:8px">
          <div class="channel-row"><span class="channel-ico">📘</span><div class="g-info"><div class="g-name">Fanpage Farm Plus</div><div class="g-notes">facebook.com/farmplusvn · Đã nối qua Sen</div></div><span class="badge badge-green">Đã nối</span></div>
          <div class="channel-row"><span class="channel-ico">👤</span><div class="g-info"><div class="g-name">Facebook cá nhân</div><div class="g-notes">Tài khoản của Sếp · Đã nối qua Sen — đọc nhóm, quét bài</div></div><span class="badge badge-green">Đã nối</span></div>
          <div class="channel-row"><span class="channel-ico">💬</span><div class="g-info"><div class="g-name">Zalo cửa hàng — Farm Plus</div><div class="g-notes">Đã đăng nhập Zalo Web ngày 29/11/2026 · Trả lời và chăm sóc khách qua tin nhắn</div></div><span class="badge badge-green">Đã nối</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>👥 Nhóm &amp; nguồn quét (${db.groups.filter((g) => g.active).length}/${db.groups.length} đang bật)</h3></div>
        <p class="sub">Bật nhóm nào thì agent Quét bài mới quét nhóm đó. Nhóm kín cần làm thành viên mới đọc được bài.</p>
        <div style="margin-top:6px">
          ${db.groups.slice().sort((a, b) => a.order - b.order).map((g) => `
            <div class="group-row">
              <div class="g-info">
                <div class="g-name"><a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.name)} ↗</a></div>
                <div class="g-notes">${esc(g.notes)}</div>
              </div>
              <label class="switch" title="Bật / tắt quét nhóm ${esc(g.name)}">
                <input type="checkbox" ${g.active ? "checked" : ""} onchange="App.toggleGroup('${g.id}', this.checked)" aria-label="Bật tắt quét nhóm ${esc(g.name)}">
                <span class="slider"></span>
              </label>
            </div>`).join("")}
        </div>
      </div>

      <div class="card">
        <h3>🎛️ Giới hạn &amp; lịch đăng</h3>
        <form class="form-grid" style="margin-top:12px" onsubmit="App.saveSettings(event)">
          <div class="grid-2">
            <label>Giới hạn trả lời mỗi ngày
              <input id="setReplyLimit" type="number" min="0" placeholder="Chưa chốt — để trống" value="${s.dailyReplyLimit == null ? "" : s.dailyReplyLimit}">
            </label>
            <label>Khung giờ đăng bài
              <input id="setPostSlots" type="text" placeholder="VD: 7:30, 12:00, 20:00" value="${esc(s.postSlots || "")}">
            </label>
          </div>
          <label>Từ khóa quét (cách nhau bằng dấu phẩy)
            <textarea id="setKeywords" rows="2">${esc(s.keywords || "")}</textarea>
          </label>
          <button class="btn btn-primary" type="submit">Lưu cài đặt</button>
        </form>
      </div>

      <div class="card">
        <h3>🏪 Thông tin cửa hàng</h3>
        <form class="form-grid" style="margin-top:12px" onsubmit="App.saveStore(event)">
          <div class="grid-2">
            <label>Tên cửa hàng <input id="setStoreName" type="text" value="${esc(s.storeName || "")}"></label>
            <label>Hotline <input id="setStorePhone" type="text" value="${esc(s.storePhone || "")}"></label>
          </div>
          <label>Địa chỉ <input id="setStoreAddress" type="text" value="${esc(s.storeAddress || "")}"></label>
          <label>Fanpage <input id="setStorePage" type="text" value="${esc(s.storePage || "")}"></label>
          <button class="btn btn-primary" type="submit">Lưu thông tin cửa hàng</button>
        </form>
      </div>

      <div class="card">
        <h3>🔐 Đổi mật khẩu đăng nhập</h3>
        <form class="form-grid" style="margin-top:12px" onsubmit="App.changePassword(event)">
          <label>Mật khẩu mới (từ 6 ký tự)
            <input id="newPass" type="password" autocomplete="new-password">
          </label>
          <button class="btn btn-primary" type="submit">Đổi mật khẩu</button>
        </form>
        <p class="sub" style="margin-top:10px">Phiên bản app: <b>${APP_VERSION}</b> · ${DB.isFirebase() ? "Đã nối Firebase." : "Chưa nối Firebase — đang chạy chế độ demo trên máy này."}</p>
        <div class="lead-actions">
          <button class="btn btn-outline btn-sm" type="button" onclick="App.checkUpdate()">⟳ Kiểm tra bản mới</button>
          <button class="btn btn-ghost btn-sm" type="button" onclick="App.logout()">Đăng xuất</button>
        </div>
      </div>`;
  }
  async function toggleGroup(id, on) {
    const g = DB.get().groups.find((x) => x.id === id);
    if (!g) return;
    g.active = on;
    await DB.put("groups", g);
    DB.logActivity("quet-bai", on ? `Sếp bật quét nhóm ${g.name}.` : `Sếp tắt quét nhóm ${g.name}.`);
    toast(on ? `Đã bật quét nhóm ${g.name}.` : `Đã tắt quét nhóm ${g.name}.`);
    renderAll();
  }
  async function saveSettings(e) {
    e.preventDefault();
    const db = DB.get();
    const limitRaw = ($("setReplyLimit").value || "").trim();
    db.settings.dailyReplyLimit = limitRaw === "" ? null : Math.max(0, parseInt(limitRaw, 10) || 0);
    db.settings.postSlots = ($("setPostSlots").value || "").trim();
    db.settings.keywords = ($("setKeywords").value || "").trim();
    await DB.put("settings", db.settings);
    DB.logActivity("tram-truong", "Sếp cập nhật giới hạn trả lời, khung giờ đăng bài và từ khóa quét.");
    toast("Đã lưu cài đặt.");
    renderSettings();
  }
  async function saveStore(e) {
    e.preventDefault();
    const db = DB.get();
    db.settings.storeName = ($("setStoreName").value || "").trim();
    db.settings.storePhone = ($("setStorePhone").value || "").trim();
    db.settings.storeAddress = ($("setStoreAddress").value || "").trim();
    db.settings.storePage = ($("setStorePage").value || "").trim();
    await DB.put("settings", db.settings);
    toast("Đã lưu thông tin cửa hàng.");
    renderSettings();
  }
  async function changePassword(e) {
    e.preventDefault();
    const np = ($("newPass").value || "").trim();
    const res = await Auth.setPassword(np);
    if (!res.ok) { toast(res.message || "Không đổi được mật khẩu."); return; }
    $("newPass").value = "";
    toast("Đã đổi mật khẩu.");
  }

  // ---------- Modal ----------
  function openModal(html) {
    $("modalRoot").innerHTML = `<div class="modal-back" onclick="if(event.target===this)App.closeModal()"><div class="modal" role="dialog">${html}</div></div>`;
  }
  function closeModal() { $("modalRoot").innerHTML = ""; }
  function openDraftModal(leadId, draftId) {
    const db = DB.get();
    const lead = leadId ? db.leads.find((l) => l.id === leadId) : null;
    const draft = draftId ? db.drafts.find((d) => d.id === draftId) : null;
    const suggested = lead
      ? `Chào ${lead.author || "bạn"}, cảm ơn bạn đã quan tâm tới Farm Plus ạ. Bên mình có ${lead.content ? "mặt hàng bạn đang tìm" : "trái cây tươi và giỏ quà"} — bạn cho mình xin số điện thoại hoặc nhắn tin cho fanpage Farm Plus để mình tư vấn và báo giá nhé.`
      : "";
    openModal(`
      <h3>${draft ? "Sửa bản nháp" : "Soạn nháp trả lời"}</h3>
      ${lead ? `<p class="sub">Trả lời bài của <b>${esc(lead.author || "người đăng")}</b> trong nhóm ${esc(lead.groupName || "")} — ${lead.total}/10 điểm.</p>` : ""}
      <form class="form-grid" onsubmit="App.saveDraft(event, '${lead ? lead.id : ""}', '${draft ? draft.id : ""}')">
        <label>Kênh gửi
          <select id="draftChannel">
            <option ${draft && draft.channel === "Bình luận Facebook" ? "selected" : ""}>Bình luận Facebook</option>
            <option ${draft && draft.channel === "Messenger" ? "selected" : ""}>Messenger</option>
            <option ${draft && draft.channel === "Zalo" ? "selected" : ""}>Zalo</option>
            <option ${draft && draft.channel === "Fanpage" ? "selected" : ""}>Fanpage</option>
          </select>
        </label>
        <label>Nội dung trả lời <textarea id="draftContent" rows="5">${esc(draft ? draft.content : suggested)}</textarea></label>
        <div class="modal-actions">
          <button class="btn" type="button" onclick="App.closeModal()">Hủy</button>
          <button class="btn btn-primary" type="submit">${draft ? "Lưu & duyệt" : "Lưu bản nháp"}</button>
        </div>
      </form>`);
  }
  async function saveDraft(e, leadId, draftId) {
    e.preventDefault();
    const db = DB.get();
    const content = ($("draftContent").value || "").trim();
    if (!content) { toast("Nhập nội dung trả lời trước đã."); return; }
    const channel = $("draftChannel").value;
    if (draftId) {
      const d = db.drafts.find((x) => x.id === draftId);
      if (d) { d.content = content; d.channel = channel; d.status = "approved"; await DB.put("drafts", d); }
      DB.logActivity("soan-tra-loi", "Sếp sửa rồi duyệt 1 bản nháp.");
      toast("Đã lưu và duyệt bản nháp.");
    } else {
      const lead = leadId ? db.leads.find((l) => l.id === leadId) : null;
      await DB.put("drafts", {
        id: DB.uid("dr"), leadId: leadId || "", leadTitle: lead ? (lead.author || lead.content.slice(0, 60)) : "",
        title: lead ? `Trả lời ${lead.author || "người đăng"} — ${lead.groupName || ""}` : "Bản nháp trả lời",
        content, channel, status: "pending", createdAt: new Date().toISOString(),
      });
      if (lead) { lead.status = "pending"; await DB.put("leads", lead); }
      DB.logActivity("soan-tra-loi", "Soạn 1 bản nháp trả lời — đang chờ Sếp duyệt.");
      toast("Đã lưu bản nháp — chờ Sếp duyệt.");
    }
    closeModal();
    renderAll();
  }
  function openReportModal() {
    const db = DB.get();
    const today = DB.todayStr();
    const existing = db.reports.find((r) => r.date === today);
    openModal(`
      <h3>Viết báo cáo ngày ${today}</h3>
      <form class="form-grid" onsubmit="App.saveReport(event)">
        <div class="grid-2">
          <label>Đã quét (bài) <input id="repScanned" type="number" min="0" value="${existing ? existing.scanned || 0 : db.leads.filter((l) => String(l.createdAt).slice(0, 10) === today).length}"></label>
          <label>Cơ hội (bài) <input id="repOpp" type="number" min="0" value="${existing ? existing.opportunities || 0 : db.leads.filter((l) => l.verdict === "opportunity" && String(l.createdAt).slice(0, 10) === today).length}"></label>
        </div>
        <label>Đã trả lời (tin/bài) <input id="repReplied" type="number" min="0" value="${existing ? existing.replied || 0 : 0}"></label>
        <label>Ghi chú <textarea id="repNote" rows="3" placeholder="Việc nổi bật trong ngày…">${esc(existing ? existing.note || "" : "")}</textarea></label>
        <div class="modal-actions">
          <button class="btn" type="button" onclick="App.closeModal()">Hủy</button>
          <button class="btn btn-primary" type="submit">Lưu báo cáo</button>
        </div>
      </form>`);
  }
  async function saveReport(e) {
    e.preventDefault();
    const today = DB.todayStr();
    const db = DB.get();
    const rep = {
      id: "rep_" + today,
      date: today,
      scanned: parseInt($("repScanned").value, 10) || 0,
      opportunities: parseInt($("repOpp").value, 10) || 0,
      replied: parseInt($("repReplied").value, 10) || 0,
      note: ($("repNote").value || "").trim(),
      createdAt: new Date().toISOString(),
    };
    await DB.put("reports", rep);
    DB.logActivity("tram-truong", `Đã ghi báo cáo ngày ${today}.`);
    closeModal();
    toast("Đã lưu báo cáo ngày.");
    renderAll();
  }

  // ---------- Cập nhật bản mới ----------
  async function checkUpdate() {
    try {
      const res = await fetch("./version.json", { cache: "no-store" });
      const data = await res.json();
      if (data.version && data.version !== APP_VERSION) {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          for (const r of regs) { try { await r.unregister(); } catch (e) {} }
        }
        toast("Có bản mới " + data.version + " — đang tải lại…");
        setTimeout(() => location.reload(), 800);
      } else {
        toast("Đã là bản mới nhất (" + APP_VERSION + ").");
      }
    } catch (e) {
      toast("Không kiểm tra được bản mới — kiểm tra mạng rồi thử lại.");
    }
  }

  // ---------- Đăng nhập / khởi động ----------
  function showLogin() {
    $("loginScreen").hidden = false;
    $("app").hidden = true;
    $("loginVersion").textContent = "Phiên bản " + APP_VERSION + (DB.isFirebase() ? " · Đã nối Firebase" : " · Chế độ demo");
    const u = $("loginUser");
    if (u && !u.value) u.value = Auth.rememberedUser() || "";
    const rm = $("loginRemember");
    if (rm) rm.checked = !!Auth.rememberedUser();
  }
  function showApp(user, animate) {
    const open = () => {
      $("loginScreen").hidden = true;
      $("app").hidden = false;
      $("currentUserLabel").textContent = "👋 " + (user.name || user.username);
      switchView("office");
    };
    if (animate) {
      // Mở cánh cửa văn phòng rồi mới bước vào phòng.
      const door = $("officeDoor");
      const frame = $("doorFrame");
      if (door) door.classList.add("open");
      if (frame) frame.classList.add("open");
      try { window.__fpaLog && window.__fpaLog("Cửa đang mở — chào mừng Sếp vào phòng!"); } catch (e) {}
      setTimeout(open, 950);
    } else open();
  }
  function logout() {
    Auth.logout();
    location.reload();
  }
  async function boot() {
    // Khởi động không được kẹt quá 10 giây: quá hạn thì vẫn hiện màn hình
    // đăng nhập để Sếp bấm được, thay vì treo ở màn hình trắng.
    try { window.__fpaLog && window.__fpaLog("Đang khởi động…"); } catch (e) {}
    try {
      await Promise.race([
        DB.init(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10000)),
      ]);
      try { window.__fpaLog && window.__fpaLog(DB.isFirebase() ? "Đã nối Firebase — sẵn sàng đăng nhập." : "Chế độ demo — sẵn sàng đăng nhập."); } catch (e) {}
    } catch (e) {
      console.warn("Khởi động chậm/lỗi, vẫn hiện màn hình đăng nhập:", e);
      try { window.__fpaLog && window.__fpaLog("Khởi động chậm (" + (e && e.message ? e.message : "không rõ") + ") — vẫn hiện màn hình đăng nhập."); } catch (e2) {}
    }
    try { await Auth.ensureAdmin(); } catch (e) { console.warn("ensureAdmin lỗi:", e); }
    let restored = null;
    try { restored = Auth.restoreSession(); } catch (e) { console.warn("restoreSession lỗi:", e); }
    bootReady = true;
    if (restored) { showApp(restored, false); return; }
    showLogin();
  }

  // Gắn form đăng nhập SỚM (ngay khi trang tải xong) để bấm Đăng nhập lúc app
  // đang khởi động cũng không bị gửi mặc định (tải lại trang với dấu "?").
  function bindLoginForm() {
    $("togglePass").addEventListener("click", () => {
      const p = $("loginPass");
      p.type = p.type === "password" ? "text" : "password";
    });
    $("loginUpdateBtn").addEventListener("click", checkUpdate);
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("loginBtn");
      const err = $("loginError");
      err.hidden = true;
      if (!bootReady) {
        err.textContent = "App đang khởi động, chờ 2 giây rồi bấm Đăng nhập lại.";
        err.hidden = false;
        return;
      }
      btn.disabled = true;
      btn.textContent = "Đang đăng nhập…";
      try {
        try { window.__fpaLog && window.__fpaLog("Đang đăng nhập…"); } catch (e2) {}
        const username = $("loginUser").value;
        const password = $("loginPass").value;
        const remember = $("loginRemember").checked;
        const res = await Auth.login(username, password, remember);
        if (!res || !res.ok) {
          const msg = (res && res.error) || "Không đăng nhập được. Kiểm tra lại thông tin hoặc mạng.";
          try { window.__fpaLog && window.__fpaLog("Đăng nhập thất bại: " + msg); } catch (e2) {}
          err.textContent = msg;
          err.hidden = false;
          return;
        }
        try { window.__fpaLog && window.__fpaLog("Đăng nhập thành công — đang mở Văn phòng…"); } catch (e2) {}
        Auth.setRememberedUser(username, remember);
        showApp(res.user, true);
        if (res.dataWarn) toast("Đã đăng nhập nhưng chưa tải được dữ liệu — tải lại trang thử.");
      } catch (ex) {
        const msg = "Không đăng nhập được" + (ex && ex.message ? ": " + ex.message : ".") + " Thử tải lại trang.";
        try { window.__fpaLog && window.__fpaLog(msg); } catch (e2) {}
        err.textContent = msg;
        err.hidden = false;
      } finally {
        btn.disabled = false;
        btn.textContent = "Đăng nhập";
      }
    });
  }

  function bootInit() {
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
    $("logoutBtn").addEventListener("click", logout);
    // Hiện phiên bản ngay từ đầu để không bao giờ thấy màn hình đăng nhập trống.
    const lv = $("loginVersion");
    if (lv) lv.textContent = "Phiên bản " + APP_VERSION + " · Đang khởi động…";
    bindLoginForm();
    boot();
  }
  // Đăng ký khởi động kiểu an toàn: nếu DOMContentLoaded đã chạy rồi (tệp
  // js về chậm do mạng/cache) thì chạy boot ngay, không chờ sự kiện nữa.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootInit);
  } else {
    bootInit();
  }

  return {
    switchView, toggleRoom, toggleAgent, sendMessage, previewScore, addLead, dismissLead, deleteLead,
    decideDraft, deleteDraft, openDraftModal, saveDraft, openReportModal, saveReport, bulkAgents,
    toggleGroup, saveSettings, saveStore, changePassword, checkUpdate, logout, closeModal, agentInfo,
  };
})();
