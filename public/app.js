const API_ENDPOINT = "/api/v1/bug-reports";
const MAX_SCREENSHOTS = 3;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;   // 5 MB
const MAX_VIDEO_BYTES = 30 * 1024 * 1024;  // 30 MB
const MAX_RECORD_SECONDS = 60;

const I18N = {
  en: {
    headerTitle: "Bug Report Center",
    pageTitle: "Report a Bug",
    pageSubtitle:
      "Encountered an issue on our website or in a Vyllo game? Share the details below so our team can investigate and resolve it.",
    labelProduct: "Game or Website *",
    labelPlatform: "Platform *",
    labelCategory: "Issue Type *",
    labelPageUrl: "Page URL Where Issue Happened *",
    labelDeviceModel: "Device Model *",
    labelOsVersion: "OS Version *",
    labelDescription: "Describe What Happened",
    descOrVoiceHint: "Write a description or record a voice note below",
    placeholderDescription:
      "What were you doing when the bug happened? What did you expect to happen?",
    labelVoice: "Voice Note (Optional, max 60s)",
    btnStartRecord: "Record Voice Note",
    btnStopRecord: "Stop Recording",
    btnRemove: "Remove",
    labelScreenshots: "Screenshots (Up to 3 images, max 5MB each)",
    dropScreenshots: "Choose from Gallery (JPG, PNG, WebP)",
    btnTakePhoto: "Take Photo with Camera",
    labelVideo: "Short Video (1 clip, max 30MB)",
    dropVideo: "Choose from Gallery (MP4, MOV, WebM)",
    btnRecordVideo: "Record Video with Camera",
    labelContact: "Email for Follow-Up (Optional)",
    btnSubmit: "Submit Bug Report",
    btnSubmitting: "Submitting...",
    successTitle: "Report Submitted",
    successBody:
      "Thank you for helping us improve Vyllo Games. Save your reference code below:",
    reportAnother: "Submit Another Report",
    errTooManyReports:
      "You have submitted too many reports today. Please try again tomorrow.",
    errMissingDetails:
      "Please write a description or record a voice note before submitting.",
    errMissingGameMeta:
      "Please enter the device model and OS version.",
    errMissingUrl: "Please enter the webpage URL where the issue happened.",
    errMaxImages: "You can attach up to 3 screenshots.",
    errImageSize: "Each screenshot must be under 5MB.",
    errVideoSize: "Video file must be under 30MB (try trimming to ~20 seconds).",
    errStillRecording: "Please stop your voice recording before submitting.",
    errMicUnsupported:
      "Microphone recording is not supported in this browser. Please open this page in Safari or Chrome.",
    errMicDenied: "Microphone access was denied or is unavailable on this browser.",
    errServer: "Could not submit your report right now. Please try again shortly."
  },
  ar: {
    headerTitle: "مركز الإبلاغ عن المشاكل",
    pageTitle: "الإبلاغ عن مشكلة",
    pageSubtitle:
      "واجهت مشكلة في موقعنا أو في إحدى ألعاب Vyllo؟ شاركنا التفاصيل أدناه ليتمكن فريقنا من التحقق منها وحلها.",
    labelProduct: "اللعبة أو الموقع *",
    labelPlatform: "المنصة *",
    labelCategory: "نوع المشكلة *",
    labelPageUrl: "رابط الصفحة التي حدثت فيها المشكلة *",
    labelDeviceModel: "نوع الجهاز *",
    labelOsVersion: "إصدار النظام *",
    labelDescription: "اشرح ما حدث",
    descOrVoiceHint: "اكتب وصف المشكلة أو سجل ملاحظة صوتية بالأسفل",
    placeholderDescription:
      "ماذا كنت تفعل عند حدوث المشكلة؟ وما الذي كنت تتوقع حدوثه؟",
    labelVoice: "تسجيل صوتي (اختياري، بحد أقصى 60 ثانية)",
    btnStartRecord: "بدء التسجيل الصوتي",
    btnStopRecord: "إيقاف التسجيل",
    btnRemove: "حذف",
    labelScreenshots: "لقطات شاشة (حتى 3 صور، بحد أقصى 5 ميجابايت لكل صورة)",
    dropScreenshots: "اختيار من المعرض (JPG, PNG, WebP)",
    btnTakePhoto: "التقاط صورة بالكاميرا",
    labelVideo: "فيديو قصير (مقطع واحد، بحد أقصى 30 ميجابايت)",
    dropVideo: "اختيار من المعرض (MP4, MOV, WebM)",
    btnRecordVideo: "تصوير فيديو بالكاميرا",
    labelContact: "البريد الإلكتروني للمتابعة (اختياري)",
    btnSubmit: "إرسال البلاغ",
    btnSubmitting: "جاري الإرسال...",
    successTitle: "تم استلام بلاغك بنجاح",
    successBody:
      "شكرًا لمساعدتنا في تحسين ألعاب Vyllo Games. احتفظ برقم المتابعة أدناه:",
    reportAnother: "إرسال بلاغ آخر",
    errTooManyReports:
      "لقد أرسلت عددًا كبيرًا من البلاغات اليوم. يرجى المحاولة مرة أخرى غدًا.",
    errMissingDetails:
      "يرجى كتابة وصف للمشكلة أو تسجيل ملاحظة صوتية قبل الإرسال.",
    errMissingGameMeta:
      "يرجى إدخال نوع الجهاز وإصدار النظام.",
    errMissingUrl: "يرجى إدخال رابط الصفحة التي ظهرت فيها المشكلة.",
    errMaxImages: "يمكنك إرفاق 3 لقطات شاشة كحد أقصى.",
    errImageSize: "يجب أن يكون حجم كل صورة أقل من 5 ميجابايت.",
    errVideoSize: "يجب أن يكون حجم الفيديو أقل من 30 ميجابايت (حاول تقصيره إلى 20 ثانية).",
    errStillRecording: "يرجى إيقاف التسجيل الصوتي أولاً قبل إرسال البلاغ.",
    errMicUnsupported:
      "التسجيل الصوتي غير مدعوم في هذا المتصفح. يرجى فتح الصفحة في Safari أو Chrome.",
    errMicDenied: "تعذر الوصول إلى الميكروفون أو تم رفض الإذن في المتصفح.",
    errServer: "تعذر إرسال البلاغ حاليًا. يرجى المحاولة بعد قليل."
  }
};

