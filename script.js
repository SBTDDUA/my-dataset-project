
/* =====================================================
   RESISTOR SCANNER
   Teachable Machine — Live camera recognition
   Rear camera + native zoom + autofocus where supported
   ===================================================== */

// Remove controls from older versions
document.getElementById("camera-controls")?.remove();
document.getElementById("switch-camera-btn")?.remove();
document.getElementById("scanner-help")?.remove();

// ---------- HTML ELEMENTS ----------

const startBtn = document.getElementById("start-btn");
const labelContainer = document.getElementById("label-container");
const webcam = document.getElementById("webcam");

const MODEL_URL = "./model/";

if (!startBtn || !labelContainer || !webcam) {
  throw new Error("Scanner HTML elements could not be found.");
}

// ---------- SETTINGS ----------

// Provisional warning threshold, not a measured accuracy guarantee.
const CONFIDENCE_WARNING_THRESHOLD = 0.70;

// How often the AI makes a new prediction.
const PREDICTION_INTERVAL = 300;

// ---------- RESISTOR DATABASE ----------

// The AI class names remain unchanged.
// JavaScript translates them into readable values and color codes.

const RESISTORS = {
  "100": {
    value: "100 Ω",
    ohms: 100,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Bruin", hex: "#8B4513" }
    ]
  },

  "220": {
    value: "220 Ω",
    ohms: 220,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Bruin", hex: "#8B4513" }
    ]
  },

  "1k": {
    value: "1 kΩ",
    ohms: 1000,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Rood", hex: "#D32F2F" }
    ]
  },

  "2k20": {
    value: "2,2 kΩ",
    ohms: 2200,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" }
    ]
  },

  "4k7": {
    value: "4,7 kΩ",
    ohms: 4700,
    bands: [
      { name: "Geel", hex: "#FBC02D" },
      { name: "Violet", hex: "#7E57C2" },
      { name: "Rood", hex: "#D32F2F" }
    ]
  },

  "10k": {
    value: "10 kΩ",
    ohms: 10000,
    bands: [
      { name: "Bruin", hex: "#8B4513" },
      { name: "Zwart", hex: "#171717" },
      { name: "Oranje", hex: "#F57C00" }
    ]
  },

  "22k": {
    value: "22 kΩ",
    ohms: 22000,
    bands: [
      { name: "Rood", hex: "#D32F2F" },
      { name: "Rood", hex: "#D32F2F" },
      { name: "Oranje", hex: "#F57C00" }
    ]
  },

  "47k": {
    value: "47 kΩ",
    ohms: 47000,
    bands: [
      { name: "Geel", hex: "#FBC02D" },
      { name: "Violet", hex: "#7E57C2" },
      { name: "Oranje", hex: "#F57C00" }
    ]
  }
};

// ---------- GLOBAL STATE ----------

let model = null;
let stream = null;
let isRunning = false;
let predictionTimer = null;
let zoomRange = null;

// ---------- VIDEO SETUP ----------

webcam.setAttribute("playsinline", "");
webcam.setAttribute("webkit-playsinline", "");
webcam.muted = true;
webcam.autoplay = true;

webcam.style.transform = "none";
webcam.style.width = "100%";
webcam.style.maxWidth = "100%";

// ---------- CREATE CAMERA CONTROLS ----------

const cameraControls = document.createElement("section");
cameraControls.id = "camera-controls";

cameraControls.style.cssText = `
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 16px 0;
  padding: 14px;
  border-radius: 12px;
  background: #f3f4f6;
`;

const zoomLabel = document.createElement("label");
zoomLabel.textContent = "Camera zoom";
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
  border: 1px solid #ccc;
  border-radius: 8px;
  background: white;
  font-size: 16px;
  width: 100%;
`;

const zoomStatus = document.createElement("p");
zoomStatus.style.cssText = `
  margin: 0;
  font-size: 13px;
  color: #555;
`;

zoomStatus.textContent =
  "Camerazoom wordt gecontroleerd bij het starten.";

const scannerHelp = document.createElement("div");
scannerHelp.id = "scanner-help";

scannerHelp.style.cssText = `
  font-size: 13px;
  line-height: 1.6;
  color: #555;
  margin-top: 4px;
