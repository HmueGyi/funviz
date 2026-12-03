import React, { createContext, useCallback, useEffect, useState } from "react";
import { loadJsonData, saveJsonData } from "../data/dataStore";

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
  const [settingsReady, setSettingsReady] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const savedSettings = await loadJsonData("settings");
        let nextTopics;
        let nextFixedFrame;
        if (savedSettings.initialized) {
          nextTopics = { ...DEFAULT_TOPICS, ...savedSettings.topics };
          nextFixedFrame = savedSettings.fixedFrame || "";
        } else {
          const legacyTopics = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
          nextTopics = { ...DEFAULT_TOPICS, ...legacyTopics };
          nextFixedFrame = localStorage.getItem(FIXED_FRAME_KEY) || "";
          await saveJsonData("settings", {
            initialized: true,
            topics: nextTopics,
            fixedFrame: nextFixedFrame,
          });
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(FIXED_FRAME_KEY);
        }
        if (active) {
          setTopics(nextTopics);
          setFixedFrameState(nextFixedFrame);
        }
      } catch (error) {
        console.error("Could not load FunViz settings JSON; keeping browser settings until the API is available:", error);
      } finally {
        if (active) setSettingsReady(true);
      }
    };

    loadSettings();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!settingsReady) return;
    saveJsonData("settings", { initialized: true, topics, fixedFrame })
      .catch((error) => console.error("Could not save RMW settings to src/data/settings.json:", error));
  }, [settingsReady, topics, fixedFrame]);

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
