// src/RosContext.js
import React, { createContext, useEffect, useState } from "react";
import ROSLIB from "roslib";

export const RosContext = createContext();

const getRosBridgeUrl = () => {
  const configuredUrl = process.env.REACT_APP_ROSBRIDGE_URL;
  if (configuredUrl) return configuredUrl;

  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.hostname}:9090`;
};

export const RosProvider = ({ children }) => {
  const [ros, setRos] = useState(null);

  useEffect(() => {
    const rosInstance = new ROSLIB.Ros({
      url: getRosBridgeUrl(),
    });

    rosInstance.on("connection", () => {
      console.log("Connected to ROS WebSocket server.");
    });

    rosInstance.on("error", (error) => {
      console.error("Error connecting to ROS:", error);
    });

    rosInstance.on("close", () => {
      console.log("Connection to ROS closed.");
    });

    setRos(rosInstance);
    
    return () => {
      rosInstance.close();
    };
  }, []);

  return <RosContext.Provider value={ros}>{children}</RosContext.Provider>;
};
