// SabzLoop frontend. DEMO ONLY: no backend calls, no API keys, no real AI.

// ---------- Small helpers ----------
const $ = (selector) => document.querySelector(selector);

// Show a short message at the bottom of the screen.
let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 3500);
}

// ---------- Mobile menu ----------
const menuToggle = $("#menuToggle");
const navMenu = $("#navMenu");

function setMenuOpen(isOpen) {
  navMenu.classList.toggle("open", isOpen);
  menuToggle.setAttribute("aria-expanded", String(isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
}
menuToggle.addEventListener("click", () => setMenuOpen(!navMenu.classList.contains("open")));
// Close the menu after tapping a link.
navMenu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenuOpen(false); });

// ---------- Generic demo buttons (e.g. Login) ----------
document.querySelectorAll("[data-toast]").forEach((btn) =>
  btn.addEventListener("click", () => showToast(btn.dataset.toast))
);

// ---------- Rewards (demo only) ----------
document.querySelectorAll("[data-reward]").forEach((btn) =>
  btn.addEventListener("click", () =>
    showToast(`Demo: "${btn.dataset.reward}" was not really redeemed. Rewards are not live yet.`)
  )
);

// ---------- Animated demo statistics ----------
function animateCounter(el) {
  const target = Number(el.dataset.count);
  const steps = 40;
  let step = 0;
  const timer = setInterval(() => {
    step++;
    el.textContent = Math.round((target * step) / steps).toLocaleString();
    if (step >= steps) clearInterval(timer);
  }, 30);
}
const statObserver = new IntersectionObserver((entries, obs) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) { animateCounter(entry.target); obs.unobserve(entry.target); }
  });
});
document.querySelectorAll("[data-count]").forEach((el) => statObserver.observe(el));

// ---------- Scanner: upload, preview, validate ----------
const MAX_SIZE_MB = 5;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const dropzone = $("#dropzone");
const fileInput = $("#fileInput");
const dropPrompt = $("#dropPrompt");
const previewBox = $("#previewBox");
const previewImg = $("#previewImg");
const analyzeBtn = $("#analyzeBtn");
const removeBtn = $("#removeBtn");
const uploadError = $("#uploadError");
const resultBox = $("#result");

function showUploadError(message) {
  showAnalyzeError(""); // clear any old analysis error too
  uploadError.textContent = message;
  uploadError.hidden = !message;
}

// Check the file, then show a preview.
function handleFile(file) {
  showUploadError("");
  if (!file) return;
  if (!ALLOWED_TYPES.includes(file.type)) {
    showUploadError("Please choose a JPG, PNG or WEBP image.");
    return;
  }
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    showUploadError(`That image is too large. Please choose one under ${MAX_SIZE_MB} MB.`);
    return;
  }
  if (previewImg.src.startsWith("blob:")) URL.revokeObjectURL(previewImg.src);
  selectedFile = file; // remember the file so Analyze Item can send it
  previewImg.src = URL.createObjectURL(file);
  dropPrompt.hidden = true;
  previewBox.hidden = false;
  removeBtn.hidden = false;
  analyzeBtn.disabled = false;
  resultBox.hidden = true;
}

function resetUpload() {
  if (previewImg.src.startsWith("blob:")) URL.revokeObjectURL(previewImg.src);
  previewImg.removeAttribute("src");
  fileInput.value = "";
  selectedFile = null;
  dropPrompt.hidden = false;
  previewBox.hidden = true;
  removeBtn.hidden = true;
  analyzeBtn.disabled = true;
  resultBox.hidden = true;
  showUploadError("");
}

$("#browseBtn").addEventListener("click", (e) => { e.stopPropagation(); fileInput.click(); });
dropzone.addEventListener("click", () => { if (previewBox.hidden) fileInput.click(); });
dropzone.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && previewBox.hidden) { e.preventDefault(); fileInput.click(); }
});
fileInput.addEventListener("change", () => handleFile(fileInput.files[0]));
removeBtn.addEventListener("click", resetUpload);

// Drag and drop
["dragenter", "dragover"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); })
);
["dragleave", "drop"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove("drag-over"); })
);
dropzone.addEventListener("drop", (e) => handleFile(e.dataTransfer.files[0]));

const WALLET_URL = "http://localhost:3000/api/wallet";
const DEPOSIT_URL = "http://localhost:3000/api/confirm-deposit";

let currentAnalysisId = null;

const depositBtn = $("#depositBtn");
const depositSuccess = $("#depositSuccess");
const depositError = $("#depositError");

// ---------- Scanner: real analysis through our backend (Gemini) ----------
const API_URL = "http://localhost:3000/api/analyze-image";
const REQUEST_TIMEOUT_MS = 70000; // a little longer than the server's 60 s limit
let selectedFile = null; // set in handleFile(), cleared in resetUpload()

const loader = $("#loader");
const analyzeError = $("#analyzeError");

const MATERIAL_LABELS = {
  plastic: "Plastic",
  aluminium: "Aluminium",
  glass: "Glass",
  paper_cardboard: "Paper / cardboard",
  other_metal: "Other metal",
  organic: "Organic waste",
  other: "Other",
};

function showAnalyzeError(message) {
  analyzeError.textContent = message;
  analyzeError.hidden = !message;
}

// Turn the loading state on or off.
function setAnalyzing(isBusy) {
  analyzeBtn.disabled = isBusy;
  removeBtn.disabled = isBusy;
  analyzeBtn.textContent = isBusy ? "Analyzing..." : "Analyze Item";
  loader.hidden = !isBusy;
}



