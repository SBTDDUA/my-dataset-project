// Remove old camera controls from previous versions
document.getElementById("camera-controls")?.remove();
document.getElementById("switch-camera-btn")?.remove();
// RESISTOR SCANNER — Rear camera + native hardware zoom
// Teachable Machine / TensorFlow.js

const startBtn = document.getElementById("start-btn");
const labelContainer = document.getElementById("label-container");
const webcam = document.getElementById("webcam");

const MODEL_URL = "./model/";

// ---------- STATE ----------
let model = null;
let stream = null;
let isRunning = false;
let animationFrameId = null;
let isPredicting = false;
let zoomRange = null;

// ---------- VIDEO SETUP ----------
webcam.setAttribute("playsinline", "");
webcam.setAttribute("webkit-playsinline", "");
webcam.muted = true;
webcam.autoplay = true;

// Remove any digital zoom from the previous version.
webcam.style.transform = "none";

// ---------- CREATE ZOOM CONTROLS ----------
const cameraControls = document.createElement("div");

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

  // Request the rear camera only.
  const newStream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { exact: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    }
  });

  const track = newStream.getVideoTracks()[0];

  // Extra check: never intentionally continue with the selfie camera.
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

  // Only enable zoom if the browser exposes real camera zoom.
  if (
    !capabilities.zoom ||
    typeof capabilities.zoom.min !== "number" ||
    typeof capabilities.zoom.max !== "number"
  ) {
    zoomStatus.textContent =
      "Echte camerazoom wordt niet aangeboden door deze browser. " +
      "De zoombediening is daarom niet beschikbaar.";

    return false;
  }

  zoomRange = capabilities.zoom;

  const min = zoomRange.min;
  const max = zoomRange.max;

  // Enable only zoom levels supported by the actual camera.
  Array.from(zoomSelect.options).forEach(option => {
    const value = Number(option.value);

    option.disabled = value < min || value > max;
  });

  const availableOptions = Array.from(zoomSelect.options)
    .filter(option => !option.disabled);

  if (availableOptions.length === 0) {
    zoomRange = null;

    zoomStatus.textContent =
      "Deze camera biedt niet de gekozen zoomstanden aan.";

    return false;
  }

  // Prefer 1× when it is supported.
  const defaultOption = availableOptions.find(
    option => Number(option.value) === 1
  ) || availableOptions[0];

  zoomSelect.value = defaultOption.value;
  zoomSelect.disabled = false;

  zoomStatus.textContent =
    "Echte camerazoom beschikbaar. Kies je gewenste vergroting.";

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

  // Respect the camera's supported range.
  actualZoom = Math.max(min, Math.min(max, actualZoom));

  // Respect the camera's zoom increments.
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

// ---------- CAMERA START ----------
async function startScanner() {
  startBtn.disabled = true;
  zoomSelect.disabled = true;

  zoomStatus.textContent = "Model wordt geladen...";

  try {
    await loadModel();

    zoomStatus.textContent = "Achtercamera wordt gestart...";

    const track = await openRearCamera();

    isRunning = true;

    startBtn.textContent = "Stop camera";

    // Detect actual hardware zoom capabilities.
    detectNativeZoom(track);

    // Start recognition.
    predictionLoop();

  } catch (error) {
    console.error("Scanner startup failed:", error);

    stopVideoStream();

    isRunning = false;
    startBtn.textContent = "Start";

    zoomStatus.textContent =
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

  webcam.srcObject = null;
}

function stopScanner() {
  isRunning = false;

  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }

  stopVideoStream();

  startBtn.textContent = "Start";

  zoomSelect.disabled = true;

  labelContainer.textContent = "";
  zoomStatus.textContent = "Camera gestopt.";
}

// ---------- AI PREDICTION LOOP ----------
async function predictionLoop() {
  if (!isRunning || isPredicting) return;

  isPredicting = true;

  try {
    if (
      webcam.readyState >= 2 &&
      webcam.videoWidth > 0
    ) {
      const predictions = await model.predict(webcam);

      labelContainer.textContent = predictions
        .map(prediction =>
          `${prediction.className}: ${(prediction.probability * 100).toFixed(1)}%`
        )
        .join("\n");

      labelContainer.style.whiteSpace = "pre-line";
    }

  } catch (error) {
    console.error("Prediction error:", error);

  } finally {
    isPredicting = false;
  }

  if (isRunning) {
    animationFrameId = requestAnimationFrame(predictionLoop);
  }
}

// ---------- START BUTTON ----------
startBtn.addEventListener("click", () => {
  if (isRunning) {
    stopScanner();
  } else {
    startScanner();
  }
});
