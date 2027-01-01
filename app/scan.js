(function (W) {
  "use strict";
  var D = W.Dafter, el = D.el, R = D.receipt;
  var WARN = { not_receipt: "الصورة ما بيها أرقام كافية، يمكن مو فاتورة. تكدر تكمل يدوياً.", digits_repaired: "صحّحت بعض الأرقام المشكوك بيها (مثل O→0). راجع المبلغ.", total_computed: "ما لقيت سطر الإجمالي، حسبته من المواد. راجعه.", total_guess: "خمّنت الإجمالي من أكبر رقم. لازم تراجعه.", total_mismatch: "الإجمالي ما يطابق مجموع المواد والخصم والضريبة. تأكد من المبلغ.", total_zero: "الإجمالي صفر، اكتب المبلغ الصحيح.", date_missing: "ما لقيت تاريخ، اختره بنفسك.", date_ambiguous: "التاريخ ممكن يُقرأ بطريقتين (يوم/شهر)، تأكد منه.", items_partial: "ما كدرت أقرأ كل المواد." };
  var DUP = { exact: "هذي الفاتورة مسجّلة من قبل.", likely: "يشبه مصروف مسجّل بنفس التاريخ والمبلغ والمحل.", possible: "في مصروف بنفس التاريخ والمبلغ. تأكد إذا مو مكرر." };
  var CONF = { high: "عالية", medium: "متوسطة", low: "ضعيفة", none: "غير معروفة" };
  var MAXPX = 2200;

  /* ---------- OCR engine (local, optional) ---------- */
  var TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js", worker = null;
  function loadScript(src) { return new Promise(function (res, rej) { if (W.Tesseract) return res(); var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("تعذّر تحميل محرك القراءة (تحتاج إنترنت).")); }; document.head.appendChild(s); }); }
  D.ocr = {
    engine: "tesseract-local",
    run: function (blob, onProgress) {
      if (typeof W.DAFTER_FAKE_OCR === "function") return Promise.resolve(W.DAFTER_FAKE_OCR(blob)).then(function (t) { return { text: String(t || ""), engine: "fake-test" }; });
      return loadScript(TESS).then(function () {
        var p = worker ? Promise.resolve(worker) : W.Tesseract.createWorker("ara+eng", 1, { logger: function (m) { if (onProgress && m.status === "recognizing text") onProgress(m.progress); } }).then(function (w) { worker = w; return w; });
        return p;
      }).then(function (w) { return w.recognize(blob); }).then(function (r) { return { text: r.data.text || "", engine: "tesseract-local" }; });
    }
  };

  /* ---------- image pipeline ---------- */
  function sha256(buf) { return (W.crypto && crypto.subtle) ? crypto.subtle.digest("SHA-256", buf).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }) : Promise.resolve(""); }
  function loadBitmap(file) {
    return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("ما كدرت أفتح الصورة.")); }; im.src = u; });
  }
  function toBlob(cv) { return new Promise(function (res) { cv.toBlob(res, "image/jpeg", 0.85); }); }
  /* downscale, auto-levels, deskew -> {blob,url,imageHash,fileHash,skew} */
  function processFile(file) {
    var fileHash = "";
    return file.arrayBuffer().then(sha256).then(function (h) { fileHash = h; return loadBitmap(file); }).then(function (im) {
      var k = Math.min(1, MAXPX / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d", { willReadFrequently: true }); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
      var data = cx.getImageData(0, 0, w, h), px = data.data, gray = new Uint8ClampedArray(w * h);
      for (var i = 0, j = 0; i < px.length; i += 4, j++) gray[j] = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
      var lv = R.autoLevels(gray), skew = 0;
      try { skew = R.estimateSkew(lv, w, h); } catch (e) { skew = 0; }
      for (var a = 0, b = 0; a < px.length; a += 4, b++) { px[a] = px[a + 1] = px[a + 2] = lv[b]; } cx.putImageData(data, 0, 0);
      var out = cv;
      if (Math.abs(skew) >= 1) { out = document.createElement("canvas"); out.width = w; out.height = h; var c2 = out.getContext("2d"); c2.fillStyle = "#fff"; c2.fillRect(0, 0, w, h); c2.translate(w / 2, h / 2); c2.rotate(-skew * Math.PI / 180); c2.drawImage(cv, -w / 2, -h / 2); }
      var sm = document.createElement("canvas"); sm.width = 64; sm.height = 64; var sx = sm.getContext("2d", { willReadFrequently: true }); sx.drawImage(out, 0, 0, 64, 64); var sd = sx.getImageData(0, 0, 64, 64).data, sg = new Uint8ClampedArray(4096); for (var q = 0; q < 4096; q++) sg[q] = sd[q * 4];
      var imageHash = R.aHash(sg, 64, 64);
      return toBlob(out).then(function (blob) { return { blob: blob, url: URL.createObjectURL(blob), imageHash: imageHash, fileHash: fileHash, skew: skew, contrast: R.contrast(lv) }; });
    });
  }

  /* preview-mode storage for receipt blobs (cleared on reload, like all preview data) */
  var PREVIEW_BLOBS = D.receiptBlobs = D.receiptBlobs || {};
  function uploadPages(pages) {
    var uid = D.user && D.user.id, base = (uid || "preview") + "/" + D.uuid(), paths = [];
    return pages.reduce(function (p, pg, i) {
      return p.then(function () {
        if (pg.up) { paths.push(pg.path); return; }                                  // a second press does not store the photo twice
        var again = !!pg.path, path = pg.path = pg.path || base + "/p" + (i + 1) + ".jpg";
        if (!D.LIVE) { PREVIEW_BLOBS[path] = pg.url; pg.up = true; paths.push(path); return; }
        return D.sb.storage.from("receipts").upload(path, pg.blob, { contentType: "image/jpeg", upsert: false }).then(function (r) { if (r.error && !(again && /exists|duplicate/i.test(r.error.message || ""))) throw r.error; pg.up = true; paths.push(path); });
      });
    }, Promise.resolve()).then(function () { return paths; });
  }
  D.receiptUrl = function (path) {
    if (!D.LIVE) return Promise.resolve(PREVIEW_BLOBS[path] || null);
    return D.sb.storage.from("receipts").createSignedUrl(path, 300).then(function (r) { return r.error ? null : r.data.signedUrl; });
  };
  D.receiptRemove = function (paths) {
    if (!D.LIVE) { paths.forEach(function (p) { delete PREVIEW_BLOBS[p]; }); return Promise.resolve(); }
    return D.sb.storage.from("receipts").remove(paths).then(function (r) { if (r.error) throw r.error; });
  };

  /* every receipt photo of one account: <uid>/<receipt>/pN.jpg. Deleting the account removes the rows but not the stored files, so they go first. Throws if any file stays */
  D.receiptsWipe = function (uid) {
    var box = D.sb.storage.from("receipts"), total = 0;
    function ls(path) { return box.list(path, { limit: 100 }).then(function (r) { if (r.error) { if (/not found/i.test(r.error.message || "")) return []; throw r.error; } return r.data || []; }); }
    function round(n) {
      return ls(uid).then(function (dirs) {
        if (!dirs.length) return total; if (n > 200) throw new Error("receipts: too many rounds");
        return dirs.reduce(function (p, d) { return p.then(function (acc) { return d.id ? acc.concat(uid + "/" + d.name) : ls(uid + "/" + d.name).then(function (fs) { return acc.concat(fs.map(function (f) { return uid + "/" + d.name + "/" + f.name; })); }); }); }, Promise.resolve([])).then(function (paths) {
          if (!paths.length) return total;
          return box.remove(paths).then(function (r) { if (r.error) throw r.error; if (!(r.data || []).length) throw new Error("receipts: nothing was removed"); total += r.data.length; return round(n + 1); });
        });
      });
    }
    return uid ? round(0) : Promise.reject(new Error("no user"));
  };

  /* ---------- page ---------- */
  D.scanPage = function (p, q) {
    var root = el("div", { class: "page-in scan" }), pages = [], once = D.once(), stream = null, state = { cats: [], text: "", rec: null, keepText: false, engine: "" };
    function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
    function cleanup() { pages.forEach(function (pg) { if (!pg.saved) URL.revokeObjectURL(pg.url); }); pages = []; stopCam(); }
    W.addEventListener("hashchange", function once() { W.removeEventListener("hashchange", once); stopCam(); });
    function head(t) { return el("div", { class: "sec-h" }, [el("h1", { text: t }), el("a", { class: "btn quiet sm", href: "#/money", text: "إلغاء", onclick: function () { cleanup(); } })]); }
    function note(txt) { return el("p", { class: "muted small", text: txt }); }

    function addFiles(files, next) {
      var list = Array.prototype.slice.call(files || []); if (!list.length) return;
      var busy = el("p", { class: "muted", role: "status", text: "جاري تحسين الصورة…" }); root.appendChild(busy);
      list.reduce(function (pr, f) { return pr.then(function () { return processFile(f).then(function (r) { pages.push(r); }); }); }, Promise.resolve())
        .then(function () { busy.remove(); next(); }).catch(function (e) { busy.remove(); D.msg(root, e.message, true); });
    }

    /* step 1: capture */
    function captureStep() {
      root.textContent = ""; root.appendChild(head("تصوير فاتورة"));
      root.appendChild(note("الصورة تتحلّل على جهازك. ما تنرسل لأي جهة خارجية، وما ينحفظ مصروف إلا بعد ما تأكده."));
      var file = el("input", { type: "file", accept: "image/*", multiple: "multiple", hidden: "hidden" }), cam = el("input", { type: "file", accept: "image/*", capture: "environment", hidden: "hidden" });
      file.addEventListener("change", function () { addFiles(file.files, previewStep); }); cam.addEventListener("change", function () { addFiles(cam.files, previewStep); });
      var live = el("div", { class: "scan-live", hidden: "hidden" });
      var acts = el("div", { class: "stack" }, [
        el("button", { class: "btn primary", type: "button", id: "scanCam", onclick: function () { startLive(live, acts); } }, [D.icon("camera", 18), " افتح الكاميرا"]),
        el("button", { class: "btn secondary", type: "button", id: "scanUp", onclick: function () { file.click(); } }, ["اختر صورة من الجهاز"]),
        el("button", { class: "btn quiet", type: "button", onclick: function () { cam.click(); } }, ["التقط بتطبيق الكاميرا"]),
        el("button", { class: "btn quiet", type: "button", onclick: function () { state.rec = R.parse("", { today: D.now().ymd }); state.text = ""; state.manual = true; reviewStep(); } }, ["إدخال يدوي بدون صورة"])
      ]);
      root.appendChild(acts); root.appendChild(live); root.appendChild(file); root.appendChild(cam);
      if (pages.length) previewStep();
    }
    function startLive(live, acts) {
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return D.msg(root, "المتصفح ما يدعم الكاميرا المباشرة. استخدم 'اختر صورة'.", true);
      var facing = "environment";
      function open() {
        stopCam();
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 2560 } }, audio: false }).then(function (s) {
          stream = s; live.hidden = false; acts.hidden = true; live.textContent = "";
          var v = el("video", { autoplay: "autoplay", playsinline: "playsinline", muted: "muted" }); v.srcObject = s; v.muted = true;
          live.appendChild(v);
          live.appendChild(el("div", { class: "row2" }, [
            el("button", { class: "btn primary", type: "button", id: "scanShot", text: "التقط", onclick: function () {
              var cv = document.createElement("canvas"); cv.width = v.videoWidth || 1280; cv.height = v.videoHeight || 960; cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
              cv.toBlob(function (b) { stopCam(); addFiles([new File([b], "cam.jpg", { type: "image/jpeg" })], previewStep); }, "image/jpeg", 0.92);
            } }),
            el("button", { class: "btn secondary", type: "button", text: "بدّل الكاميرا", onclick: function () { facing = facing === "environment" ? "user" : "environment"; open(); } })
          ]));
          live.appendChild(el("button", { class: "btn quiet", type: "button", text: "إغلاق الكاميرا", onclick: function () { stopCam(); captureStep(); } }));
        }).catch(function (e) { acts.hidden = false; live.hidden = true; D.msg(root, "ما كدرت أفتح الكاميرا (" + (e && e.name === "NotAllowedError" ? "ما انعطت صلاحية" : "غير متوفرة") + "). تكدر تختار صورة بدلها.", true); });
      }
      open();
    }

    /* step 2: preview + pages */
    function previewStep() {
      stopCam(); root.textContent = ""; root.appendChild(head("معاينة الفاتورة"));
      var grid = el("div", { class: "scan-pages" });
      pages.forEach(function (pg, i) {
        grid.appendChild(el("figure", { class: "scan-pg" }, [el("img", { src: pg.url, alt: "صفحة " + (i + 1) }), el("figcaption", { class: "small", text: "صفحة " + (i + 1) + (Math.abs(pg.skew) >= 1 ? " · عدّلت الميلان" : "") }),
          el("button", { class: "btn quiet sm", type: "button", text: "حذف", onclick: function () { URL.revokeObjectURL(pg.url); pages.splice(i, 1); pages.length ? previewStep() : captureStep(); } })]));
      });
      root.appendChild(grid);
      var more = el("input", { type: "file", accept: "image/*", multiple: "multiple", hidden: "hidden" }); more.addEventListener("change", function () { addFiles(more.files, previewStep); });
      root.appendChild(el("div", { class: "stack" }, [
        el("button", { class: "btn secondary", type: "button", text: "＋ أضف صفحة (فاتورة طويلة)", onclick: function () { more.click(); } }), more,
        el("button", { class: "btn primary", type: "button", id: "scanGo", text: "حلّل الفاتورة", onclick: analyze }),
        el("button", { class: "btn quiet", type: "button", text: "صوّر من جديد", onclick: function () { cleanup(); captureStep(); } })]));
    }

    /* step 3: OCR */
    function analyze() {
      root.textContent = ""; root.appendChild(head("جاري القراءة"));
      var bar = el("progress", { max: "1", value: "0", "aria-label": "تقدم القراءة" }), msg = el("p", { class: "muted", role: "status", text: "أحمّل محرك القراءة أول مرة… قد ياخذ دقيقة." });
      root.appendChild(msg); root.appendChild(bar);
      var texts = [];
      pages.reduce(function (pr, pg, i) { return pr.then(function () { msg.textContent = "أقرأ صفحة " + (i + 1) + " من " + pages.length + "…"; return D.ocr.run(pg.blob, function (f) { bar.value = f; }).then(function (r) { texts.push(r.text); state.engine = r.engine; }); }); }, Promise.resolve())
        .then(function () { state.text = R.mergePages(texts); state.rec = R.parse(state.text, { today: D.now().ymd }); state.manual = false; reviewStep(); })
        .catch(function (e) {
          root.textContent = ""; root.appendChild(head("ما كدرت أقرأ الفاتورة"));
          root.appendChild(el("p", { text: e.message || "فشلت القراءة." })); root.appendChild(note("تكدر تدخل البيانات يدوياً وتحتفظ بالصورة مع المصروف."));
          root.appendChild(el("div", { class: "stack" }, [el("button", { class: "btn primary", type: "button", text: "إدخال يدوي مع الصورة", onclick: function () { state.rec = R.parse("", { today: D.now().ymd }); state.text = ""; state.manual = true; reviewStep(); } }), el("button", { class: "btn secondary", type: "button", text: "حاول مرة ثانية", onclick: analyze })]));
        });
    }

    /* step 4: review */
    function reviewStep() {
      root.textContent = ""; root.appendChild(head("راجع وأكّد"));
      var rec = state.rec, f = {}; var catByName = {}; state.cats.forEach(function (c) { catByName[c.name] = c; });
      Promise.all([state.cats.length ? state.cats : D.db.categories(), D.db.all("expenses")]).then(function (r) {
        state.cats = r[0]; state.cats.forEach(function (c) { catByName[c.name] = c; });
        var existing = r[1].filter(function (x) { return x.receipt_hash || x.receipt_path || x.spent_on; });
        draw(existing);
      }).catch(function (e) { root.appendChild(D.errBox(e)); });

      function badge(level) { return el("span", { class: "conf c-" + level, text: "الثقة: " + CONF[level || "none"] }); }
      function draw(existing) {
        var hasWarn = rec.warnings.filter(function (w) { return WARN[w]; });
        if (pages.length) { var th = el("div", { class: "scan-pages sm" }); pages.forEach(function (pg, i) { th.appendChild(el("img", { src: pg.url, alt: "صفحة " + (i + 1) })); }); root.appendChild(th); }
        var dupBox = el("div"); root.appendChild(dupBox);
        var warn = el("div", { class: "scan-warn", role: "status" }); hasWarn.forEach(function (w) { warn.appendChild(el("p", { text: WARN[w] })); }); rec.warnings.forEach(function (w) { if (/^currency_/.test(w)) warn.appendChild(el("p", { text: "⚠ العملة بالفاتورة (" + w.slice(9) + ") مو دينار. المبلغ لازم يكون بالدينار." })); if (/^date_/.test(w) && !WARN[w]) warn.appendChild(el("p", { text: "⚠ تأكد من التاريخ." })); });
        if (warn.children.length) root.appendChild(warn);

        f.total = el("input", { id: "scTotal", class: "num", type: "text", inputmode: "numeric", value: rec.total ? D.fmt(rec.total) : "", placeholder: "0" });
        D.amount.field(f.total); f.total.addEventListener("input", refresh);
        f.store = el("input", { id: "scStore", type: "text", value: rec.store || "", placeholder: "اسم المحل" });
        f.date = el("input", { id: "scDate", type: "date", class: "num", value: rec.date || D.now().ymd }); f.date.addEventListener("change", refresh);
        f.cat = el("select", { id: "scCat" }); f.cat.appendChild(el("option", { value: "", text: "— اختر التصنيف —" }));
        var COMMIT = ["الإيجار", "المولد", "الإنترنت", "الهاتف", "الأقساط", "الديون", "التزامات العائلة", "الكهرباء", "الماء"];
        state.cats.filter(function (c) { return !COMMIT.some(function (k) { return String(c.name).indexOf(k) !== -1; }); }).forEach(function (c) { var o = el("option", { value: c.id, text: c.name }); if (rec.category && c.name === rec.category) o.selected = true; f.cat.appendChild(o); });
        f.serial = el("input", { id: "scSerial", type: "text", value: rec.serial || "", placeholder: "رقم الفاتورة (اختياري)" });
        function lab(t, node, b) { return el("div", null, [el("label", { text: t }), node, b ? badge(b) : null].filter(Boolean)); }
        root.appendChild(el("section", { class: "card stack" }, [lab("المبلغ الإجمالي (د.ع)", f.total, rec.conf.total), lab("المحل", f.store, rec.conf.store), lab("التاريخ", f.date, rec.conf.date), lab("التصنيف", f.cat, rec.conf.category), lab("رقم الفاتورة", f.serial)]));

        if (rec.items.length || rec.subtotal || rec.discount || rec.tax) {
          var tb = el("div", { class: "scan-items" });
          rec.items.forEach(function (it) { tb.appendChild(el("div", { class: "row2" }, [el("span", { text: (it.qty && it.qty !== 1 ? it.qty + "× " : "") + it.name }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(it.price) })])); });
          [["المجموع", rec.subtotal], ["الخصم", rec.discount], ["الضريبة", rec.tax]].forEach(function (x) { if (x[1]) tb.appendChild(el("div", { class: "row2 muted" }, [el("span", { text: x[0] }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(x[1]) })])); });
          root.appendChild(el("section", { class: "card" }, [el("h2", { class: "h2", text: "التفاصيل المقروءة" }), tb]));
        }

        var ta = el("textarea", { id: "scText", rows: "6", class: "scan-text", spellcheck: "false" }); ta.value = state.text || "";
        var keep = el("input", { type: "checkbox", id: "scKeep" });
        var det = el("details", { class: "card" }, [el("summary", { text: "النص المقروء (تكدر تصحّحه)" }), ta,
          el("button", { class: "btn secondary sm", type: "button", text: "أعد التحليل بالنص المصحَّح", onclick: function () { state.text = ta.value; state.rec = R.parse(state.text, { today: D.now().ymd }); reviewStep(); } }),
          el("label", { class: "chk" }, [keep, " احتفظ بالنص مع المصروف"])]);
        root.appendChild(det);

        var must = el("input", { type: "checkbox", id: "scOk" }), mustRow = el("label", { class: "chk" }, [must, " راجعت المبلغ والتاريخ وهما صحيحين"]);
        var needOk = rec.conf.total !== "high" || rec.conf.date !== "high" || hasWarn.length > 0 || state.manual;
        if (needOk) root.appendChild(mustRow);
        var override = el("input", { type: "checkbox", id: "scOver" }), overRow = el("label", { class: "chk", hidden: "hidden" }, [override, " أكيد أريد أسجلها حتى لو مكررة"]);
        root.appendChild(overRow);
        var save = el("button", { class: "btn primary", type: "button", id: "scSave", text: "سجّل المصروف" }), cancelB = el("button", { class: "btn quiet", type: "button", text: "ألغِ", onclick: function () { cleanup(); D.go("/money"); } });
        root.appendChild(el("div", { class: "stack" }, [save, cancelB]));
        var msgHost = el("div"); root.appendChild(msgHost);

        var dup = { level: "none" };
        function cur() { var t = f.total.num() || 0; return { store: f.store.value.trim(), date: f.date.value, total: t, serial: f.serial.value.trim() || null, fileHash: pages[0] && pages[0].fileHash, imageHash: pages[0] && pages[0].imageHash }; }
        function refresh() {
          dup = R.checkDuplicate(cur(), existing); dupBox.textContent = "";
          if (dup.level !== "none") dupBox.appendChild(el("div", { class: "scan-warn dup-" + dup.level, role: "alert" }, [el("p", { text: DUP[dup.level] }), dup.match ? el("a", { href: "#/money/expenses/" + dup.match.id, text: "افتح المصروف المسجّل" }) : null].filter(Boolean)));
          overRow.hidden = dup.level !== "exact"; if (dup.level !== "exact") override.checked = false;
        }
        refresh();
        save.addEventListener("click", function () {
          var c = cur(); msgHost.textContent = "";
          if (!(c.total > 0)) return D.msg(msgHost, f.total.bad() || "اكتب مبلغاً صحيحاً.", true);
          if (!c.date) return D.msg(msgHost, "اختر التاريخ.", true);
          if (needOk && !must.checked) return D.msg(msgHost, "أكّد انك راجعت المبلغ والتاريخ.", true);
          if (dup.level === "exact" && !override.checked) return D.msg(msgHost, "الفاتورة مكررة. علّم الخيار إذا تريد تسجلها فعلاً.", true);
          save.disabled = true; save.textContent = "جاري الحفظ…";
          (pages.length ? uploadPages(pages) : Promise.resolve([])).then(function (paths) {
            var meta = { store: c.store || null, serial: c.serial, subtotal: rec.subtotal, discount: rec.discount, tax: rec.tax, currency: rec.currency, items: rec.items, pages: paths, fileHash: c.fileHash || null, conf: rec.conf, engine: state.engine || (state.manual ? "manual" : null), manual: !!state.manual, duplicateOverride: dup.level === "exact" };
            var row = { amount: c.total, spent_on: c.date, description: c.store || "فاتورة", category_id: f.cat.value || null, receipt_path: paths[0] || null, receipt_hash: c.imageHash || null, receipt_text: keep.checked ? (ta.value || null) : null, receipt_meta: meta };
            return once.insert("expenses", row).then(function (x) { pages.forEach(function (pg) { pg.saved = true; }); stopCam(); D.toast("انحفظت الفاتورة: " + D.fmt(c.total) + " د.ع"); D.go("/money/expenses/" + x.id); });
          }).catch(function (e) { save.disabled = false; save.textContent = "سجّل المصروف"; D.msg(msgHost, D.saveErr(e, "ما انحفظت"), true); });
        });
      }
    }
    captureStep();
    return root;
  };

  /* ---------- receipt section inside the expense detail page ---------- */
  D.receiptSection = function (x) {
    var meta = x.receipt_meta || {}, paths = (meta.pages && meta.pages.length) ? meta.pages : (x.receipt_path ? [x.receipt_path] : []);
    if (!paths.length && !meta.items && !x.receipt_text) return null;
    var box = el("section", { class: "card stack receipt-sec" }, [el("h2", { class: "h2", text: "الفاتورة" })]);
    if (meta.store || meta.serial) box.appendChild(el("p", { class: "muted", text: [meta.store, meta.serial ? "رقم " + meta.serial : ""].filter(Boolean).join(" · ") }));
    var imgs = el("div", { class: "scan-pages" }); box.appendChild(imgs);
    paths.forEach(function (p, i) { D.receiptUrl(p).then(function (u) { if (u) imgs.appendChild(el("a", { href: u, target: "_blank", rel: "noopener" }, [el("img", { src: u, alt: "صفحة " + (i + 1) })])); }).catch(function () {}); });
    if (meta.items && meta.items.length) { var tb = el("div", { class: "scan-items" }); meta.items.forEach(function (it) { tb.appendChild(el("div", { class: "row2" }, [el("span", { text: it.name }), el("bdi", { dir: "ltr", class: "num", text: D.fmt(it.price) })])); }); box.appendChild(tb); }
    if (x.receipt_text) box.appendChild(el("details", null, [el("summary", { text: "النص المقروء" }), el("pre", { class: "scan-text", text: x.receipt_text })]));
    if (paths.length) box.appendChild(el("button", { class: "btn danger sm", type: "button", id: "rcDel", text: "احذف صورة الفاتورة", onclick: function () {
      if (!W.confirm("تحذف صورة الفاتورة؟ المصروف يبقى.")) return;
      D.receiptRemove(paths).then(function () { var m2 = Object.assign({}, meta, { pages: [] }); return D.db.update("expenses", x.id, { receipt_path: null, receipt_hash: null, receipt_meta: m2 }); }).then(function () { D.toast("انحذفت صورة الفاتورة"); D.render(); }).catch(function (e) { D.toast("ما انحذفت: " + e.message); });
    } }));
    return box;
  };
})(window);
