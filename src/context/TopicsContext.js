import React, { createContext, useState } from "react";

const STORAGE_KEY = "funviz.rosTopics";

export const DEFAULT_TOPICS = {
  map: "/map",
  scan: "/scan",
  odometry: "/odom",
  tf: "/tf",
  tfStatic: "/tf_static",
};

export const TopicsContext = createContext({
  topics: DEFAULT_TOPICS,
  setTopics: () => {},
});

export const TopicsProvider = ({ children }) => {
  const [topics, setTopics] = useState(() => {
    try {
      return { ...DEFAULT_TOPICS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
    } catch {
      return DEFAULT_TOPICS;
    }
  });

  const updateTopics = (nextTopics) => {
    const normalized = Object.fromEntries(
      Object.entries(nextTopics).map(([key, value]) => [key, value.trim() || DEFAULT_TOPICS[key]])
    );
    setTopics(normalized);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  };

  return (
    <TopicsContext.Provider value={{ topics, setTopics: updateTopics }}>
      {children}
    </TopicsContext.Provider>
  );
};