`;

scannerHelp.textContent =
  "Tip: gebruik je vaste opstelling op ongeveer 8 cm, " +
  "zorg voor gelijkmatig licht en houd alle kleurbanden zichtbaar.";

cameraControls.append(
  zoomLabel,
  zoomSelect,
  zoomStatus,
  scannerHelp
);

startBtn.insertAdjacentElement("afterend", cameraControls);

// ---------- MODEL LOADING ----------

async function loadModel() {
  if (model) return;

  if (typeof tmImage === "undefined") {
    throw new Error("Teachable Machine library is missing.");
  }

  model = await tmImage.load(
    MODEL_URL + "model.json",
    MODEL_URL + "metadata.json"
  );
}

// ---------- CAMERA ACCESS ----------

async function openRearCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access is not available.");
  }

  const cameraSettings = {
    audio: false,
    video: {
      facingMode: { exact: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    }
  };

  let newStream;

  try {
    // First request the rear camera specifically.
    newStream = await navigator.mediaDevices.getUserMedia(
      cameraSettings
    );

  } catch (error) {
    // Try a preferred rear camera if exact selection fails.
    newStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });
  }

  const track = newStream.getVideoTracks()[0];

  const settings = track.getSettings
    ? track.getSettings()
    : {};

  // Never continue intentionally with the selfie camera.
  if (settings.facingMode === "user") {
    newStream.getTracks().forEach(t => t.stop());

    throw new Error("The rear camera could not be selected.");
  }

  stream = newStream;
  webcam.srcObject = stream;

  await webcam.play();

  return track;
}

// ---------- AUTOFOCUS ----------

async function enableContinuousFocus(track) {
  if (!track.getCapabilities) return false;

  try {
    const capabilities = track.getCapabilities();

    if (
      Array.isArray(capabilities.focusMode) &&
      capabilities.focusMode.includes("continuous")
    ) {
      await track.applyConstraints({
        advanced: [{ focusMode: "continuous" }]
      });

      return true;
    }

  } catch (error) {
    console.log("Continuous autofocus not available:", error);
  }

  // The camera may still autofocus automatically.
  return false;
}

// ---------- NATIVE CAMERA ZOOM ----------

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
      "Deze browser biedt geen echte camerazoom aan. " +
      "Digitale nepzoom wordt niet gebruikt.";

    return false;
  }

  zoomRange = capabilities.zoom;

  const min = zoomRange.min;
  const max = zoomRange.max;
  const step = Number(zoomRange.step) || 0;

  // Enable only zoom factors the camera really supports.
  Array.from(zoomSelect.options).forEach(option => {
    const value = Number(option.value);

    let supported =
      value >= min - 0.001 &&
      value <= max + 0.001;

    if (supported && step > 0) {
      const steps = (value - min) / step;

      supported =
        Math.abs(steps - Math.round(steps)) < 0.001;
    }

    option.disabled = !supported;
  });

  const available = Array.from(zoomSelect.options)
    .filter(option => !option.disabled);

  if (available.length === 0) {
    zoomRange = null;

    zoomStatus.textContent =
      "Geen van de gekozen zoomstanden wordt ondersteund.";

    return false;
  }

  // Prefer 1x if possible.
  const currentSettings = track.getSettings
    ? track.getSettings()
    : {};

  const currentZoom = Number(currentSettings.zoom);

  let defaultOption = available.find(
    option => Math.abs(Number(option.value) - currentZoom) < 0.001
  );

  if (!defaultOption) {
    defaultOption = available.find(
      option => Number(option.value) === 1
    ) || available[0];
  }

  zoomSelect.value = defaultOption.value;
  zoomSelect.disabled = false;

  zoomStatus.textContent =
    `Echte camerazoom beschikbaar: ${min}× tot ${max}×.`;

  return true;
}

// ---------- APPLY NATIVE ZOOM ----------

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

    const settings = track.getSettings
      ? track.getSettings()
      : {};

    const appliedZoom = Number.isFinite(settings.zoom)
      ? settings.zoom
      : actualZoom;

    zoomStatus.textContent =
      `Camerazoom ingesteld op ${appliedZoom.toFixed(1)}×.`;

  } catch (error) {
    console.error("Native zoom failed:", error);

    zoomRange = null;
    zoomSelect.disabled = true;

    zoomStatus.textContent =
      "De camera kan deze zoomstand niet toepassen. " +
      "Probeer een andere browser of een ander toestel.";
  }
}

zoomSelect.addEventListener("change", async () => {
  await applyHardwareZoom(zoomSelect.value);
});

// ---------- RESULT DISPLAY ----------

function createElement(tag, text, styles = {}) {
  const element = document.createElement(tag);

  if (text !== undefined) {
    element.textContent = text;
  }

  Object.assign(element.style, styles);

  return element;
}

function renderPrediction(predictions) {
  if (!Array.isArray(predictions) || predictions.length === 0) {
    return;
  }

  const sorted = [...predictions].sort(
    (a, b) => b.probability - a.probability
  );

  const best = sorted[0];

  const className = String(best.className)
    .trim()
    .toLowerCase()
    .replace(/\s/g, "");

  const resistor = RESISTORS[className];

  const percentage = best.probability * 100;

  const card = createElement("div", undefined, {
    padding: "16px",
    marginTop: "14px",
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
  }

  // Model score
  const scoreTitle = createElement(
    "p",
    `Modelscore: ${percentage.toFixed(1)}%`,
    {
      fontWeight: "600",
      margin: "10px 0 7px"
    }
  );

  card.appendChild(scoreTitle);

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

  // Uncertain prediction warning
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

  // Resistor colour code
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

    resistor.bands.forEach(band => {
      const bandWrapper = createElement("div", undefined, {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flex: "1",
        gap: "7px"
      });

      const colorBand = createElement("div", undefined, {
        height: "40px",
        width: "100%",
        background: band.hex,
        borderRadius: "6px",
        border: "1px solid rgba(0,0,0,0.12)"
      });

      const bandName = createElement("span", band.name, {
        fontSize: "12px",
        textAlign: "center"
      });

      bandWrapper.append(colorBand, bandName);
      bandContainer.appendChild(bandWrapper);
    });

    card.appendChild(bandContainer);

    card.appendChild(
      createElement(
        "p",
        "Dit zijn de drie nominale waarde-banden. " +
        "De tolerantieband is niet opgenomen in je huidige model.",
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

// ---------- PREDICTION LOOP ----------

async function predictionLoop() {
  if (!isRunning || !model) return;

  try {
    if (
      webcam.readyState >= 2 &&
      webcam.videoWidth > 0
    ) {
      const predictions = await model.predict(webcam);

      if (isRunning) {
        renderPrediction(predictions);
      }
    }

  } catch (error) {
    console.error("Prediction error:", error);
  }

  // Wait briefly before the next prediction.
  if (isRunning) {
    predictionTimer = window.setTimeout(
      predictionLoop,
      PREDICTION_INTERVAL
    );
  }
}

// ---------- STOP CAMERA ----------

function stopVideoStream() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  webcam.srcObject = null;
}

function stopScanner() {
  isRunning = false;

  if (predictionTimer !== null) {
    clearTimeout(predictionTimer);
    predictionTimer = null;
  }

  stopVideoStream();

  zoomRange = null;
  zoomSelect.disabled = true;

  startBtn.textContent = "Start";

  labelContainer.textContent = "Scanner gestopt.";

  zoomStatus.textContent = "Camera gestopt.";
}

// ---------- START SCANNER ----------

async function startScanner() {
  startBtn.disabled = true;
  zoomSelect.disabled = true;

  zoomStatus.textContent = "AI-model wordt geladen...";

  try {
    await loadModel();

    zoomStatus.textContent = "Achtercamera wordt gestart...";

    const track = await openRearCamera();

    // Try continuous autofocus when available.
    const autofocusAvailable =
      await enableContinuousFocus(track);

    // Check native zoom support.
    detectNativeZoom(track);

    isRunning = true;

    startBtn.textContent = "Stop scanner";

    const settings = track.getSettings
      ? track.getSettings()
      : {};

    const resolution =
      settings.width && settings.height
        ? `${settings.width} × ${settings.height}`
        : "cameraresolutie automatisch";

    zoomStatus.textContent +=
      ` Beeld: ${resolution}.`;

    if (autofocusAvailable) {
      zoomStatus.textContent += " Continue autofocus actief.";
    }

    track.addEventListener("ended", () => {
      if (isRunning) {
        stopScanner();
        zoomStatus.textContent =
          "Cameraverbinding verbroken. Start opnieuw.";
      }
    });

    labelContainer.textContent =
      "Zoek een weerstand. De herkenning verschijnt hier.";

    // Start AI predictions.
    predictionLoop();

  } catch (error) {
    console.error("Scanner startup failed:", error);

    stopVideoStream();

    isRunning = false;
    startBtn.textContent = "Start";

    zoomStatus.textContent =
      `Er ging iets mis: ${error.message}`;

  } finally {
    startBtn.disabled = false;
  }
}

// ---------- MAIN BUTTON ----------

startBtn.addEventListener("click", () => {
  if (isRunning) {
    stopScanner();
  } else {
    startScanner();
  }
});

// Release the camera when leaving the page.
window.addEventListener("pagehide", stopScanner);
