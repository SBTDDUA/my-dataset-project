// Resistor Scanner — camera controls + Teachable Machine

const startBtn = document.getElementById("start-btn");
const labelContainer = document.getElementById("label-container");
const webcam = document.getElementById("webcam");

const MODEL_URL = "./model/";

// ---------- STATE ----------
let model = null;
let stream = null;
let isRunning = false;
let isSwitchingCamera = false;
let animationFrameId = null;

let currentFacingMode = "environment"; // Start with the back camera
let zoomFactor = 1;

// Canvas used to give the AI the same zoomed image as the preview
const predictionCanvas = document.createElement("canvas");
const predictionContext = predictionCanvas.getContext("2d");

// ---------- CREATE CAMERA CONTROLS ----------
function setupCameraControls() {
  // Put the video inside a wrapper so digital zoom can be cropped neatly.
  if (!document.getElementById("webcam-viewport")) {
    const wrapper = document.createElement("div");
    wrapper.id = "webcam-viewport";
    wrapper.style.cssText = `
      width: 100%;
      max-width: 100%;
      overflow: hidden;
      position: relative;
    `;

    webcam.parentNode.insertBefore(wrapper, webcam);
    wrapper.appendChild(webcam);

    webcam.style.display = "block";
    webcam.style.width = "100%";
    webcam.style.height = "auto";
    webcam.style.transformOrigin = "center center";
    webcam.style.transition = "transform 0.15s ease";
  }

  // Create the controls without needing to edit index.html.
  const controls = document.createElement("div");
  controls.id = "camera-controls";
  controls.style.cssText = `
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin: 14px 0;
  `;

  const switchCameraBtn = document.createElement("button");
  switchCameraBtn.type = "button";
  switchCameraBtn.id = "switch-camera-btn";
  switchCameraBtn.textContent = "Wissel naar selfiecamera";
  switchCameraBtn.disabled = true;

  switchCameraBtn.style.cssText = `
    padding: 10px 14px;
    border: 0;
    border-radius: 8px;
    cursor: pointer;
  `;

  const zoomLabel = document.createElement("label");
  zoomLabel.htmlFor = "zoom-select";
  zoomLabel.textContent = "Zoom: ";

  const zoomSelect = document.createElement("select");
  zoomSelect.id = "zoom-select";

  [1, 2, 3, 4, 5].forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = `${value}×`;
    zoomSelect.appendChild(option);
  });

  zoomSelect.value = "1";
  zoomSelect.style.cssText = `
    padding: 9px;
    border-radius: 8px;
    cursor: pointer;
  `;

  const status = document.createElement("p");
  status.id = "camera-status";
  status.setAttribute("aria-live", "polite");
  status.style.cssText = `
    width: 100%;
    margin: 0;
    font-size: 0.9rem;
  `;
  status.textContent = "Camera nog niet gestart.";

  controls.append(switchCameraBtn, zoomLabel, zoomSelect, status);
  startBtn.insertAdjacentElement("afterend", controls);

  switchCameraBtn.addEventListener("click", switchCamera);

  zoomSelect.addEventListener("change", () => {
    zoomFactor = Number(zoomSelect.value);
    updatePreviewZoom();
    setStatus(`Digitale zoom ingesteld op ${zoomFactor}×.`);
  });

  return { switchCameraBtn, zoomSelect, status };
}

const cameraUI = setupCameraControls();

function setStatus(message, isError = false) {
  cameraUI.status.textContent = message;
  cameraUI.status.style.color = isError ? "#b00020" : "";
}

// ---------- CAMERA SELECTION ----------
async function requestCamera(facingMode) {
  // First try to request the exact front or back camera.
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { exact: facingMode }
      }
    });
  } catch (exactError) {
    // If that fails, try to find the camera by its device label.
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter(
        (device) => device.kind === "videoinput"
      );

      const labelPattern =
        facingMode === "environment"
          ? /back|rear|environment|achter/i
          : /front|user|selfie|voor/i;

      const matchingCamera = cameras.find(
        (camera) => labelPattern.test(camera.label)
      );

      if (matchingCamera) {
        return await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            deviceId: { exact: matchingCamera.deviceId }
          }
        });
      }
    } catch (deviceError) {
      console.warn("Could not select camera by device ID:", deviceError);
    }

    // Final attempt: ask the browser to prefer the requested camera.
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode }
      }
    });
  }
}

async function startVideoStream(facingMode) {
  const newStream = await requestCamera(facingMode);

  webcam.srcObject = newStream;

  try {
    await webcam.play();
    stream = newStream;
    currentFacingMode = facingMode;
    updateCameraButton();
  } catch (error) {
    newStream.getTracks().forEach((track) => track.stop());
    webcam.srcObject = null;
    throw error;
  }
}

function stopVideoStream() {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = null;
  }

  webcam.srcObject = null;
}

