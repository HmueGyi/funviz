import React, { createContext, useEffect, useState, useContext } from "react";
import ROSLIB from "roslib";
import { RosContext } from "./RosContext";
import { TopicsContext } from "./TopicsContext";

export const LidarContext = createContext();

export const LidarProvider = ({ children }) => {
  const ros = useContext(RosContext);
  const { topics } = useContext(TopicsContext);
  const [lidarData, setLidarData] = useState([]);
  const [lidarFrameId, setLidarFrameId] = useState("");
  const [lidarStamp, setLidarStamp] = useState(null);

  useEffect(() => {
    if (!ros) return;

    const lidarTopic = new ROSLIB.Topic({
      ros,
      name: topics.scan,
      messageType: "sensor_msgs/msg/LaserScan",
    });

    const handleLidarMessage = (message) => {
      const { angle_min, angle_increment, range_min, range_max, ranges } = message;
      setLidarFrameId(message.header?.frame_id || "");
      setLidarStamp(message.header?.stamp || null);
      const points = [];

      // Convert polar coordinates to Cartesian
      ranges.forEach((range, index) => {
        if (Number.isFinite(range) && range >= range_min && range <= range_max) {
          const angle = angle_min + index * angle_increment;
          const x = range * Math.cos(angle);
          const y = range * Math.sin(angle);
          points.push({ x, y, z: 0 }); // Z-coordinate is 0 for 2D LIDAR
        }
      });

      setLidarData(points);
    };

    lidarTopic.subscribe(handleLidarMessage);

    return () => {
      lidarTopic.unsubscribe();
    };
  }, [ros, topics.scan]);

  return (
    <LidarContext.Provider value={{ lidarData, lidarFrameId, lidarStamp }}>
      {children}
    </LidarContext.Provider>
  );
};
