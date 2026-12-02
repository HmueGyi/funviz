import React, { createContext, useCallback, useState } from "react";

const STORAGE_KEY = "funviz.rosTopics";
const FIXED_FRAME_KEY = "funviz.fixedFrame";

export const DEFAULT_TOPICS = {
  map: "/map",
  scan: "/scan",
  odometry: "/odom",
  tf: "/tf",
  tfStatic: "/tf_static",
  velocity: "/cmd_vel",
  initialPose: "/initialpose",
  path: "/plan",
  camera: "/camera/image_raw/compressed",
};

export const TopicsContext = createContext({
  topics: DEFAULT_TOPICS,
  setTopics: () => {},
  fixedFrame: "",
  setFixedFrame: () => {},
  availableFrames: [],
  setAvailableFrames: () => {},
});

export const TopicsProvider = ({ children }) => {
  const [topics, setTopics] = useState(() => {
    try {
      return { ...DEFAULT_TOPICS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
    } catch {
      return DEFAULT_TOPICS;
    }
  });
  const [fixedFrame, setFixedFrameState] = useState(() => localStorage.getItem(FIXED_FRAME_KEY) || "");
  const [availableFrames, setAvailableFramesState] = useState([]);

  const updateTopics = (nextTopics) => {
    const normalized = Object.fromEntries(Object.keys(DEFAULT_TOPICS).map((key) => {
      const name = (nextTopics[key] || DEFAULT_TOPICS[key]).trim();
      return [key, name.startsWith("/") ? name : `/${name}`];
    }));
    setTopics(normalized);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  };

  const updateFixedFrame = (frame) => {
    setFixedFrameState(frame);
    if (frame) localStorage.setItem(FIXED_FRAME_KEY, frame);
    else localStorage.removeItem(FIXED_FRAME_KEY);
  };

  const updateAvailableFrames = useCallback((frames) => {
    setAvailableFramesState((current) => {
      const next = Array.from(new Set(frames.filter(Boolean)));
      return current.length === next.length && current.every((frame, index) => frame === next[index])
        ? current
        : next;
    });
  }, []);

  return (
    <TopicsContext.Provider value={{
      topics,
      setTopics: updateTopics,
      fixedFrame,
      setFixedFrame: updateFixedFrame,
      availableFrames,
      setAvailableFrames: updateAvailableFrames,
    }}>
      {children}
    </TopicsContext.Provider>
  );
};