function displayResult(r, data) {
  currentAnalysisId = data.analysisId;

  $("#resItem").textContent = r.itemName;
  $("#resMaterial").textContent =
    MATERIAL_LABELS[r.materialCategory] || "Other";

  $("#resRecyclable").textContent =
    r.recyclable ? "Generally yes" : "Generally no";

  $("#resPoints").textContent =
    data.pointsAvailable > 0
      ? `${data.pointsAvailable} points if deposited`
      : "0 points (not eligible)";

  $("#resTip").textContent =
    r.tip || "No tip available for this item.";

  depositSuccess.hidden = true;
  depositError.hidden = true;

  depositBtn.hidden = data.pointsAvailable <= 0;
  depositBtn.disabled = false;
  depositBtn.textContent = "Confirm Deposit";

  resultBox.hidden = false;
}

depositBtn.addEventListener("click", async () => {
  if (!currentAnalysisId) {
    depositError.textContent = "Please analyze an item first.";
    depositError.hidden = false;
    return;
  }

  depositBtn.disabled = true;
  depositBtn.textContent = "Confirming...";
  depositError.hidden = true;
  depositSuccess.hidden = true;

  try {
    const response = await fetch(DEPOSIT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        analysisId: currentAnalysisId
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Deposit failed.");
    }

    depositSuccess.textContent = data.alreadyConfirmed
      ? "This item has already been deposited."
      : `Success! ${data.pointsAwarded} points added to your wallet.`;

    depositSuccess.hidden = false;

    // Prevent another click for the same analysis.
    depositBtn.hidden = true;

    updateWallet(data.wallet);

  } catch (error) {
    depositError.textContent = error.message;
    depositError.hidden = false;
    depositBtn.disabled = false;
    depositBtn.textContent = "Confirm Deposit";
  }
});

analyzeBtn.addEventListener("click", async () => {
  if (!selectedFile) {
    showAnalyzeError("Please choose a photo first.");
    return;
  }

  showAnalyzeError("");
  resultBox.hidden = true;
  setAnalyzing(true);

  // Send the photo as multipart FormData. The field name must be "image".
  const formData = new FormData();
  formData.append("image", selectedFile);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, { method: "POST", body: formData, signal: controller.signal });

    let data = null;
    try { data = await response.json(); } catch { /* not JSON */ }

    if (!response.ok || !data || !data.success) {
      throw new Error((data && data.error) || "Something went wrong. Please try again.");
    }

    if (!data.result.imageClear) {
      showAnalyzeError("We couldn't clearly see a single item. Try a closer, well-lit photo of one item.");
    } else {
            displayResult(data.result, data);
    }
  } catch (error) {
    if (error.name === "AbortError") {
      showAnalyzeError("The request took too long. Please try again.");
    } else if (error instanceof TypeError) {
      // fetch() throws a TypeError when the server can't be reached at all.
      showAnalyzeError("Can't reach the SabzLoop server. Make sure the backend is running on port 3000.");
    } else {
      showAnalyzeError(error.message);
    }
  } finally {
    clearTimeout(timer);
    setAnalyzing(false);
  }
});

// ---------- Wallet and deposit history ----------

async function loadWallet() {
  try {
    const response = await fetch(WALLET_URL);
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error("Could not load wallet.");
    }

    updateWallet(data.wallet);
  } catch (error) {
    $("#historyError").textContent =
      "Could not load wallet. Make sure the backend is running.";
    $("#historyError").hidden = false;
  }
}

function updateWallet(wallet) {
  $("#walletPoints").textContent = wallet.totalPoints;
  $("#walletItems").textContent = wallet.itemsDeposited;

  const rewards = [
    { name: "Cold drink", points: 150 },
    { name: "Shopping discount", points: 300 },
    { name: "Free burger", points: 500 },
    { name: "Shopping voucher", points: 1000 }
  ];

  const nextReward = rewards.find(
    reward => wallet.totalPoints < reward.points
  );

  const progressBar = $("#progressBar");
  const progressFill = $("#progressFill");

  if (nextReward) {
    const progress = Math.min(
      100,
      (wallet.totalPoints / nextReward.points) * 100
    );

    $("#progressLabel").textContent =
      `Progress to ${nextReward.name} (${nextReward.points} points)`;

    $("#progressNote").textContent =
      `${nextReward.points - wallet.totalPoints} points to go`;

    progressFill.style.width = `${progress}%`;
    progressBar.setAttribute("aria-valuenow", String(Math.round(progress)));
  } else {
    $("#progressLabel").textContent = "All demo reward milestones reached!";
    $("#progressNote").textContent = "Great recycling!";
    progressFill.style.width = "100%";
    progressBar.setAttribute("aria-valuenow", "100");
  }

  // Build deposit history safely.
  const historyBody = $("#historyBody");
  historyBody.replaceChildren();

  $("#historyEmpty").hidden = wallet.history.length > 0;

  wallet.history.forEach(item => {
    const row = document.createElement("tr");

    const itemCell = document.createElement("td");
    itemCell.textContent = item.itemName;

    const materialCell = document.createElement("td");
    materialCell.textContent =
      MATERIAL_LABELS[item.materialCategory] || "Other";

    const pointsCell = document.createElement("td");
    pointsCell.textContent = `+${item.points}`;

    const dateCell = document.createElement("td");
    dateCell.textContent = new Date(item.date).toLocaleString();

    row.append(
      itemCell,
      materialCell,
      pointsCell,
      dateCell
    );

    historyBody.appendChild(row);
  });

  $("#historyError").hidden = true;
}

// Load the wallet when the page opens.
loadWallet();
