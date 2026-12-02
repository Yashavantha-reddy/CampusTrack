import * as faceapi from "@vladmandic/face-api";

const MODEL_URL = "/models";

let modelsPromise = null;

/**
 * Load facial detection, landmark, and 128-d descriptor models once from /models.
 */
export async function loadFaceModels() {
  if (!modelsPromise) {
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]).catch((err) => {
      modelsPromise = null;
      throw err;
    });
  }
  return modelsPromise;
}

function createSnapshotFromSource(source, sourceWidth, sourceHeight) {
  if (!sourceWidth || !sourceHeight) return "";
  const targetWidth = 240;
  const targetHeight = Math.round((sourceHeight / sourceWidth) * targetWidth);
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL("image/jpeg", 0.78);
}

/**
 * Detect a single face from a live HTMLVideoElement for overlay box feedback.
 */
export async function detectLiveFaceBox(videoEl) {
  if (!videoEl || videoEl.readyState < 2) return null;
  await loadFaceModels();
  const detections = await faceapi.detectAllFaces(
    videoEl,
    new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 })
  );
  return {
    count: detections.length,
    box: detections.length === 1 ? detections[0].box : null,
  };
}

/**
 * Extract a 128-d face descriptor and small JPEG snapshot from a live video frame.
 */
export async function extractFaceDescriptorFromVideo(videoEl) {
  if (!videoEl || videoEl.readyState < 2) {
    throw new Error("Camera feed is not ready yet. Please wait a moment.");
  }
  await loadFaceModels();

  let detections = await faceapi
    .detectAllFaces(
      videoEl,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 })
    )
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    detections = await faceapi
      .detectAllFaces(videoEl, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
  }

  if (detections.length === 0) {
    throw new Error("No face detected. Please face the camera in clear lighting.");
  }
  if (detections.length > 1) {
    throw new Error("Multiple faces detected. Ensure only you are in the camera frame.");
  }

  const snapshot = createSnapshotFromSource(
    videoEl,
    videoEl.videoWidth,
    videoEl.videoHeight
  );

  return {
    descriptor: Array.from(detections[0].descriptor),
    snapshot,
  };
}

/**
 * Extract a 128-d face descriptor and small JPEG snapshot from an uploaded image File.
 */
export async function extractFaceDescriptorFromFile(file) {
  if (!file) {
    throw new Error("Please select an image file.");
  }
  await loadFaceModels();

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid image file."));
    image.src = dataUrl;
  });

  const detections = await faceapi
    .detectAllFaces(img, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    throw new Error("No face detected in the uploaded image. Use a clear front-facing photo.");
  }
  if (detections.length > 1) {
    throw new Error("Multiple faces detected in the uploaded image. Use a solo photo.");
  }

  const snapshot = createSnapshotFromSource(img, img.naturalWidth, img.naturalHeight);
  return {
    descriptor: Array.from(detections[0].descriptor),
    snapshot,
  };
}