function updateCameraButton() {
  cameraUI.switchCameraBtn.textContent =
    currentFacingMode === "environment"
      ? "Wissel naar selfiecamera"
      : "Wissel naar achtercamera";
}

function getCameraLabel() {
  const track = stream?.getVideoTracks()[0];
  const actualMode = track?.getSettings?.().facingMode;

  if (actualMode === "environment") return "Achtercamera actief";
  if (actualMode === "user") return "Selfiecamera actief";

  return "Camera actief";
}

async function switchCamera() {
  if (!isRunning || isSwitchingCamera) return;

  isSwitchingCamera = true;
  cameraUI.switchCameraBtn.disabled = true;

  const previousMode = currentFacingMode;
  const nextMode =
    previousMode === "environment" ? "user" : "environment";

  // Stop the current camera before requesting the other one.
  stopVideoStream();

  try {
    await startVideoStream(nextMode);
    updatePreviewZoom();
    setStatus(`${getCameraLabel()}.`);
  } catch (error) {
    console.error("Could not switch camera:", error);

    // Try to restore the camera that was working before.
    try {
      await startVideoStream(previousMode);
      updatePreviewZoom();
      setStatus(
        "Wisselen lukte niet. De vorige camera is opnieuw gestart.",
        true
      );
    } catch (restoreError) {
      setStatus(
        "De camera kon niet worden gestart. Controleer je cameratoestemming.",
        true
      );
    }
  } finally {
    isSwitchingCamera = false;
    cameraUI.switchCameraBtn.disabled = !isRunning;
  }
}

// ---------- DIGITAL ZOOM ----------
function updatePreviewZoom() {
  webcam.style.transform = `scale(${zoomFactor})`;
}

function getZoomedPredictionFrame() {
  const width = webcam.videoWidth;
  const height = webcam.videoHeight;

  if (!width || !height) return null;

  if (predictionCanvas.width !== width) {
    predictionCanvas.width = width;
  }

  if (predictionCanvas.height !== height) {
    predictionCanvas.height = height;
  }

  // Crop the middle of the image according to the selected zoom.
  const cropWidth = width / zoomFactor;
  const cropHeight = height / zoomFactor;
  const cropX = (width - cropWidth) / 2;
  const cropY = (height - cropHeight) / 2;

  predictionContext.drawImage(
    webcam,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    width,
    height
  );

  return predictionCanvas;
}

// ---------- LOAD THE TEACHABLE MACHINE MODEL ----------
async function loadModel() {
  if (model) return;

  if (typeof tmImage === "undefined") {
    throw new Error(
      "Teachable Machine library not found. Check the script imports in index.html."
    );
  }

  const modelURL = MODEL_URL + "model.json";
  const metadataURL = MODEL_URL + "metadata.json";

  model = await tmImage.load(modelURL, metadataURL);
}

// ---------- START AND STOP THE SCANNER ----------
async function startScanner() {
  startBtn.disabled = true;
  setStatus("Model wordt geladen...");

  try {
    await loadModel();

    setStatus("Camera wordt gestart...");

    await startVideoStream(currentFacingMode);

    isRunning = true;
    startBtn.textContent = "Stop camera";
    cameraUI.switchCameraBtn.disabled = false;
    cameraUI.zoomSelect.disabled = false;

    updatePreviewZoom();
    setStatus(`${getCameraLabel()}. Digitale zoom: ${zoomFactor}×.`);

    animationFrameId = window.requestAnimationFrame(predictionLoop);
  } catch (error) {
    console.error("Could not start scanner:", error);

    stopVideoStream();
    isRunning = false;
    startBtn.textContent = "Start";

    setStatus(
      `Er ging iets mis: ${error.message}`,
      true
    );
  } finally {
    startBtn.disabled = false;
  }
}

function stopScanner() {
  isRunning = false;

  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }

  stopVideoStream();

  webcam.style.transform = "scale(1)";
  startBtn.textContent = "Start";

  cameraUI.switchCameraBtn.disabled = true;
  cameraUI.zoomSelect.disabled = false;

  labelContainer.textContent = "";
  setStatus("Camera gestopt.");
}

// ---------- MODEL PREDICTIONS ----------
async function predictionLoop() {
  if (!isRunning) return;

  try {
    if (webcam.readyState >= 2 && webcam.videoWidth > 0) {
      const frame = getZoomedPredictionFrame();

      if (frame) {
        const predictions = await model.predict(frame);

        labelContainer.textContent = predictions
          .map(
            (prediction) =>
              `${prediction.className}: ${(prediction.probability * 100).toFixed(1)}%`
          )
          .join("\n");

        labelContainer.style.whiteSpace = "pre-line";
      }
    }
  } catch (error) {
    console.error("Prediction error:", error);
    setStatus("Er liep iets mis bij de herkenning.", true);
  }

  if (isRunning) {
    animationFrameId = window.requestAnimationFrame(predictionLoop);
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
