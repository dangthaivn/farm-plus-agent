/* Farm Plus Agent — đăng nhập.
 * BẢO MẬT: mật khẩu KHÔNG BAO GIỜ lưu dạng text trong code hay localStorage.
 * - Chế độ Firebase: dùng Firebase Auth (mật khẩu lưu & băm phía Google),
 *   tài khoản admin@farmplus.local.
 * - Chế độ demo (chưa nối Firebase): mật khẩu lưu dưới dạng SHA-256 + salt;
 *   tài khoản admin mặc định được tạo ở lần chạy đầu.
 * Nút "Ghi nhớ đăng nhập": luôn lưu TÊN ĐĂNG NHẬP để điền sẵn lần sau; khi
 * tích vào thì phiên đăng nhập còn được giữ lại sau khi đóng tab/trình duyệt
 * (không tích thì đóng tab là phải đăng nhập lại). */
const Auth = (() => {
  const SESSION_KEY = "fpa_session";
  const REMEMBER_KEY = "fpa_remember_user";
  const ADMIN_EMAIL_DOMAIN = "@farmplus.local";

  let currentUser = null;

  async function sha256(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function makeSalt() { return Math.random().toString(36).slice(2, 10); }
  async function hashPassword(password, salt) { return sha256(salt + "::" + password); }

  async function ensureAdmin() {
    // Chế độ Firebase: tài khoản admin được tạo trong Firebase Auth (xem
    // firebase-config.js), không tạo tài khoản demo ở đây.
    if (DB.isFirebase()) return;
    const db = DB.get();
    if (!db.employees.find((e) => e.username === "admin")) {
      const salt = makeSalt();
      db.employees.push({
        id: "emp_admin", username: "admin", name: "Quản trị viên",
        role: "Quản trị", salt, passwordHash: await hashPassword("123456", salt),
        phone: "", note: "Tài khoản quản lý mặc định — đổi mật khẩu ngay sau lần đăng nhập đầu.",
      });
      DB.save();
    }
  }

  async function loginDemo(username, password) {
    const db = DB.get();
    const base = username.split("@")[0];
    const emp = db.employees.find((e) => e.username === username)
      || db.employees.find((e) => e.username === base);
    if (!emp) return { ok: false, error: "Tên đăng nhập hoặc mật khẩu chưa đúng." };
    const hash = await hashPassword(password, emp.salt);
    if (hash !== emp.passwordHash) return { ok: false, error: "Tên đăng nhập hoặc mật khẩu chưa đúng." };
    return { ok: true, user: emp };
  }

  async function loginFirebase(username, password, remember) {
    const email = username.includes("@") ? username.toLowerCase() : username.toLowerCase() + ADMIN_EMAIL_DOMAIN;
    if (typeof firebase !== "undefined" && firebase.auth) {
      try {
        await firebase.auth().setPersistence(remember
          ? firebase.auth.Auth.Persistence.LOCAL
          : firebase.auth.Auth.Persistence.SESSION);
      } catch (e) { /* giữ kiểu lưu mặc định nếu đặt không được */ }
    }
    let cred;
    try {
      cred = await DB.withTimeout(firebase.auth().signInWithEmailAndPassword(email, password), 20000);
    } catch (e) {
      const code = e && e.code ? String(e.code) : "";
      if (code === "auth/user-not-found" || code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-email") {
        return { ok: false, error: "Tên đăng nhập hoặc mật khẩu chưa đúng." };
      }
      if (code === "auth/user-disabled") return { ok: false, error: "Tài khoản này đã bị khóa." };
      if (code === "auth/too-many-requests") return { ok: false, error: "Đăng nhập sai quá nhiều lần. Thử lại sau ít phút." };
      if (code === "auth/network-request-failed") return { ok: false, error: "Không có mạng. Kiểm tra kết nối rồi thử lại." };
      return { ok: false, error: "Đăng nhập quá lâu (mạng chậm hoặc mất kết nối). Kiểm tra mạng rồi thử lại." + (code ? " (" + code + ")" : "") };
    }
    // Đã xác thực xong: dữ liệu tải chậm/lỗi thì vẫn cho vào app (kèm cảnh
    // báo) thay vì bắt đăng nhập lại — tránh lỗi tải dữ liệu đội lốt lỗi
    // đăng nhập, vì lúc đó tài khoản Firebase vốn đã đăng nhập rồi.
    let dataWarn = false;
    try {
      await DB.withTimeout(DB.loadAfterLogin(), 20000);
    } catch (e) {
      dataWarn = true;
    }
    const db = DB.get();
    const base = username.split("@")[0];
    let emp = db.employees.find((e) => e.username === username)
      || db.employees.find((e) => e.username === base);
    if (!emp) {
      emp = { id: cred.user.uid, username: base, name: "Quản trị viên", role: "Quản trị", phone: "", note: "" };
      try { await DB.put("employees", emp); } catch (e) { /* vào app trước, ghi hồ sơ sau */ }
    }
    return { ok: true, user: emp, dataWarn };
  }

  async function login(username, password, remember) {
    username = (username || "").trim();
    if (!username || !password) return { ok: false, error: "Vui lòng nhập tên đăng nhập và mật khẩu." };
    if (window.FPA_FIREBASE_CONFIG && window.FPA_FIREBASE_CONFIG.apiKey
      && window.FPA_FIREBASE_CONFIG.apiKey !== "PASTE_API_KEY_HERE"
      && typeof firebase === "undefined") {
      return { ok: false, error: "Không tải được dịch vụ đăng nhập. Kiểm tra mạng rồi tải lại trang." };
    }
    try {
      const res = DB.isFirebase() ? await loginFirebase(username, password, remember) : await loginDemo(username, password);
      if (!res.ok) return res;
      currentUser = res.user;
      const store = remember ? localStorage : sessionStorage;
      const other = remember ? sessionStorage : localStorage;
      try { other.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
      try { store.setItem(SESSION_KEY, JSON.stringify({ username: currentUser.username, ts: Date.now() })); } catch (e) { /* bỏ qua */ }
      return { ok: true, user: currentUser, dataWarn: !!res.dataWarn };
    } catch (e) {
      const code = e && e.code ? String(e.code) : "";
      const msg = {
        "auth/invalid-email": "Tên đăng nhập chưa đúng định dạng.",
        "auth/user-not-found": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
        "auth/wrong-password": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
        "auth/invalid-credential": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
        "auth/user-disabled": "Tài khoản này đã bị khóa.",
        "auth/too-many-requests": "Đăng nhập sai quá nhiều lần. Thử lại sau ít phút.",
        "auth/network-request-failed": "Không có mạng. Kiểm tra kết nối rồi thử lại.",
      }[code];
      return { ok: false, error: msg || ("Không đăng nhập được" + (code ? " (" + code + ")" : "") + ". Kiểm tra lại thông tin hoặc mạng.") };
    }
  }
  function logout() {
    currentUser = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
    if (DB.isFirebase() && typeof firebase !== "undefined") firebase.auth().signOut().catch(() => {});
  }
  function restoreSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (DB.isFirebase() && typeof firebase !== "undefined" && firebase.auth) {
        const fu = firebase.auth().currentUser;
        const fuName = fu && fu.email ? fu.email.split("@")[0] : "";
        if (fuName && fuName !== s.username) {
          try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
          try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* bỏ qua */ }
          return null;
        }
      }
      const emp = DB.get().employees.find((e) => e.username === s.username);
      if (emp) { currentUser = emp; return emp; }
    } catch (e) { /* hết phiên */ }
    return null;
  }
  function me() { return currentUser; }
  function rememberedUser() { try { return localStorage.getItem(REMEMBER_KEY) || ""; } catch (e) { return ""; } }
  function setRememberedUser(username, remember) {
    try { if (remember) localStorage.setItem(REMEMBER_KEY, username); else localStorage.removeItem(REMEMBER_KEY); } catch (e) { /* bỏ qua */ }
  }
  function firebaseErr(code) {
    return {
      "auth/invalid-email": "Tên đăng nhập chưa đúng định dạng.",
      "auth/user-not-found": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
      "auth/wrong-password": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
      "auth/invalid-credential": "Tên đăng nhập hoặc mật khẩu chưa đúng.",
      "auth/user-disabled": "Tài khoản này đã bị khóa.",
      "auth/too-many-requests": "Đăng nhập sai quá nhiều lần. Thử lại sau ít phút.",
      "auth/network-request-failed": "Không có mạng. Kiểm tra kết nối rồi thử lại.",
      "auth/weak-password": "Mật khẩu phải từ 6 ký tự trở lên.",
      "auth/operation-not-allowed": "Chưa bật đăng nhập Email/Mật khẩu trong Firebase.",
      "auth/requires-recent-login": "Phiên đăng nhập đã cũ. Đăng xuất rồi đăng nhập lại, sau đó đổi mật khẩu.",
    }[code] || ("Không thực hiện được" + (code ? " (" + code + ")" : "") + ".");
  }
  // Đổi mật khẩu của chính tài khoản đang đăng nhập.
  async function setPassword(newPassword) {
    if (!newPassword || newPassword.length < 6) return { ok: false, message: "Mật khẩu phải từ 6 ký tự trở lên." };
    if (DB.isFirebase() && typeof firebase !== "undefined") {
      const me = firebase.auth().currentUser;
      if (!me) return { ok: false, message: "Chưa đăng nhập." };
      try { await me.updatePassword(newPassword); return { ok: true, changed: true }; }
      catch (e) { return { ok: false, message: firebaseErr(e && e.code) }; }
    }
    const emp = currentUser;
    if (!emp) return { ok: false, message: "Chưa đăng nhập." };
    const salt = makeSalt();
    emp.salt = salt;
    emp.passwordHash = await hashPassword(newPassword, salt);
    DB.save();
    return { ok: true, changed: true };
  }

  return { ensureAdmin, login, logout, restoreSession, me, rememberedUser, setRememberedUser, setPassword };
})();
