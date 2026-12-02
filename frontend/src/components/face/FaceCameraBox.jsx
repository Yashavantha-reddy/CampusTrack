import { useCallback, useEffect, useRef, useState } from "react";
import {
  detectLiveFaceBox,
  extractFaceDescriptorFromFile,
  extractFaceDescriptorFromVideo,
  loadFaceModels,
} from "../../utils/faceRecognition";

export default function FaceCameraBox({
  mode = "verify",
  allowPhotoUpload = false,
  onCapture,
  busy = false,
  actionLabel,
  autoStart = true,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [inputMode, setInputMode] = useState("camera"); // "camera" | "upload"
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [faceStatus, setFaceStatus] = useState("initializing"); // initializing | ready | multiple | none | error
  const [error, setError] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError("");
    setFaceStatus("initializing");
    try {
      await loadFaceModels();
      setModelsReady(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Webcam access is not supported in this browser or requires HTTPS/localhost.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch (err) {
      setFaceStatus("error");
      setError(
        err?.name === "NotAllowedError"
          ? "Camera permission denied. Allow webcam access in your browser settings."
          : err?.message || "Unable to access webcam."
      );
    }
  }, []);

  useEffect(() => {
    if (inputMode === "camera" && autoStart) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [inputMode, autoStart, startCamera, stopCamera]);

  // Periodic lightweight live detection feedback on canvas overlay
  useEffect(() => {
    if (inputMode !== "camera" || !cameraReady || !modelsReady) return;
    let active = true;
    let timerId = null;

    const tick = async () => {
      if (!active || !videoRef.current) return;
      try {
        const result = await detectLiveFaceBox(videoRef.current);
        if (!active) return;

        const canvas = canvasRef.current;
        const video = videoRef.current;
        if (canvas && video && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (result?.count === 1 && result.box) {
            setFaceStatus("ready");
            const { x, y, width, height } = result.box;
            // Mirror X to match CSS scaleX(-1)
            const mirroredX = canvas.width - x - width;
            ctx.strokeStyle = "#10b981";
            ctx.lineWidth = 3;
            ctx.strokeRect(mirroredX, y, width, height);
          } else if (result?.count > 1) {
            setFaceStatus("multiple");
          } else {
            setFaceStatus("none");
          }
        }
      } catch {
        // Ignore transient frame errors
      }
      if (active) {
        timerId = setTimeout(tick, 450);
      }
    };

    timerId = setTimeout(tick, 350);
    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [inputMode, cameraReady, modelsReady]);

  const handleCameraCapture = async () => {
    setError("");
    setCapturing(true);
    try {
      const result = await extractFaceDescriptorFromVideo(videoRef.current);
      await onCapture(result);
    } catch (err) {
      setError(err?.message || "Could not capture face. Please try again.");
    } finally {
      setCapturing(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setError("");
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    } else {
      setPreviewUrl("");
    }
  };

  const handleUploadSubmit = async () => {
    if (!selectedFile) {
      setError("Please select a photo first.");
      return;
    }
    setError("");
    setCapturing(true);
    try {
      const result = await extractFaceDescriptorFromFile(selectedFile);
      await onCapture(result);
    } catch (err) {
      setError(err?.message || "Could not detect a face in the uploaded photo.");
    } finally {
      setCapturing(false);
    }
  };

  const isBusy = busy || capturing;
  const defaultBtnLabel =
    actionLabel || (mode === "enroll" ? "Capture & Save Face" : "Capture & Verify Face");

  const statusBadge = {
    initializing: { cls: "text-bg-secondary", text: "Loading camera & AI models..." },
    ready: { cls: "text-bg-success", text: "Face detected — Ready" },
    multiple: { cls: "text-bg-warning", text: "Multiple faces in frame" },
    none: { cls: "text-bg-warning", text: "Center your face in the frame" },
    error: { cls: "text-bg-danger", text: "Camera unavailable" },
  }[faceStatus];

  return (
    <div>
      {allowPhotoUpload && (
        <ul className="nav nav-pills nav-fill bg-light p-1 rounded-3 mb-3 small">
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link py-1 ${inputMode === "camera" ? "active" : ""}`}
              onClick={() => setInputMode("camera")}
              disabled={isBusy}
            >
              <i className="bi bi-camera-video me-1" />
              Live Webcam
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link py-1 ${inputMode === "upload" ? "active" : ""}`}
              onClick={() => setInputMode("upload")}
              disabled={isBusy}
            >
              <i className="bi bi-upload me-1" />
              Upload Photo
            </button>
          </li>
        </ul>
      )}

      {error && (
        <div className="alert alert-danger small py-2 mb-3 d-flex align-items-start gap-2">
          <i className="bi bi-exclamation-triangle-fill mt-1" />
          <div>{error}</div>
        </div>
      )}

      {inputMode === "camera" ? (
        <div>
          <div
            className="position-relative rounded-4 overflow-hidden bg-dark mb-3"
            style={{ aspectRatio: "4 / 3" }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-100 h-100 object-fit-cover"
              style={{ transform: "scaleX(-1)" }}
            />
            <canvas
              ref={canvasRef}
              className="position-absolute top-0 start-0 w-100 h-100"
              style={{ pointerEvents: "none" }}
            />
            <div className="position-absolute top-0 start-0 p-2">
              <span className={`badge rounded-pill ${statusBadge.cls}`}>
                {statusBadge.text}
              </span>
            </div>
            {!cameraReady && faceStatus !== "error" && (
              <div className="position-absolute top-50 start-50 translate-middle text-white text-center small">
                <div className="spinner-border spinner-border-sm mb-2" role="status" />
                <div>Starting facial recognition camera...</div>
              </div>
            )}
          </div>

          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn ct-btn-primary flex-grow-1 py-2"
              disabled={!cameraReady || isBusy}
              onClick={handleCameraCapture}
            >
              {isBusy ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" />
                  Processing Face...
                </>
              ) : (
                <>
                  <i className="bi bi-person-bounding-box me-2" />
                  {defaultBtnLabel}
                </>
              )}
            </button>
            {faceStatus === "error" && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={startCamera}
                disabled={isBusy}
              >
                Retry Camera
              </button>
            )}
          </div>
        </div>
      ) : (
        <div>
          <div className="mb-3">
            <label className="form-label small fw-semibold">
              Select a clear front-facing faculty photo
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="form-control"
              onChange={handleFileChange}
              disabled={isBusy}
            />
          </div>
          {previewUrl && (
            <div className="text-center mb-3">
              <img
                src={previewUrl}
                alt="Selected preview"
                className="rounded-3 border"
                style={{ maxHeight: 200, objectFit: "cover" }}
              />
            </div>
          )}
          <button
            type="button"
            className="btn ct-btn-primary w-100 py-2"
            disabled={!selectedFile || isBusy}
            onClick={handleUploadSubmit}
          >
            {isBusy ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" />
                Extracting Face Descriptor...
              </>
            ) : (
              <>
                <i className="bi bi-check2-circle me-2" />
                {defaultBtnLabel}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