const state = {
  lang: "en",
  config: null,
  selectedCategory: "crash",
  screenshots: [],
  videoFile: null,
  audioBlob: null,
  audioExt: "webm",
  mediaRecorder: null,
  recordInterval: null,
  recordSeconds: 0
};

document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get("lang") === "ar") state.lang = "ar";

  // Pre-fill URL if routed from the floating button (?from= or ?url=)
  const fromPath = params.get("from") || params.get("url");
  if (fromPath) {
    document.getElementById("pageUrlInput").value =
      fromPath.startsWith("http") ? fromPath : `${window.location.origin}${fromPath}`;
  }

  if (params.get("demo429") === "1") {
    showAlert(I18N[state.lang].errTooManyReports, "warning");
  }

  const res = await fetch("games-config.json", { cache: "no-store" });
  state.config = await res.json();

  bindEvents();
  applyLanguage();
});

function bindEvents() {
  document.getElementById("langToggle").addEventListener("click", () => {
    state.lang = state.lang === "en" ? "ar" : "en";
    applyLanguage();
  });

  document.getElementById("productSelect").addEventListener("change", () => {
    populatePlatforms();
    toggleEnvironmentFields();
  });

  document.getElementById("screenshotsInput").addEventListener("change", handleScreenshots);
  document.getElementById("cameraPhotoInput").addEventListener("change", handleScreenshots);
  document.getElementById("videoInput").addEventListener("change", handleVideo);
  document.getElementById("cameraVideoInput").addEventListener("change", handleVideo);
  document.getElementById("recordBtn").addEventListener("click", toggleRecording);
  document.getElementById("deleteAudioBtn").addEventListener("click", clearAudio);
  document.getElementById("bugForm").addEventListener("submit", handleSubmit);
  document.getElementById("resetFormBtn").addEventListener("click", resetForm);
}

function applyLanguage() {
  const isAr = state.lang === "ar";
  document.documentElement.lang = state.lang;
  document.documentElement.dir = isAr ? "rtl" : "ltr";
  document.getElementById("langToggle").textContent = isAr ? "English" : "العربية";

  const dict = I18N[state.lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key]) el.placeholder = dict[key];
  });

  populateProducts();
  populatePlatforms();
  renderCategories();
  toggleEnvironmentFields();
}

