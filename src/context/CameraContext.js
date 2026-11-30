import React, { createContext, useState, useRef } from "react";

export const CameraContext = createContext();

export const CameraProvider = ({ children }) => {
  const [cameraPosition, setCameraPosition] = useState({ x: 0, y: 0, z: 2 });
  const [cameraRotation, setCameraRotation] = useState({ z: 0 });
  const [cameraDistance, setCameraDistance] = useState(8);
  const isDragging = useRef(false);
  const lastMousePosition = useRef({ x: 0, y: 0 });
  const dragMode = useRef(null); // Tracks left/right drag modes

  const startDrag = (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    if (event.button === 0) {
      // Left-click for camera position dragging
      dragMode.current = "position";
    } else if (event.button === 2) {
      // Right-click for camera rotation
      dragMode.current = "rotation";
    }
    isDragging.current = true;
    lastMousePosition.current = { x: event.clientX, y: event.clientY };
    event.preventDefault(); // Prevent context menu on right-click
  };

  const panByScreenDelta = (deltaX, deltaY) => {
    const angle = cameraRotation.z;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const panX = (-deltaX * cosine - deltaY * sine) * 0.01;
    const panY = (-deltaX * sine + deltaY * cosine) * 0.01;

    setCameraPosition((prev) => ({
      x: prev.x + panX,
      y: prev.y + panY,
      z: prev.z,
    }));
  };

  const updateDrag = (event) => {
    if (!isDragging.current) return;

    const deltaX = event.clientX - lastMousePosition.current.x;
    const deltaY = event.clientY - lastMousePosition.current.y;

    lastMousePosition.current = { x: event.clientX, y: event.clientY };

    if (dragMode.current === "position") {
      panByScreenDelta(deltaX, deltaY);
    } else if (dragMode.current === "rotation") {
      setCameraRotation((prev) => ({
        z: prev.z - deltaX * 0.01,
      }));
    }
  };

  const endDrag = () => {
    isDragging.current = false;
    dragMode.current = null;
  };

  return (
    <CameraContext.Provider
      value={{
        cameraPosition,
        setCameraPosition,
        cameraRotation,
        setCameraRotation,
        cameraDistance,
        setCameraDistance,
        panByScreenDelta,
        startDrag,
        updateDrag,
        endDrag,
      }}
    >
      {children}
    </CameraContext.Provider>
  );
};
