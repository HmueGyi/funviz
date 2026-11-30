// src/components/NavPanel.js
import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ROSLIB from "roslib";
import { TopicsContext } from "../context/TopicsContext";
import { TFContext } from "../context/TFContext";
import "./NavPanel.css";

const modes = ["Navigation", "Mapping", "Remapping"];
const topicFields = [
  ["map", "Map", "nav_msgs/msg/OccupancyGrid"],
  ["scan", "Laser scan", "sensor_msgs/msg/LaserScan"],
  ["odometry", "Odometry", "nav_msgs/msg/Odometry"],
  ["tf", "TF", "tf2_msgs/TFMessage"],
  ["tfStatic", "TF static", "tf2_msgs/TFMessage"],
  ["velocity", "Velocity command", "geometry_msgs/msg/Twist"],
];

const normalizeFrameId = (frameId) => (frameId || "").replace(/^\//, "");

const NavPanel = ({ ros, fixedFrame, setFixedFrame, mapData, odomData }) => {
  const { topics, setTopics, setAvailableFrames } = useContext(TopicsContext);
  const { frameIds = [] } = useContext(TFContext);
  const [connectionState, setConnectionState] = useState("connecting");
  const [activeMode, setActiveMode] = useState(null);
  const [feedback, setFeedback] = useState("Select an operating mode");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [topicDraft, setTopicDraft] = useState(topics);

  const availableFrames = useMemo(() => Array.from(new Set([
    ...frameIds.map(normalizeFrameId),
    normalizeFrameId(mapData?.header?.frame_id),
    normalizeFrameId(odomData?.frameId),
  ].filter(Boolean))), [frameIds, mapData?.header?.frame_id, odomData?.frameId]);

  useEffect(() => {
    setAvailableFrames(availableFrames);
  }, [availableFrames, setAvailableFrames]);

  const defaultFixedFrame = ["map", "odom", "base_link"].find((frame) => availableFrames.includes(frame)) || "base_link";
  const selectedFixedFrame = fixedFrame || defaultFixedFrame;
  const frameOptions = Array.from(new Set(["map", "odom", "base_link", ...availableFrames, fixedFrame].filter(Boolean)));

  useEffect(() => setTopicDraft(topics), [topics]);

  useEffect(() => {
    if (!ros) {
      setConnectionState("connecting");
      return undefined;
    }

    const handleConnection = () => setConnectionState("connected");
    const handleError = () => setConnectionState("error");
    const handleClose = () => setConnectionState("disconnected");

    ros.on("connection", handleConnection);
    ros.on("error", handleError);
    ros.on("close", handleClose);

    if (ros.isConnected) handleConnection();

    return () => {
      ros.off("connection", handleConnection);
      ros.off("error", handleError);
      ros.off("close", handleClose);
    };
  }, [ros]);

  const handleModeSelect = (mode) => {
    if (!ros?.isConnected) {
      setFeedback("ROS connection unavailable");
      return;
    }

    const topic = new ROSLIB.Topic({
      ros,
      name: "/change_mode",
      messageType: "std_msgs/msg/String",
    });

    topic.publish(new ROSLIB.Message({ data: mode }));
    setActiveMode(mode);
    setFeedback(`${mode} requested`);
  };

  const handleTopicSave = (event) => {
    event.preventDefault();
    const normalized = Object.fromEntries(
      Object.entries(topicDraft).map(([key, value]) => {
        const name = value.trim();
        return [key, name.startsWith("/") ? name : `/${name}`];
      })
    );
    setTopics(normalized);
    setFeedback("Topic subscriptions updated");
  };

  return (
    <aside className="nav-panel" aria-label="Visualizer tools">
      <div className="panel-brand">
        <span className="brand-mark" aria-hidden="true">FV</span>
        <div>
          <strong>FUNVIZ</strong>
          <span>ROBOT OPERATIONS</span>
        </div>
      </div>

      <div className="panel-section">
        <div className="section-heading">
          <span>MODE</span>
          <span className={`connection-indicator ${connectionState}`}>
            <i aria-hidden="true" />
            {connectionState === "connected" ? "ONLINE" : connectionState.toUpperCase()}
          </span>
        </div>
        <nav className="mode-list" aria-label="Operating mode">
          {modes.map((mode, index) => (
            <button
              key={mode}
              className={`mode-button${activeMode === mode ? " active" : ""}`}
              type="button"
              aria-pressed={activeMode === mode}
              onClick={() => handleModeSelect(mode)}
            >
              <span className="mode-index">0{index + 1}</span>
              <span>{mode}</span>
              <span className="mode-arrow" aria-hidden="true">&#8599;</span>
            </button>
          ))}
        </nav>
      </div>

      <div className={`panel-tools${advancedOpen ? " advanced-open" : ""}`}>
        <Link className="tool-link programming-link" to="/programming">
          <span className="tool-link-icon" aria-hidden="true">{`</>`}</span>
          <span>Programming session</span>
          <span className="tool-link-arrow" aria-hidden="true">&#8599;</span>
        </Link>
        <button
          className="tool-link advanced-toggle"
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          <span className="tool-link-icon advanced-icon" aria-hidden="true">&#9881;</span>
          <span>Advanced</span>
          <span className="tool-link-arrow" aria-hidden="true">{advancedOpen ? "−" : "+"}</span>
        </button>
        {advancedOpen && (
          <form className="topic-editor" onSubmit={handleTopicSave}>
            <div className="topic-editor-heading">
              <span>ADVANCED SETTINGS</span>
              <span>ROS FRAME AND TOPICS</span>
            </div>
            <label className="fixed-frame-field">
              <span>Fixed frame<small>Default priority: map, odom, base_link</small></span>
              <select
                aria-label="Fixed frame"
                value={selectedFixedFrame}
                onChange={(event) => setFixedFrame(event.target.value)}
              >
                {frameOptions.map((frame) => <option key={frame} value={frame}>{frame}</option>)}
              </select>
            </label>
            <div className="topic-list-heading">TOPIC SUBSCRIPTIONS</div>
            <div className="topic-list" aria-label="ROS topic settings">
              {topicFields.map(([key, label, type]) => (
                <label className="topic-field" key={key}>
                  <span>{label}<small>{type}</small></span>
                  <input
                    aria-label={`${label} topic`}
                    value={topicDraft[key] || ""}
                    onChange={(event) => setTopicDraft((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))}
                  />
                </label>
              ))}
            </div>
            <button className="topic-apply" type="submit">
              Apply topics
            </button>
          </form>
        )}
      </div>

      <div className="panel-footer" role="status" aria-live="polite">
        <span className="footer-label">COMMAND</span>
        <span>{feedback}</span>
      </div>
    </aside>
  );
};

export default NavPanel;