function populateProducts() {
  const select = document.getElementById("productSelect");
  const prev = select.value;
  select.innerHTML = "";

  state.config.products.forEach((prod) => {
    const opt = document.createElement("option");
    opt.value = prod.id;
    opt.textContent = prod.name[state.lang];
    select.appendChild(opt);
  });

  if (prev) select.value = prev;
}

function populatePlatforms() {
  const productId = document.getElementById("productSelect").value;
  const product = state.config.products.find((p) => p.id === productId);
  const select = document.getElementById("platformSelect");
  const prev = select.value;
  select.innerHTML = "";

  if (!product) return;
  product.platforms.forEach((platKey) => {
    const opt = document.createElement("option");
    opt.value = platKey;
    opt.textContent = state.config.platforms[platKey]?.[state.lang] || platKey;
    select.appendChild(opt);
  });

  if (product.platforms.includes(prev)) select.value = prev;
}

function toggleEnvironmentFields() {
  const productId = document.getElementById("productSelect").value;
  const product = state.config.products.find((p) => p.id === productId);
  const isWeb = product?.type === "web";

  document.getElementById("webFields").classList.toggle("hidden", !isWeb);
  document.getElementById("gameFields").classList.toggle("hidden", isWeb);
}

function renderCategories() {
  const wrap = document.getElementById("categoryGroup");
  wrap.innerHTML = "";

  state.config.categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pill-btn ${state.selectedCategory === cat.id ? "active" : ""}`;
    btn.textContent = cat[state.lang];
    btn.addEventListener("click", () => {
      state.selectedCategory = cat.id;
      renderCategories();
    });
    wrap.appendChild(btn);
  });
}

/* --- Voice Recording (MediaRecorder with Safari MP4/AAC fallback) --- */
async function toggleRecording() {
  if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
    state.mediaRecorder.stop();
    return;
  }

  hideAlert();

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
    showAlert(I18N[state.lang].errMicUnsupported, "error");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferredTypes = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/aac"
    ];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";

    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      clearInterval(state.recordInterval);

      const actualMime = chunks[0]?.type || recorder.mimeType || mimeType || "audio/webm";
      state.audioExt = actualMime.includes("mp4") || actualMime.includes("aac") ? "m4a" : "webm";
      state.audioBlob = new Blob(chunks, { type: actualMime });

      const audioEl = document.getElementById("audioPreview");
      audioEl.src = URL.createObjectURL(state.audioBlob);
      audioEl.load();
      document.getElementById("audioPreviewWrap").classList.remove("hidden");

      const recBtn = document.getElementById("recordBtn");
      recBtn.classList.remove("recording");
      document.getElementById("recordBtnText").textContent = I18N[state.lang].btnStartRecord;
      document.getElementById("recordTimer").classList.add("hidden");
    };

    state.mediaRecorder = recorder;
    state.recordSeconds = 0;
    recorder.start(250);

    const recBtn = document.getElementById("recordBtn");
    recBtn.classList.add("recording");
    document.getElementById("recordBtnText").textContent = I18N[state.lang].btnStopRecord;

    const timerEl = document.getElementById("recordTimer");
    timerEl.classList.remove("hidden");
    timerEl.textContent = "00:00 / 01:00";

    state.recordInterval = setInterval(() => {
      state.recordSeconds += 1;
      const secs = String(state.recordSeconds).padStart(2, "0");
      timerEl.textContent = `00:${secs} / 01:00`;
      if (state.recordSeconds >= MAX_RECORD_SECONDS) {
        recorder.stop();
      }
    }, 1000);
  } catch {
    showAlert(I18N[state.lang].errMicDenied, "error");
  }
}

function clearAudio() {
  state.audioBlob = null;
  document.getElementById("audioPreview").src = "";
  document.getElementById("audioPreviewWrap").classList.add("hidden");
}

/* --- File Uploads --- */
function handleScreenshots(e) {
  hideAlert();
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    if (state.screenshots.length >= MAX_SCREENSHOTS) {
      showAlert(I18N[state.lang].errMaxImages, "error");
      break;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showAlert(I18N[state.lang].errImageSize, "error");
      continue;
    }
    state.screenshots.push(file);
  }
  e.target.value = "";
  renderScreenshotPreviews();
}

function renderScreenshotPreviews() {
  const wrap = document.getElementById("screenshotPreviews");
  wrap.innerHTML = "";
  state.screenshots.forEach((file, idx) => {
    const item = document.createElement("div");
    item.className = "thumb-item";

    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = file.name;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thumb-remove";
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      state.screenshots.splice(idx, 1);
      renderScreenshotPreviews();
    });

    item.append(img, btn);
    wrap.appendChild(item);
  });
}

function handleVideo(e) {
  hideAlert();
  const file = e.target.files?.[0];
  if (!file) return;

  if (file.size > MAX_VIDEO_BYTES) {
    showAlert(I18N[state.lang].errVideoSize, "error");
    e.target.value = "";
    return;
  }
  state.videoFile = file;
  renderVideoPreview();
}

function renderVideoPreview() {
  const wrap = document.getElementById("videoPreviewWrap");
  wrap.innerHTML = "";
  if (!state.videoFile) return;

  const chip = document.createElement("div");
  chip.className = "file-chip";
  const mb = (state.videoFile.size / (1024 * 1024)).toFixed(1);
  chip.innerHTML = `<span>${state.videoFile.name} (${mb} MB)</span>`;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-icon-danger";
  btn.textContent = I18N[state.lang].btnRemove;
  btn.addEventListener("click", () => {
    state.videoFile = null;
    document.getElementById("videoInput").value = "";
    document.getElementById("cameraVideoInput").value = "";
    renderVideoPreview();
  });

  chip.appendChild(btn);
  wrap.appendChild(chip);
}

/* --- Validation & Submission --- */
async function handleSubmit(e) {
  e.preventDefault();
  hideAlert();
  const dict = I18N[state.lang];

  if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
    return showAlert(dict.errStillRecording, "error");
  }

  const productId = document.getElementById("productSelect").value;
  const product = state.config.products.find((p) => p.id === productId);
  const description = document.getElementById("descriptionInput").value.trim();

  if (product?.type === "web") {
    if (!document.getElementById("pageUrlInput").value.trim()) {
      return showAlert(dict.errMissingUrl, "error");
    }
  } else {
    const dev = document.getElementById("deviceModelInput").value.trim();
    const os = document.getElementById("osVersionInput").value.trim();
    if (!dev || !os) {
      return showAlert(dict.errMissingGameMeta, "error");
    }
  }

  if (!description && !state.audioBlob) {
    return showAlert(dict.errMissingDetails, "error");
  }

  const formData = new FormData(e.target);
  formData.append("category", state.selectedCategory);
  formData.append("locale", state.lang);
  formData.append("auto_user_agent", navigator.userAgent);

  state.screenshots.forEach((file) => formData.append("screenshots", file));
  if (state.videoFile) formData.append("video", state.videoFile);
  if (state.audioBlob) {
    formData.append("voice_note", state.audioBlob, `voice_note.${state.audioExt}`);
  }

  const submitBtn = document.getElementById("submitBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = dict.btnSubmitting;

  try {
    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      body: formData
    });

    if (response.status === 429) {
      showAlert(dict.errTooManyReports, "warning");
      return;
    }

    if (!response.ok) {
      throw new Error("Server error");
    }

    const data = await response.json();
    document.getElementById("ticketCodeDisplay").textContent =
      data.ticket_code || "VYL-2026-1001";
    document.getElementById("bugForm").classList.add("hidden");
    document.getElementById("successView").classList.remove("hidden");
  } catch {
    showAlert(dict.errServer, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = dict.btnSubmit;
  }
}

function resetForm() {
  document.getElementById("bugForm").reset();
  state.screenshots = [];
  state.videoFile = null;
  clearAudio();
  renderScreenshotPreviews();
  renderVideoPreview();
  toggleEnvironmentFields();
  hideAlert();

  document.getElementById("successView").classList.add("hidden");
  document.getElementById("bugForm").classList.remove("hidden");
}

function showAlert(message, type = "error") {
  const banner = document.getElementById("alertBanner");
  banner.textContent = message;
  banner.className = `alert ${type === "warning" ? "warning" : ""}`;
}

function hideAlert() {
  const banner = document.getElementById("alertBanner");
  banner.className = "alert hidden";
}
