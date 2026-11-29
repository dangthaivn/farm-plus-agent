/* Farm Plus Agent — tầng dữ liệu.
 * Chế độ DEMO (chưa có Firebase): dữ liệu lưu ở localStorage của trình duyệt.
 * Khi có firebase-config.js hợp lệ: dùng Firestore + Firebase Auth (xem js/auth.js).
 * Mọi màn hình chỉ gọi DB.* — đổi backend không cần sửa giao diện.
 * Dữ liệu mẫu ban đầu được mang nguyên từ app mẫu trong Muse (ngày 29/11/2026):
 * 20 nhóm Facebook đề xuất (tất cả TẮT), 8 agent (chờ thiết lập), cài đặt quét. */
const DB = (() => {
  const LS_KEY = "fpa_demo_db_v1";
  const FIREBASE_READY = typeof window !== "undefined" && window.FPA_FIREBASE_CONFIG
    && window.FPA_FIREBASE_CONFIG.apiKey && window.FPA_FIREBASE_CONFIG.apiKey !== "PASTE_API_KEY_HERE";

  let store = null;
  let fs = null;

  const uid = (p = "id") => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const todayStr = (d = new Date()) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const fmtDate = (iso) => { try { const d = new Date(iso); return d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso || ""; } };
  function withTimeout(promise, ms, message) {
    let t;
    const timeout = new Promise((_, reject) => { t = setTimeout(() => reject(new Error(message || ("Hết thời gian chờ sau " + ms / 1000 + " giây."))), ms); });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
  }

  function seed() {
    return {
      meta: { seededAt: todayStr(), version: 1 },
      settings: {
        storeName: "Farm Plus",
        storeAddress: "13 Trần Quang Khải, TP Huế",
        storePhone: "0775 657585",
        storePage: "facebook.com/farmplusvn",
        roomOn: true,
        keywords: "giỏ quà trái cây, giỏ trái cây, mua trái cây, cherry, trái cây nhập khẩu, bánh kẹo, quà biếu, thăm bệnh",
        dailyReplyLimit: null,
        postSlots: "",
      },
      agents: [
        { id: "ag_tram_truong", key: "tram-truong", name: "Trạm trưởng", role: "Quản lý & báo cáo", description: "Điều phối cả phòng ban, xếp thứ tự cơ hội theo điểm, gom báo cáo gửi thẳng vào điện thoại Sếp.", channels: "Chat với Sếp", schedule: "Sáng: bản cơ hội · Tối: báo cáo ngày", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_quet_bai", key: "quet-bai", name: "Quét bài", role: "Tìm bài liên quan", description: "Canh các nhóm Facebook ở Huế, bình luận fanpage và tin nhắn mới — gom bài có từ khóa mua trái cây, giỏ quà trái cây, bánh kẹo.", channels: "Nhóm Facebook Huế · Fanpage", schedule: "Quét các phiên sáng / trưa / chiều", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_cham_diem", key: "cham-diem", name: "Chấm điểm", role: "Chấm 0–10 theo thang Farm Plus", description: "Mỗi bài chấm theo 4 trục: ý định mua (0–4), đúng mặt hàng (0–3), ở Huế / giao được (0–2), có ngày cụ thể (0–1). Từ 7 điểm là cơ hội, 4–6 theo dõi, dưới 4 loại.", channels: "Làm việc trên danh sách Quét bài gom", schedule: "Ngay sau mỗi phiên quét", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_soan_tra_loi", key: "soan-tra-loi", name: "Soạn & Tư vấn", role: "Trả lời tin nhắn", description: "Soạn câu trả lời theo giọng Farm Plus — ngắn, thật, trả lời đúng câu khách hỏi — cho fanpage, Facebook và Zalo cửa hàng. Sếp duyệt từng câu mới gửi.", channels: "Fanpage · Messenger · Zalo cửa hàng", schedule: "Trưa & chiều, theo tin nhắn đến", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_dang_bai", key: "dang-bai", name: "Đăng bài", role: "Đăng nội dung đã duyệt", description: "Đăng bài đã được Sếp duyệt lên fanpage, hội nhóm và nhóm Zalo gom khách của cửa hàng.", channels: "Fanpage farmplusvn · Hội nhóm · Nhóm Zalo khách", schedule: "Theo khung giờ Sếp chốt ở Cài đặt", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_y_tuong", key: "y-tuong", name: "Ý tưởng", role: "Nghĩ nội dung mỗi sáng", description: "Mỗi sáng đề xuất ý tưởng bài đăng để agent Đăng bài có cái mà đăng — bám mùa vụ, dịp lễ, hàng mới về.", channels: "Nội bộ phòng ban", schedule: "Mỗi sáng", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_kho_gia", key: "kho-gia", name: "Kho & Giá", role: "Nối KOMATI, đẩy hàng cần bán", description: "Theo dõi kho trong KOMATI: món nào sắp hết hạn hoặc tồn nhiều thì báo Trạm trưởng để ưu tiên đưa vào bài đăng và câu trả lời.", channels: "KOMATI", schedule: "Kiểm tra mỗi sáng cùng phiên Ý tưởng", status: "setup", lastTask: "", todayCount: 0 },
        { id: "ag_cham_soc_cu", key: "cham-soc-cu", name: "Chăm sóc khách cũ", role: "Khách đã mua trong KOMATI", description: "Dựa trên danh sách khách đã nhập vào KOMATI: nhắc dịp sinh nhật, lễ, và khách mua giỏ quà năm ngoái thì năm nay nhắc lại.", channels: "Danh sách khách KOMATI · Zalo cửa hàng", schedule: "Rà soát hằng tuần", status: "setup", lastTask: "", todayCount: 0 },
      ],
      groups: [
        { id: "gr_01", name: "Review Huế Tất Tần Tật", url: "https://facebook.com/groups/3853105778150795/", notes: "≈608.000 thành viên · Nhóm review lớn nhất Huế: ăn uống, du lịch, mua gì ở đâu — nơi khách hỏi chỗ mua quà và đặc sản. Sen đề xuất 29/11/2026.", active: false, order: 1 },
        { id: "gr_02", name: "Review Du Lịch Huế - Homestay, Khách sạn Huế giá rẻ ✅", url: "https://facebook.com/groups/239775080906567/", notes: "≈531.000 thành viên · Khách du lịch đến Huế hay hỏi quà mang về — tệp khách mua giỏ quà, đặc sản. Sen đề xuất 29/11/2026.", active: false, order: 2 },
        { id: "gr_03", name: "Review Huế", url: "https://facebook.com/groups/995650231453771/", notes: "≈443.000 thành viên · Cộng đồng review du lịch, ăn uống Huế rất đông, nhiều bài hỏi ăn gì, mua gì. Sen đề xuất 29/11/2026.", active: false, order: 3 },
        { id: "gr_04", name: "Review Huế", url: "https://facebook.com/groups/1885386144874818/", notes: "≈440.000 thành viên · Review Huế — ăn gì, ở đâu; tệp khách địa phương và du khách đều lớn. Sen đề xuất 29/11/2026.", active: false, order: 4 },
        { id: "gr_05", name: "Gala Sale in Huế", url: "https://facebook.com/groups/237231601505386/", notes: "≈192.000 thành viên · Nhóm mua bán, thanh lý tổng hợp lớn ở TP Huế — khách có nhu cầu mua sắm thật. Sen đề xuất 29/11/2026.", active: false, order: 5 },
        { id: "gr_06", name: "Review Huế Tất Tần Tật", url: "https://facebook.com/groups/159831411391358/", notes: "≈156.000 thành viên · Nhóm trao đổi kinh nghiệm và buôn bán ở Huế — vừa review vừa có hoạt động mua bán. Sen đề xuất 29/11/2026.", active: false, order: 6 },
        { id: "gr_07", name: "Huế ăn gì, Ở đâu?", url: "https://facebook.com/groups/1517255898699904/", notes: "≈135.000 thành viên · Chuyên đánh giá món ăn, đồ uống ở Huế — đúng tệp khách quan tâm trái cây và quà ăn uống. Sen đề xuất 29/11/2026.", active: false, order: 7 },
        { id: "gr_08", name: "Garage Sale In Huế", url: "https://facebook.com/groups/986233718079801/", notes: "≈133.000 thành viên · Nhóm mua bán cộng đồng lớn tại Huế, hoạt động mua bán sôi nổi. Sen đề xuất 29/11/2026.", active: false, order: 8 },
        { id: "gr_09", name: "Lang Thang Huế", url: "https://facebook.com/groups/555135054865924/", notes: "≈131.000 thành viên · Cộng đồng “chơi gì, ăn gì, ở đâu” ở Huế — khách hay hỏi địa chỉ mua đồ ngon. Sen đề xuất 29/11/2026.", active: false, order: 9 },
        { id: "gr_10", name: "Review Huế", url: "https://facebook.com/groups/445457595503399/", notes: "≈125.000 thành viên · Nhóm chia sẻ tất tần tật về Huế, lượng thành viên lớn và tương tác đều. Sen đề xuất 29/11/2026.", active: false, order: 10 },
        { id: "gr_11", name: "Hội Mua Bán Đồ Cũ Ở Huế", url: "https://facebook.com/groups/1984864831822943/", notes: "≈103.000 thành viên · Hội mua bán cộng đồng ở Huế — tệp người mua thực tế tại địa phương. Sen đề xuất 29/11/2026.", active: false, order: 11 },
        { id: "gr_12", name: "Garage Sale in Huế", url: "https://facebook.com/groups/235454869972278/", notes: "≈98.000 thành viên · Nhóm garage sale thứ hai ở Huế, nhiều chủ shop và người mua bán nhỏ. Sen đề xuất 29/11/2026.", active: false, order: 12 },
        { id: "gr_13", name: "Huế- Mua Bán Rao Vặt Việc Làm", url: "https://facebook.com/groups/672070602855749/", notes: "≈72.000 thành viên · Rao vặt mua bán tổng hợp ở Huế — bài mua bán đăng hằng ngày. Sen đề xuất 29/11/2026.", active: false, order: 13 },
        { id: "gr_14", name: "góc pass đồ sinh viên Huế", url: "https://facebook.com/groups/528798592260723/", notes: "≈72.000 thành viên · Cộng đồng sinh viên Huế mua bán rất nhộn nhịp — tệp khách trẻ mua trái cây, bánh kẹo. Sen đề xuất 29/11/2026.", active: false, order: 14 },
        { id: "gr_15", name: "Rao Vặt Huế", url: "https://facebook.com/groups/292640077511326/", notes: "≈68.000 thành viên · Nhóm mua bán, trao đổi uy tín ở Huế. Sen đề xuất 29/11/2026.", active: false, order: 15 },
        { id: "gr_16", name: "Hội mua bán - trao đổi đồ cũ Huế", url: "https://facebook.com/groups/237138789803493/", notes: "≈53.000 thành viên · Nhóm trao đổi, mua bán ở Huế với khẩu hiệu “rao là có”. Sen đề xuất 29/11/2026.", active: false, order: 16 },
        { id: "gr_17", name: "Góc Pass Đồ Sinh Viên Huế 8✅", url: "https://facebook.com/groups/296016696657085/", notes: "≈48.000 thành viên · Nhóm pass đồ sinh viên Huế có duyệt bài tự động, hoạt động đều. Sen đề xuất 29/11/2026.", active: false, order: 17 },
        { id: "gr_18", name: "Mua Bán Online (Huế & Đà Nẵng)", url: "https://facebook.com/groups/171076470160303/", notes: "≈44.000 thành viên · Nhóm mua bán online Huế và Đà Nẵng — đúng kênh bán hàng online. Sen đề xuất 29/11/2026.", active: false, order: 18 },
        { id: "gr_19", name: "Hội Thanh Lý Bỉm Sữa Mẹ Và Bé Huế ✅", url: "https://facebook.com/groups/447645708579053/", notes: "≈21.000 thành viên · Cộng đồng mẹ và bé tại Huế — tệp khách quan tâm trái cây dinh dưỡng cho mẹ bầu và bé. Nhóm kín, cần là thành viên mới xem được bài. Sen đề xuất 29/11/2026.", active: false, order: 19 },
        { id: "gr_20", name: "Vựa Trái Cây Huế", url: "https://facebook.com/groups/5571924889540910/", notes: "≈13.000 thành viên · Nhóm chuyên về trái cây tại Huế — nhỏ nhưng đúng ngành nhất, dễ gặp cả khách mua lẻ và người bán. Sen đề xuất 29/11/2026.", active: false, order: 20 },
      ],
      leads: [],
      drafts: [],
      activity: [
        { id: "ac_seed_01", agentKey: "quet-bai", message: "Sen đề xuất 20 hội nhóm Facebook ở Huế để quét — đang để tắt, chờ Sếp bật từng nhóm ở Cài đặt.", createdAt: "2026-11-29T14:17:07.252Z" },
      ],
      messages: [],
      reports: [],
      employees: [],
    };
  }

  function loadDemo() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) { store = JSON.parse(raw); return; }
    } catch (e) { /* bỏ qua, tạo mới */ }
    store = seed();
    saveDemo();
  }
  function saveDemo() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* hết dung lượng */ }
  }

  // ---- Firestore (khi đã cấu hình) ----
  async function initFirebase() {
    if (!FIREBASE_READY || typeof firebase === "undefined") return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FPA_FIREBASE_CONFIG);
      fs = firebase.firestore();
      return true;
    } catch (e) { console.warn("Firebase init lỗi:", e); return false; }
  }
  const COLS = ["agents", "groups", "leads", "drafts", "activity", "messages", "reports", "employees"];
  async function loadFromFirestore() {
    const data = { meta: { version: 1 } };
    const [settingsDoc, seedMarker, ...snaps] = await withTimeout(Promise.all([
      fs.collection("settings").doc("main").get(),
      fs.collection("settings").doc("seed").get(),
      ...COLS.map((c) => fs.collection(c).get()),
    ]), 15000, "Tải dữ liệu quá lâu. Kiểm tra mạng rồi thử lại.");
    COLS.forEach((c, i) => {
      data[c] = snaps[i].docs.map((d) => ({ id: d.id, ...d.data() }));
    });
    data.settings = settingsDoc.exists ? settingsDoc.data() : seed().settings;
    if (!seedMarker.exists) {
      // Lần đầu nối Firebase: chỉ ghi thêm những mục mẫu còn thiếu, rồi đánh
      // dấu đã ghi xong để lần sau không ghi lại — kể cả khi Sếp đã xóa mẫu.
      const s = seed();
      const jobs = [];
      if (!settingsDoc.exists) jobs.push(fs.collection("settings").doc("main").set(s.settings));
      const missing = (coll, items) => items.filter((it) => !data[coll].some((x) => x.id === it.id));
      for (const a of missing("agents", s.agents)) { data.agents.push(a); jobs.push(fs.collection("agents").doc(a.id).set(a)); }
      for (const g of missing("groups", s.groups)) { data.groups.push(g); jobs.push(fs.collection("groups").doc(g.id).set(g)); }
      for (const ac of missing("activity", s.activity)) { data.activity.push(ac); jobs.push(fs.collection("activity").doc(ac.id).set(ac)); }
      jobs.push(fs.collection("settings").doc("seed").set({ done: true, at: new Date().toISOString() }));
      await Promise.all(jobs);
    }
    return data;
  }
  async function saveToFirestore(coll, item) {
    if (coll === "settings") { await fs.collection("settings").doc("main").set(item); return; }
    await fs.collection(coll).doc(item.id).set(item);
  }
  async function deleteFromFirestore(coll, id) { await fs.collection(coll).doc(id).delete(); }

  // Cấu trúc rỗng dùng trước khi đăng nhập: Firestore cấm mọi truy cập khi
  // chưa xác thực, nên không thể đọc dữ liệu thật ở bước khởi động.
  function emptyShell() {
    return {
      meta: { version: 1 },
      settings: seed().settings,
      agents: [], groups: [], leads: [], drafts: [], activity: [], messages: [], reports: [],
      employees: [],
    };
  }
  function currentAuthUser() {
    return new Promise((resolve) => {
      try {
        if (typeof firebase === "undefined" || !firebase.auth) return resolve(null);
        const auth = firebase.auth();
        if (auth.currentUser) return resolve(auth.currentUser);
        let done = false;
        const finish = (u) => { if (!done) { done = true; clearTimeout(t); try { unsub(); } catch (e) {} resolve(u || null); } };
        const t = setTimeout(() => finish(auth.currentUser), 3000);
        const unsub = auth.onAuthStateChanged((u) => finish(u));
      } catch (e) { resolve(null); }
    });
  }

  // ---- API chung (giao diện chỉ gọi các hàm này) ----
  async function init() {
    const ok = await initFirebase();
    if (ok) {
      const user = await currentAuthUser();
      if (user) {
        try { store = await loadFromFirestore(); }
        catch (e) { console.warn("Không tải được dữ liệu Firestore:", e); store = emptyShell(); }
      } else {
        store = emptyShell();
      }
    } else loadDemo();
    return { firebase: ok };
  }
  async function loadAfterLogin() {
    if (!fs) return store;
    store = await loadFromFirestore();
    return store;
  }
  async function reload() {
    if (!fs) return false;
    store = await loadFromFirestore();
    return true;
  }
  function get() { return store; }
  function save() { if (!fs) saveDemo(); }
  async function put(coll, item) {
    const arr = store[coll];
    if (Array.isArray(arr)) {
      const i = arr.findIndex((x) => x.id === item.id);
      if (i >= 0) arr[i] = item; else arr.push(item);
    } else if (coll === "settings") store.settings = item;
    if (fs) await saveToFirestore(coll, item); else saveDemo();
  }
  async function remove(coll, id) {
    const arr = store[coll];
    if (Array.isArray(arr)) { const i = arr.findIndex((x) => x.id === id); if (i >= 0) arr.splice(i, 1); }
    if (fs) await deleteFromFirestore(coll, id); else saveDemo();
  }
  // Nhật ký hoạt động (tối đa 60 mục mới nhất).
  function logActivity(agentKey, message) {
    const entry = { id: uid("ac"), agentKey: agentKey || "tram-truong", message, createdAt: new Date().toISOString() };
    store.activity.unshift(entry);
    const dropped = store.activity.splice(60);
    if (fs) {
      saveToFirestore("activity", entry).catch((e) => console.warn("Không ghi được nhật ký:", e));
      dropped.forEach((d) => deleteFromFirestore("activity", d.id).catch(() => {}));
    } else saveDemo();
    return entry;
  }
  // Chấm điểm cơ hội theo thang Farm Plus (0–10).
  function scoreLead(s) {
    const intent = Math.max(0, Math.min(4, parseInt(s.intent, 10) || 0));
    const product = Math.max(0, Math.min(3, parseInt(s.product, 10) || 0));
    const location = Math.max(0, Math.min(2, parseInt(s.location, 10) || 0));
    const date = Math.max(0, Math.min(1, parseInt(s.date, 10) || 0));
    const total = intent + product + location + date;
    const verdict = total >= 7 ? "opportunity" : total >= 4 ? "watch" : "drop";
    return { intent, product, location, date, total, verdict };
  }

  return { init, get, save, put, remove, logActivity, uid, todayStr, fmtDate, isFirebase: () => !!fs, loadAfterLogin, reload, withTimeout, scoreLead };
})();
