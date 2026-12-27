
// ======================================================
// RESISTOR SCANNER
// Teachable Machine — Photo-based resistor recognition
// Rear camera + native hardware zoom + 4-band colour code
// ======================================================

// ---------- CLEAN UP OLD CONTROLS ----------

document.getElementById("camera-controls")?.remove();
document.getElementById("capture-controls")?.remove();
document.getElementById("captured-preview")?.remove();
document.getElementById("switch-camera-btn")?.remove();

const startBtn = document.getElementById("start-btn");
const labelContainer = document.getElementById("label-container");
const webcam = document.getElementById("webcam");

const MODEL_URL = "./model/";

if (!startBtn || !labelContainer || !webcam) {
  throw new Error("Scanner HTML elements could not be found.");
}

// ---------- SETTINGS ----------

const CONFIDENCE_WARNING_THRESHOLD = 0.70;

// ---------- RESISTOR DATABASE ----------

// The fourth band is always gold (assumed +/- 5% tolerance).

const RESISTORS = {
  "100": {
    value: "100 Ω",
    ohms: 100,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Bruin", hex: "#8B4513" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "220": {
    value: "220 Ω",
    ohms: 220,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Bruin", hex: "#8B4513" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "1k": {
    value: "1 kΩ",
    ohms: 1000,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "2k20": {
    value: "2,2 kΩ",
    ohms: 2200,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "4k7": {
    value: "4,7 kΩ",
    ohms: 4700,
    bands: [
      { name: "Geel", hex: "#FBC02D" },
      { name: "Violet", hex: "#7E57C2" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "10k": {
    value: "10 kΩ",
    ohms: 10000,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Oranje", hex: "#F57C00" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "22k": {
    value: "22 kΩ",
    ohms: 22000,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Oranje", hex: "#F57C00" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  },

  "47k": {
    value: "47 kΩ",
    ohms: 47000,
    bands: [
      { name: "Geel", hex: "#FBC02D" },
      { name: "Violet", hex: "#7E57C2" },
      { name: "Oranje", hex: "#F57C00" },
      { name: "Goud", hex: "#D4AF37" }
    ]
  }
};

// Accept alternative class names from Teachable Machine.
const CLASS_ALIASES = {
  "2k2": "2k20",
  "2.2k": "2k20",
  "2,2k": "2k20",
  "2k20": "2k20"
};

// ---------- GLOBAL STATE ----------

let model = null;
let stream = null;
let isRunning = false;
let isAnalyzing = false;
let zoomRange = null;

// ---------- VIDEO SETUP ----------

webcam.setAttribute("playsinline", "");
webcam.setAttribute("webkit-playsinline", "");
webcam.muted = true;
webcam.autoplay = true;

webcam.style.transform = "none";
webcam.style.width = "100%";
webcam.style.maxWidth = "100%";

const originalWebcamDisplay = webcam.style.display;

// ---------- CREATE CAMERA CONTROLS ----------

const cameraControls = document.createElement("div");
cameraControls.id = "camera-controls";

cameraControls.style.cssText = `
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 15px 0;
`;

const zoomLabel = document.createElement("label");
zoomLabel.textContent = "Camera zoom:";
zoomLabel.style.fontWeight = "600";

const zoomSelect = document.createElement("select");
zoomSelect.id = "zoom-select";

[1, 2, 3, 4, 5].forEach(value => {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = `${value}×`;
  zoomSelect.appendChild(option);
});

zoomSelect.value = "1";
zoomSelect.disabled = true;

zoomSelect.style.cssText = `
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #ccc;
  font-size: 16px;
  width: 100%;
`;

const zoomStatus = document.createElement("p");
zoomStatus.id = "zoom-status";
zoomStatus.setAttribute("aria-live", "polite");

zoomStatus.style.cssText = `
  font-size: 13px;
  margin: 0;
`;

cameraControls.appendChild(zoomLabel);
cameraControls.appendChild(zoomSelect);
cameraControls.appendChild(zoomStatus);

startBtn.insertAdjacentElement("afterend", cameraControls);

// ---------- CREATE PHOTO CONTROLS ----------

const captureControls = document.createElement("div");
captureControls.id = "capture-controls";

captureControls.style.cssText = `
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 15px 0;
`;

function styleButton(button, background) {
  button.type = "button";

  button.style.cssText = `
    padding: 13px 18px;
    border: none;
    border-radius: 9px;
    background: ${background};
    color: white;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    flex: 1;
  `;
}

const captureBtn = document.createElement("button");
captureBtn.id = "capture-btn";
captureBtn.textContent = "📸 Maak foto";
captureBtn.disabled = true;
styleButton(captureBtn, "#2563eb");

const retakeBtn = document.createElement("button");
retakeBtn.id = "retake-btn";
retakeBtn.textContent = "↻ Opnieuw proberen";
retakeBtn.disabled = true;
retakeBtn.style.display = "none";
styleButton(retakeBtn, "#475569");

captureControls.append(captureBtn, retakeBtn);
cameraControls.insertAdjacentElement("afterend", captureControls);

// ---------- CAPTURED PHOTO PREVIEW ----------

const capturedCanvas = document.createElement("canvas");
capturedCanvas.id = "captured-preview";

capturedCanvas.style.cssText = `
  display: none;
  width: 100%;
  max-width: 100%;
  height: auto;
  border-radius: 10px;
  margin-top: 12px;
`;

webcam.insertAdjacentElement("afterend", capturedCanvas);

// ---------- STATUS MESSAGE ----------

const captureStatus = document.createElement("p");
captureStatus.id = "capture-status";
captureStatus.setAttribute("aria-live", "polite");

captureStatus.style.cssText = `
  font-size: 14px;
  line-height: 1.5;
  margin: 10px 0;
  color: #555;
`;

captureControls.insertAdjacentElement("afterend", captureStatus);

// ---------- MODEL ----------

async function loadModel() {
  if (model) return;

  if (typeof tmImage === "undefined") {
    throw new Error("Teachable Machine library could not be loaded.");
  }

  model = await tmImage.load(
    MODEL_URL + "model.json",
    MODEL_URL + "metadata.json"
  );
}

// ---------- OPEN REAR CAMERA ----------

async function openRearCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access is not available in this browser.");
  }

  const newStream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { exact: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    }
  });

  const track = newStream.getVideoTracks()[0];

  const facingMode = track.getSettings?.().facingMode;

  if (facingMode === "user") {
    newStream.getTracks().forEach(track => track.stop());
    throw new Error("The rear camera could not be selected.");
  }

  stream = newStream;
  webcam.srcObject = stream;

  await webcam.play();

  return track;
}

// ---------- CHECK REAL CAMERA ZOOM ----------

function detectNativeZoom(track) {
  zoomRange = null;
  zoomSelect.disabled = true;

  let capabilities = {};

  try {
    capabilities = track.getCapabilities
      ? track.getCapabilities()
      : {};
  } catch (error) {
    console.warn("Could not read camera capabilities:", error);
  }

  if (
    !capabilities.zoom ||
    typeof capabilities.zoom.min !== "number" ||
    typeof capabilities.zoom.max !== "number"
  ) {
    zoomStatus.textContent =
      "Echte camerazoom wordt niet aangeboden door deze browser.";

    return false;
  }

  zoomRange = capabilities.zoom;

  const min = zoomRange.min;
  const max = zoomRange.max;

  Array.from(zoomSelect.options).forEach(option => {
    const value = Number(option.value);

    option.disabled = value < min || value > max;
  });

  const availableOptions = Array.from(zoomSelect.options)
    .filter(option => !option.disabled);

  if (availableOptions.length === 0) {
    zoomRange = null;

    zoomStatus.textContent =
      "Deze camera biedt de gekozen zoomstanden niet aan.";

    return false;
  }

  const defaultOption = availableOptions.find(
    option => Number(option.value) === 1
  ) || availableOptions[0];

  zoomSelect.value = defaultOption.value;
  zoomSelect.disabled = false;

  zoomStatus.textContent =
    `Echte camerazoom beschikbaar: ${min}× tot ${max}×.`;

  return true;
}

// ---------- APPLY REAL HARDWARE ZOOM ----------

async function applyHardwareZoom(value) {
  if (!stream || !zoomRange) return;

  const track = stream.getVideoTracks()[0];

  const min = zoomRange.min;
  const max = zoomRange.max;
  const step = Number(zoomRange.step) || 0;

  let actualZoom = Number(value);

  actualZoom = Math.max(min, Math.min(max, actualZoom));

  if (step > 0) {
    actualZoom =
      min + Math.round((actualZoom - min) / step) * step;
  }

  try {
    await track.applyConstraints({
      advanced: [{ zoom: actualZoom }]
    });

    zoomStatus.textContent =
      `Echte camerazoom ingesteld op ${actualZoom.toFixed(1)}×.`;

  } catch (error) {
    console.error("Hardware zoom failed:", error);

    zoomStatus.textContent =
      "Deze zoomstand kon niet door de camera worden ingesteld.";
  }
}

zoomSelect.addEventListener("change", async () => {
  await applyHardwareZoom(zoomSelect.value);
});

// ---------- CREATE RESULT ELEMENTS ----------

function createElement(tag, text, styles = {}) {
  const element = document.createElement(tag);

  if (text !== undefined) {
    element.textContent = text;
  }

  Object.assign(element.style, styles);

  return element;
}

// ---------- NORMALISE MODEL CLASS ----------

function normaliseClassName(name) {
  const compactName = String(name)
    .trim()
    .toLowerCase()
    .replace(/\s/g, "");

  return CLASS_ALIASES[compactName] || compactName;
}

// ---------- DISPLAY PHOTO ANALYSIS ----------

function renderPrediction(predictions) {
  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new Error("The model returned no predictions.");
  }

  const sorted = [...predictions].sort(
    (a, b) => b.probability - a.probability
  );

  const best = sorted[0];

  const className = normaliseClassName(best.className);
  const resistor = RESISTORS[className];

  const percentage = best.probability * 100;

  const card = createElement("div", undefined, {
    padding: "16px",
    marginTop: "16px",
    borderRadius: "12px",
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    color: "#222"
  });

  // Main result
  card.appendChild(
    createElement("p", "HERKEND RESULTAAT", {
      fontSize: "11px",
      fontWeight: "700",
      letterSpacing: "1px",
      color: "#777",
      margin: "0 0 8px"
    })
  );

  card.appendChild(
    createElement(
      "h2",
      resistor ? resistor.value : best.className,
      {
        fontSize: "32px",
        fontWeight: "700",
        margin: "0 0 6px",
        color: "#166534"
      }
    )
  );

  if (resistor) {
    card.appendChild(
      createElement(
        "p",
        `${resistor.ohms.toLocaleString("nl-BE")} Ohm`,
        {
          fontSize: "15px",
          margin: "0 0 16px",
          color: "#666"
        }
      )
    );
  } else {
    card.appendChild(
      createElement(
        "p",
        "Deze klasse staat nog niet in de weerstandsvertaling: " +
        best.className,
        {
          fontSize: "13px",
          color: "#b45309"
        }
      )
    );
  }

  // Model score
  card.appendChild(
    createElement(
      "p",
      `Modelscore: ${percentage.toFixed(1)}%`,
      {
        fontWeight: "600",
        margin: "12px 0 7px"
      }
    )
  );

  const scoreBackground = createElement("div", undefined, {
    height: "9px",
    background: "#e5e7eb",
    borderRadius: "20px",
    overflow: "hidden"
  });

  const scoreBar = createElement("div", undefined, {
    height: "100%",
    width: `${Math.min(100, Math.max(0, percentage))}%`,
    background: percentage >= CONFIDENCE_WARNING_THRESHOLD * 100
      ? "#16a34a"
      : "#d97706",
    borderRadius: "20px"
  });

  scoreBackground.appendChild(scoreBar);
  card.appendChild(scoreBackground);

  // Low score warning
  if (best.probability < CONFIDENCE_WARNING_THRESHOLD) {
    card.appendChild(
      createElement(
        "p",
        "⚠️ Onzekere herkenning. Controleer de foto en probeer opnieuw.",
        {
          margin: "12px 0",
          padding: "10px",
          background: "#fff7ed",
          borderRadius: "8px",
          color: "#9a3412",
          fontSize: "13px"
        }
      )
    );
  }

  // Four-band resistor colour code
  if (resistor) {
    card.appendChild(
      createElement("h3", "Kleurcode", {
        margin: "20px 0 10px",
        fontSize: "17px"
      })
    );

    const bandContainer = createElement("div", undefined, {
      display: "flex",
      gap: "8px",
      justifyContent: "space-between"
    });

    resistor.bands.forEach((band, index) => {
      const bandWrapper = createElement("div", undefined, {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flex: "1",
        gap: "7px"
      });

      const colorBand = createElement("div", undefined, {
        height: "42px",
        width: "100%",
        background: band.hex,
        borderRadius: "6px",
        border: "1px solid rgba(0,0,0,0.12)"
      });

      const bandName = createElement(
        "span",
        band.name,
        {
          fontSize: "11px",
          textAlign: "center",
          fontWeight: "600"
        }
      );

      const bandNumber = createElement(
        "span",
        `Band ${index + 1}`,
        {
          fontSize: "10px",
          color: "#777"
        }
      );

      bandWrapper.append(colorBand, bandName, bandNumber);
      bandContainer.appendChild(bandWrapper);
    });

    card.appendChild(bandContainer);

    card.appendChild(
      createElement(
        "p",
        "De vierde band is goud (±5% tolerantie). " +
        "Deze tolerantie is een vaste aanname en wordt niet door het AI-model herkend.",
        {
          fontSize: "12px",
          color: "#777",
          lineHeight: "1.5",
          margin: "12px 0 0"
        }
      )
    );
  }

  // Show all model predictions in a collapsible list.
  const details = createElement("details", undefined, {
    marginTop: "20px",
    borderTop: "1px solid #e5e7eb",
    paddingTop: "12px"
  });

  details.appendChild(
    createElement("summary", "Bekijk alle voorspellingen", {
      cursor: "pointer",
      fontWeight: "600",
      fontSize: "13px"
    })
  );

  const predictionList = createElement("div", undefined, {
    marginTop: "12px"
  });

  sorted.forEach(prediction => {
    const line = createElement(
      "p",
      `${prediction.className}: ${(prediction.probability * 100).toFixed(1)}%`,
      {
        fontSize: "13px",
        margin: "7px 0",
        color: "#555"
      }
    );

    predictionList.appendChild(line);
  });

  details.appendChild(predictionList);
  card.appendChild(details);

  labelContainer.replaceChildren(card);
}

// ---------- TAKE PHOTO AND ANALYSE ----------

async function captureAndAnalyze() {
  if (!isRunning || isAnalyzing) return;

  if (
    webcam.readyState < 2 ||
    !webcam.videoWidth ||
    !webcam.videoHeight
  ) {
    captureStatus.textContent =
      "De camera is nog niet klaar. Probeer opnieuw.";
    return;
  }

  isAnalyzing = true;
  captureBtn.disabled = true;
  retakeBtn.disabled = true;
  zoomSelect.disabled = true;

  try {
    // Capture one still image from the live camera.
    capturedCanvas.width = webcam.videoWidth;
    capturedCanvas.height = webcam.videoHeight;

    const context = capturedCanvas.getContext("2d");

    if (!context) {
      throw new Error("Could not create the photo canvas.");
    }

    context.drawImage(
      webcam,
      0,
      0,
      capturedCanvas.width,
      capturedCanvas.height
    );

    // Show the captured photo instead of the live preview.
    webcam.style.display = "none";
    capturedCanvas.style.display = "block";

    captureStatus.textContent =
      "Foto genomen. Je weerstand wordt geanalyseerd...";

    labelContainer.textContent = "Bezig met analyseren...";

    // Analyse the captured canvas, not the live video.
    const predictions = await model.predict(capturedCanvas);

    renderPrediction(predictions);

    captureStatus.textContent =
      "Analyse voltooid. Bekijk je resultaat hieronder.";

    captureBtn.style.display = "none";
    retakeBtn.style.display = "block";

  } catch (error) {
    console.error("Photo analysis failed:", error);

    captureStatus.textContent =
      `Er ging iets mis tijdens de analyse: ${error.message}`;

    labelContainer.textContent =
      "De foto kon niet worden geanalyseerd. Probeer opnieuw.";

    captureBtn.style.display = "none";
    retakeBtn.style.display = "block";

  } finally {
    isAnalyzing = false;
    retakeBtn.disabled = false;
  }
}

// ---------- RETAKE PHOTO ----------

function retakePhoto() {
  if (!isRunning) return;

  capturedCanvas.style.display = "none";
  webcam.style.display = originalWebcamDisplay;

  captureBtn.style.display = "block";
  captureBtn.disabled = false;

  retakeBtn.style.display = "none";
  retakeBtn.disabled = true;

  zoomSelect.disabled = !zoomRange;

  labelContainer.textContent = "";

  captureStatus.textContent =
    "Richt je camera op een weerstand en maak een nieuwe foto.";
}

// ---------- CAMERA START ----------

async function startScanner() {
  startBtn.disabled = true;
  captureBtn.disabled = true;
  zoomSelect.disabled = true;

  captureStatus.textContent = "AI-model wordt geladen...";

  try {
    await loadModel();

    captureStatus.textContent =
      "Achtercamera wordt gestart...";

    const track = await openRearCamera();

    isRunning = true;

    startBtn.textContent = "Stop camera";

    detectNativeZoom(track);

    capturedCanvas.style.display = "none";
    webcam.style.display = originalWebcamDisplay;

    captureBtn.style.display = "block";
    captureBtn.disabled = false;

    retakeBtn.style.display = "none";
    retakeBtn.disabled = true;

    labelContainer.textContent = "";

    captureStatus.textContent =
      "Camera klaar! Stel je weerstand scherp en druk op Maak foto.";

  } catch (error) {
    console.error("Scanner startup failed:", error);

    stopVideoStream();

    isRunning = false;
    startBtn.textContent = "Start";

    captureBtn.disabled = true;
    zoomSelect.disabled = true;

    captureStatus.textContent =
      `Camera kon niet worden gestart: ${error.message}`;

  } finally {
    startBtn.disabled = false;
  }
}

// ---------- CAMERA STOP ----------

function stopVideoStream() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  webcam.pause();
  webcam.srcObject = null;
}

function stopScanner() {
  isRunning = false;
  isAnalyzing = false;

  stopVideoStream();

  zoomRange = null;

  startBtn.textContent = "Start";

  captureBtn.disabled = true;
  captureBtn.style.display = "block";

  retakeBtn.disabled = true;
  retakeBtn.style.display = "none";

  zoomSelect.disabled = true;

  capturedCanvas.style.display = "none";
  webcam.style.display = originalWebcamDisplay;

  labelContainer.textContent = "";

  zoomStatus.textContent = "Camera gestopt.";

  captureStatus.textContent =
    "Start de camera opnieuw om een weerstand te scannen.";
}

// ---------- BUTTON EVENTS ----------

startBtn.addEventListener("click", () => {
  if (isRunning) {
    stopScanner();
  } else {
    startScanner();
  }
});

captureBtn.addEventListener("click", captureAndAnalyze);

retakeBtn.addEventListener("click", retakePhoto);

// ---------- RELEASE CAMERA WHEN LEAVING ----------

window.addEventListener("pagehide", stopScanner);
